import {
  Fund,
  LedgerEntry,
  Member,
  MonthlyLedger,
  WinnerDetail,
  WinnerRecord,
} from "@/lib/store";
import { supabase } from "@/lib/supabase";

let saveQueue: Promise<void> = Promise.resolve();

const SAVE_RETRY_ATTEMPTS = 3;

interface FundRow {
  id: string;
  name: string;
  share_price: number;
}

interface MemberRow {
  id: string;
  fund_id: string;
  name: string;
  contact: string;
  shares: number;
  order_index: number;
}

interface MonthlyLedgerRow {
  fund_id: string;
  month: string;
  done: boolean;
  order_index: number;
}

interface LedgerEntryRow {
  fund_id: string;
  month: string;
  member_id: string;
  paid: boolean;
  order_index: number;
}

interface WinnerRecordRow {
  fund_id: string;
  month: string;
  record_date: string;
  amount: number;
  winners: string[];
  winner_ids: string[];
  winner_details: unknown;
  order_index: number;
}

function getFundScore(fund: Fund): number {
  return (
    fund.members.length * 10 +
    fund.ledgers.length * 100 +
    fund.history.length * 100 +
    fund.ledgers.reduce((sum, ledger) => sum + ledger.entries.length, 0)
  );
}

function getMemberScore(member: Member): number {
  return (member.contact.trim() ? 10 : 0) + Math.max(1, member.shares);
}

function mergeMembers(localMembers: Member[], remoteMembers: Member[]): Member[] {
  const mergedById = new Map<string, Member>();

  [...localMembers, ...remoteMembers].forEach((member) => {
    const existing = mergedById.get(member.id);

    if (!existing || getMemberScore(member) >= getMemberScore(existing)) {
      mergedById.set(member.id, {
        id: member.id,
        name: member.name,
        contact: member.contact,
        shares: Math.max(1, Number(member.shares) || 1),
      });
    }
  });

  return [...mergedById.values()];
}

function mergeLedgerEntries(
  localEntries: LedgerEntry[],
  remoteEntries: LedgerEntry[],
  members: Member[],
): LedgerEntry[] {
  const paidByMemberId = new Map<string, boolean>();

  [...remoteEntries, ...localEntries].forEach((entry) => {
    paidByMemberId.set(entry.memberId, Boolean(entry.paid) || Boolean(paidByMemberId.get(entry.memberId)));
  });

  return members.map((member) => ({
    memberId: member.id,
    paid: paidByMemberId.get(member.id) ?? false,
  }));
}

function getWinnerRecordKey(record: WinnerRecord): string {
  const winnersKey = record.winnerIds?.length
    ? record.winnerIds.join(",")
    : record.winners.join(",");

  return `${record.month}::${record.date}::${record.amount}::${winnersKey}`;
}

function getWinnerRecordScore(record: WinnerRecord): number {
  return (record.winnerDetails?.length ?? 0) * 100 + (record.winnerIds?.length ?? 0) * 10 + record.winners.length;
}

function mergeWinnerRecords(localHistory: WinnerRecord[], remoteHistory: WinnerRecord[]): WinnerRecord[] {
  const mergedByKey = new Map<string, WinnerRecord>();

  [...localHistory, ...remoteHistory].forEach((record) => {
    const key = getWinnerRecordKey(record);
    const existing = mergedByKey.get(key);

    if (!existing || getWinnerRecordScore(record) >= getWinnerRecordScore(existing)) {
      mergedByKey.set(key, {
        date: record.date,
        winners: [...record.winners],
        winnerIds: record.winnerIds ? [...record.winnerIds] : [],
        amount: record.amount,
        month: record.month,
        winnerDetails: (record.winnerDetails ?? []).map((detail) => ({
          memberId: detail.memberId,
          name: detail.name,
          contact: detail.contact,
          amountReceived: detail.amountReceived,
          remainingShares: detail.remainingShares,
          note: detail.note,
          signatureDataUrl: detail.signatureDataUrl,
          signatureSignedAt: detail.signatureSignedAt,
        })),
      });
    }
  });

  return [...mergedByKey.values()];
}

