import { DeliveryAddressBatchPrintItem } from "../../utils/deliveryAddress";

// ─── Component ───────────────────────────────────────────────────────────────

export function PrintReviewMessage({ items }: { items: DeliveryAddressBatchPrintItem[] }) {
  const incomplete = items.filter((item) => item.incomplete);
  const shown = incomplete.slice(0, 8);
  return (
    <div className="text-left">
      <p>
        {incomplete.length} dari {items.length} label belum punya alamat lengkap. Label tersebut
        tetap dicetak dengan tanda <b className="text-red-600">ALAMAT BELUM LENGKAP</b>.
      </p>
      <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
        {shown.map((item) => (
          <li key={item.bookingLabel}>{item.bookingLabel}</li>
        ))}
        {incomplete.length > shown.length && (
          <li className="font-semibold text-amber-700">dan {incomplete.length - shown.length} lainnya</li>
        )}
      </ul>
    </div>
  );
}
