// Dompet Rupiah dan Yen di Buku Kas. Logika murni tanpa Firebase dan tanpa impor:
// web (src/utils/ledgerWallet.ts) dan aplikasi HP (src/helpers/ledgerWallet.ts) memakai isi yang sama.
//
// Satu transaksi bisa mengubah tiga angka:
//   total kas     ± jumlah                (arah: tipe) — arti kolom lama tidak berubah
//   dompet yen    ± jumlahYen, ± nilaiYen (arah: arahYen)
//   dompet rupiah = total kas − nilai rupiah dompet yen
// Karena dompet rupiah selalu dihitung dari selisihnya, kedua dompet pasti berjumlah total kas.
// Kurs dikunci saat transaksi dicatat. Yen keluar memakai kurs rata-rata dompet.

export type Wallet = "IDR" | "JPY";
/** `tukar` = pindah antar dompet, `saldo_awal` = pengisian pertama dompet yen. */
export type LedgerKind = "tukar" | "saldo_awal";
/** Field yen pada dokumen ledger; absen/null pada transaksi rupiah biasa. */
export type LedgerYenFields = {
  jenis?: LedgerKind | null;
  arahYen?: "Masuk" | "Keluar" | null;
  jumlahYen?: number | null;
  /** Nilai rupiah dari jumlahYen saat dicatat. */
  nilaiYen?: number | null;
  kurs?: number | null;
};
export type YenBalance = {
  yenSaldo: number;
  /** Nilai rupiah seluruh isi dompet yen menurut kurs saat dicatat. */
  yenNilai: number;
  /** Banyaknya transaksi yen aktif; 0 berarti dompet yen belum pernah diisi. */
  yenTransaksi: number;
  /** Total pemasukan dan pengeluaran dalam yen; tukar yen dan saldo awal tidak ikut. */
  yenMasuk: number;
  yenKeluar: number;
};
export type ExchangeDirection = "beli" | "jual";

type WalletRow = LedgerYenFields & { tipe: "Masuk" | "Keluar"; jumlah: number; voidedAt?: number | null };
type YenAmount = { tipe: "Masuk" | "Keluar"; jumlah: number; jenis: LedgerKind | null; arahYen: "Masuk" | "Keluar"; jumlahYen: number; nilaiYen: number; kurs: number };

export const EMPTY_YEN: YenBalance = { yenSaldo: 0, yenNilai: 0, yenTransaksi: 0, yenMasuk: 0, yenKeluar: 0 };
const YEN_KEYS = Object.keys(EMPTY_YEN) as (keyof YenBalance)[];
const combineYen = (a: YenBalance, b: YenBalance, sign: 1 | -1) =>
  Object.fromEntries(YEN_KEYS.map((key) => [key, a[key] + sign * b[key]])) as YenBalance;
/** Dipakai saat transaksi yen diubah menjadi transaksi rupiah. */
export const CLEARED_YEN_FIELDS = { jenis: null, arahYen: null, jumlahYen: null, nilaiYen: null, kurs: null };

const yenText = (n: number) => `¥${Math.max(0, Math.round(n)).toLocaleString("id-ID")}`;
const roundRate = (n: number) => Math.round(n * 10000) / 10000;

export const hasYen = (row: LedgerYenFields | null | undefined) => Number(row?.jumlahYen) > 0;
export const entryWallet = (row: LedgerYenFields | null | undefined): Wallet => (hasYen(row) && !row?.jenis ? "JPY" : "IDR");

export function hasYenSummary<T extends Partial<YenBalance>>(summary: T | null | undefined): summary is T & YenBalance {
  return !!summary && YEN_KEYS.every((key) => typeof summary[key] === "number");
}

export function validateYenAmount(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Jumlah yen harus bilangan bulat lebih dari nol.");
}
/** Batas longgar untuk menangkap salah ketik, mis. 1138 padahal maksudnya 113,8. */
export function validateYenRate(value: number) {
  if (!Number.isFinite(value) || value < 10 || value > 1000) throw new Error("Kurs yen tidak wajar. Isi rupiah per 1 yen, misalnya 113,8.");
}

