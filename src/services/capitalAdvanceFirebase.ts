import { collection, doc, getDocFromServer, onSnapshot, query, where, orderBy } from "firebase/firestore";
import { db } from "../lib/firebase";
import { hasYen } from "../utils/ledgerWallet";
import { recordCapitalReturn, type CapitalReturnInput } from "./ledgerFirebase";

export type CapitalAdvance = {
  id: string;
  ledgerEntryIdKeluar: string;
  tanggalKeluar: string;
  /** Nilai rupiah modal saat keluar. */
  jumlah: number;
  /** Jumlah yen bila keluar dari dompet yen; null = modal rupiah. */
  jumlahYen?: number | null;
  /** Nilai rupiah yang sudah kembali, juga untuk modal yen (lihat capitalProgress). */
  returnedAmount?: number;
  keterangan: string | null;
  status: "belum_kembali" | "sudah_kembali" | "dibatalkan";
  tanggalKembali?: string | null;
  ledgerEntryIdMasuk?: string | null;
  createdAt: number;
  updatedAt?: number;
};
function advanceQuery(status?: CapitalAdvance["status"]) {
  return query(collection(db, "capitalAdvances"), ...(status ? [where("status", "==", status)] : []), orderBy("tanggalKeluar", "desc"));
}
/** Dompet yen dirilis 28 Desember 2026; catatan yang tidak tersentuh sejak itu pasti modal rupiah. */
const YEN_WALLET_SINCE = Date.UTC(2026, 11, 27);
/** Rilis pertama dompet yen belum menyimpan `jumlahYen` di catatan modal; lengkapi dari pengeluaran asalnya. */
export async function readCapitalYen(row: CapitalAdvance): Promise<CapitalAdvance> {
  if (row.jumlahYen !== undefined || Math.max(row.createdAt || 0, row.updatedAt || 0) < YEN_WALLET_SINCE) return row;
  const expense = (await getDocFromServer(doc(db, "ledger", row.ledgerEntryIdKeluar))).data();
  return { ...row, jumlahYen: expense && hasYen(expense) ? Number(expense.jumlahYen) : null };
}
export function subscribeCapitalAdvances(status: CapitalAdvance["status"] | undefined, onRows: (rows: CapitalAdvance[]) => void, onError?: (error: Error) => void) {
  let latest = 0;
  const unsubscribe = onSnapshot(advanceQuery(status), snap => {
    const version = ++latest;
    Promise.all(snap.docs.map(d => readCapitalYen({ ...d.data(), id: d.id } as CapitalAdvance)))
      .then(rows => { if (version === latest) onRows(rows); })
      .catch((error: Error) => { if (version === latest) onError?.(error); });
  }, onError);
  return () => { latest = -1; unsubscribe(); };
}
/** The ledger service keeps the expense, partial return, audit and balance atomic. */
export async function returnCapitalAdvance(advanceId: string, input?: CapitalReturnInput) {
  return recordCapitalReturn(advanceId, input);
}
