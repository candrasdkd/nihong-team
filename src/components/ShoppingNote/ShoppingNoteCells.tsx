// Sel tabel/kartu catatan belanja yang bisa diedit langsung, plus tombol status, aktif, dan hapus.
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Check,
  Circle,
  LoaderCircle,
  Power,
  PowerOff,
  Trash2,
} from "lucide-react";
import { SHOPPING_NOTE_CATEGORIES, SHOPPING_NOTE_UNITS } from "../../utils/constants";
import {
  type ShoppingNote,
  type ShoppingNoteEditableField,
} from "../../services/shoppingNotesFirebase";

export type EditingCell = { noteId: string; field: ShoppingNoteEditableField };

export function MobileNoteField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-0.5 block px-2 text-[11px] font-semibold text-slate-400">{label}</span>
      {children}
    </div>
  );
}

export function InlineEditableCell({
  note,
  field,
  value,
  displayValue,
  label,
  inputType = "text",
  className = "",
  editingCell,
  savingCell,
  onStartEdit,
  onSave,
  onCancel,
}: {
  note: ShoppingNote;
  field: ShoppingNoteEditableField;
  value: string;
  displayValue?: string;
  label: string;
  inputType?: "text" | "number";
  className?: string;
  editingCell: EditingCell | null;
  savingCell: string | null;
  onStartEdit: (cell: EditingCell) => void;
  onSave: (note: ShoppingNote, field: ShoppingNoteEditableField, value: string) => void;
  onCancel: () => void;
}) {
  const isEditing = Boolean(editingCell && editingCell.noteId === note.id && editingCell.field === field);
  const isSaving = savingCell === `${note.id}:${field}`;
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!isEditing) return;
    setLocalValue(value);
    finishedRef.current = false;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [isEditing, value]);

  function commit() {
    commitValue(localValue);
  }

  function commitValue(nextValue: string) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onSave(note, field, nextValue);
  }

  if (isEditing) {
    const selectOptions = field === "kategoriPemilik"
      ? SHOPPING_NOTE_CATEGORIES
      : field === "satuan"
        ? SHOPPING_NOTE_UNITS
        : null;

    if (selectOptions) {
      return (
        <select
          autoFocus
          value={localValue}
          onChange={(event) => {
            setLocalValue(event.target.value);
            commitValue(event.target.value);
          }}
          onBlur={commit}
          aria-label={`Edit ${label} untuk ${note.namaBarang}`}
          className="min-h-[44px] w-full min-w-0 rounded-lg border-2 border-brand-orange bg-white px-2 py-1 text-sm font-semibold text-slate-800 outline-none ring-2 ring-brand-orange/10"
        >
          {!selectOptions.some((option) => option === localValue) && localValue && (
            <option value={localValue}>Nilai saat ini: {localValue}</option>
          )}
          {selectOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    }

    return (
      <input
        ref={inputRef}
        // Harga memakai input teks: di input angka, "15.000" terbaca sebagai 15.
        type={field === "harga" ? "text" : inputType}
        inputMode={field === "harga" ? "numeric" : inputType === "number" ? "decimal" : undefined}
        min={field === "jumlah" ? "0.01" : field === "harga" ? "0" : undefined}
        step={field === "jumlah" ? "any" : field === "harga" ? "1" : undefined}
        value={localValue}
        onChange={(event) => setLocalValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            finishedRef.current = true;
            onCancel();
          }
        }}
        aria-label={`Edit ${label} untuk ${note.namaBarang}`}
        className="min-h-[44px] w-full min-w-0 rounded-lg border-2 border-brand-orange bg-white px-2 py-1 text-sm font-semibold text-slate-800 outline-none ring-2 ring-brand-orange/10 sm:min-h-[36px]"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => onStartEdit({ noteId: note.id, field })}
      disabled={isSaving}
      title={`Klik untuk edit ${label.toLowerCase()}`}
      aria-label={`Edit ${label} untuk ${note.namaBarang}`}
      className={`group/cell flex min-h-[44px] w-full min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-left transition-colors hover:bg-brand-cream/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 disabled:cursor-wait sm:min-h-[36px] ${className}`}
    >
      <span className="min-w-0 flex-1 break-words leading-tight">{(displayValue ?? value) || "—"}</span>
      {isSaving && <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-orange" />}
    </button>
  );
}

export function StatusControl({ note, busy, onToggle, compact = false }: { note: ShoppingNote; busy: boolean; onToggle: (note: ShoppingNote) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => void onToggle(note)}
      disabled={busy}
      aria-pressed={note.status === "Selesai"}
      aria-label={note.status === "Selesai" ? `Kembalikan ${note.namaBarang} ke belum dibeli` : `Tandai ${note.namaBarang} selesai`}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/30 disabled:cursor-wait disabled:opacity-60 ${compact ? "w-11 shrink-0 justify-center border border-slate-200 bg-white shadow-sm hover:bg-slate-50" : "sm:min-h-[36px]"}`}
    >
      {busy ? <LoaderCircle className="h-4 w-4 animate-spin text-brand-navy" /> : compact ? note.status === "Selesai" ? <Check className="h-5 w-5 text-emerald-600" /> : <span className="h-5 w-5 rounded-md border-2 border-slate-300 bg-white" /> : note.status === "Selesai" ? <Check className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-amber-600" />}
      {!compact && (
        <span className={`rounded-full border px-2 py-1 text-[10px] font-extrabold ${note.status === "Selesai" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : "border-amber-100 bg-amber-50 text-amber-700"}`}>
          {note.status}
        </span>
      )}
    </button>
  );
}

export function ActiveControl({ note, busy, onToggle }: { note: ShoppingNote; busy: boolean; onToggle: (note: ShoppingNote) => void }) {
  return (
    <button
      type="button"
      onClick={() => void onToggle(note)}
      disabled={busy}
      aria-label={note.aktif ? `Nonaktifkan ${note.namaBarang}` : `Aktifkan ${note.namaBarang}`}
      title={note.aktif ? "Keluarkan barang dari batch aktif" : "Masukkan barang ke batch aktif"}
      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/30 disabled:cursor-wait disabled:opacity-60 sm:min-h-[40px] ${
        note.aktif
          ? "border-emerald-100 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          : "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : note.aktif ? <Power className="h-3.5 w-3.5" /> : <PowerOff className="h-3.5 w-3.5" />}
      {note.aktif ? "Aktif" : "Nonaktif"}
    </button>
  );
}

export function DeleteButton({ note, onClick }: { note: ShoppingNote; onClick: (note: ShoppingNote) => void }) {
  return (
    <button
      type="button"
      onClick={() => onClick(note)}
      aria-label={`Hapus ${note.namaBarang}`}
      title="Hapus barang"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 sm:h-9 sm:w-9"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

export function CustomerEditableCell({
  note,
  busy,
  onClick,
}: {
  note: ShoppingNote;
  busy: boolean;
  onClick: (note: ShoppingNote) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(note)}
      disabled={busy}
      aria-label={`Pilih pelanggan untuk ${note.namaBarang}`}
      className="flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left text-sm font-semibold text-slate-700 transition-colors hover:bg-brand-cream/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 disabled:cursor-wait"
    >
      {busy ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-brand-orange" /> : <span className="h-2 w-2 shrink-0 rounded-full bg-brand-orange/70" />}
      <span className={`min-w-0 flex-1 truncate ${note.pelanggan ? "" : "text-slate-400"}`}>
        {note.pelanggan?.nama || "Pilih pelanggan"}
      </span>
    </button>
  );
}
