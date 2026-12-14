// src/utils/errors.ts
// Membaca pesan/kode dari error yang tertangkap (`catch (err)` bertipe unknown)
// tanpa `any`. Firebase melempar FirebaseError (turunan Error) dengan field `code`.

/** Pesan error yang bisa ditampilkan, atau undefined jika tidak ada. */
export function errorMessage(err: unknown): string | undefined {
  if (err instanceof Error) return err.message || undefined;
  if (typeof err === "string") return err || undefined;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message || undefined;
  }
  return undefined;
}

/** Kode error (mis. "permission-denied" atau kode buatan service), atau undefined. */
export function errorCode(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") return err.code;
  return undefined;
}
