// Tukar rupiah ↔ yen. Uang hanya pindah dompet; total kas berubah sebesar untung/rugi kurs saja.
import { useState } from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { RupiahInput } from "../ui/RupiahInput";
import type { YenExchangeInput } from "../../services/ledgerFirebase";
import { formatIDR } from "../../utils/format";
import { buildYenExchange, formatYenAmount, formatYenRate, walletBalances, type ExchangeDirection, type YenBalance } from "../../utils/ledgerWallet";
import { todayStr } from "../../utils/date";

const DIRECTIONS: { value: ExchangeDirection; label: string }[] = [
  { value: "beli", label: "Rupiah ke Yen" },
  { value: "jual", label: "Yen ke Rupiah" },
];

export function YenExchangeModal({ summary, onSubmit, onClose }: {
  summary: { totalSaldo: number } & YenBalance;
  onSubmit: (input: YenExchangeInput) => Promise<void>;
  onClose: () => void;
}) {
  const [arah, setArah] = useState<ExchangeDirection>("beli");
  const [jumlahYen, setJumlahYen] = useState(0);
  const [jumlahRupiah, setJumlahRupiah] = useState(0);
  const [tanggal, setTanggal] = useState(() => todayStr());
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { rupiah, yen } = walletBalances(summary);
  const beli = arah === "beli";
  const close = () => { if (!busy) onClose(); };

  const filled = jumlahYen > 0 && jumlahRupiah > 0;
  const preview = (() => {
    if (!filled) return null;
    try { return { amount: buildYenExchange({ arah, jumlahYen, jumlahRupiah }, summary), problem: "" }; }
    catch (error) { return { amount: null, problem: error instanceof Error ? error.message : "Periksa lagi isiannya." }; }
  })();

  async function submit() {
    if (busy) return;
    if (!filled) { setError("Isi jumlah rupiah dan jumlah yen terlebih dahulu."); return; }
    setBusy(true); setError("");
    try { await onSubmit({ arah, jumlahYen, jumlahRupiah, tanggal, catatan }); onClose(); }
    catch (error) { setError(error instanceof Error ? error.message : "Penukaran gagal disimpan. Coba lagi."); }
    finally { setBusy(false); }
  }

  const rupiahField = <RupiahInput key="rupiah" label={beli ? "Rupiah yang keluar" : "Rupiah yang diterima"} value={jumlahRupiah} onChange={setJumlahRupiah} disabled={busy} className="min-h-11 text-base" />;
  const yenField = <RupiahInput key="yen" label={beli ? "Yen yang diterima" : "Yen yang keluar"} currency="JPY" value={jumlahYen} onChange={setJumlahYen} disabled={busy} className="min-h-11 text-base" />;

  return (
    <Modal title="Tukar Yen" onClose={close} size="md" footer={
      <Button variant="secondary" className="min-h-11 w-full" disabled={busy} onClick={submit}>{busy ? "Menyimpan..." : "Simpan Penukaran"}</Button>
    }>
      <div className="space-y-4">
        <div role="group" aria-label="Arah penukaran" className="grid grid-cols-2 gap-2">
          {DIRECTIONS.map(({ value, label }) => (
            <button key={value} type="button" disabled={busy} aria-pressed={arah === value} onClick={() => { setArah(value); setError(""); }}
              className={`min-h-11 rounded-input border px-3 text-sm font-bold transition-colors ${arah === value ? "border-brand-navy bg-brand-navy text-white" : "border-surface-border bg-white text-slate-700 hover:border-slate-300"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-600">
          {beli ? "Pakai juga ini saat pelanggan membayar pesanan rupiah dengan yen: isi rupiah dengan nilai tagihannya." : "Selisih dengan kurs rata-rata dompet dicatat sebagai untung atau rugi kurs."}
        </p>
        {beli ? [rupiahField, yenField] : [yenField, rupiahField]}
        <Input label="Tanggal" type="date" value={tanggal} disabled={busy} onChange={event => setTanggal(event.target.value)} className="min-h-11 text-base" />
        <Input label="Catatan" value={catatan} disabled={busy} placeholder="Opsional, mis. nama pelanggan" onChange={event => setCatatan(event.target.value)} className="min-h-11 text-base" />
        {preview?.amount && (
          <dl aria-live="polite" className="divide-y divide-surface-border rounded-xl border border-surface-border bg-surface-base px-4 text-sm tabular-nums">
            {[
              { label: "Kurs penukaran", value: `Rp${formatYenRate(preview.amount.kurs)}` },
              { label: "Dompet rupiah jadi", value: formatIDR(rupiah + (beli ? -jumlahRupiah : jumlahRupiah)) },
              { label: "Dompet yen jadi", value: formatYenAmount(yen + (beli ? jumlahYen : -jumlahYen)) },
              ...(beli ? [] : [{ label: preview.amount.tipe === "Masuk" ? "Untung kurs" : "Rugi kurs", value: formatIDR(preview.amount.jumlah) }]),
            ].map(row => (
              <div key={row.label} className="flex justify-between gap-3 py-2.5 text-slate-700"><dt>{row.label}</dt><dd className="whitespace-nowrap font-bold text-slate-900">{row.value}</dd></div>
            ))}
          </dl>
        )}
        {(error || preview?.problem) && <p role="alert" className="text-sm text-rose-700">{error || preview?.problem}</p>}
      </div>
    </Modal>
  );
}
