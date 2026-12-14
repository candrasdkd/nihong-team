import { useMemo } from "react";
import { Customer, DepartureSchedule, ExtendedOrder, PreOrder } from "../../types";
import { convertPreOrderToOrder } from "../../services/preOrdersFirebase";
import { OrderFormModal, type OrderFormPrefill } from "../Order/OrderFormModal";

/**
 * Memindahkan booking ke pesanan lewat form pesanan yang sudah terisi dari booking:
 * pelanggan, barang, berat, rute, dan fee jastiper dari jadwal. Admin tinggal
 * melengkapi harga di kalkulator sebelum menyimpan, jadi tidak ada lagi pesanan Rp 0.
 */
export function ConvertPreOrderModal({
  preOrder,
  schedule,
  customers,
  onClose,
  onConverted,
}: {
  preOrder: PreOrder;
  schedule?: DepartureSchedule | null;
  customers: Customer[];
  onClose: () => void;
  onConverted: (orderId: string) => void;
}) {
  const prefill = useMemo<OrderFormPrefill>(
    () => ({
      idPelanggan: preOrder.idPelanggan,
      namaPelanggan: preOrder.namaPelanggan,
      namaBarang: preOrder.items.map((i) => i.namaBarang.trim()).filter(Boolean),
      jumlahKg: Number(preOrder.totalKg || 0),
      pengiriman: preOrder.rute || schedule?.rute || "",
      catatan: preOrder.catatan || "",
      tarifModalIdr: Number(schedule?.hargaFeeJastiper || 0),
      kursJastiper: Number(schedule?.kursJastiper || 0),
    }),
    [preOrder, schedule]
  );

  async function handleSubmit(order: ExtendedOrder) {
    // ID dari form tidak ikut ditulis; dokumen pesanan baru mendapat ID sendiri.
    const { id: _formId, ...payload } = order;
    const orderId = await convertPreOrderToOrder(preOrder.id, {
      ...payload,
      namaPelanggan: String(payload.namaPelanggan || "").toUpperCase().trim(),
    });
    onConverted(orderId);
  }

  return (
    <OrderFormModal
      customers={customers}
      prefill={prefill}
      title="Pindahkan ke Pesanan"
      submitLabel="Simpan Pesanan"
      onClose={onClose}
      onSubmit={handleSubmit}
    />
  );
}