/** Perubahan dompet yen dari satu transaksi; nol jika dibatalkan atau bukan transaksi yen. */
export function yenChange(row: (LedgerYenFields & { voidedAt?: number | null }) | null | undefined): YenBalance {
  if (!row || row.voidedAt || !hasYen(row)) return { ...EMPTY_YEN };
  const keluar = row.arahYen === "Keluar", yen = Number(row.jumlahYen), nilai = Number(row.nilaiYen || 0);
  return {
    yenSaldo: keluar ? -yen : yen, yenNilai: keluar ? -nilai : nilai, yenTransaksi: 1,
    yenMasuk: !row.jenis && !keluar ? yen : 0, yenKeluar: !row.jenis && keluar ? yen : 0,
  };
}
export const addYen = (a: YenBalance, b: YenBalance): YenBalance => combineYen(a, b, 1);
export const subtractYen = (a: YenBalance, b: YenBalance): YenBalance => combineYen(a, b, -1);
export function sumYen(rows: (LedgerYenFields & { voidedAt?: number | null })[]): YenBalance {
  return rows.reduce<YenBalance>((sum, row) => addYen(sum, yenChange(row)), { ...EMPTY_YEN });
}
/** Yen tidak boleh minus, dan dompet kosong tidak boleh menyisakan nilai rupiah (atau sebaliknya). */
export function checkYenBalance(balance: YenBalance, message: string) {
  if (balance.yenSaldo < 0 || balance.yenNilai < 0 || (balance.yenSaldo > 0) !== (balance.yenNilai > 0)) throw new Error(message);
}

export function averageYenRate(balance: Pick<YenBalance, "yenSaldo" | "yenNilai">): number | null {
  return balance.yenSaldo > 0 ? balance.yenNilai / balance.yenSaldo : null;
}
/** Nilai rupiah yen yang keluar menurut kurs rata-rata. Mengosongkan dompet mengambil seluruh sisa nilainya. */
export function yenCost(balance: Pick<YenBalance, "yenSaldo" | "yenNilai">, jumlahYen: number): number {
  validateYenAmount(jumlahYen);
  if (jumlahYen > balance.yenSaldo) throw new Error(`Saldo yen tidak cukup. Sisa ${yenText(balance.yenSaldo)}.`);
  return jumlahYen === balance.yenSaldo ? balance.yenNilai : Math.round(balance.yenNilai * (jumlahYen / balance.yenSaldo));
}

/** Pemasukan/pengeluaran biasa dari dompet yen. Kurs hanya dipakai untuk yen masuk. */
export function valueYenEntry(input: { tipe: "Masuk" | "Keluar"; jumlahYen: number; kurs?: number | null }, balance: YenBalance): YenAmount {
  validateYenAmount(input.jumlahYen);
  let nilai: number, kurs: number;
  if (input.tipe === "Masuk") {
    kurs = Number(input.kurs);
    validateYenRate(kurs);
    nilai = Math.round(input.jumlahYen * kurs);
  } else {
    nilai = yenCost(balance, input.jumlahYen);
    kurs = nilai / input.jumlahYen;
  }
  return { tipe: input.tipe, jumlah: nilai, jenis: null, arahYen: input.tipe, jumlahYen: input.jumlahYen, nilaiYen: nilai, kurs: roundRate(kurs) };
}

/** Tukar rupiah ↔ yen. Total kas hanya berubah sebesar untung/rugi kurs saat yen dijual. */
export function buildYenExchange(input: { arah: ExchangeDirection; jumlahYen: number; jumlahRupiah: number }, balance: YenBalance): YenAmount {
  validateYenAmount(input.jumlahYen);
  if (!Number.isSafeInteger(input.jumlahRupiah) || input.jumlahRupiah <= 0) throw new Error("Jumlah rupiah harus bilangan bulat lebih dari nol.");
  const kurs = input.jumlahRupiah / input.jumlahYen;
  validateYenRate(kurs);
  const beli = input.arah === "beli";
  const nilai = beli ? input.jumlahRupiah : yenCost(balance, input.jumlahYen);
  const selisih = beli ? 0 : input.jumlahRupiah - nilai;
  return {
    tipe: selisih < 0 ? "Keluar" : "Masuk", jumlah: Math.abs(selisih), jenis: "tukar",
    arahYen: beli ? "Masuk" : "Keluar", jumlahYen: input.jumlahYen, nilaiYen: nilai, kurs: roundRate(kurs),
  };
}

