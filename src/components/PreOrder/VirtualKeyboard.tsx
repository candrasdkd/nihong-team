import React, { useEffect, useState } from "react";
import { X, Check } from "lucide-react";

// ─── Virtual Keyboard ─────────────────────────────────────────────────────────

export function VirtualKeyboard({
  inputEl,
  onClose,
}: {
  inputEl: HTMLInputElement | HTMLTextAreaElement;
  onClose: () => void;
}) {
  const [layout, setLayout] = useState<"lowercase" | "uppercase" | "symbols">("lowercase");
  const [currentVal, setCurrentVal] = useState(inputEl.value);

  // Sync display with the real input value
  useEffect(() => {
    const handler = () => setCurrentVal(inputEl.value);
    inputEl.addEventListener("input", handler);
    return () => inputEl.removeEventListener("input", handler);
  }, [inputEl]);

  const isNumeric = inputEl.type === "number" || inputEl.inputMode === "decimal" || inputEl.inputMode === "numeric" || (inputEl as HTMLElement).dataset.keyboardType === "numeric";

  const applyValue = (newVal: string) => {
    const nativeInputSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
    const nativeTextAreaSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")?.set;
    const setter = inputEl.tagName === "TEXTAREA" ? nativeTextAreaSetter : nativeInputSetter;
    if (setter) {
      setter.call(inputEl, newVal);
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      inputEl.value = newVal;
    }
  };

  const handleKeyPress = (actualChar: string, e: React.MouseEvent) => {
    e.preventDefault();
    const val = inputEl.value;

    if (actualChar === "BACKSPACE") {
      applyValue(val.slice(0, -1));
    } else if (actualChar === "SHIFT") {
      setLayout(prev => prev === "lowercase" ? "uppercase" : "lowercase");
    } else if (actualChar === "SYMBOLS") {
      setLayout("symbols");
    } else if (actualChar === "ALPHA") {
      setLayout("lowercase");
    } else if (actualChar === "DONE") {
      const enterEvent = new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      });
      inputEl.dispatchEvent(enterEvent);

      // Check if focus shifted to a new element (e.g. new item row was focused)
      setTimeout(() => {
        const active = document.activeElement;
        if (active && active !== inputEl && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
          // Focus shifted, keep keyboard open for the new input
        } else {
          inputEl.blur();
          onClose();
        }
      }, 50);
    } else if (actualChar === "CLEAR") {
      applyValue("");
    } else {
      // actualChar is the real character to insert (space, letter, number, symbol)
      const newVal = val + actualChar;
      applyValue(newVal);
      if (layout === "uppercase") setLayout("lowercase");
    }
  };

  const fieldLabel = inputEl.placeholder || inputEl.getAttribute("aria-label") || "Input";

  const renderDisplay = () => (
    <div className="px-3 pb-2">
      <p className="text-[8px] font-extrabold text-slate-500 uppercase tracking-widest mb-1 px-0.5">{fieldLabel}</p>
      <div className="flex items-center gap-2 bg-slate-800 rounded-xl px-3 py-2 min-h-[36px]">
        <div className="flex-1 min-w-0">
          {currentVal ? (
            <span className="text-white text-sm font-semibold leading-snug break-all">
              {currentVal}
              <span className="inline-block w-0.5 h-4 bg-rose-400 ml-0.5 animate-pulse rounded-full align-middle" />
            </span>
          ) : (
            <span className="text-slate-500 text-xs font-semibold italic">
              {fieldLabel}...
              <span className="inline-block w-0.5 h-3.5 bg-slate-600 ml-0.5 animate-pulse rounded-full align-middle" />
            </span>
          )}
        </div>
        {currentVal && (
          <button
            onMouseDown={(e) => handleKeyPress("CLEAR", e)}
            className="shrink-0 w-5 h-5 rounded-full bg-slate-700 hover:bg-slate-600 flex items-center justify-center transition-colors"
          >
            <X size={10} className="text-slate-400" />
          </button>
        )}
      </div>
    </div>
  );

  const renderNumeric = () => (
    <div className="grid grid-cols-3 gap-1.5 max-w-sm mx-auto">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "."].map((key) => (
        <button
          key={key}
          onMouseDown={(e) => handleKeyPress(key, e)}
          className="h-9 bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-extrabold text-base rounded-lg shadow border border-white/5 transition-all flex items-center justify-center"
        >
          {key}
        </button>
      ))}
      <button
        onMouseDown={(e) => handleKeyPress("BACKSPACE", e)}
        className="h-9 bg-slate-700 hover:bg-slate-600 active:scale-95 text-slate-300 font-extrabold text-sm rounded-lg shadow border border-white/5 transition-all flex items-center justify-center"
      >
        ⌫
      </button>
      <button
        onMouseDown={(e) => handleKeyPress("DONE", e)}
        className="col-span-2 h-9 bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs rounded-lg shadow transition-all active:scale-95 flex items-center justify-center"
      >
        Selesai ✓
      </button>
    </div>
  );

  const renderQwerty = () => {
    // Each row: [displayLabel, actualChar]
    const rows: [string, string][][] = layout === "symbols"
      ? [
        [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["7", "7"], ["8", "8"], ["9", "9"], ["0", "0"]],
        [["-", "-"], ["/", "/"], [":", ";"], [";", ";"], ["(", "("], [")", ")"], ["$", "$"], ["&", "&"], ["@", "@"], ['"', '"']],
        [["abc", "ALPHA"], [".", "."], [",", ","], ["?", "?"], ["!", "!"], ["'", "'"], ["⌫", "BACKSPACE"]],
        [["⎵ Spasi", " "], ["Selesai ✓", "DONE"]],
      ]
      : [
        [["q", "q"], ["w", "w"], ["e", "e"], ["r", "r"], ["t", "t"], ["y", "y"], ["u", "u"], ["i", "i"], ["o", "o"], ["p", "p"]],
        [["a", "a"], ["s", "s"], ["d", "d"], ["f", "f"], ["g", "g"], ["h", "h"], ["j", "j"], ["k", "k"], ["l", "l"]],
        [["⇧", "SHIFT"], ["z", "z"], ["x", "x"], ["c", "c"], ["v", "v"], ["b", "b"], ["n", "n"], ["m", "m"], ["⌫", "BACKSPACE"]],
        [["123", "SYMBOLS"], ["⎵ Spasi", " "], ["Selesai ✓", "DONE"]],
      ];

    return (
      <div className="flex flex-col gap-1 max-w-xl mx-auto">
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="flex justify-center gap-1 w-full">
            {row.map(([displayLabel, actualChar]) => {
              let widthClass = "flex-1";
              let bgClass = "bg-slate-800 hover:bg-slate-700 text-white";
              let finalLabel = displayLabel;

              if (actualChar === "SHIFT") {
                widthClass = "w-11 shrink-0";
                bgClass = layout === "uppercase" ? "bg-rose-600 hover:bg-rose-500 text-white" : "bg-slate-700 text-slate-300";
              } else if (actualChar === "BACKSPACE") {
                widthClass = "w-11 shrink-0";
                bgClass = "bg-slate-700 text-slate-300";
              } else if (actualChar === "SYMBOLS" || actualChar === "ALPHA") {
                widthClass = "w-14 shrink-0";
                bgClass = "bg-slate-900 text-slate-400 text-[10px]";
              } else if (actualChar === " ") {
                widthClass = "flex-[3]";
              } else if (actualChar === "DONE") {
                widthClass = "w-20 shrink-0";
                bgClass = "bg-rose-600 hover:bg-rose-500 text-white text-[10px]";
              } else {
                // Regular letter: respect uppercase layout
                finalLabel = layout === "uppercase" ? displayLabel.toUpperCase() : displayLabel;
              }

              return (
                <button
                  key={actualChar + displayLabel}
                  onMouseDown={(e) => handleKeyPress(actualChar === "SHIFT" && layout === "uppercase" ? "SHIFT" : actualChar, e)}
                  className={`h-8 rounded-lg font-bold text-xs shadow transition-all active:scale-90 flex items-center justify-center border border-white/5 ${widthClass} ${bgClass}`}
                >
                  {finalLabel}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div data-vkeyboard="true" className="fixed inset-0 z-[99999] flex flex-col justify-end select-none">
      {/* Subtle backdrop blur overlay for the area above the keyboard */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          inputEl.blur();
          onClose();
        }}
        className="absolute inset-0 bg-slate-900/10 backdrop-blur-[1.5px]"
      />
      {/* Keyboard panel container */}
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="relative bg-slate-950/95 border-t border-white/10 pt-2 pb-3 shadow-2xl z-10"
      >
        {renderDisplay()}
        <div className="px-3">
          {isNumeric ? renderNumeric() : renderQwerty()}
        </div>
      </div>
    </div>
  );
}
