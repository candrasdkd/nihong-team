// Transactions, their capital records, audit events and the cash summary commit together.
import {
  collection, query, where, orderBy, limit as qLimit, onSnapshot,
  getDocsFromServer, getDocFromServer, doc, runTransaction, increment,
  startAfter, type QueryConstraint, type QueryDocumentSnapshot, type Transaction, type DocumentData,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { getCurrentUser } from "../lib/currentUser";
import { todayStr } from "../utils/date";
import { getReturnedAmount, summarizeLedger, validateAmount, validateLedgerDate } from "../utils/ledger";
import {
  addYen, buildCapitalReturn, buildYenExchange, buildYenOpening, capitalProgress, checkYenBalance, CLEARED_YEN_FIELDS, EMPTY_YEN,
  entryWallet, formatYenAmount, hasYen, hasYenSummary, returnedCapital, subtractYen, sumYen, valueYenEntry, yenChange,
  type ExchangeDirection, type LedgerYenFields, type Wallet, type YenBalance,
} from "../utils/ledgerWallet";

export type LedgerEntry = LedgerYenFields & {
  id: string;
  tanggal: string; // YYYY-MM-DD, local calendar date (never a UTC timestamp).
  tipe: "Masuk" | "Keluar";
  kategori: string | null;
  keterangan: string | null;
  metode: string | null;
  rekening?: string | null;
  /** Pengaruh ke total kas dalam rupiah bulat; 0 hanya untuk tukar yen/saldo awal tanpa selisih. */
  jumlah: number;
  catatan: string | null;
  createdAt?: number;
  updatedAt?: number;
  revision?: number;
  capitalAdvanceId?: string | null;
  capitalRole?: "expense" | "return" | null;
  /** Hanya pada pengembalian modal: nilai rupiah modal yang lunas. Bisa berbeda dari `jumlah` bila kursnya berubah. */
  modalKembali?: number | null;
  voidedAt?: number | null;
  voidedBy?: string | null;
};
export type LedgerUpsert = Pick<LedgerEntry, "tanggal" | "tipe" | "kategori" | "keterangan" | "metode" | "jumlah" | "catatan" | "createdAt"> & {
  /** Dompet transaksi; absen = rupiah (atau dompet semula saat mengedit). */
  dompet?: Wallet;
  /** Wajib untuk dompet yen. `jumlah` rupiahnya dihitung layanan, bukan oleh pemanggil. */
  jumlahYen?: number | null;
  /** Rupiah per 1 yen; hanya untuk yen masuk. */
  kurs?: number | null;
};
/** Field yen absen pada ringkasan lama atau yang baru disinkronkan aplikasi versi lama (lihat ensureYenSummary). */
export type LedgerSummary = { totalSaldo: number; totalMasuk: number; totalKeluar: number; lastUpdated: number; revision?: number } & Partial<YenBalance>;
export type FetchParams = {
  from?: string; to?: string; type?: "Masuk" | "Keluar"; category?: string;
  order?: { field: keyof LedgerEntry; direction: "asc" | "desc" }; limit?: number;
};
export type LedgerPageParams = Pick<FetchParams, "from" | "to" | "type" | "category">;
export type LedgerPageResult = {
  rows: LedgerEntry[];
  cursor?: QueryDocumentSnapshot<DocumentData>;
  hasMore: boolean;
};
export type LedgerAudit = {
  id: string; entryId: string; action: "create" | "update" | "void" | "restore";
  before: LedgerEntry | null; after: LedgerEntry; at: number; actor: string;
};

function buildConstraints(p: FetchParams): QueryConstraint[] {
  const constraints: QueryConstraint[] = [];
  if (p.from) constraints.push(where("tanggal", ">=", p.from));
  if (p.to) constraints.push(where("tanggal", "<=", p.to));
  if (p.type) constraints.push(where("tipe", "==", p.type));
  if (p.category) constraints.push(where("kategori", "==", p.category));
  constraints.push(orderBy(p.order?.field || "tanggal", p.order?.direction || "desc"));
  if (p.limit) constraints.push(qLimit(p.limit));
  return constraints;
}
function mapDoc(d: { id: string; data(): DocumentData }): LedgerEntry {
  const raw = d.data();
  return { ...raw, id: d.id, jumlah: Number(raw.jumlah || 0), kategori: raw.kategori ?? null,
    keterangan: raw.keterangan ?? null, metode: raw.metode ?? null, catatan: raw.catatan ?? null,
  } as LedgerEntry;
}
export async function fetchLedger(p: FetchParams = {}): Promise<LedgerEntry[]> {
  const snap = await getDocsFromServer(query(collection(db, "ledger"), ...buildConstraints(p)));
  return snap.docs.map(mapDoc);
}
/** Transaksi yang dibatalkan saja. Filter rentang hanya cocok dengan voidedAt berupa
 * angka, jadi dokumen aktif (null) dan dokumen lama tanpa field tidak ikut dibaca. */
export async function fetchVoidedLedger(): Promise<LedgerEntry[]> {
  const snap = await getDocsFromServer(query(collection(db, "ledger"), where("voidedAt", ">", 0)));
  return snap.docs.map(mapDoc);
}
/** Fetch one server-side page for the ledger table; search text is applied after fetching. */
export async function getLedgerPage(
  p: LedgerPageParams = {},
  cursor?: QueryDocumentSnapshot<DocumentData>,
  pageSize = 15,
): Promise<LedgerPageResult> {
  const constraints: QueryConstraint[] = [];
  if (p.from) constraints.push(where("tanggal", ">=", p.from));
  if (p.to) constraints.push(where("tanggal", "<=", p.to));
  if (p.type) constraints.push(where("tipe", "==", p.type));
  if (p.category) constraints.push(where("kategori", "==", p.category));
  constraints.push(orderBy("tanggal", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(qLimit(pageSize + 1));

  const snap = await getDocsFromServer(query(collection(db, "ledger"), ...constraints));
  const pageDocs = snap.docs.slice(0, pageSize);
  return {
    rows: pageDocs.map(mapDoc),
    cursor: pageDocs[pageDocs.length - 1],
    hasMore: snap.docs.length > pageSize,
  };
}

const summaryRef = () => doc(db, "metadata", "ledger_summary");
const summarySignature = (value: DocumentData | undefined) => JSON.stringify(value ? [value.revision || 0, value.totalMasuk, value.totalKeluar, value.totalSaldo, value.lastUpdated] : null);

/** Server reads plus a compare-and-set guard prevent a concurrent write from being lost.
 * Retry the entire scan, not only the final transaction, when the ledger changes. */
export async function recalculateLedgerSummary(): Promise<LedgerSummary> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await getDocFromServer(summaryRef());
    const baseline = summarySignature(before.data());
    const summary = summarizeLedger(await fetchLedger());
    try {
      await runTransaction(db, async transaction => {
        const current = await transaction.get(summaryRef());
        if (summarySignature(current.data()) !== baseline) throw new Error("LEDGER_CHANGED");
        transaction.set(summaryRef(), { ...summary, revision: (current.data()?.revision || 0) + 1 });
      });
      return summary;
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "LEDGER_CHANGED") throw error;
    }
  }
  throw new Error("Kas sedang diperbarui perangkat lain. Coba sinkronisasi lagi.");
}
/** Read the cached aggregate without scanning the ledger when it has not been initialized. */
export async function readLedgerSummary(): Promise<LedgerSummary | null> {
  const snap = await getDocFromServer(summaryRef());
  return snap.exists() ? snap.data() as LedgerSummary : null;
}
/** Transaksi yen saja (termasuk tukar dan saldo awal); dokumen rupiah tidak ikut dibaca. */
async function fetchYenLedger(): Promise<LedgerEntry[]> {
  const snap = await getDocsFromServer(query(collection(db, "ledger"), where("jumlahYen", ">", 0)));
  return snap.docs.map(mapDoc);
}
/** Lengkapi saldo yen di ringkasan jika belum ada, dari transaksi yen saja. Total kas tidak diubah. */
export async function ensureYenSummary(): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const before = await getDocFromServer(summaryRef());
    if (!before.exists()) { await recalculateLedgerSummary(); return; }
    if (hasYenSummary(before.data() as LedgerSummary)) return;
    const baseline = summarySignature(before.data());
    const yen = sumYen(await fetchYenLedger());
    const saved = await runTransaction(db, async transaction => {
      const current = await transaction.get(summaryRef());
      if (summarySignature(current.data()) !== baseline) return false;
      transaction.set(summaryRef(), { ...yen, revision: increment(1) }, { merge: true });
      return true;
    });
    if (saved) return;
  }
  throw new Error("Kas sedang diperbarui perangkat lain. Coba lagi.");
}
async function readYenSummary(transaction: Transaction) {
  const summary = (await transaction.get(summaryRef())).data() as LedgerSummary | undefined;
  if (!hasYenSummary(summary)) throw new Error("Saldo dompet yen belum siap. Coba lagi.");
  return summary;
}
export function subscribeLedgerSummary(onSummary: (summary: LedgerSummary) => void, onError?: (error: Error) => void) {
  return onSnapshot(summaryRef(), snap => {
    if (snap.exists()) onSummary(snap.data() as LedgerSummary);
  }, onError);
}
function actor() {
  const user = getCurrentUser();
  if (!user) throw new Error("Silakan masuk kembali untuk mengubah kas.");
  return user.email || user.uid;
}
function cleanPayload(payload: LedgerUpsert, wallet: Wallet = "IDR") {
  // Nominal rupiah transaksi yen dihitung dari jumlah yen dan kursnya (valueYenEntry).
  if (wallet === "IDR") validateAmount(payload.jumlah);
  validateLedgerDate(payload.tanggal);
  if (payload.tipe !== "Masuk" && payload.tipe !== "Keluar") throw new Error("Jenis transaksi tidak valid.");
  const clean = (value: string | null | undefined) => value?.trim() || null;
  // Explicit whitelist: callers cannot assign revisions, capital links or cancellation status.
  return {
    tanggal: payload.tanggal, tipe: payload.tipe, jumlah: payload.jumlah,
    kategori: clean(payload.kategori), keterangan: clean(payload.keterangan),
    metode: clean(payload.metode), catatan: clean(payload.catatan),
  };
}
function audit(transaction: Transaction, action: LedgerAudit["action"], id: string, before: DocumentData | null, after: DocumentData, by: string) {
  transaction.set(doc(collection(db, "ledger_audit")), {
    action, entryId: id, before: before ? { ...before, id } : null, after: { ...after, id }, actor: by, at: Date.now(),
  });
}
function summaryDelta(transaction: Transaction, masuk: number, keluar: number, yen?: YenBalance) {
  transaction.set(summaryRef(), {
    totalMasuk: increment(masuk), totalKeluar: increment(keluar), totalSaldo: increment(masuk - keluar),
    // Transaksi rupiah tidak menyentuh field yen, supaya ringkasan yang belum lengkap tidak terisi angka keliru.
    ...(yen ? Object.fromEntries(Object.entries(yen).map(([key, value]) => [key, increment(value)])) : {}),
    revision: increment(1), lastUpdated: Date.now(),
  }, { merge: true });
}
export const YEN_EXCHANGE_CATEGORY = "Tukar Yen";
export const YEN_OPENING_CATEGORY = "Saldo Awal Yen";
function amounts(row: DocumentData | null) {
  if (!row || row.voidedAt) return { masuk: 0, keluar: 0 };
  return { masuk: row.tipe === "Masuk" ? Number(row.jumlah) : 0, keluar: row.tipe === "Keluar" ? Number(row.jumlah) : 0 };
}

