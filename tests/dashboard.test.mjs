import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardHarness, nodes, textOf } from './helpers/dashboard-harness.mjs';

const order = (id, tanggal, extra = {}) => ({ id, tanggal, namaPelanggan: id, namaBarang: 'Barang', status: 'Selesai', tipeNominal: 'IDR', hargaJastip: 0, hargaOngkir: 0, hargaJastipMarkup: 100, hargaOngkirMarkup: 0, ...extra });
// Kartu dicari lewat nama komponennya, lalu yang diperiksa adalah teks yang benar-benar tampil.
const card = (tree, name) => nodes(tree, n => n.type?.name === name)[0];
const text = (tree, name) => textOf(card(tree, name)).replace(/\s+/g, ' ');
// Angka omset dan laba saja, tanpa tabel grafik di bawahnya.
const figure = (tree, label) => textOf(nodes(card(tree, 'FinanceCard'), n => n.type?.name === 'Figure' && n.props.label === label)[0]).replace(/\s+/g, ' ');
async function loaded(h, period) { h.render(period); await new Promise(resolve=>setImmediate(resolve)); h.flush(); return h.render(); }

test('30 days includes today and its preceding 29 dates, excludes older and future orders', async () => {
 const h=dashboardHarness({orders:[order('old','2026-08-01'),order('edge','2026-08-20'),order('today','2026-09-18'),order('future','2026-09-19')]});
 const tree=await loaded(h,'30d');
 assert.match(text(tree,'OrderStatusCard'),/2 pesanan pada periode ini/);
});

test('3 and 12 month windows include exactly their calendar months through today', async () => {
 const orders=[order('year-old','2025-09-20'),order('oct','2025-10-01'),order('june','2026-06-30'),order('july','2026-07-01'),order('today','2026-09-18'),order('future','2026-09-30')];
 const h=dashboardHarness({orders});
 assert.match(text(await loaded(h,'3m'),'OrderStatusCard'),/2 pesanan pada periode ini/);
 assert.match(text(await loaded(h,'12m'),'OrderStatusCard'),/4 pesanan pada periode ini/);
});

test('status totals share the selected period, but active orders count unpaid bills from every period', async () => {
 const h=dashboardHarness({orders:[order('outside','2025-01-01',{status:'Belum Membayar'}),order('unpaid','2026-09-01',{status:'Belum Membayar',hargaJastipMarkup:150000}),order('dp','2026-09-02',{status:'DP Terbayar'}),order('done','2026-09-03')]});
 const tree=await loaded(h,'30d');
 assert.match(text(tree,'ReceivableCard'),/3 pesanan belum lunas/);
 assert.match(text(tree,'ReceivableCard'),/Belum dibayar sama sekali.*150\.100/);
 assert.match(text(tree,'OrderStatusCard'),/DP terbayar 1/);
 assert.match(text(tree,'OrderStatusCard'),/33 ?% selesai/);
});

test('profit card preserves a loss in IDR alongside positive profit in JPY', async () => {
 const h=dashboardHarness({orders:[order('idr','2026-09-01',{hargaJastip:200100}),order('jpy','2026-09-01',{tipeNominal:'JPY',hargaJastipMarkup:1000})]});
 const tree=await loaded(h,'30d');const laba=figure(tree,'Laba kotor');
 assert.match(laba,/-.*200\.000/);
 assert.match(laba,/[¥￥] ?1[.,]000/);
});

test('currency control switches the actual chart series to JPY', async () => {
 const h=dashboardHarness({orders:[order('yen','2026-09-01',{tipeNominal:'JPY'}),order('idr','2026-09-02')]});
 const series=t=>nodes(t,n=>n.type==='Bar').map(n=>n.props.dataKey);
 let tree=await loaded(h,'30d');
 assert.deepEqual(series(tree),['revIdr','profIdr']);
 const yen=nodes(tree,n=>n.type==='button'&&textOf(n).includes('Yen'))[0];
 assert.ok(yen,'chart must offer a yen view');yen.props.onClick();tree=h.render();
 assert.deepEqual(series(tree),['revJpy','profJpy']);
});

test('a period with only yen orders charts yen right away, without an empty rupiah chart', async () => {
 const h=dashboardHarness({orders:[order('yen','2026-09-01',{tipeNominal:'JPY'})]});
 const tree=await loaded(h,'30d');
 assert.deepEqual(nodes(tree,n=>n.type==='Bar').map(n=>n.props.dataKey),['revJpy','profJpy']);
 assert.equal(nodes(tree,n=>n.props?.['aria-label']==='Mata uang grafik').length,0);
});

test('30 days are charted per day and longer periods per month, without losing any amount', async () => {
 const orders=[order('edge','2026-08-20'),order('a','2026-09-01'),order('b','2026-09-01',{hargaJastipMarkup:250}),order('today','2026-09-18')];
 const buckets=t=>card(t,'FinanceCard').props.buckets;
 const h=dashboardHarness({orders});
 const daily=buckets(await loaded(h,'30d'));
 assert.equal(daily.length,30);
 assert.deepEqual([daily[0].key,daily.at(-1).key],['2026-08-20','2026-09-18']);
 assert.equal(daily.find(b=>b.key==='2026-09-01').revIdr,350);
 assert.equal(daily.reduce((sum,b)=>sum+b.revIdr,0),550);
 const monthly=buckets(await loaded(h,'3m'));
 assert.deepEqual([...monthly.map(b=>b.key)],['2026-07','2026-08','2026-09']);
 assert.equal(monthly.reduce((sum,b)=>sum+b.revIdr,0),550);
});

