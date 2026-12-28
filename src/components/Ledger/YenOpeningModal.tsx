// Pengisian pertama dompet yen: samakan kas dengan uang yang benar-benar ada di bank dan di tangan.
import { useEffect, useRef, useState } from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { RupiahInput } from "../ui/RupiahInput";
import { DecimalInput } from "../Order/OrderPriceCalculator";
import { recalculateLedgerSummary, type YenOpeningInput } from "../../services/ledgerFirebase";
import { formatIDR } from "../../utils/format";
import { formatYenAmount } from "../../utils/ledgerWallet";
import { todayStr } from "../../utils/date";

export function YenOpeningModal({ totalSaldo, todayRate, onSubmit, onClose }: {
  totalSaldo: number;
  todayRate: number | null;
  onSubmit: (input: YenOpeningInput) => Promise<void>;
  onClose: () => void;
}) {
  const [saldoRupiah, setSaldoRupiah] = useState(0);
  const [jumlahYen, setJumlahYen] = useState(0);
  // null = belum disentuh, ikut kurs hari ini.
  const [kursInput, setKursInput] = useState<number | null>(null);
  const [tanggal, setTanggal] = useState(() => todayStr());
  const [check, setCheck] = useState<"running" | "done" | "failed">("running");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const kurs = kursInput ?? todayRate ?? 0;
  const close = () => { if (!busy) onClose(); };

  // Selisih harus dihitung dari total yang benar, jadi seluruh transaksi dijumlah ulang dulu.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    recalculateLedgerSummary()
      .then(() => setCheck("done"))
      .catch(() => { setCheck("failed"); setError("Total kas gagal dicek ulang. Tutup, periksa koneksi, lalu coba lagi."); });
  }, []);

  const nilaiYen = Math.round(jumlahYen * kurs);
  const ready = saldoRupiah > 0 && jumlahYen > 0 && kurs > 0;
  const selisih = saldoRupiah + nilaiYen - totalSaldo;

  async function submit() {
    if (busy || check !== "done") return;
    if (!ready) { setError("Isi saldo rupiah, jumlah yen, dan kurs terlebih dahulu."); return; }
    setBusy(true); setError("");
    try { await onSubmit({ saldoRupiah, jumlahYen, kurs, tanggal, expectedTotalSaldo: totalSaldo }); onClose(); }
    catch (error) { setError(error instanceof Error ? error.message : "Saldo awal gagal disimpan. Coba lagi."); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Saldo Awal Dompet Yen" onClose={close} size="md" footer={
      <Button variant="secondary" className="min-h-11 w-full" disabled={busy || check !== "done"} onClick={submit}>
        {busy ? "Menyimpan..." : check === "running" ? "Mengecek total kas..." : "Simpan Saldo Awal"}
      </Button>
    }>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Catat dulu untung bulanan yang belum masuk kas, supaya tidak terhitung dua kali. Lalu isi sesuai uang yang benar-benar ada sekarang. Transaksi lama tidak diubah.</p>
        <RupiahInput label="Saldo rupiah di bank" value={saldoRupiah} onChange={setSaldoRupiah} disabled={busy} className="min-h-11 text-base" />
        <RupiahInput label="Jumlah yen yang dipegang" currency="JPY" value={jumlahYen} onChange={setJumlahYen} disabled={busy} className="min-h-11 text-base" />
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-600">Kurs (rupiah per 1 yen)</p>
          <DecimalInput ariaLabel="Kurs yen" value={kurs} onChange={setKursInput} placeholder="113,8" className="w-full" />
          {kursInput === null && todayRate !== null && <p className="mt-1 text-xs text-slate-500">Terisi kurs hari ini. Boleh diganti.</p>}
        </div>
        <Input label="Tanggal" type="date" value={tanggal} disabled={busy} onChange={event => setTanggal(event.target.value)} className="min-h-11 text-base" />
        {ready && check === "done" && (
          <dl aria-live="polite" className="divide-y divide-surface-border rounded-xl border border-surface-border bg-surface-base px-4 text-sm tabular-nums">
            {[
              { label: "Rupiah", value: formatIDR(saldoRupiah) },
              { label: `Yen ${formatYenAmount(jumlahYen)}`, value: formatIDR(nilaiYen) },
              { label: "Total kas baru", value: formatIDR(saldoRupiah + nilaiYen), strong: true },
              { label: "Total kas sekarang", value: formatIDR(totalSaldo) },
            ].map(row => (
              <div key={row.label} className={`flex justify-between gap-3 py-2.5 ${row.strong ? "font-bold text-slate-900" : "text-slate-600"}`}><dt>{row.label}</dt><dd className="whitespace-nowrap">{row.value}</dd></div>
            ))}
            <div className="py-2.5 text-slate-700">
              {selisih === 0 ? "Tidak ada selisih." : `Selisih ${formatIDR(Math.abs(selisih))} dicatat sekali sebagai ${selisih > 0 ? "penambahan" : "pengurangan"} kas. Kalau terasa terlalu besar, cek dulu transaksi yang belum tercatat.`}
            </div>
          </dl>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </div>
    </Modal>
  );
}