// Legacy advances stored only a reverse link; discover it without modifying existing data.
async function legacyLink(id: string) {
  const [outgoing, incoming] = await Promise.all([
    getDocsFromServer(query(collection(db, "capitalAdvances"), where("ledgerEntryIdKeluar", "==", id))),
    getDocsFromServer(query(collection(db, "capitalAdvances"), where("ledgerEntryIdMasuk", "==", id))),
  ]);
  if (outgoing.docs.length > 1 || incoming.docs.length > 1) throw new Error("Terdapat catatan modal ganda. Periksa modal sebelum mengubah transaksi.");
  if (outgoing.docs[0]) return { id: outgoing.docs[0].id, role: "expense" as const };
  if (incoming.docs[0]) return { id: incoming.docs[0].id, role: "return" as const };
  return null;
}
/** Field dokumen capitalAdvances yang dibaca saat menghitung pengembalian modal. */
type CapitalAdvanceData = DocumentData & { returnedAmount?: number; status: string; jumlah: number };

async function readCapital(transaction: Transaction, row: DocumentData, legacy: Awaited<ReturnType<typeof legacyLink>>) {
  const link = row.capitalAdvanceId ? { id: row.capitalAdvanceId as string, role: row.capitalRole as "expense" | "return" } : legacy;
  if (!link) return null;
  const ref = doc(db, "capitalAdvances", link.id);
  const snap = await transaction.get(ref);
  if (!snap.exists()) throw new Error("Catatan modal terkait tidak ditemukan. Periksa riwayat kas.");
  return { ...link, ref, data: snap.data() as CapitalAdvanceData };
}

