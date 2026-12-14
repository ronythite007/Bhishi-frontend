import { supabase, isSupabaseConfigured } from "@/lib/supabase";

const BHISHI_STORAGE_KEY = "bhishi_data";

export interface BhishiMember {
  id: string;
  name: string;
  contact: string;
  shares: number;
}

export interface AttendanceEntry {
  memberId: string;
  paid: boolean;
}

export function normalizeBhishiAttendance(
  members: BhishiMember[],
  attendance: AttendanceEntry[],
): AttendanceEntry[] {
  return members.map((member) => {
    const existing = attendance.find((entry) => entry.memberId === member.id);
    return existing ?? { memberId: member.id, paid: false };
  });
}

export interface UchalEntry {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  interestRate: number;
  monthlyInterest: number;
  guarantorIds: string[];
  monthNumber: number;
}

export interface BoliEntry {
  winnerId: string;
  winnerName: string;
  winningBid: number;
  payout: number;
  guarantorIds: string[];
}

export interface MonthData {
  monthNumber: number;
  attendance: AttendanceEntry[];
  uchals: UchalEntry[];
  boli: BoliEntry | null;
  carryForwardAmount: number;
}

export interface Bhishi {
  id: string;
  name: string;
  sharePrice: number;
  members: BhishiMember[];
  months: MonthData[];
  bonusPool: number;
  totalUchalInterest: number;
}

