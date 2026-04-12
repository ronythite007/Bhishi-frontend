function normalizeApiBaseUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const noTrailingSlash = trimmed.replace(/\/$/, "");

  if (/^https?:\/\//i.test(noTrailingSlash)) {
    return noTrailingSlash;
  }

  if (noTrailingSlash.startsWith("/")) {
    return noTrailingSlash;
  }

  // Treat bare hosts like "example.com" as https URLs to avoid relative URL resolution.
  return `https://${noTrailingSlash}`;
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL ?? "");

export function toApiUrl(path: string): string {
  if (!API_BASE_URL) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(toApiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "include",
  });

  const payload = (await response.json().catch(() => null)) as { data?: T; message?: string } | null;

  if (!response.ok) {
    throw new Error(payload?.message || "Request failed");
  }

  return (payload?.data ?? null) as T;
}