function mergeLedgers(
  localLedgers: MonthlyLedger[],
  remoteLedgers: MonthlyLedger[],
  members: Member[],
): MonthlyLedger[] {
  const localByMonth = new Map(localLedgers.map((ledger) => [ledger.month, ledger]));
  const remoteByMonth = new Map(remoteLedgers.map((ledger) => [ledger.month, ledger]));
  const allMonths = new Set<string>([...localByMonth.keys(), ...remoteByMonth.keys()]);

  return [...allMonths.values()].map((month) => {
    const local = localByMonth.get(month);
    const remote = remoteByMonth.get(month);

    return {
      month,
      done: Boolean(local?.done) || Boolean(remote?.done),
      entries: mergeLedgerEntries(local?.entries ?? [], remote?.entries ?? [], members),
    };
  });
}

function mergeFund(localFund: Fund, remoteFund: Fund): Fund {
  const preferredFund = getFundScore(localFund) >= getFundScore(remoteFund) ? localFund : remoteFund;
  const members = mergeMembers(localFund.members, remoteFund.members);

  return {
    id: preferredFund.id,
    name: preferredFund.name,
    sharePrice: preferredFund.sharePrice,
    members,
    ledgers: mergeLedgers(localFund.ledgers, remoteFund.ledgers, members),
    history: mergeWinnerRecords(localFund.history, remoteFund.history),
  };
}

export function mergeFundsForBootstrap(localFunds: Fund[], remoteFunds: Fund[]): Fund[] {
  const mergedById = new Map<string, Fund>();

  const localById = new Map(localFunds.map((fund) => [fund.id, fund]));
  const remoteById = new Map(remoteFunds.map((fund) => [fund.id, fund]));
  const allIds = new Set<string>([...localById.keys(), ...remoteById.keys()]);

  allIds.forEach((id) => {
    const local = localById.get(id);
    const remote = remoteById.get(id);

    if (local && remote) {
      mergedById.set(id, mergeFund(local, remote));
      return;
    }

    if (local) {
      mergedById.set(id, local);
      return;
    }

    if (remote) {
      mergedById.set(id, remote);
    }
  });

  return [...mergedById.values()];
}

function parseWinnerDetails(raw: unknown): WinnerDetail[] {
  if (!Array.isArray(raw)) return [];

  const details: WinnerDetail[] = [];

  raw.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const detail = item as Record<string, unknown>;

    if (typeof detail.memberId !== "string" || typeof detail.name !== "string") {
      return;
    }

    details.push({
      memberId: detail.memberId,
      name: detail.name,
      contact: typeof detail.contact === "string" ? detail.contact : "",
      amountReceived:
        typeof detail.amountReceived === "number" ? detail.amountReceived : 0,
      remainingShares:
        typeof detail.remainingShares === "number" ? detail.remainingShares : 0,
      note: typeof detail.note === "string" ? detail.note : undefined,
      signatureDataUrl:
        typeof detail.signatureDataUrl === "string"
          ? detail.signatureDataUrl
          : undefined,
      signatureSignedAt:
        typeof detail.signatureSignedAt === "string"
          ? detail.signatureSignedAt
          : undefined,
    });
  });

  return details;
}

