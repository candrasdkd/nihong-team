import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { ledgerHarness } from './helpers/ledger-harness.mjs';

const h = ledgerHarness();
const utils = h.load('src/utils/orders.ts');
const order = (extra = {}) => ({ id: '1', no: 'ORD-1', idPelanggan: 'c1', namaPelanggan: 'SAMA', tanggal: '2026-09-17', namaBarang: 'Barang', jumlahKg: 1, hargaJastipMarkup: 1000000, hargaOngkirMarkup: 0, dpNominal: 300000, status: 'DP Terbayar', ...extra });

test('a combined invoice subtracts old recorded payments and treats Selesai orders as paid', () => {
  const result = utils.summarizeInvoice([order(), order({id:'2'})], 0);
  assert.equal(result.subtotal, 2000000);
  assert.equal(result.paid, 600000);
  assert.equal(result.remaining, 1400000);
  const done = utils.summarizeInvoice([order({dpNominal:undefined,status:'Selesai'})],0);
  assert.equal(done.paid,1000000);
  assert.equal(done.remaining,0);
  const mixed = utils.summarizeInvoice([order({dpNominal:undefined,status:'Selesai'}),order({id:'2',dpNominal:undefined,status:'Belum Membayar'})],0);
  assert.equal(mixed.paid,1000000);
  assert.equal(mixed.remaining,1000000);
});

test('invoice selection rejects different currencies and different IDs with identical names', () => {
  assert.match(utils.invoiceSelectionError([order(), order({id:'2',tipeNominal:'JPY'})]), /mata uang/i);
  assert.throws(() => utils.summarizeInvoice([order(),order({tipeNominal:'JPY'})],0));
  assert.match(utils.invoiceSelectionError([order(), order({id:'2',idPelanggan:'c2'})]), /pelanggan/i);
  assert.equal(utils.invoiceSelectionError([order(),order({id:'2',namaPelanggan:'Nama diganti'})]),null);
});

test('legacy customer names resolve only when unique; a supplied ID always takes precedence', () => {
  const customers = [{id:'c1',nama:'SAMA'},{id:'c2',nama:'SAMA'}];
  assert.equal(utils.resolveOrderCustomer(order(),customers).id,'c1');
  assert.equal(utils.resolveOrderCustomer(order({idPelanggan:''}),customers),undefined);
  assert.equal(utils.resolveOrderCustomer(order({idPelanggan:'gone'}),customers),undefined);
  assert.equal(utils.resolveOrderCustomer(order({idPelanggan:'',namaPelanggan:' sama '}),customers.slice(0,1)).id,'c1');
});

test('recap keeps rupiah and yen separate and subtracts both payment fields', () => {
  const recap = utils.buildUnpaidRecap([order({dpNominal:300000,pelunasanNominal:200000}),order({id:'2',tipeNominal:'JPY',hargaJastipMarkup:10000,dpNominal:2000})],0,new Date(2026,8,17));
  assert.match(recap,/IDR:.*500\.000/);
  assert.match(recap,/JPY:.*8,000/);
  assert.doesNotMatch(recap,/508\.000/);
  const plain = utils.buildUnpaidRecap([order({dpNominal:undefined}),order({id:'2',dpNominal:undefined,status:'Belum Membayar'})],0,new Date(2026,8,17));
  assert.match(plain,/Tagihan: .*1\.000\.000 \(sudah DP\)/);
  assert.doesNotMatch(plain,/Terbayar|Sisa/);
});

test('overpayment on one order does not silently settle another order in a combined invoice', () => {
  const invoice = utils.summarizeInvoice([order({dpNominal:1500000}),order({id:'2',dpNominal:0})],0);
  assert.equal(invoice.remaining,1000000);
});

