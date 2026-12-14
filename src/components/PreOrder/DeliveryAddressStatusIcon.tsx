import { CheckCircle2, AlertCircle } from "lucide-react";

export function DeliveryAddressStatusIcon({
  complete,
  country,
}: {
  complete: boolean;
  country: "indonesia" | "japan";
}) {
  const destination = country === "japan" ? "Jepang" : "Indonesia";
  const label = complete ? "Alamat terisi" : "Alamat belum lengkap";

  return (
    <span
      aria-label={`${label} untuk pengiriman ${destination}`}
      title={`${label} untuk pengiriman ${destination}`}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${complete
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700"
        }`}
    >
      {complete
        ? <CheckCircle2 size={10} strokeWidth={2.75} />
        : <AlertCircle size={10} strokeWidth={2.75} />}
      <span className="sr-only">{label}</span>
    </span>
  );
}
