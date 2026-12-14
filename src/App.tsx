import React, { Suspense } from "react";
import { PageSkeleton } from "./components/ui/Skeleton";

// Halaman publik (tanpa login) dan aplikasi admin dimuat terpisah:
// pelanggan yang membuka link publik tidak perlu mengunduh Auth & halaman admin.
const SharedPreOrderPage = React.lazy(() => import("./pages/SharedPreOrderPage").then(m => ({ default: m.SharedPreOrderPage })));
const SharedLedgerPage = React.lazy(() => import("./pages/SharedLedgerPage").then(m => ({ default: m.SharedLedgerPage })));
const SharedDeliveryAddressPage = React.lazy(() => import("./pages/SharedDeliveryAddressPage").then(m => ({ default: m.SharedDeliveryAddressPage })));
const SharedBookingProductsPage = React.lazy(() => import("./pages/SharedBookingProductsPage").then(m => ({ default: m.SharedBookingProductsPage })));
const AdminApp = React.lazy(() => import("./AdminApp"));

export default function App() {
  // 🔗 Detect share link — render standalone page without auth
  const searchParams = new URLSearchParams(window.location.search);
  const shareScheduleId = searchParams.get("share");
  const shareLedger = searchParams.get("share_ledger");
  const deliveryShareToken = searchParams.get("delivery");
  const productShareToken = searchParams.get("products");

  if (productShareToken !== null) {
    return <Suspense fallback={<PageSkeleton />}><SharedBookingProductsPage shareToken={productShareToken} /></Suspense>;
  }

  if (deliveryShareToken) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <SharedDeliveryAddressPage shareToken={deliveryShareToken} />
      </Suspense>
    );
  }

  if (shareScheduleId) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <SharedPreOrderPage scheduleId={shareScheduleId} />
      </Suspense>
    );
  }

  if (shareLedger) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <SharedLedgerPage token={shareLedger} />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminApp />
    </Suspense>
  );
}
