// src/components/Order/PricingSettingsModal.tsx
/**
 * Pengaturan tarif bagasi standar dan kurs tetap untuk kalkulator harga pesanan.
 * Perubahan hanya berlaku untuk pesanan baru; pesanan lama menyimpan tarif dan kursnya sendiri.
 */
import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { RupiahInput } from "../ui/RupiahInput";
import { DecimalInput } from "./OrderPriceCalculator";
import { useSettings } from "../../context/settingsContext";
import { updateSettings } from "../../services/settingsFirebase";
import { errorMessage } from "../../utils/errors";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-slate-700">{label}</p>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function PricingSettingsModal({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const { pricingStandards } = useSettings();
  const [tarifJepangIndo, setTarifJepangIndo] = useState(pricingStandards.tarifJepangIndo);
  const [tarifIndoJepang, setTarifIndoJepang] = useState(pricingStandards.tarifIndoJepang);
  const [kursTetap, setKursTetap] = useState(pricingStandards.kursTetap);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (tarifJepangIndo <= 0 || tarifIndoJepang <= 0 || kursTetap <= 0) {
      setError("Semua angka harus lebih dari 0.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateSettings({ tarifJepangIndo, tarifIndoJepang, kursTetap });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(errorMessage(err) || "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Tarif dan kurs standar"
      size="md"
      onClose={saving ? () => {} : onClose}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button type="button" onClick={save} disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Bagasi Jepang → Indonesia" hint="Tarif standar per kg dalam yen">
          <div className="flex items-center gap-2">
            <div className="w-40">
              <RupiahInput currency="JPY" value={tarifJepangIndo} onChange={setTarifJepangIndo} className="h-11 text-base sm:text-sm" />
            </div>
            <span className="text-sm text-slate-600">/ kg</span>
          </div>
        </Field>
        <Field label="Bagasi Indonesia → Jepang" hint="Tarif standar per kg dalam yen">
          <div className="flex items-center gap-2">
            <div className="w-40">
              <RupiahInput currency="JPY" value={tarifIndoJepang} onChange={setTarifIndoJepang} className="h-11 text-base sm:text-sm" />
            </div>
            <span className="text-sm text-slate-600">/ kg</span>
          </div>
        </Field>
        <Field label="Kurs tetap" hint="Dipakai saat memilih kurs Tetap di kalkulator harga">
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-600">Rp</span>
            <DecimalInput ariaLabel="Kurs tetap" value={kursTetap} onChange={setKursTetap} className="w-32" />
            <span className="text-sm text-slate-600">/ ¥1</span>
          </div>
        </Field>
        <p className="rounded-input bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Perubahan berlaku untuk pesanan baru. Pesanan yang sudah tersimpan tetap memakai tarif dan kurs saat dibuat.
        </p>
        {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
      </div>
    </Modal>
  );
}