/** Pengisian pertama: rupiah dan yen disamakan dengan uang yang benar-benar ada; selisihnya masuk ke total kas. */
export function buildYenOpening(input: { saldoRupiah: number; jumlahYen: number; kurs: number }, totalSaldo: number): YenAmount {
  if (!Number.isSafeInteger(input.saldoRupiah) || input.saldoRupiah < 0) throw new Error("Saldo rupiah tidak valid.");
  validateYenAmount(input.jumlahYen);
  validateYenRate(input.kurs);
  const nilai = Math.round(input.jumlahYen * input.kurs);
  const selisih = input.saldoRupiah + nilai - totalSaldo;
  return {
    tipe: selisih < 0 ? "Keluar" : "Masuk", jumlah: Math.abs(selisih), jenis: "saldo_awal",
    arahYen: "Masuk", jumlahYen: input.jumlahYen, nilaiYen: nilai, kurs: roundRate(input.kurs),
  };
}

// ── Modal belanja ──
// Modal dilacak dalam mata uang saat uangnya keluar. Yang disimpan tetap nilai rupiahnya (`jumlah`,
// `returnedAmount`), jadi catatan lama tetap terbaca; jumlah yennya dihitung balik dari perbandingan keduanya.

/** `jumlahYen` kosong = modal rupiah. */
export type CapitalAmount = { jumlah: number; jumlahYen?: number | null };
export type CapitalReturn = { jumlah: number; modalKembali: number } & LedgerYenFields;

export function capitalProgress(modal: CapitalAmount, returnedRupiah: number) {
  const totalYen = Number(modal.jumlahYen) || 0;
  if (totalYen <= 0) return { mataUang: "IDR" as Wallet, total: modal.jumlah, kembali: returnedRupiah, sisa: modal.jumlah - returnedRupiah };
  // Selama nilai rupiahnya belum lunas, sisakan minimal ¥1 supaya selisih pembulatan tetap bisa dilunasi.
  const kembali = returnedRupiah >= modal.jumlah ? totalYen : Math.min(totalYen - 1, Math.round(totalYen * (returnedRupiah / modal.jumlah)));
  return { mataUang: "JPY" as Wallet, total: totalYen, kembali, sisa: totalYen - kembali };
}

/**
 * Pengembalian modal ke salah satu dompet. `modal` = bagian modal yang lunas (dalam mata uang modal),
 * `diterima` = uang yang diterima bila mata uang dompetnya berbeda.
 * Yen yang kembali ke dompet yen memakai kurs saat keluar, jadi total kas kembali persis seperti semula.
 */
export function buildCapitalReturn(input: { dompet: Wallet; modal: number; diterima?: number | null }, advance: CapitalAmount, returnedRupiah: number): CapitalReturn {
  const { mataUang, total, kembali, sisa } = capitalProgress(advance, returnedRupiah);
  const yenCapital = mataUang === "JPY", diterima = Number(input.diterima);
  if (yenCapital) validateYenAmount(input.modal);
  else if (!Number.isSafeInteger(input.modal) || input.modal <= 0) throw new Error("Nominal harus berupa rupiah bulat lebih dari nol.");
  if (input.modal > sisa) throw new Error("Pengembalian melebihi sisa modal yang belum kembali.");
  const modalKembali = yenCapital ? Math.round(advance.jumlah * ((kembali + input.modal) / total)) - returnedRupiah : input.modal;
  if (input.dompet === "IDR") {
    if (!yenCapital) return { jumlah: modalKembali, modalKembali };
    if (!Number.isSafeInteger(diterima) || diterima <= 0) throw new Error("Isi jumlah rupiah yang diterima.");
    validateYenRate(diterima / input.modal);
    return { jumlah: diterima, modalKembali };
  }
  const jumlahYen = yenCapital ? input.modal : diterima;
  validateYenAmount(jumlahYen);
  const kurs = modalKembali / jumlahYen;
  if (!yenCapital) validateYenRate(kurs);
  return { jumlah: modalKembali, modalKembali, jenis: null, arahYen: "Masuk", jumlahYen, nilaiYen: modalKembali, kurs: roundRate(kurs) };
}
/** Bagian modal (nilai rupiah) yang dilunasi satu transaksi pengembalian; data lama tidak punya `modalKembali`. */
export const returnedCapital = (row: { jumlah?: number; modalKembali?: number | null }) => Number(row.modalKembali ?? row.jumlah);

