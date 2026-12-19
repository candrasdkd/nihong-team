import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

/** Pil status di header ponsel: "Live" saat terhubung, "Offline" saat jaringan putus. */
export function ConnectionBadge() {
  const online = useOnlineStatus();

  if (!online) {
    return (
      <div
        role="status"
        className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-amber-800"
      >
        <WifiOff size={10} strokeWidth={3} />
        Offline
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      Live
    </div>
  );
}
