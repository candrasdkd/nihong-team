import assert from 'node:assert/strict';
import test from 'node:test';
import { ledgerHarness } from './helpers/ledger-harness.mjs';

const order = (extra = {}) => ({ no: 'ORD-1', tanggal: '2026-09-17', idPelanggan: 'customer-1', namaPelanggan: 'HUSIN', namaBarang: 'Barang', jumlahKg: 1, hargaJastip: 1490000, hargaJastipMarkup: 1593000, hargaOngkir: 0, hargaOngkirMarkup: 955000, status: 'Belum Membayar', tipeNominal: 'IDR', ...extra });
const setup = () => { const h = ledgerHarness(); return { ...h, orders: h.load('src/services/ordersFirebase.ts') }; };

test('saving an order uses both marked-up prices for its bill and aggregates', async () => {
  const h = setup();
  const id = await h.orders.createOrder(order(), 100000);
  assert.equal(h.records.get(`orders/${id}`).totalPembayaran, 2548000);
  assert.equal(h.records.get('orders_monthly_summaries/2026-09').revenueIdr, 2548000);
  assert.equal(h.records.get('customer/customer-1').totalSpendIdr, 2548000);
});

// Pesanan lama menyimpan nominal DP/pelunasan yang sekarang tidak dicatat lagi.
const seedOldPayment = async (h, payment) => {
  const id = await h.orders.createOrder(order(), 100000);
  h.seed(`orders/${id}`, { ...h.records.get(`orders/${id}`), ...payment });
  return id;
};

test('new orders do not store DP or settlement fields', async () => {
  const h = setup();
  const id = await h.orders.createOrder(order({ dpNominal: 300000, pelunasanNominal: 100000 }), 100000);
  assert.deepEqual(Object.keys(h.records.get(`orders/${id}`)).filter(key => /^(dp|pelunasan)/.test(key)), []);
});

test('status follows the form, and editing keeps the payment stored on old orders', async () => {
  const h = setup();
  const id = await seedOldPayment(h, { dpNominal: 300000, dpMetode: 'Transfer', status: 'DP Terbayar' });
  await h.orders.updateOrder(id, order({ namaBarang: 'Nama baru', status: 'Selesai' }), 100000);
  const saved = h.records.get(`orders/${id}`);
  assert.equal(saved.namaBarang, 'Nama baru');
  assert.equal(saved.status, 'Selesai');
  assert.equal(saved.dpNominal, 300000);
  assert.equal(saved.dpMetode, 'Transfer');
});

test('general edits reject a stale revision and changing currency on old orders with a payment', async () => {
  const h = setup();
  const id = await seedOldPayment(h, { dpNominal: 300000, status: 'DP Terbayar' });
  const stale = h.records.get(`orders/${id}`);
  await assert.rejects(h.orders.updateOrder(id,{...stale,tipeNominal:'JPY'},100000),/Mata uang/);
  await h.orders.updateOrder(id,{...stale,namaBarang:'Diubah HP lain'},100000,{expectedRevision:stale.revision});
  await assert.rejects(h.orders.updateOrder(id,stale,100000,{expectedRevision:stale.revision}),/berubah/);
});

test('moving an order updates both actual customer records and both monthly totals', async () => {
  const h = setup();
  const id=await h.orders.createOrder(order(),100000);
  await h.orders.updateOrder(id,order({idPelanggan:'customer-2',tanggal:'2026-10-01'}),100000);
  assert.equal(h.records.get('customer/customer-1').orderCount,0);
  assert.equal(h.records.get('customer/customer-2').totalSpendIdr,2548000);
  assert.equal(h.records.get('orders_monthly_summaries/2026-09').revenueIdr,0);
  assert.equal(h.records.get('orders_monthly_summaries/2026-10').revenueIdr,2548000);
  assert.equal(h.entries('customers').length,0);
});