/** Entry, initial capital and global totals are created atomically. */
export async function createLedgerEntry(payload: LedgerUpsert, opts?: { trackAsCapital?: boolean }) {
  return (await createLedgerEntries([payload], opts))[0];
}
/** Several entries in one commit (e.g. monthly profit in rupiah and in yen): all of them are saved, or none. */
export async function createLedgerEntries(payloads: LedgerUpsert[], opts?: { trackAsCapital?: boolean }) {
  const by = actor();
  if (!payloads.length) throw new Error("Tidak ada transaksi yang disimpan.");
  const items = payloads.map(payload => {
    const wallet = payload.dompet ?? "IDR";
    const clean = cleanPayload(payload, wallet);
    if (opts?.trackAsCapital && clean.tipe !== "Keluar") throw new Error("Modal belanja harus berupa pengeluaran.");
    return { payload, wallet, clean, ref: doc(collection(db, "ledger")) };
  });
  await ensureYenSummary();
  await runTransaction(db, async transaction => {
    const summary = items.some(item => item.wallet === "JPY") ? await readYenSummary(transaction) : null;
    let masuk = 0, keluar = 0, yen = EMPTY_YEN;
    for (const { payload, wallet, clean, ref } of items) {
      const yenAmount = summary && wallet === "JPY" ? valueYenEntry({ tipe: clean.tipe, jumlahYen: Number(payload.jumlahYen), kurs: payload.kurs }, addYen(summary, yen)) : null;
      const capitalId = opts?.trackAsCapital ? ref.id : null;
      const row = { ...clean, ...yenAmount, createdAt: Date.now(), revision: 1, capitalAdvanceId: capitalId, capitalRole: capitalId ? "expense" : null, voidedAt: null };
      transaction.set(ref, row);
      if (capitalId) transaction.set(doc(db, "capitalAdvances", capitalId), {
        ledgerEntryIdKeluar: ref.id, tanggalKeluar: clean.tanggal, jumlah: row.jumlah, jumlahYen: yenAmount?.jumlahYen ?? null,
        keterangan: clean.keterangan, status: "belum_kembali", returnedAmount: 0,
        tanggalKembali: null, ledgerEntryIdMasuk: null, createdAt: Date.now(),
      });
      const delta = amounts(row);
      masuk += delta.masuk; keluar += delta.keluar;
      if (yenAmount) yen = addYen(yen, yenChange(yenAmount));
      audit(transaction, "create", ref.id, null, row, by);
    }
    summaryDelta(transaction, masuk, keluar, summary ? yen : undefined);
  });
  return items.map(item => item.ref.id);
}