function snapshotFunds(funds: Fund[]): Fund[] {
  return funds.map((fund) => ({
    id: fund.id,
    name: fund.name,
    sharePrice: fund.sharePrice,
    members: fund.members.map((member) => ({
      id: member.id,
      name: member.name,
      contact: member.contact,
      shares: member.shares,
    })),
    ledgers: fund.ledgers.map((ledger) => ({
      month: ledger.month,
      done: Boolean(ledger.done),
      entries: ledger.entries.map((entry) => ({
        memberId: entry.memberId,
        paid: Boolean(entry.paid),
      })),
    })),
    history: fund.history.map((record) => ({
      date: record.date,
      winners: [...record.winners],
      winnerIds: record.winnerIds ? [...record.winnerIds] : [],
      amount: record.amount,
      month: record.month,
      winnerDetails: (record.winnerDetails ?? []).map((detail) => ({
        memberId: detail.memberId,
        name: detail.name,
        contact: detail.contact,
        amountReceived: detail.amountReceived,
        remainingShares: detail.remainingShares,
        note: detail.note,
        signatureDataUrl: detail.signatureDataUrl,
        signatureSignedAt: detail.signatureSignedAt,
      })),
    })),
  }));
}

function normalizeFundsForSave(funds: Fund[]): Fund[] {
  return funds.map((fund) => {
    const uniqueMembers = new Map<string, Member>();
    fund.members.forEach((member) => {
      uniqueMembers.set(member.id, {
        id: member.id,
        name: member.name,
        contact: member.contact,
        shares: Math.max(1, Number(member.shares) || 1),
      });
    });

    const memberIds = new Set(uniqueMembers.keys());

    const uniqueLedgers = new Map<string, MonthlyLedger>();
    fund.ledgers.forEach((ledger) => {
      const paidByMemberId = new Map<string, boolean>();

      ledger.entries.forEach((entry) => {
        if (!memberIds.has(entry.memberId)) return;

        paidByMemberId.set(entry.memberId, Boolean(entry.paid));
      });

      const filteredEntries: LedgerEntry[] = [...uniqueMembers.values()].map((member) => ({
        memberId: member.id,
        paid: paidByMemberId.get(member.id) ?? false,
      }));

      uniqueLedgers.set(ledger.month, {
        month: ledger.month,
        done: Boolean(ledger.done),
        entries: filteredEntries,
      });
    });

    return {
      id: fund.id,
      name: fund.name,
      sharePrice: fund.sharePrice,
      members: [...uniqueMembers.values()],
      ledgers: [...uniqueLedgers.values()],
      history: fund.history.map((record) => ({
        date: record.date,
        winners: [...record.winners],
        winnerIds: record.winnerIds ? [...record.winnerIds] : [],
        amount: record.amount,
        month: record.month,
        winnerDetails: (record.winnerDetails ?? []).map((detail) => ({
          memberId: detail.memberId,
          name: detail.name,
          contact: detail.contact,
          amountReceived: detail.amountReceived,
          remainingShares: detail.remainingShares,
          note: detail.note,
          signatureDataUrl: detail.signatureDataUrl,
          signatureSignedAt: detail.signatureSignedAt,
        })),
      })),
    };
  });
}

async function runWithRetry(task: () => Promise<void>, label: string): Promise<void> {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= SAVE_RETRY_ATTEMPTS; attempt += 1) {
    try {
      await task();
      return;
    } catch (error) {
      lastError = error;
      if (attempt === SAVE_RETRY_ATTEMPTS) break;

      await new Promise((resolve) => window.setTimeout(resolve, 300 * attempt));
      console.warn(`Retrying Supabase save step: ${label} (attempt ${attempt + 1})`);
    }
  }

  throw lastError;
}

export function queueFundsSaveToSupabase(funds: Fund[], userId?: string): Promise<void> {
  const snapshot = snapshotFunds(funds);

  saveQueue = saveQueue
    .then(() => saveFundsToSupabase(snapshot, userId))
    .catch((error) => {
      console.error("Queued Supabase save failed", error);
    });

  return saveQueue;
}

