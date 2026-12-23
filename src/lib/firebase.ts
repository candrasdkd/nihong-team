// src/lib/firebase.ts
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  initializeFirestore,
  persistentLocalCache,
  connectFirestoreEmulator,
  type Firestore,
} from "firebase/firestore";

// ---- helpers ENV ----
// Tulis import.meta.env.NAMA secara langsung. Akses dinamis (import.meta.env[key]) membuat
// Vite menanam semua variabel VITE_* ke bundle publik, termasuk yang tidak dipakai.
function must(key: string, v: string | undefined): string {
  if (!v) throw new Error(`[ENV] Missing ${key}`);
  return String(v);
}

const firebaseConfig = {
  apiKey: must("VITE_FIREBASE_API_KEY", import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: must("VITE_FIREBASE_AUTH_DOMAIN", import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: must("VITE_FIREBASE_PROJECT_ID", import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: must("VITE_FIREBASE_STORAGE_BUCKET", import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: must("VITE_FIREBASE_MESSAGING_SENDER_ID", import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: must("VITE_FIREBASE_APP_ID", import.meta.env.VITE_FIREBASE_APP_ID),
};

// Optional: lihat project yang terpakai (jangan log apiKey di prod)
// console.table({
//     projectId: firebaseConfig.projectId,
//     authDomain: firebaseConfig.authDomain,
// });

// Reuse app jika sudah ada (hindari duplikasi init di HMR)
const app: FirebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);
// Log detail untuk debug network/rules
// setLogLevel('debug');

// ✅ Firestore dengan fallback transport & cache yang stabil di browser
export const db: Firestore = initializeFirestore(app, {
  experimentalForceLongPolling: true, // Dipaksa agar stabil di Safari
  localCache: (typeof window !== "undefined" && window.isSecureContext)
    ? persistentLocalCache()
    : undefined,
});

// (Opsional) Emulator lokal: set VITE_FB_EMULATOR=true di .env.local (port sama dengan firebase.json)
if (import.meta.env.VITE_FB_EMULATOR) {
  connectFirestoreEmulator(db, "127.0.0.1", 8085);
}

export { app };