function yenEntryRow(details: { tanggal: string; kategori: string; keterangan: string; metode?: string | null; catatan?: string | null }, amount: ReturnType<typeof buildYenExchange>) {
  const clean = cleanPayload({ ...details, tipe: amount.tipe, jumlah: amount.jumlah, metode: details.metode ?? null, catatan: details.catatan ?? null }, "JPY");
  return { ...clean, ...amount, createdAt: Date.now(), revision: 1, capitalAdvanceId: null, capitalRole: null, voidedAt: null };
}
export type YenExchangeInput = { arah: ExchangeDirection; jumlahYen: number; jumlahRupiah: number; tanggal: string; metode?: string | null; catatan?: string | null };
/** Pindahkan uang antar dompet dalam satu dokumen, jadi tidak mungkin tercatat sebelah. */
export async function createYenExchange(input: YenExchangeInput) {
  const by = actor();
  await ensureYenSummary();
  const ref = doc(collection(db, "ledger"));
  await runTransaction(db, async transaction => {
    const amount = buildYenExchange(input, await readYenSummary(transaction));
    const row = yenEntryRow({
      tanggal: input.tanggal, kategori: YEN_EXCHANGE_CATEGORY, metode: input.metode, catatan: input.catatan,
      keterangan: input.arah === "beli" ? "Tukar rupiah ke yen" : "Tukar yen ke rupiah",
    }, amount);
    transaction.set(ref, row);
    const delta = amounts(row);
    summaryDelta(transaction, delta.masuk, delta.keluar, yenChange(row));
    audit(transaction, "create", ref.id, null, row, by);
  });
  return ref.id;
}
export type YenOpeningInput = { saldoRupiah: number; jumlahYen: number; kurs: number; tanggal: string; /** Total kas yang dilihat admin saat menyetujui selisihnya. */ expectedTotalSaldo: number };
/** Pengisian pertama dompet yen. Transaksi lama tidak diubah; selisih dengan uang asli dicatat di sini. */
export async function setYenOpening(input: YenOpeningInput) {
  const by = actor();
  await ensureYenSummary();
  const ref = doc(collection(db, "ledger"));
  await runTransaction(db, async transaction => {
    const summary = await readYenSummary(transaction);
    if (summary.yenTransaksi > 0) throw new Error("Dompet yen sudah terisi. Pakai Tukar Yen atau catat transaksi yen.");
    if (summary.totalSaldo !== input.expectedTotalSaldo) throw new Error("Saldo kas baru saja berubah. Periksa lagi selisihnya, lalu simpan ulang.");
    const row = yenEntryRow({ tanggal: input.tanggal, kategori: YEN_OPENING_CATEGORY, keterangan: "Saldo awal dompet yen" }, buildYenOpening(input, summary.totalSaldo));
    transaction.set(ref, row);
    const delta = amounts(row);
    summaryDelta(transaction, delta.masuk, delta.keluar, yenChange(row));
    audit(transaction, "create", ref.id, null, row, by);
  });
  return ref.id;
}

