import { useState } from "react";
import { motion } from "framer-motion";
import { Modal } from "../ui/Modal";
import { RupiahInput } from "../ui/RupiahInput";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { returnCapitalAdvance, type CapitalAdvance } from "../../services/capitalAdvanceFirebase";
import { formatIDR } from "../../utils/format";
import { getReturnedAmount } from "../../utils/ledger";
import { buildCapitalReturn, capitalProgress, formatMoney, formatYenRate, type Wallet } from "../../utils/ledgerWallet";
import { todayStr } from "../../utils/date";

const WALLETS: { value: Wallet; label: string }[] = [{ value: "IDR", label: "Rupiah" }, { value: "JPY", label: "Yen" }];

export function CapitalReturnModal({ advance, yenOpen, onClose, onCompleted }: {
  advance: CapitalAdvance;
  /** Dompet yen sudah diisi, jadi pengembalian boleh masuk ke sana. */
  yenOpen: boolean;
  onClose: () => void; onCompleted?: () => void;
}) {
  const returned = getReturnedAmount(advance);
  const { mataUang, total, kembali, sisa } = capitalProgress(advance, returned);
  const money = (n: number) => formatMoney(n, mataUang, formatIDR);
  const [dompet, setDompet] = useState<Wallet>(mataUang);
  const [modal, setModal] = useState(sisa);
  const [diterima, setDiterima] = useState(0);
  const [tanggal, setTanggal] = useState(() => todayStr());
  const [metode, setMetode] = useState("Transfer");
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tukar = dompet !== mataUang;
  const preview = (() => {
    if (!tukar || modal <= 0 || diterima <= 0) return null;
    try { return { amount: buildCapitalReturn({ dompet, modal, diterima }, advance, returned), problem: "" }; }
    catch (error) { return { amount: null, problem: error instanceof Error ? error.message : "Periksa lagi isiannya." }; }
  })();
  const selisih = preview?.amount ? preview.amount.jumlah - preview.amount.modalKembali : 0;
  async function submit() {
    if (busy) return;
    if (modal <= 0 || modal > sisa) { setError("Nominal harus lebih dari nol dan tidak melebihi sisa modal."); return; }
    if (tukar && diterima <= 0) { setError(`Isi jumlah ${dompet === "JPY" ? "yen" : "rupiah"} yang diterima.`); return; }
    setBusy(true); setError("");
    try {
      await returnCapitalAdvance(advance.id, { jumlah: modal, dompet, diterima: tukar ? diterima : null, tanggal, metode, requestId });
      onCompleted?.();
      onClose();
    } catch (error) { setError(error instanceof Error ? error.message : "Pengembalian gagal disimpan."); }
    finally { setBusy(false); }
  }
  return <Modal title="Catat Pengembalian Modal" onClose={() => { if (!busy) onClose(); }} size="md" footer={
    <Button className="w-full min-h-11" disabled={busy} onClick={submit}>{busy ? "Menyimpan..." : "Simpan Pengembalian"}</Button>
  }>
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <p className="text-sm text-brand-navy">{advance.keterangan || "Modal belanja"}</p>
      <div className="rounded-xl bg-surface-base p-4 text-sm space-y-1">
        <p>Modal awal: <strong>{money(total)}</strong>{mataUang === "JPY" && ` (tercatat ${formatIDR(advance.jumlah)})`}</p>
        <p>Sudah kembali: <strong>{money(kembali)}</strong></p>
        <p>Sisa: <strong>{money(sisa)}</strong></p>
      </div>
      {(yenOpen || mataUang === "JPY") && (
        <div>
          <p className="mb-1 text-sm">Uangnya masuk ke dompet</p>
          <div role="group" aria-label="Dompet penerima" className="grid grid-cols-2 gap-2">
            {WALLETS.map(({ value, label }) => (
              <button key={value} type="button" disabled={busy} aria-pressed={dompet === value} onClick={() => { setDompet(value); setError(""); }}
                className={`min-h-11 rounded-input border px-3 text-sm font-bold transition-colors ${dompet === value ? "border-brand-navy bg-brand-navy text-white" : "border-surface-border bg-white text-slate-700 hover:border-slate-300"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <RupiahInput label={tukar ? "Modal yang lunas" : "Nominal yang kembali"} currency={mataUang} value={modal} onChange={setModal} disabled={busy} className="min-h-11 text-base" />
      {tukar && <RupiahInput key={dompet} label={dompet === "JPY" ? "Yen yang diterima" : "Rupiah yang diterima"} currency={dompet} value={diterima} onChange={setDiterima} disabled={busy} className="min-h-11 text-base" />}
      {preview?.problem ? <p role="alert" className="text-sm text-rose-700">{preview.problem}</p> : preview?.amount && (
        <p aria-live="polite" className="text-sm text-slate-700">
          Kurs {formatYenRate(dompet === "JPY" ? preview.amount.modalKembali / diterima : diterima / modal)}.
          {selisih !== 0 && ` ${selisih > 0 ? "Lebih" : "Kurang"} ${formatIDR(Math.abs(selisih))} dari nilai modalnya; selisihnya ikut ${selisih > 0 ? "menambah" : "mengurangi"} kas.`}
        </p>
      )}
      <p className="text-sm text-slate-500">Isi nominal yang benar-benar sudah diterima. Sisa modal tetap tercatat sampai lunas.</p>
      <Input label="Tanggal kembali" type="date" value={tanggal} disabled={busy} onChange={e => setTanggal(e.target.value)} className="min-h-11 text-base" />
      <label className="block text-sm">Metode penerimaan<select value={metode} disabled={busy} onChange={e => setMetode(e.target.value)} className="mt-1 w-full min-h-11 rounded-xl border border-surface-border px-3 text-base bg-white"><option>Transfer</option><option>Cash</option><option>E-Wallet</option></select></label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </motion.div>
  </Modal>;
}
