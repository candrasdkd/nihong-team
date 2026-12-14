import React, { useCallback, useRef, useEffect, useState, useMemo } from "react";

export type BookingColumnKey =
  | "number"
  | "selection"
  | "customer"
  | "weight"
  | "items"
  | "pic"
  | "notes"
  | "status"
  | "actions";

export type BookingColumn = {
  key: BookingColumnKey;
  label: string;
  defaultWidth: number;
  minWidth: number;
  rotatedWidth: string;
  align?: "left" | "center" | "right";
};

export const BOOKING_COLUMN_WIDTHS_STORAGE_KEY = "nihong:booking-detail:column-widths";

export const BOOKING_COLUMN_WIDTHS_VERSION_KEY = "nihong:booking-detail:column-widths-version";

export const BOOKING_COLUMN_WIDTHS_VERSION = 5;

export const BOOKING_COLUMNS: readonly BookingColumn[] = [
  { key: "number", label: "#", defaultWidth: 36, minWidth: 32, rotatedWidth: "4%", align: "center" },
  { key: "selection", label: "✓", defaultWidth: 40, minWidth: 36, rotatedWidth: "6%", align: "center" },
  { key: "customer", label: "Pelanggan", defaultWidth: 160, minWidth: 110, rotatedWidth: "20%" },
  { key: "weight", label: "Berat", defaultWidth: 112, minWidth: 80, rotatedWidth: "11%" },
  { key: "items", label: "Barang", defaultWidth: 150, minWidth: 100, rotatedWidth: "12%" },
  { key: "pic", label: "PIC", defaultWidth: 112, minWidth: 80, rotatedWidth: "10%" },
  { key: "notes", label: "Catatan", defaultWidth: 160, minWidth: 100, rotatedWidth: "17%" },
  { key: "status", label: "Status", defaultWidth: 96, minWidth: 80, rotatedWidth: "10%", align: "center" },
  { key: "actions", label: "Aksi", defaultWidth: 154, minWidth: 120, rotatedWidth: "10%", align: "right" },
];

export type BookingColumnWidths = Record<BookingColumnKey, number>;

export function getDefaultBookingColumnWidths(): BookingColumnWidths {
  return BOOKING_COLUMNS.reduce((widths, column) => {
    widths[column.key] = column.defaultWidth;
    return widths;
  }, {} as BookingColumnWidths);
}

export function loadBookingColumnWidths(): BookingColumnWidths {
  const widths = getDefaultBookingColumnWidths();
  if (typeof window === "undefined") return widths;

  try {
    const saved = JSON.parse(
      window.localStorage.getItem(BOOKING_COLUMN_WIDTHS_STORAGE_KEY) || "{}",
    ) as Partial<BookingColumnWidths>;

    BOOKING_COLUMNS.forEach((column) => {
      const savedWidth = Number(saved[column.key]);
      if (Number.isFinite(savedWidth)) {
        widths[column.key] = Math.max(column.minWidth, savedWidth);
      }
    });

    const savedVersion = Number(
      window.localStorage.getItem(BOOKING_COLUMN_WIDTHS_VERSION_KEY) || 0,
    );
    if (savedVersion < BOOKING_COLUMN_WIDTHS_VERSION) {
      // Sinkronkan lebar kolom aksi saat jumlah tombol berubah.
      widths.actions = BOOKING_COLUMNS.find((column) => column.key === "actions")!.defaultWidth;
      window.localStorage.setItem(
        BOOKING_COLUMN_WIDTHS_VERSION_KEY,
        String(BOOKING_COLUMN_WIDTHS_VERSION),
      );
    }
  } catch {
    // Gunakan ukuran bawaan jika preferensi yang tersimpan tidak valid.
  }

  return widths;
}