/** Read the latest entry and capital record before calculating any delta. */
export async function updateLedgerEntry(id: string, payload: Partial<LedgerUpsert>, opts?: { trackAsCapital?: boolean; expectedRevision?: number }) {
  const by = actor();
  await ensureYenSummary();
  const legacy = await legacyLink(id);
  await runTransaction(db, async transaction => {
    const ref = doc(db, "ledger", id);
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("Transaksi tidak ditemukan.");
    const before = snap.data();
    if (before.voidedAt) throw new Error("Transaksi sudah dibatalkan.");
    if (opts?.expectedRevision !== undefined && (before.revision || 0) !== opts.expectedRevision) throw new Error("Transaksi berubah di perangkat lain. Tutup lalu buka ulang formulir.");
    if (before.jenis) throw new Error("Tukar yen dan saldo awal tidak bisa diedit. Batalkan, lalu catat ulang.");
    const wallet = payload.dompet ?? entryWallet(before);
    const details = cleanPayload({ ...before, ...payload } as LedgerUpsert, wallet);
    const capital = await readCapital(transaction, before, legacy);
    const summary = wallet === "JPY" || hasYen(before) ? await readYenSummary(transaction) : null;
    let yenFields: LedgerYenFields = {};
    let jumlah = details.jumlah;
    if (summary && wallet === "JPY") {
      const jumlahYen = Number(payload.jumlahYen ?? before.jumlahYen), kurs = payload.kurs ?? before.kurs;
      const sameAmount = entryWallet(before) === "JPY" && details.tipe === before.tipe && jumlahYen === before.jumlahYen
        && (details.tipe === "Keluar" || kurs === before.kurs);
      if (sameAmount) jumlah = before.jumlah; // Mengubah keterangan saja tidak menggeser nilai yang sudah dikunci.
      else ({ jumlah, ...yenFields } = valueYenEntry({ tipe: details.tipe, jumlahYen, kurs }, subtractYen(summary, yenChange(before))));
    } else if (summary) yenFields = CLEARED_YEN_FIELDS;
    const clean = { ...details, ...yenFields, tipe: details.tipe, jumlah };
    if (capital?.role === "return") throw new Error("Batalkan pengembalian modal melalui riwayat, lalu catat ulang untuk mengoreksinya.");
    if ((capital || opts?.trackAsCapital) && clean.tipe !== "Keluar") throw new Error("Transaksi modal harus tetap berupa pengeluaran.");
    if (capital && clean.jumlah < getReturnedAmount(capital.data)) throw new Error("Nominal modal tidak boleh kurang dari jumlah yang sudah kembali.");
    const capitalId = capital?.id || (opts?.trackAsCapital ? id : null);
    const after: DocumentData = { ...before, ...clean, updatedAt: Date.now(), revision: (before.revision || 0) + 1, capitalAdvanceId: capitalId, capitalRole: capitalId ? "expense" : null };
    const capitalYen = hasYen(after) ? after.jumlahYen : null;
    if (capital) {
      const returnedAmount = getReturnedAmount(capital.data);
      // Bagian yang sudah kembali dihitung dari perbandingan yen dan rupiahnya, jadi keduanya tidak boleh bergeser.
      if (returnedAmount > 0 && (hasYen(before) || hasYen(after)) && (after.jumlah !== before.jumlah || Number(capitalYen) !== Number(before.jumlahYen || 0)))
        throw new Error("Modal yen ini sudah ada pengembaliannya. Batalkan dulu pengembaliannya sebelum mengubah jumlah atau dompetnya.");
      transaction.update(capital.ref, {
        jumlah: clean.jumlah, jumlahYen: capitalYen, tanggalKeluar: clean.tanggal, keterangan: clean.keterangan,
        returnedAmount, status: returnedAmount === clean.jumlah ? "sudah_kembali" : "belum_kembali", updatedAt: Date.now(),
      });
    } else if (capitalId) {
      transaction.set(doc(db, "capitalAdvances", capitalId), {
        ledgerEntryIdKeluar: id, tanggalKeluar: clean.tanggal, jumlah: clean.jumlah, jumlahYen: capitalYen, keterangan: clean.keterangan,
        returnedAmount: 0, status: "belum_kembali", tanggalKembali: null, ledgerEntryIdMasuk: null, createdAt: Date.now(),
      });
    }
    const yen = summary ? subtractYen(yenChange(after), yenChange(before)) : undefined;
    if (summary && yen) checkYenBalance(addYen(summary, yen), "Yen dari transaksi ini sudah dipakai. Batalkan dulu transaksi yen yang lebih baru.");
    transaction.update(ref, after);
    const old = amounts(before), next = amounts(after);
    summaryDelta(transaction, next.masuk - old.masuk, next.keluar - old.keluar, yen);
    audit(transaction, "update", id, before, after, by);
  });
}

