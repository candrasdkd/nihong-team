// Token link publik: 48 karakter heksadesimal acak (lihat AGENTS.md §1).

export function createShareToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const isShareToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{48}$/.test(value);
