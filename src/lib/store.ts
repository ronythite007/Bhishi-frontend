export interface Member {
  id: string;
  name: string;
  contact: string;
  shares: number;
}

export interface LedgerEntry {
  memberId: string;
  paid: boolean;
}

export interface MonthlyLedger {
  month: string; // "2026-03"
  entries: LedgerEntry[];
  done?: boolean;
}

export interface WinnerDetail {
  memberId: string;
  name: string;
  contact: string;
  amountReceived: number;
  remainingShares: number;
  note?: string;
  signatureDataUrl?: string;
  signatureSignedAt?: string;
}

export interface WinnerRecord {
  date: string;
  winners: string[];
  winnerIds?: string[];
  amount: number;
  month: string;
  winnerDetails?: WinnerDetail[];
}

export interface Fund {
  id: string;
  name: string;
  sharePrice: number;
  members: Member[];
  ledgers: MonthlyLedger[];
  history: WinnerRecord[];
}

const STORAGE_KEY_PREFIX = "chitfund_pro_data";

function getStorageKey(userId?: string): string {
  if (!userId) return STORAGE_KEY_PREFIX;
  return `${STORAGE_KEY_PREFIX}:${userId}`;
}

export function loadFunds(
  userId?: string,
  options?: { allowLegacyFallback?: boolean },
): Fund[] {
  try {
    const scopedKey = getStorageKey(userId);
    const scopedRaw = localStorage.getItem(scopedKey);

    if (scopedRaw) {
      return JSON.parse(scopedRaw);
    }

    if (userId && options?.allowLegacyFallback) {
      const legacyRaw = localStorage.getItem(STORAGE_KEY_PREFIX);
      if (!legacyRaw) return [];

      const parsed = JSON.parse(legacyRaw) as Fund[];

      // One-time migration from legacy shared key to user-scoped key.
      localStorage.setItem(scopedKey, legacyRaw);
      localStorage.removeItem(STORAGE_KEY_PREFIX);

      return parsed;
    }

    return [];
  } catch {
    return [];
  }
}

export function saveFunds(funds: Fund[], userId?: string) {
  localStorage.setItem(getStorageKey(userId), JSON.stringify(funds));
}

export function generateId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  }

  return Array.from({ length: 10 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

export function getCurrentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonth(month: string): string {
  const [y, m] = month.split("-");
  const date = new Date(Number(y), Number(m) - 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function fisherYatesShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