/** Cancellation retains the transaction and records an audit event; it is never a hard delete.
 * A selected batch is all-or-nothing, including all capital and balance changes. */
export async function voidLedgerEntries(ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  if (unique.length > 100) throw new Error("Batalkan maksimal 100 transaksi sekaligus.");
  const by = actor();
  await ensureYenSummary();
  const links = await Promise.all(unique.map(legacyLink));
  await runTransaction(db, async transaction => {
    const entries = [];
    for (let i = 0; i < unique.length; i++) {
      const ref = doc(db, "ledger", unique[i]);
      const snap = await transaction.get(ref);
      if (!snap.exists() || snap.data().voidedAt) continue;
      const before = snap.data();
      const capital = await readCapital(transaction, before, links[i]);
      entries.push({ ref, before, capital });
    }
    const yenEntries = entries.filter(({ before }) => hasYen(before));
    const summary = yenEntries.length ? await readYenSummary(transaction) : null;
    const yen = summary ? subtractYen(EMPTY_YEN, sumYen(yenEntries.map(({ before }) => before))) : undefined;
    if (summary && yen) checkYenBalance(addYen(summary, yen), "Yen dari transaksi ini sudah dipakai. Batalkan dulu transaksi yen yang lebih baru.");
    const capitalUpdates = new Map<string, { ref: NonNullable<typeof entries[number]["capital"]>["ref"]; data: DocumentData }>();
    for (const { before, capital } of entries) {
      if (!capital) continue;
      const data = capitalUpdates.get(capital.id)?.data || { ...capital.data, returnedAmount: getReturnedAmount(capital.data) };
      if (capital.role === "return") data.returnedAmount -= returnedCapital(before);
      capitalUpdates.set(capital.id, { ref: capital.ref, data });
    }
    for (const { capital } of entries) {
      if (!capital || capital.role !== "expense") continue;
      const data = capitalUpdates.get(capital.id)!.data;
      if (data.returnedAmount > 0) throw new Error("Batalkan pengembalian modal terkait terlebih dahulu, atau pilih bersama pengeluaran asalnya.");
      data.status = "dibatalkan";
    }
    let masuk = 0, keluar = 0;
    for (const { ref, before, capital } of entries) {
      const after = { ...before, voidedAt: Date.now(), voidedBy: by, revision: (before.revision || 0) + 1,
        ...(capital ? { capitalAdvanceId: capital.id, capitalRole: capital.role } : {}),
      };
      transaction.update(ref, after);
      const delta = amounts(before); masuk -= delta.masuk; keluar -= delta.keluar;
      audit(transaction, "void", ref.id, before, after, by);
    }
    for (const { ref, data } of capitalUpdates.values()) {
      if (data.returnedAmount < 0) throw new Error("Riwayat pengembalian modal tidak konsisten. Periksa transaksi terkait.");
      transaction.update(ref, { returnedAmount: data.returnedAmount, status: data.status === "dibatalkan" ? "dibatalkan" : data.returnedAmount >= data.jumlah ? "sudah_kembali" : "belum_kembali", updatedAt: Date.now() });
    }
    if (entries.length) summaryDelta(transaction, masuk, keluar, yen);
  });
}
export async function deleteLedgerEntry(id: string) { return voidLedgerEntries([id]); }