// ── Untung bulanan ──

/** Untung pesanan rupiah masuk dompet rupiah, untung pesanan yen masuk dompet yen. Nominal nol tidak dicatat. */
export function profitEntries<T extends { keterangan: string | null }>(details: T, profit: { idr: number; jpy: number; kurs: number }, labelled: boolean) {
  const note = (label: string) => (labelled ? `${details.keterangan || ""} (pesanan ${label})`.trim() : details.keterangan);
  return [
    ...(profit.idr > 0 ? [{ ...details, keterangan: note("Rupiah"), dompet: "IDR" as Wallet, jumlah: profit.idr }] : []),
    ...(profit.jpy > 0 ? [{ ...details, keterangan: note("Yen"), dompet: "JPY" as Wallet, jumlah: Math.round(profit.jpy * profit.kurs), jumlahYen: profit.jpy, kurs: profit.kurs }] : []),
  ];
}

/** Perubahan dompet rupiah dari satu transaksi. */
export function rupiahChange(row: WalletRow): number {
  if (row.voidedAt) return 0;
  return (row.tipe === "Masuk" ? 1 : -1) * Number(row.jumlah || 0) - yenChange(row).yenNilai;
}
export function walletBalances(summary: { totalSaldo: number } & YenBalance) {
  return { rupiah: summary.totalSaldo - summary.yenNilai, yen: summary.yenSaldo, yenNilai: summary.yenNilai, kursRata: averageYenRate(summary) };
}

/** Teks nominal transaksi yen untuk daftar dan riwayat; null untuk transaksi rupiah biasa. */
export function describeYenAmount(row: WalletRow, idr: (n: number) => string): { main: string; sub: string; netral: boolean } | null {
  if (!hasYen(row)) return null;
  const main = `${row.arahYen === "Keluar" ? "-" : "+"}${yenText(Number(row.jumlahYen))}`;
  const jumlah = Number(row.jumlah || 0);
  if (!row.jenis) return { main, sub: idr(jumlah), netral: false };
  if (row.jenis === "saldo_awal") {
    return { main, sub: jumlah ? `Penyesuaian ${row.tipe === "Masuk" ? "+" : "-"}${idr(jumlah)}` : "Tanpa selisih", netral: true };
  }
  const rupiah = rupiahChange({ ...row, voidedAt: null });
  const selisih = jumlah ? ` · ${row.tipe === "Masuk" ? "untung" : "rugi"} kurs ${idr(jumlah)}` : "";
  return { main, sub: `${rupiah < 0 ? "-" : "+"}${idr(Math.abs(rupiah))}${selisih}`, netral: true };
}
/** Nominal satu baris untuk riwayat, mis. "+¥10.000 (Rp1.138.000)". */
export function ledgerAmountText(row: WalletRow, idr: (n: number) => string): string {
  const yen = describeYenAmount(row, idr);
  return yen ? `${yen.main} (${yen.sub})` : idr(Number(row.jumlah || 0));
}
/** Jenis transaksi untuk badge dan riwayat. */
export function ledgerKindLabel(row: WalletRow, labels = { Masuk: "Masuk", Keluar: "Keluar" }): string {
  return row.jenis === "tukar" ? "Tukar yen" : row.jenis === "saldo_awal" ? "Saldo awal" : labels[row.tipe];
}
export const formatYenAmount = (n: number) => `${n < 0 ? "-" : ""}${yenText(Math.abs(n))}`;
export const formatYenRate = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
/** Nominal menurut mata uangnya; dipakai untuk modal yang bisa rupiah atau yen. */
export const formatMoney = (n: number, mataUang: Wallet, idr: (n: number) => string) => (mataUang === "JPY" ? formatYenAmount(n) : idr(n));
/** Total modal yang belum kembali per mata uang, mis. "Rp500.000 + ¥10.000". */
export function outstandingCapitalText(rows: { mataUang: Wallet; sisa: number }[], idr: (n: number) => string): string {
  const total = (mataUang: Wallet) => rows.reduce((sum, row) => sum + (row.mataUang === mataUang ? row.sisa : 0), 0);
  const rupiah = total("IDR"), yen = total("JPY");
  return [rupiah > 0 || yen <= 0 ? idr(rupiah) : "", yen > 0 ? formatYenAmount(yen) : ""].filter(Boolean).join(" + ");
}
