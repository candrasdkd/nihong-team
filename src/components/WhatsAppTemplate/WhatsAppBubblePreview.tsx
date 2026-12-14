import { useMemo } from "react";
import { CheckCheck } from "lucide-react";

// ─── WA Bubble Message Renderer ─────────────────────────────────────────────
export function WhatsAppBubblePreview({
  text,
  customerName,
  phone,
}: {
  text: string;
  customerName?: string;
  phone?: string;
}) {
  const timeStr = useMemo(() => {
    return new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }, []);

  const lines = text.split("\n");

  return (
    <div className="rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm bg-[#E5DDD5]">
      {/* WhatsApp Header Simulation */}
      <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-100 text-[#075E54] flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
            NJ
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold leading-tight truncate">
              {customerName ? customerName : "Nihong Jastip Client"}
            </h4>
            <p className="text-[10px] text-emerald-200 font-medium truncate">
              {phone ? phone : "+62 (WhatsApp)"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-semibold bg-white/10 px-2 py-0.5 rounded-full text-emerald-100">
          <span>Preview Chat</span>
        </div>
      </div>

      {/* WhatsApp Chat Area */}
      <div className="p-3 sm:p-4 min-h-[220px] max-h-[420px] overflow-y-auto space-y-2 bg-[radial-gradient(#d4cbbe_1px,transparent_1px)] [background-size:16px_16px]">
        {/* Date separator */}
        <div className="flex justify-center my-1">
          <span className="text-[10px] font-bold text-slate-600 bg-white/80 shadow-xs px-2.5 py-0.5 rounded-full backdrop-blur-xs">
            Hari ini
          </span>
        </div>

        {/* Chat Bubble (Outgoing) */}
        <div className="flex justify-end">
          <div className="relative max-w-[92%] sm:max-w-[85%] bg-[#DCF8C6] text-slate-900 rounded-2xl rounded-tr-xs p-3 shadow-[0_1px_2px_rgba(0,0,0,0.13)] border border-emerald-200/40">
            <div className="text-xs sm:text-[13px] leading-relaxed space-y-1 font-sans">
              {lines.map((line, idx) => {
                if (!line.trim()) {
                  return <div key={idx} className="h-1.5" />;
                }

                // Parse bold (*bold*) and italic (_italic_)
                const parts = line.split(/(\*[^*]+\*|_[^_]+_)/g);
                return (
                  <p key={idx} className="break-words">
                    {parts.map((part, pIdx) => {
                      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
                        return (
                          <strong key={pIdx} className="font-extrabold text-slate-950">
                            {part.slice(1, -1)}
                          </strong>
                        );
                      }
                      if (part.startsWith("_") && part.endsWith("_") && part.length > 2) {
                        return (
                          <em key={pIdx} className="italic">
                            {part.slice(1, -1)}
                          </em>
                        );
                      }
                      return part;
                    })}
                  </p>
                );
              })}
            </div>

            {/* Timestamp & read receipts */}
            <div className="flex items-center justify-end gap-1 mt-1.5 pt-0.5 text-[9.5px] text-slate-500 font-medium select-none">
              <span>{timeStr}</span>
              <CheckCheck size={13} className="text-[#34B7F1]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