export async function restoreLedgerEntry(id: string) {
  const by = actor();
  await ensureYenSummary();
  const legacy = await legacyLink(id);
  await runTransaction(db, async transaction => {
    const ref = doc(db, "ledger", id);
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("Transaksi tidak ditemukan.");
    const before = snap.data();
    if (!before.voidedAt) return;
    const capital = await readCapital(transaction, before, legacy);
    let returnedAmount = capital ? getReturnedAmount(capital.data) : 0;
    if (capital?.role === "return") {
      const original = await transaction.get(doc(db, "ledger", capital.data.ledgerEntryIdKeluar));
      if (!original.exists() || original.data().voidedAt) throw new Error("Pulihkan pengeluaran modal asal terlebih dahulu.");
      returnedAmount += returnedCapital(before);
      if (returnedAmount > capital.data.jumlah) throw new Error("Pemulihan melebihi sisa modal. Periksa pengembalian lain.");
    }
    const after = { ...before, voidedAt: null, voidedBy: null, updatedAt: Date.now(), revision: (before.revision || 0) + 1 };
    const yen = hasYen(before) ? yenChange(after) : undefined;
    if (yen) {
      const summary = await readYenSummary(transaction);
      if (before.jenis === "saldo_awal" && summary.yenTransaksi > 0) throw new Error("Dompet yen sudah terisi, jadi saldo awal ini tidak bisa dipulihkan.");
      checkYenBalance(addYen(summary, yen), "Saldo yen sudah berubah sejak transaksi ini dibatalkan. Catat ulang sebagai transaksi baru.");
    }
    transaction.update(ref, after);
    if (capital) transaction.update(capital.ref, { returnedAmount, status: returnedAmount >= capital.data.jumlah ? "sudah_kembali" : "belum_kembali", updatedAt: Date.now() });
    const delta = amounts(after);
    summaryDelta(transaction, delta.masuk, delta.keluar, yen);
    audit(transaction, "restore", id, before, after, by);
  });
}

