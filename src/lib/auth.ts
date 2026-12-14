// src/lib/auth.ts
// Firebase Auth dipisah dari lib/firebase.ts agar halaman publik (tanpa login)
// tidak ikut memuat SDK Auth. Firestore otomatis memakai token Auth begitu modul
// ini dimuat oleh bagian admin.
import { getAuth } from "firebase/auth";
import { app } from "./firebase";
import { registerAuthInstance } from "./currentUser";

export const auth = getAuth(app);
registerAuthInstance(auth);