export async function loadFundsFromSupabase(userId: string): Promise<Fund[] | null> {
  if (!supabase) return null;

  try {
    const { data: fundRows, error: fundError } = await supabase
      .from("funds")
      .select("id,name,share_price")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (fundError) throw fundError;
    if (!fundRows || fundRows.length === 0) return [];

    const fundIds = fundRows.map((row) => row.id);

    const [membersResult, ledgersResult, entriesResult, historyResult] = await Promise.all([
      supabase
        .from("members")
        .select("id,fund_id,name,contact,shares,order_index")
        .in("fund_id", fundIds)
        .order("fund_id", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("monthly_ledgers")
        .select("fund_id,month,done,order_index")
        .in("fund_id", fundIds)
        .order("fund_id", { ascending: true })
        .order("month", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("ledger_entries")
        .select("fund_id,month,member_id,paid,order_index")
        .in("fund_id", fundIds)
        .order("fund_id", { ascending: true })
        .order("month", { ascending: true })
        .order("order_index", { ascending: true }),
      supabase
        .from("winner_records")
        .select("fund_id,month,record_date,amount,winners,winner_ids,winner_details,order_index")
        .in("fund_id", fundIds)
        .order("fund_id", { ascending: true })
        .order("month", { ascending: true })
        .order("order_index", { ascending: true }),
    ]);

    if (membersResult.error) throw membersResult.error;
    if (ledgersResult.error) throw ledgersResult.error;
    if (entriesResult.error) throw entriesResult.error;
    if (historyResult.error) throw historyResult.error;

    const membersByFund = new Map<string, Member[]>();
    (membersResult.data as MemberRow[] | null)?.forEach((row) => {
      const member: Member = {
        id: row.id,
        name: row.name,
        contact: row.contact ?? "",
        shares: Number(row.shares),
      };
      const list = membersByFund.get(row.fund_id) ?? [];
      list.push(member);
      membersByFund.set(row.fund_id, list);
    });

    const entriesByLedger = new Map<string, LedgerEntry[]>();
    (entriesResult.data as LedgerEntryRow[] | null)?.forEach((row) => {
      const key = `${row.fund_id}::${row.month}`;
      const list = entriesByLedger.get(key) ?? [];
      list.push({ memberId: row.member_id, paid: row.paid });
      entriesByLedger.set(key, list);
    });

    const ledgersByFund = new Map<string, MonthlyLedger[]>();
    (ledgersResult.data as MonthlyLedgerRow[] | null)?.forEach((row) => {
      const key = `${row.fund_id}::${row.month}`;
      const members = membersByFund.get(row.fund_id) ?? [];
      const entryRows = entriesByLedger.get(key) ?? [];
      const paidByMemberId = new Map(entryRows.map((entry) => [entry.memberId, entry.paid]));

      const ledger: MonthlyLedger = {
        month: row.month,
        entries: members.map((member) => ({
          memberId: member.id,
          paid: paidByMemberId.get(member.id) ?? false,
        })),
        done: row.done,
      };
      const list = ledgersByFund.get(row.fund_id) ?? [];
      list.push(ledger);
      ledgersByFund.set(row.fund_id, list);
    });

    const historyByFund = new Map<string, WinnerRecord[]>();
    (historyResult.data as WinnerRecordRow[] | null)?.forEach((row) => {
      const record: WinnerRecord = {
        date: row.record_date,
        winners: row.winners ?? [],
        winnerIds: row.winner_ids ?? [],
        amount: Number(row.amount),
        month: row.month,
        winnerDetails: parseWinnerDetails(row.winner_details),
      };

      const list = historyByFund.get(row.fund_id) ?? [];
      list.push(record);
      historyByFund.set(row.fund_id, list);
    });

    return (fundRows as FundRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      sharePrice: Number(row.share_price),
      members: membersByFund.get(row.id) ?? [],
      ledgers: ledgersByFund.get(row.id) ?? [],
      history: historyByFund.get(row.id) ?? [],
    }));
  } catch (error) {
    console.error("Failed to load funds from Supabase", error);
    return null;
  }
}