export function useBookingColumnWidths() {
  const [columnWidths, setColumnWidths] = useState<BookingColumnWidths>(
    loadBookingColumnWidths,
  );
  const activeResizeCleanup = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        BOOKING_COLUMN_WIDTHS_STORAGE_KEY,
        JSON.stringify(columnWidths),
      );
    } catch {
      // Tabel tetap dapat dipakai jika penyimpanan browser tidak tersedia.
    }
  }, [columnWidths]);

  useEffect(() => () => activeResizeCleanup.current?.(), []);

  const startResizing = useCallback(
    (column: BookingColumn, event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      activeResizeCleanup.current?.();

      const startX = event.clientX;
      const startWidth = columnWidths[column.key];
      const previousCursor = document.body.style.cursor;
      const previousUserSelect = document.body.style.userSelect;

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const handlePointerMove = (pointerEvent: PointerEvent) => {
        const nextWidth = Math.max(
          column.minWidth,
          Math.round(startWidth + pointerEvent.clientX - startX),
        );
        setColumnWidths((current) =>
          current[column.key] === nextWidth
            ? current
            : { ...current, [column.key]: nextWidth },
        );
      };

      const stopResizing = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", stopResizing);
        window.removeEventListener("pointercancel", stopResizing);
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousUserSelect;
        activeResizeCleanup.current = null;
      };

      activeResizeCleanup.current = stopResizing;
      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", stopResizing);
      window.addEventListener("pointercancel", stopResizing);
    },
    [columnWidths],
  );

  const resetColumnWidth = useCallback((column: BookingColumn) => {
    setColumnWidths((current) => ({
      ...current,
      [column.key]: column.defaultWidth,
    }));
  }, []);

  const resetAllColumnWidths = useCallback(() => {
    setColumnWidths(getDefaultBookingColumnWidths());
  }, []);

  const tableWidth = useMemo(
    () => BOOKING_COLUMNS.reduce((total, column) => total + columnWidths[column.key], 0),
    [columnWidths],
  );

  return {
    columnWidths,
    tableWidth,
    startResizing,
    resetColumnWidth,
    resetAllColumnWidths,
  };
}

export function BookingTableColGroup({
  widths,
  isRotated,
}: {
  widths: BookingColumnWidths;
  isRotated: boolean;
}) {
  return (
    <colgroup>
      {BOOKING_COLUMNS.map((column) => (
        <col
          key={column.key}
          style={{ width: isRotated ? column.rotatedWidth : widths[column.key] }}
        />
      ))}
    </colgroup>
  );
}

export function ResizableBookingTableHeader({
  isRotated,
  onResizeStart,
  onResetWidth,
}: {
  isRotated: boolean;
  onResizeStart: (column: BookingColumn, event: React.PointerEvent<HTMLDivElement>) => void;
  onResetWidth: (column: BookingColumn) => void;
}) {
  return (
    <thead className="isolate border-b border-slate-300 bg-white">
      <tr
        className="bg-white text-slate-500 font-bold uppercase tracking-wider select-none"
        style={{ fontSize: "calc(var(--table-fs) - 1px)" }}
      >
        {BOOKING_COLUMNS.map((column) => (
          <th
            key={column.key}
            className={`sticky top-0 z-30 px-2 py-2 shadow-[0_1px_0_#cbd5e1] ${column.key === "number" ? "bg-slate-100" : "bg-white"
              } ${column.key === "actions" ? "" : "border-r border-slate-200"} ${column.align === "center"
                ? "text-center"
                : column.align === "right"
                  ? "text-right"
                  : "text-left"
              }`}
          >
            {column.label}
            {!isRotated && (
              <div
                role="separator"
                aria-label={`Ubah lebar kolom ${column.label}`}
                aria-orientation="vertical"
                onPointerDown={(event) => onResizeStart(column, event)}
                onDoubleClick={() => onResetWidth(column)}
                className="group absolute -right-1 top-0 bottom-0 z-30 flex w-3 cursor-col-resize touch-none items-center justify-center"
                title="Tarik untuk mengubah lebar · klik dua kali untuk reset"
              >
                <span className="h-full w-px bg-slate-200 transition-all group-hover:w-0.5 group-hover:bg-rose-500" />
              </div>
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}
