// src/lib/currentUser.ts
// Akses user yang sedang login tanpa mengimpor SDK Firebase Auth.
// Dipakai service yang juga dimuat halaman publik (mis. laporan Kas publik),
// agar halaman publik tidak ikut mengunduh Auth. lib/auth.ts mendaftarkan instance-nya.
import type { Auth, User } from "firebase/auth";

let authInstance: Auth | null = null;

export function registerAuthInstance(auth: Auth) {
  authInstance = auth;
}

/** User yang sedang login, atau null jika belum login / Auth belum dimuat (halaman publik). */
export function getCurrentUser(): User | null {
  return authInstance?.currentUser ?? null;
}