export function generateBhishiId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 10)}`;
}

// --- Storage ---

export function loadAllBhishi(): Bhishi[] {
  try {
    const raw = localStorage.getItem(BHISHI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      localStorage.removeItem(BHISHI_STORAGE_KEY);
    }
  } catch { /* ignore */ }
  return [];
}

export function saveAllBhishi(list: Bhishi[]) {
  localStorage.setItem(BHISHI_STORAGE_KEY, JSON.stringify(list));
}

// --- Helpers ---

export function totalShares(bhishi: Bhishi): number {
  return bhishi.members.reduce((s, m) => s + m.shares, 0);
}

export function targetPot(bhishi: Bhishi): number {
  return bhishi.sharePrice * totalShares(bhishi);
}

export function getMonthData(bhishi: Bhishi, monthNumber: number): MonthData | undefined {
  return bhishi.months.find((m) => m.monthNumber === monthNumber);
}

export function ensureMonthData(bhishi: Bhishi, monthNumber: number): MonthData {
  let md = bhishi.months.find((m) => m.monthNumber === monthNumber);
  if (!md) {
    md = { monthNumber, attendance: [], uchals: [], boli: null, carryForwardAmount: 0 };
    bhishi.months.push(md);
  }
  return md;
}

export function getMonthUchalTotal(md: MonthData): number {
  return md.uchals.reduce((s, u) => s + u.amount + u.monthlyInterest, 0);
}

export function getMonthCollected(bhishi: Bhishi, md: MonthData): number {
  return md.attendance.reduce((sum, attendance) => {
    if (!attendance.paid) return sum;
    const member = bhishi.members.find((m) => m.id === attendance.memberId);
    const memberShares = member ? member.shares : 1;
    return sum + memberShares * bhishi.sharePrice;
  }, 0);
}

export function getTotalBids(bhishi: Bhishi): number {
  return bhishi.months.reduce((s, m) => s + (m.boli ? m.boli.winningBid : 0), 0);
}

// Expand members into individual share IDs for boli winner tracking
export function expandShareIds(members: BhishiMember[]): { id: string; name: string; parentId: string }[] {
  const out: { id: string; name: string; parentId: string }[] = [];
  for (const m of members) {
    for (let i = 1; i <= m.shares; i++) {
      out.push({
        id: `${m.id}_s${i}`,
        name: m.shares > 1 ? `${m.name} (Share ${i})` : m.name,
        parentId: m.id,
      });
    }
  }
  return out;
}

export function getWinnersSet(bhishi: Bhishi): Set<string> {
  const w = new Set<string>();
  for (const m of bhishi.months) if (m.boli) w.add(m.boli.winnerId);
  return w;
}

export function getMemberStats(bhishi: Bhishi, memberId: string) {
  const member = bhishi.members.find((m) => m.id === memberId);
  if (!member) return { totalWins: 0, totalMoney: 0, remainingShares: 0 };

  let totalWins = 0;
  let totalMoney = 0;

  for (const month of bhishi.months) {
    if (!month.boli) continue;
    for (let i = 1; i <= member.shares; i++) {
      if (month.boli.winnerId === `${memberId}_s${i}`) {
        totalWins++;
        totalMoney += month.boli.payout;
      }
    }
  }

  return {
    totalWins,
    totalMoney,
    remainingShares: Math.max(member.shares - totalWins, 0),
  };
}

// --- Supabase sync helpers ---

let bhishiSaveQueue: Promise<void> = Promise.resolve();

interface BhishiFundRow {
  id: string;
  name: string;
  share_price: number;
  bonus_pool: number;
  total_uchal_interest: number;
}

interface BhishiMemberRow {
  id: string;
  bhishi_id: string;
  name: string;
  contact: string;
  shares: number;
  order_index: number;
}

interface BhishiMonthRow {
  bhishi_id: string;
  month_number: number;
  carry_forward_amount: number;
  winner_share_id: string | null;
  winner_name: string | null;
  winning_bid: number | null;
  payout: number | null;
}

interface BhishiAttendanceRow {
  bhishi_id: string;
  month_number: number;
  member_id: string;
  paid: boolean;
  order_index: number;
}

interface BhishiUchalRow {
  id: string;
  bhishi_id: string;
  month_number: number;
  member_id: string;
  member_name: string;
  amount: number;
  interest_rate: number;
  monthly_interest: number;
  order_index: number;
}

interface BhishiUchalGuarantorRow {
  uchal_id: string;
  guarantor_member_id: string;
  order_index: number;
}

interface BhishiBoliGuarantorRow {
  bhishi_id: string;
  month_number: number;
  guarantor_share_id: string;
  order_index: number;
}

interface LegacyBhishiRow {
  id: string;
  name: string;
  share_price: number;
  bonus_pool: number | null;
  total_uchal_interest: number | null;
  members: unknown;
  months: unknown;
}

function normalizeBhishiForSave(bhishi: Bhishi): Bhishi {
  const uniqueMembers = new Map<string, BhishiMember>();
  bhishi.members.forEach((member) => {
    uniqueMembers.set(member.id, {
      id: member.id,
      name: member.name,
      contact: member.contact,
      shares: Math.max(1, Number(member.shares) || 1),
    });
  });

  const memberIds = new Set(uniqueMembers.keys());
  const normalizedMonths = new Map<number, MonthData>();

  bhishi.months.forEach((month) => {
    const monthNumber = Math.max(1, Number(month.monthNumber) || 1);

    const attendanceByMemberId = new Map<string, boolean>();
    month.attendance.forEach((entry) => {
      if (!memberIds.has(entry.memberId)) return;
      attendanceByMemberId.set(entry.memberId, Boolean(entry.paid));
    });

    const attendance = [...uniqueMembers.values()].map((member) => ({
      memberId: member.id,
      paid: attendanceByMemberId.get(member.id) ?? false,
    }));

    const uchals = month.uchals
      .filter((uchal) => memberIds.has(uchal.memberId))
      .map((uchal) => ({
        id: uchal.id,
        memberId: uchal.memberId,
        memberName: uchal.memberName,
        amount: Number(uchal.amount) || 0,
        interestRate: Number(uchal.interestRate) || 0,
        monthlyInterest: Number(uchal.monthlyInterest) || 0,
        guarantorIds: [...new Set(uchal.guarantorIds.filter((id) => memberIds.has(id)))],
        monthNumber,
      }));

    normalizedMonths.set(monthNumber, {
      monthNumber,
      attendance,
      uchals,
      boli: month.boli
        ? {
            winnerId: month.boli.winnerId,
            winnerName: month.boli.winnerName,
            winningBid: Number(month.boli.winningBid) || 0,
            payout: Number(month.boli.payout) || 0,
            guarantorIds: [...new Set(month.boli.guarantorIds)],
          }
        : null,
      carryForwardAmount: Number(month.carryForwardAmount) || 0,
    });
  });

  return {
    id: bhishi.id,
    name: bhishi.name,
    sharePrice: Number(bhishi.sharePrice) || 0,
    members: [...uniqueMembers.values()],
    months: [...normalizedMonths.values()].sort((a, b) => a.monthNumber - b.monthNumber),
    bonusPool: Number(bhishi.bonusPool) || 0,
    totalUchalInterest: Number(bhishi.totalUchalInterest) || 0,
  };
}

function snapshotBhishiList(bhishis: Bhishi[]): Bhishi[] {
  return bhishis.map((bhishi) => ({
    id: bhishi.id,
    name: bhishi.name,
    sharePrice: bhishi.sharePrice,
    bonusPool: bhishi.bonusPool,
    totalUchalInterest: bhishi.totalUchalInterest,
    members: bhishi.members.map((member) => ({ ...member })),
    months: bhishi.months.map((month) => ({
      monthNumber: month.monthNumber,
      carryForwardAmount: month.carryForwardAmount,
      attendance: month.attendance.map((entry) => ({ ...entry })),
      uchals: month.uchals.map((uchal) => ({ ...uchal, guarantorIds: [...uchal.guarantorIds] })),
      boli: month.boli
        ? {
            ...month.boli,
            guarantorIds: [...month.boli.guarantorIds],
          }
        : null,
    })),
  }));
}

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeError = error as { message?: string; code?: string };
  return (
    maybeError.code === "PGRST205" ||
    maybeError.code === "42P01" ||
    (typeof maybeError.message === "string" && maybeError.message.toLowerCase().includes("does not exist"))
  );
}

export function getBhishiScore(bhishi: Bhishi): number {
  return (
    bhishi.members.length * 100 +
    bhishi.months.length * 30 +
    bhishi.bonusPool +
    bhishi.totalUchalInterest
  );
}

export function mergeBhishi(local: Bhishi[], remote: Bhishi[]): Bhishi[] {
  const mergedById = new Map<string, Bhishi>();

  [...local, ...remote].forEach((item) => {
    const existing = mergedById.get(item.id);
    if (!existing || getBhishiScore(item) >= getBhishiScore(existing)) {
      mergedById.set(item.id, item);
    }
  });

  return [...mergedById.values()];
}

export async function loadBhishiFromSupabase(userId?: string): Promise<Bhishi[] | null> {
  if (!isSupabaseConfigured || !supabase) return null;

  let authenticatedUserId = userId ?? null;

  if (!authenticatedUserId) {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) {
      console.error("Failed to fetch user for bhishi loading", userError);
      return null;
    }

    authenticatedUserId = userData.user?.id ?? null;
  }

  if (!authenticatedUserId) return null;

  try {
    const { data: funds, error: fundsError } = await supabase
      .from("bhishi_funds")
      .select("id,name,share_price,bonus_pool,total_uchal_interest")
      .eq("user_id", authenticatedUserId)
      .order("created_at", { ascending: true });

    if (fundsError) {
      if (isMissingRelationError(fundsError)) {
        return loadBhishiFromLegacySupabase(authenticatedUserId);
      }
      throw fundsError;
    }

    if (!funds || funds.length === 0) return [];

    const bhishiIds = funds.map((row) => row.id as string);

    const [
      membersResult,
      monthsResult,
      attendanceResult,
      uchalsResult,
      boliGuarantorsResult,
    ] = await Promise.all([
      supabase
        .from("bhishi_members")
        .select("id,bhishi_id,name,contact,shares,order_index")
        .in("bhishi_id", bhishiIds)
        .order("bhishi_id", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("bhishi_months")
        .select("bhishi_id,month_number,carry_forward_amount,winner_share_id,winner_name,winning_bid,payout")
        .in("bhishi_id", bhishiIds)
        .order("bhishi_id", { ascending: true })
        .order("month_number", { ascending: true }),
      supabase
        .from("bhishi_attendance")
        .select("bhishi_id,month_number,member_id,paid,order_index")
        .in("bhishi_id", bhishiIds)
        .order("bhishi_id", { ascending: true })
        .order("month_number", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("bhishi_uchals")
        .select("id,bhishi_id,month_number,member_id,member_name,amount,interest_rate,monthly_interest,order_index")
        .in("bhishi_id", bhishiIds)
        .order("bhishi_id", { ascending: true })
        .order("month_number", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("bhishi_boli_guarantors")
        .select("bhishi_id,month_number,guarantor_share_id,order_index")
        .in("bhishi_id", bhishiIds)
        .order("bhishi_id", { ascending: true })
        .order("month_number", { ascending: true })
        .order("order_index", { ascending: true }),
    ]);

    if (membersResult.error) throw membersResult.error;
    if (monthsResult.error) throw monthsResult.error;
    if (attendanceResult.error) throw attendanceResult.error;
    if (uchalsResult.error) throw uchalsResult.error;
    if (boliGuarantorsResult.error) throw boliGuarantorsResult.error;

    const uchalIds = (uchalsResult.data ?? []).map((row) => (row as BhishiUchalRow).id);
    let uchalGuarantors: BhishiUchalGuarantorRow[] = [];
    if (uchalIds.length > 0) {
      const uchalGuarantorsResult = await supabase
        .from("bhishi_uchal_guarantors")
        .select("uchal_id,guarantor_member_id,order_index")
        .in("uchal_id", uchalIds)
        .order("uchal_id", { ascending: true })
        .order("order_index", { ascending: true });

      if (uchalGuarantorsResult.error) throw uchalGuarantorsResult.error;
      uchalGuarantors = (uchalGuarantorsResult.data ?? []) as BhishiUchalGuarantorRow[];
    }

    const membersByBhishiId = new Map<string, BhishiMember[]>();
    ((membersResult.data ?? []) as BhishiMemberRow[]).forEach((row) => {
      const list = membersByBhishiId.get(row.bhishi_id) ?? [];
      list.push({
        id: row.id,
        name: row.name,
        contact: row.contact ?? "",
        shares: Math.max(1, Number(row.shares) || 1),
      });
      membersByBhishiId.set(row.bhishi_id, list);
    });

    const attendanceByMonthKey = new Map<string, AttendanceEntry[]>();
    ((attendanceResult.data ?? []) as BhishiAttendanceRow[]).forEach((row) => {
      const key = `${row.bhishi_id}::${row.month_number}`;
      const list = attendanceByMonthKey.get(key) ?? [];
      list.push({ memberId: row.member_id, paid: Boolean(row.paid) });
      attendanceByMonthKey.set(key, list);
    });

    const uchalGuarantorsByUchalId = new Map<string, string[]>();
    uchalGuarantors.forEach((row) => {
      const list = uchalGuarantorsByUchalId.get(row.uchal_id) ?? [];
      list.push(row.guarantor_member_id);
      uchalGuarantorsByUchalId.set(row.uchal_id, list);
    });

    const uchalsByMonthKey = new Map<string, UchalEntry[]>();
    ((uchalsResult.data ?? []) as BhishiUchalRow[]).forEach((row) => {
      const key = `${row.bhishi_id}::${row.month_number}`;
      const list = uchalsByMonthKey.get(key) ?? [];
      list.push({
        id: row.id,
        memberId: row.member_id,
        memberName: row.member_name,
        amount: Number(row.amount),
        interestRate: Number(row.interest_rate),
        monthlyInterest: Number(row.monthly_interest),
        guarantorIds: uchalGuarantorsByUchalId.get(row.id) ?? [],
        monthNumber: row.month_number,
      });
      uchalsByMonthKey.set(key, list);
    });

    const boliGuarantorsByMonthKey = new Map<string, string[]>();
    ((boliGuarantorsResult.data ?? []) as BhishiBoliGuarantorRow[]).forEach((row) => {
      const key = `${row.bhishi_id}::${row.month_number}`;
      const list = boliGuarantorsByMonthKey.get(key) ?? [];
      list.push(row.guarantor_share_id);
      boliGuarantorsByMonthKey.set(key, list);
    });

    const monthsByBhishiId = new Map<string, MonthData[]>();
    ((monthsResult.data ?? []) as BhishiMonthRow[]).forEach((row) => {
      const key = `${row.bhishi_id}::${row.month_number}`;
      const list = monthsByBhishiId.get(row.bhishi_id) ?? [];

      list.push({
        monthNumber: row.month_number,
        attendance: attendanceByMonthKey.get(key) ?? [],
        uchals: uchalsByMonthKey.get(key) ?? [],
        boli: row.winner_share_id
          ? {
              winnerId: row.winner_share_id,
              winnerName: row.winner_name ?? "",
              winningBid: Number(row.winning_bid ?? 0),
              payout: Number(row.payout ?? 0),
              guarantorIds: boliGuarantorsByMonthKey.get(key) ?? [],
            }
          : null,
        carryForwardAmount: Number(row.carry_forward_amount ?? 0),
      });

      monthsByBhishiId.set(row.bhishi_id, list);
    });

    return ((funds ?? []) as BhishiFundRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      sharePrice: Number(row.share_price),
      members: membersByBhishiId.get(row.id) ?? [],
      months: (monthsByBhishiId.get(row.id) ?? []).sort((a, b) => a.monthNumber - b.monthNumber),
      bonusPool: Number(row.bonus_pool ?? 0),
      totalUchalInterest: Number(row.total_uchal_interest ?? 0),
    }));
  } catch (error) {
    console.error("Failed to load bhishi from Supabase", error);
    return null;
  }
}

export async function saveBhishiToSupabase(bhishis: Bhishi[], userId?: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;

  let authenticatedUserId = userId ?? null;

  if (!authenticatedUserId) {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;

    authenticatedUserId = userData.user?.id ?? null;
  }

  if (!authenticatedUserId) {
    throw new Error("Supabase sync requires an authenticated user session.");
  }

  const normalized = bhishis.map(normalizeBhishiForSave);

  try {
    const { data: remoteFunds, error: remoteFundsError } = await supabase
      .from("bhishi_funds")
      .select("id")
      .eq("user_id", authenticatedUserId);

    if (remoteFundsError) {
      if (isMissingRelationError(remoteFundsError)) {
        await saveBhishiToLegacySupabase(normalized, authenticatedUserId);
        return;
      }
      throw remoteFundsError;
    }

    const localIds = new Set(normalized.map((bhishi) => bhishi.id));
    const staleIds = (remoteFunds ?? [])
      .map((row) => row.id as string)
      .filter((id) => !localIds.has(id));

    if (staleIds.length > 0) {
      const { error: deleteStaleError } = await supabase
        .from("bhishi_funds")
        .delete()
        .in("id", staleIds);
      if (deleteStaleError) throw deleteStaleError;
    }

    const fundRows = normalized.map((bhishi) => ({
      id: bhishi.id,
      user_id: authenticatedUserId,
      name: bhishi.name,
      share_price: bhishi.sharePrice,
      bonus_pool: bhishi.bonusPool,
      total_uchal_interest: bhishi.totalUchalInterest,
    }));

    if (fundRows.length > 0) {
      const { error: fundUpsertError } = await supabase
        .from("bhishi_funds")
        .upsert(fundRows, { onConflict: "id" });
      if (fundUpsertError) throw fundUpsertError;
    }

    for (const bhishi of normalized) {
      const { error: deleteBoliGuarantorsError } = await supabase
        .from("bhishi_boli_guarantors")
        .delete()
        .eq("bhishi_id", bhishi.id);
      if (deleteBoliGuarantorsError) throw deleteBoliGuarantorsError;

      const { error: deleteAttendanceError } = await supabase
        .from("bhishi_attendance")
        .delete()
        .eq("bhishi_id", bhishi.id);
      if (deleteAttendanceError) throw deleteAttendanceError;

      const { error: deleteUchalsError } = await supabase
        .from("bhishi_uchals")
        .delete()
        .eq("bhishi_id", bhishi.id);
      if (deleteUchalsError) throw deleteUchalsError;

      const { error: deleteMonthsError } = await supabase
        .from("bhishi_months")
        .delete()
        .eq("bhishi_id", bhishi.id);
      if (deleteMonthsError) throw deleteMonthsError;

      const { error: deleteMembersError } = await supabase
        .from("bhishi_members")
        .delete()
        .eq("bhishi_id", bhishi.id);
      if (deleteMembersError) throw deleteMembersError;

      const memberRows = bhishi.members.map((member, index) => ({
        id: member.id,
        bhishi_id: bhishi.id,
        name: member.name,
        contact: member.contact,
        shares: member.shares,
        order_index: index,
      }));

      if (memberRows.length > 0) {
        const { error: insertMembersError } = await supabase
          .from("bhishi_members")
          .insert(memberRows);
        if (insertMembersError) throw insertMembersError;
      }

      const monthRows = bhishi.months.map((month) => ({
        bhishi_id: bhishi.id,
        month_number: month.monthNumber,
        carry_forward_amount: month.carryForwardAmount,
        winner_share_id: month.boli?.winnerId ?? null,
        winner_name: month.boli?.winnerName ?? null,
        winning_bid: month.boli?.winningBid ?? null,
        payout: month.boli?.payout ?? null,
      }));

      if (monthRows.length > 0) {
        const { error: insertMonthsError } = await supabase
          .from("bhishi_months")
          .insert(monthRows);
        if (insertMonthsError) throw insertMonthsError;
      }

      const attendanceRows = bhishi.months.flatMap((month) =>
        month.attendance.map((entry, index) => ({
          bhishi_id: bhishi.id,
          month_number: month.monthNumber,
          member_id: entry.memberId,
          paid: entry.paid,
          order_index: index,
        })),
      );

      if (attendanceRows.length > 0) {
        const { error: insertAttendanceError } = await supabase
          .from("bhishi_attendance")
          .insert(attendanceRows);
        if (insertAttendanceError) throw insertAttendanceError;
      }

      const uchalRows = bhishi.months.flatMap((month) =>
        month.uchals.map((uchal, index) => ({
          id: uchal.id,
          bhishi_id: bhishi.id,
          month_number: month.monthNumber,
          member_id: uchal.memberId,
          member_name: uchal.memberName,
          amount: uchal.amount,
          interest_rate: uchal.interestRate,
          monthly_interest: uchal.monthlyInterest,
          order_index: index,
        })),
      );

      if (uchalRows.length > 0) {
        const { error: insertUchalsError } = await supabase
          .from("bhishi_uchals")
          .insert(uchalRows);
        if (insertUchalsError) throw insertUchalsError;
      }

      const uchalGuarantorRows = bhishi.months.flatMap((month) =>
        month.uchals.flatMap((uchal) =>
          uchal.guarantorIds.map((guarantorId, index) => ({
            uchal_id: uchal.id,
            guarantor_member_id: guarantorId,
            order_index: index,
          })),
        ),
      );

      if (uchalGuarantorRows.length > 0) {
        const { error: insertUchalGuarantorsError } = await supabase
          .from("bhishi_uchal_guarantors")
          .insert(uchalGuarantorRows);
        if (insertUchalGuarantorsError) throw insertUchalGuarantorsError;
      }

      const boliGuarantorRows = bhishi.months.flatMap((month) =>
        (month.boli?.guarantorIds ?? []).map((guarantorId, index) => ({
          bhishi_id: bhishi.id,
          month_number: month.monthNumber,
          guarantor_share_id: guarantorId,
          order_index: index,
        })),
      );

      if (boliGuarantorRows.length > 0) {
        const { error: insertBoliGuarantorsError } = await supabase
          .from("bhishi_boli_guarantors")
          .insert(boliGuarantorRows);
        if (insertBoliGuarantorsError) throw insertBoliGuarantorsError;
      }
    }
  } catch (error) {
    if (isMissingRelationError(error)) {
      await saveBhishiToLegacySupabase(normalized, authenticatedUserId);
      return;
    }
    throw error;
  }
}

export function queueBhishiSaveToSupabase(bhishis: Bhishi[], userId?: string): Promise<void> {
  const snapshot = snapshotBhishiList(bhishis);

  bhishiSaveQueue = bhishiSaveQueue
    .then(() => saveBhishiToSupabase(snapshot, userId))
    .catch((error) => {
      console.error("Queued Bhishi save failed", error);
    });

  return bhishiSaveQueue;
}

async function loadBhishiFromLegacySupabase(userId: string): Promise<Bhishi[] | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("bhishi")
    .select("id,name,share_price,bonus_pool,total_uchal_interest,members,months")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load bhishi from legacy Supabase table", error);
    return null;
  }

  return ((data ?? []) as LegacyBhishiRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    sharePrice: Number(row.share_price),
    members: Array.isArray(row.members) ? row.members as BhishiMember[] : [],
    months: Array.isArray(row.months) ? row.months as MonthData[] : [],
    bonusPool: Number(row.bonus_pool ?? 0),
    totalUchalInterest: Number(row.total_uchal_interest ?? 0),
  }));
}

async function saveBhishiToLegacySupabase(bhishis: Bhishi[], userId: string): Promise<void> {
  if (!supabase) return;

  const rows = bhishis.map((bhishi) => ({
    id: bhishi.id,
    user_id: userId,
    name: bhishi.name,
    share_price: bhishi.sharePrice,
    bonus_pool: bhishi.bonusPool,
    total_uchal_interest: bhishi.totalUchalInterest,
    members: bhishi.members,
    months: bhishi.months,
  }));

  const { data: remoteBhishi, error: remoteBhishiError } = await supabase
    .from("bhishi")
    .select("id")
    .eq("user_id", userId);

  if (remoteBhishiError) throw remoteBhishiError;

  const localIds = new Set(rows.map((bhishi) => bhishi.id));
  const staleIds = (remoteBhishi ?? [])
    .map((row) => row.id as string)
    .filter((id) => !localIds.has(id));

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("bhishi")
      .delete()
      .in("id", staleIds);
    if (deleteError) throw deleteError;
  }

  if (rows.length > 0) {
    const { error: upsertError } = await supabase
      .from("bhishi")
      .upsert(rows, { onConflict: "id" });
    if (upsertError) throw upsertError;
  }
}