test('orders hook loads 15-row Firestore pages and searches the full filtered dataset on demand', async () => {
  const db = ledgerHarness();
  for(let i=0;i<320;i++) db.seed(`orders/${i}`,order({id:String(i),no:`ORD-${i}`,namaBarang:i===300?'Barang langka':'Barang'}));
  const service = db.load('src/services/ordersFirebase.ts');
  const states = []; let cursor = 0; const effects = []; const exports = {};
  const react = {
    useState: initial => {const index=cursor++;if(!(index in states)) states[index]=typeof initial==='function'?initial():initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];},
    useRef: initial => {const index=cursor++;if(!(index in states)) states[index]={current:initial};return states[index];},
    useCallback: fn=>fn,
    useMemo: fn=>fn(),
    useEffect: fn=>effects.push(fn),
  };
  const source = ts.transpileModule(readFileSync('src/hooks/useOrdersQuery.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const window = { setTimeout(callback){ callback(); return 1; }, clearTimeout(){}, addEventListener(){}, removeEventListener(){} };
  vm.runInNewContext(source,{exports,window,URLSearchParams,console,require:name=>name==='react'?react:name==='react-router-dom'?{useSearchParams:()=>[new URLSearchParams(),()=>{}]}:name.endsWith('ordersFirebase')?service:name.endsWith('/orders')?utils:db.load('src/utils/orderPricing.ts')});
  const render=()=>{cursor=0;effects.length=0;return exports.useOrdersQuery({unitPrice:0});};
  render();for(const effect of [...effects]) effect();
  await new Promise(resolve=>setImmediate(resolve));
  let state=render();
  assert.equal(state.sortedOrders.length,15);
  assert.equal(state.metrics.totalOrders,15);
  assert.equal(state.displayedOrders.length,15);
  assert.equal(state.hasMore,true);
  assert.equal(db.queries[0].constraints.find(constraint=>constraint.count)?.count,16);
  await state.loadMore();
  state=render();
  assert.equal(state.sortedOrders.length,30);
  assert.equal(state.displayedOrders.length,30);
  assert.equal(new Set(state.sortedOrders.map(row=>row.id)).size,30);

  state.setQ('Barang langka');state=render();
  effects[1]();
  state=render();
  effects[3]();
  await new Promise(resolve=>setImmediate(resolve));
  state=render();
  assert.equal(state.sortedOrders.length,1);
  assert.equal(state.sortedOrders[0].no,'ORD-300');
});

test('orders pagination keeps name ordering while applying date ranges and status filters', async () => {
  const db = ledgerHarness();
  for (let i = 0; i < 22; i++) {
    db.seed(`orders/order-${String(i).padStart(2, '0')}`, order({
      id: `order-${String(i).padStart(2, '0')}`,
      namaPelanggan: `Pelanggan ${String(i).padStart(2, '0')}`,
      tanggal: i < 20 ? '2026-09-17' : '2026-10-01',
      status: i === 19 ? 'Selesai' : 'DP Terbayar',
    }));
  }
  const service = db.load('src/services/ordersFirebase.ts');
  const filters = {
    status: 'DP Terbayar', fromInput: '2026-09-01', toInput: '2026-09-30',
    sortBy: 'namaPelanggan', sortOrder: 'asc',
  };
  const first = await service.getOrdersPage(filters, 15);
  const second = await service.getOrdersPage(filters, 15, first.cursor);
  const rows = [...first.rows, ...second.rows];
  assert.equal(first.rows.length, 15);
  assert.equal(first.hasMore, true);
  assert.equal(second.rows.length, 4);
  assert.equal(second.hasMore, false);
  assert.ok(rows.every(row => row.status === 'DP Terbayar' && row.tanggal === '2026-09-17'));
  assert.deepEqual(rows.map(row => row.namaPelanggan), rows.map(row => row.namaPelanggan).slice().sort());
  assert.ok(db.queries[0].constraints.some(constraint => constraint.count === 16));
  assert.ok(db.queries[1].constraints.some(constraint => constraint.cursor));
});

test('summarizeSelectedProfit sums profit, revenue, and weight separated by currency', () => {
  const summary = utils.summarizeSelectedProfit([
    order({ id: '1', jumlahKg: 2, hargaJastip: 100000, hargaJastipMarkup: 150000, hargaOngkir: 200000, hargaOngkirMarkup: 300000 }),
    order({ id: '2', jumlahKg: 1.5, hargaJastip: 50000, hargaJastipMarkup: 80000, hargaOngkir: 100000, hargaOngkirMarkup: 150000 }),
    order({ id: '3', tipeNominal: 'JPY', jumlahKg: 1, hargaJastip: 1000, hargaJastipMarkup: 1500, hargaOngkir: 1000, hargaOngkirMarkup: 1400 }),
  ], 0);
  assert.equal(summary.count, 3);
  assert.equal(summary.totalKg, 4.5);
  assert.equal(summary.profitIdr, 230000);
  assert.equal(summary.revenueIdr, 680000);
  assert.equal(summary.profitJpy, 900);
  assert.equal(summary.revenueJpy, 2900);
  assert.equal(summary.hasIdr, true);
  assert.equal(summary.hasJpy, true);
});

test('filterOrders filters by currency (IDR and JPY)', () => {
  const rows = [
    order({ id: 'idr-explicit', tipeNominal: 'IDR' }),
    order({ id: 'idr-legacy', tipeNominal: undefined }),
    order({ id: 'jpy-1', tipeNominal: 'JPY' }),
  ];
  assert.deepEqual(utils.filterOrders(rows, { currency: 'JPY' }).map(r => r.id), ['jpy-1']);
  assert.deepEqual(utils.filterOrders(rows, { currency: 'IDR' }).map(r => r.id), ['idr-explicit', 'idr-legacy']);
  assert.equal(utils.filterOrders(rows, { currency: '' }).length, 3);
});

test('sumStoredProfitByCurrency keeps yen profit out of the rupiah total', () => {
  const result = utils.sumStoredProfitByCurrency([
    { tipeNominal: 'IDR', totalKeuntungan: 100000 },
    { totalKeuntungan: 50000 },
    { tipeNominal: 'JPY', totalKeuntungan: 5000 },
    { tipeNominal: 'JPY', totalKeuntungan: 'bukan angka' },
    { tipeNominal: 'IDR' },
  ]);
  assert.equal(result.profitIdr, 150000);
  assert.equal(result.profitJpy, 5000);
  assert.equal(result.jpyCount, 2);
});

test('order items: one per line, legacy single-line lists split, quantity separated from the name', () => {
  assert.equal(utils.parseOrderItems(null).length, 0);
  assert.equal(utils.parseOrderItems('Tas (x1)\n\n Sepatu (x2) ').join('|'), 'Tas (x1)|Sepatu (x2)');
  assert.equal(utils.parseOrderItems('Tas (x1) Sepatu (x2)').join('|'), 'Tas (x1)|Sepatu (x2)');
  const split = utils.splitItemQuantity('Tas (kulit) (x12)');
  assert.equal(split.name, 'Tas (kulit)');
  assert.equal(split.quantity, 12);
  assert.equal(utils.splitItemQuantity('Tas (kulit)').quantity, null);
});

test('weight and route are written for reading', () => {
  assert.equal(utils.formatOrderKg(3.5), '3,5 kg');
  assert.equal(utils.formatOrderKg(2), '2 kg');
  assert.equal(utils.formatOrderRoute('JEPANG - INDO'), 'Jepang - Indo');
  assert.equal(utils.formatOrderRoute(undefined), '');
});
