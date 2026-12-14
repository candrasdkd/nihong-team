import React, { useCallback, useRef, useEffect, useState } from "react";
import { EditingCell } from "../../hooks/usePreOrderDetail";

// ─── Inline Editable Cell ────────────────────────────────────────────────────

export function EditableCell({
  value,
  poId,
  field,
  type = "text",
  editingCell,
  onStartEdit,
  onSave,
  className = "",
  style,
  isRotated = false,
}: {
  value: string | number;
  poId: string;
  field: EditingCell["field"];
  type?: "text" | "number";
  editingCell: EditingCell | null;
  onStartEdit: (cell: EditingCell) => void;
  onSave: (poId: string, field: EditingCell["field"], value: string) => void;
  className?: string;
  style?: React.CSSProperties;
  isRotated?: boolean;
}) {
  const isEditing = editingCell?.poId === poId && editingCell?.field === field;
  const [localVal, setLocalVal] = useState(String(value ?? ""));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      setLocalVal(String(value ?? ""));
      setTimeout(() => inputRef.current?.select(), 10);
    }
  }, [isEditing, value]);

  const commit = useCallback(() => {
    onSave(poId, field, localVal);
  }, [poId, field, localVal, onSave]);

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type={type}
        value={localVal}
        onChange={(e) => setLocalVal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") onSave(poId, field, String(value));
        }}
        style={style}
        className="w-full min-w-0 px-1.5 py-0.5 border-2 border-rose-400 rounded outline-none font-semibold text-slate-800 bg-rose-50/50 focus:bg-white transition-all"
        step={type === "number" ? "0.1" : undefined}
      />
    );
  }

  return (
    <div
      onClick={() => onStartEdit({ poId, field })}
      style={style}
      className={`cursor-pointer group/cell flex items-center gap-1 min-h-[22px] rounded px-1 py-0.5 hover:bg-rose-50 hover:ring-1 hover:ring-rose-200 transition-all ${className}`}
      title="Klik untuk edit"
    >
      <span className={`flex-1 ${isRotated ? "truncate" : "break-words whitespace-normal leading-tight"}`}>{value ?? "—"}</span>
    </div>
  );
}