export type CapitalReturnInput = {
  /** Bagian modal yang kembali, dalam mata uang modalnya. */
  jumlah: number; tanggal: string; metode: string; requestId?: string;
  /** Dompet penerima; absen = sama dengan mata uang modal. */
  dompet?: Wallet;
  /** Uang yang diterima, wajib bila mata uang dompet berbeda dengan modalnya. */
  diterima?: number | null;
};
export async function recordCapitalReturn(advanceId: string, input?: CapitalReturnInput) {
  const by = actor();
  await ensureYenSummary();
  // Reuse a request ID across retries from the same dialog to avoid a duplicate partial return.
  const ref = input?.requestId ? doc(db, "ledger", input.requestId) : doc(collection(db, "ledger"));
  await runTransaction(db, async transaction => {
    const advRef = doc(db, "capitalAdvances", advanceId);
    const [snap, existing] = await Promise.all([transaction.get(advRef), transaction.get(ref)]);
    if (existing.exists()) {
      if (existing.data().capitalAdvanceId !== advanceId) throw new Error("Referensi pengembalian tidak valid.");
      return;
    }
    if (!snap.exists() || snap.data().status === "dibatalkan") throw new Error("Modal tidak tersedia atau sudah dibatalkan.");
    const advance = snap.data() as CapitalAdvanceData;
    const originalRef = doc(db, "ledger", advance.ledgerEntryIdKeluar);
    const original = await transaction.get(originalRef);
    if (!original.exists() || original.data().voidedAt || original.data().tipe !== "Keluar") throw new Error("Pengeluaran modal asal tidak aktif. Periksa riwayat kas.");
    if (original.data().jumlah !== advance.jumlah) throw new Error("Nominal modal berbeda dengan pengeluaran asal. Edit transaksi asal untuk menyelaraskannya.");
    const returned = getReturnedAmount(advance);
    // Jumlah yen diambil dari pengeluaran asalnya; catatan modal dari versi sebelumnya belum menyimpannya.
    const jumlahYen = hasYen(original.data()) ? Number(original.data().jumlahYen) : null;
    const { mataUang, sisa } = capitalProgress({ jumlah: advance.jumlah, jumlahYen }, returned);
    const dompet = input?.dompet ?? mataUang, modal = input?.jumlah ?? sisa;
    const amount = buildCapitalReturn({ dompet, modal, diterima: input?.diterima }, { jumlah: advance.jumlah, jumlahYen }, returned);
    const returnedAmount = returned + amount.modalKembali;
    const yen = dompet === "JPY" ? yenChange(amount) : undefined;
    if (yen) await readYenSummary(transaction);
    const tanggal = input?.tanggal || todayStr();
    validateLedgerDate(tanggal);
    const row = { tanggal, tipe: "Masuk", kategori: "Pengembalian Modal",
      keterangan: `Pengembalian modal: ${advance.keterangan || "-"}${mataUang === "JPY" && dompet === "IDR" ? ` (${formatYenAmount(modal)})` : ""}`,
      ...amount, metode: input?.metode || original.data().metode || null,
      catatan: null, createdAt: Date.now(), revision: 1, voidedAt: null, capitalAdvanceId: advanceId, capitalRole: "return" };
    transaction.set(ref, row);
    // Backfill the link on legacy expenses in the same atomic write.
    transaction.update(originalRef, { capitalAdvanceId: advanceId, capitalRole: "expense" });
    transaction.update(advRef, { jumlahYen, returnedAmount, status: returnedAmount === advance.jumlah ? "sudah_kembali" : "belum_kembali",
      tanggalKembali: tanggal, ledgerEntryIdMasuk: ref.id, updatedAt: Date.now() });
    summaryDelta(transaction, amount.jumlah, 0, yen);
    audit(transaction, "create", ref.id, null, row, by);
  });
}
export function subscribeLedgerAudit(onRows: (rows: LedgerAudit[]) => void, onError: (error: Error) => void) {
  return onSnapshot(query(collection(db, "ledger_audit"), orderBy("at", "desc"), qLimit(100)), snap => {
    onRows(snap.docs.map(d => ({ ...d.data(), id: d.id } as LedgerAudit)));
  }, onError);
}