export async function saveFundsToSupabase(funds: Fund[], userId?: string): Promise<void> {
  if (!supabase) return;

  let authenticatedUserId = userId ?? null;

  if (!authenticatedUserId) {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    authenticatedUserId = userData?.user?.id ?? null;
  }

  if (!authenticatedUserId) {
    throw new Error("Supabase sync requires an authenticated user session.");
  }

  const normalizedFunds = normalizeFundsForSave(snapshotFunds(funds));

  const { data: remoteFunds, error: remoteFundsError } = await supabase
    .from("funds")
    .select("id")
    .eq("user_id", authenticatedUserId);

  if (remoteFundsError) throw remoteFundsError;

  const localIds = new Set(normalizedFunds.map((fund) => fund.id));
  const staleIds = (remoteFunds ?? [])
    .map((row) => row.id as string)
    .filter((id) => !localIds.has(id));

  if (staleIds.length > 0) {
    const { error: deleteFundsError } = await supabase
      .from("funds")
      .delete()
      .in("id", staleIds);
    if (deleteFundsError) throw deleteFundsError;
  }

  const fundRows = normalizedFunds.map((fund) => ({
    id: fund.id,
    name: fund.name,
    share_price: fund.sharePrice,
    user_id: authenticatedUserId,
  }));

  if (fundRows.length > 0) {
    const { error: fundUpsertError } = await supabase
      .from("funds")
      .upsert(fundRows, { onConflict: "id" });
    if (fundUpsertError) throw fundUpsertError;
  }

  for (const fund of normalizedFunds) {
    await runWithRetry(async () => {
      const memberRows = fund.members.map((member, index) => ({
        id: member.id,
        fund_id: fund.id,
        name: member.name,
        contact: member.contact,
        shares: member.shares,
        order_index: index,
      }));

      const ledgerRows = fund.ledgers.map((ledger, index) => ({
        fund_id: fund.id,
        month: ledger.month,
        done: Boolean(ledger.done),
        order_index: index,
      }));

      const ledgerEntryRows = fund.ledgers.flatMap((ledger) =>
        ledger.entries.map((entry, index) => ({
          fund_id: fund.id,
          month: ledger.month,
          member_id: entry.memberId,
          paid: entry.paid,
          order_index: index,
        })),
      );

      const historyRows = fund.history.map((record, index) => ({
        fund_id: fund.id,
        month: record.month,
        record_date: record.date,
        amount: record.amount,
        winners: record.winners,
        winner_ids: record.winnerIds ?? [],
        winner_details: record.winnerDetails ?? [],
        order_index: index,
      }));

      const { error: winnerDeleteError } = await supabase
        .from("winner_records")
        .delete()
        .eq("fund_id", fund.id);
      if (winnerDeleteError) throw winnerDeleteError;

      const { error: ledgerDeleteError } = await supabase
        .from("monthly_ledgers")
        .delete()
        .eq("fund_id", fund.id);
      if (ledgerDeleteError) throw ledgerDeleteError;

      const { error: memberDeleteError } = await supabase
        .from("members")
        .delete()
        .eq("fund_id", fund.id);
      if (memberDeleteError) throw memberDeleteError;

      if (memberRows.length > 0) {
        const { error: memberInsertError } = await supabase
          .from("members")
          .insert(memberRows);
        if (memberInsertError) throw memberInsertError;
      }

      if (ledgerRows.length > 0) {
        const { error: ledgerInsertError } = await supabase
          .from("monthly_ledgers")
          .insert(ledgerRows);
        if (ledgerInsertError) throw ledgerInsertError;
      }

      if (ledgerEntryRows.length > 0) {
        const { error: entryInsertError } = await supabase
          .from("ledger_entries")
          .insert(ledgerEntryRows);
        if (entryInsertError) throw entryInsertError;
      }

      if (historyRows.length > 0) {
        const { error: historyInsertError } = await supabase
          .from("winner_records")
          .insert(historyRows);
        if (historyInsertError) throw historyInsertError;
      }
    }, `replace fund snapshot (${fund.id})`);
  }
}