test('recent order status follows a remote payment update without refreshing monthly summaries', async () => {
 const unpaid=order('PAYMENT','2026-09-18',{status:'Belum Membayar'});
 const h=dashboardHarness({orders:[unpaid]});
 let tree=await loaded(h,'30d');
 h.update([{...unpaid,status:'Selesai',pelunasanNominal:100}]);tree=h.render();
 const badges=nodes(tree,n=>n.type==='StatusPill').map(n=>n.props.status);
 assert.ok(badges.includes('Selesai'),JSON.stringify(badges));
});

test('loading and read failure never masquerade as an empty database; retry can recover', async () => {
 const h=dashboardHarness({orders:[order('found','2026-09-18')]});
 let tree=h.render('30d');
 assert.doesNotMatch(textOf(tree),/Belum ada pesanan/);
 h.fail();tree=h.render();assert.match(textOf(tree),/Gagal memuat/);
 assert.doesNotMatch(textOf(tree),/Belum ada pesanan/);
 const retry=nodes(tree,n=>n.type==='button'&&textOf(n).includes('Coba lagi'))[0];
 assert.ok(retry);retry.props.onClick();h.render();h.flush();tree=h.render();
 assert.doesNotMatch(textOf(tree),/Gagal memuat/);
 assert.match(text(tree,'OrderStatusCard'),/1 pesanan pada periode ini/);
 h.unmount();assert.ok(h.subscriptions.every(s=>s.closed));
});

test('changing period clears stale metrics, rejects late callbacks, and reuses recent/active listeners', async () => {
 const h=dashboardHarness({orders:[order('older','2026-01-01'),order('current','2026-09-18')]});
 await loaded(h,'12m');
 const previous=h.subscriptions.find(s=>s.ref.constraints?.some(c=>c.kind==='where'));
 const tree=h.render('30d');
 assert.equal(figure(tree,'Omset'),'');assert.match(text(tree,'FinanceCard'),/Memuat omset dan laba/);
 assert.equal(previous.closed,true);
 assert.equal(h.subscriptions.filter(s=>!s.closed).length,3);
 previous.next({docs:[{id:'late',data:()=>order('late','2026-09-18',{hargaJastipMarkup:9999})}]});
 assert.equal(figure(h.render(),'Omset'),'');
 h.flush();
 assert.match(text(h.render(),'OrderStatusCard'),/1 pesanan pada periode ini/);
});

test('empty snapshots show a true empty state and calendar month boundaries do not overflow', async () => {
 const empty=dashboardHarness();const emptyTree=await loaded(empty,'3m');
 assert.match(textOf(emptyTree),/Belum ada pesanan/);
 assert.match(text(emptyTree,'ReceivableCard'),/Semua pesanan lunas/);
 const march=dashboardHarness({now:'2026-03-31T12:00:00+07:00',orders:[order('dec','2025-12-31'),order('jan','2026-01-01'),order('mar','2026-03-31')]});
 assert.match(text(await loaded(march,'3m'),'OrderStatusCard'),/2 pesanan pada periode ini/);
 const leap=dashboardHarness({now:'2024-03-29T12:00:00+07:00',orders:[order('too-old','2024-02-28'),order('leap','2024-02-29'),order('today','2024-03-29')]});
 assert.match(text(await loaded(leap,'30d'),'OrderStatusCard'),/2 pesanan pada periode ini/);
});

test('negative JPY profit remains visible next to positive IDR profit, including after a failed refresh', async () => {
 const h=dashboardHarness({orders:[order('idr','2026-09-01'),order('jpy','2026-09-01',{tipeNominal:'JPY',hargaJastip:1000})]});
 const tree=await loaded(h,'30d');
 assert.match(figure(tree,'Laba kotor'),/-.*900/);
 h.fail();const failed=h.render();
 assert.equal(figure(failed,'Laba kotor'),'');
 assert.match(text(failed,'ReceivableCard'),/Data belum tersedia/);
 assert.match(textOf(failed),/Gagal memuat/);
});

test("jumlah pelanggan dihitung di server, bukan dari daftar halaman Pesanan", async () => {
  const { readFile } = await import("node:fs/promises");
  const page = await readFile(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const app = await readFile(new URL("../src/AdminApp.tsx", import.meta.url), "utf8");
  assert.match(page, /getCustomerCount\(\)/);
  assert.doesNotMatch(app, /customerCount/);
  const { ledgerHarness } = await import("./helpers/ledger-harness.mjs");
  const h = ledgerHarness();
  for (const id of ["a", "b", "c"]) h.seed(`customer/${id}`, { nama: id });
  assert.equal(await h.load("src/services/customersFirebase.ts").getCustomerCount(), 3);
});
