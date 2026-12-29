// Menu titik tiga untuk aksi yang jarang dipakai, supaya halaman tidak penuh tombol.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, MoreHorizontal, type LucideIcon } from "lucide-react";

export interface ActionMenuItem {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  /** Contoh: "sm:hidden" untuk aksi yang hanya perlu di ponsel. */
  className?: string;
}

export function ActionMenu({ label, items, busy = false }: { label: string; items: ActionMenuItem[]; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, right: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.bottom + 6, right: Math.max(8, document.documentElement.clientWidth - rect.right) });
    setOpen(previous => !previous);
  };
  const enabledItems = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") || [])].filter(item => item.offsetParent !== null || item.getClientRects().length > 0);

  useLayoutEffect(() => {
    if (open) enabledItems()[0]?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
      return;
    }
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const list = enabledItems();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    list[(index + step + list.length) % list.length]?.focus();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-11 w-11 items-center justify-center rounded-input text-slate-600 transition-colors hover:bg-slate-100 hover:text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy/40 sm:h-9 sm:w-9"
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <MoreHorizontal className="h-5 w-5" aria-hidden />}
      </button>
      {/* Lewat portal: header memakai backdrop-blur, jadi menu di dalamnya bisa tertutup isi halaman. */}
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          style={position}
          className="fixed z-[70] min-w-[220px] rounded-card border border-surface-border bg-surface-card p-1.5 shadow-card-hover"
        >
          {items.map(({ label: text, icon: Icon, onSelect, disabled, className = "" }) => (
            <button
              key={text}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => { setOpen(false); buttonRef.current?.focus(); onSelect(); }}
              className={`flex min-h-11 w-full items-center gap-3 rounded-input px-3 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:bg-slate-100 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
            >
              <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              {text}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
