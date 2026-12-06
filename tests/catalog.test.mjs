import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const C = load('lib/catalog');
const cats = [{ id: 'c1', name: 'Mie', color: '#f00', created_at: '2026-01-01' }, { id: 'c2', name: 'Minuman', color: '#00f', created_at: '2026-03-01' }, { id: 'c3', name: 'Kosong', color: '#0a0', created_at: '2026-02-01' }];
const P = (id, name, category_id, price, stock, extra = {}) => ({ id, name, category_id, price, stock, description: null, image_url: null, is_active: true, cost: 0, ...extra });
const products = [
  P('1', 'Mie Pedas', 'c1', 20000, 12, { cost: 8000, created_at: '2026-04-02' }),
  P('2', 'Mie Goreng', 'c1', 24000, 0, { cost: 0, created_at: '2026-04-01' }),
  P('3', 'Es Teh', 'c2', 5000, 3, { cost: 1500, created_at: '2026-04-03' }),
  P('4', 'Kopi', 'c2', 12000, 40, { is_active: false, cost: 4000 }),
  P('5', 'Telur', null, 4000, 9),
  P('6', 'Yatim', 'c-deleted', 3000, 5),
];
const known = C.knownCategoryIds(cats);
const ids = (list) => list.map((p) => p.id);

test('costOf / marginOf: 0 means "not set" and never produces a fake margin', () => {
  assert.equal(C.costOf({ cost: 0 }), null);
  assert.equal(C.costOf({}), null);
  assert.equal(C.costOf({ cost: '7000' }), 7000);
  assert.equal(C.marginOf(20000, null), null);
  assert.equal(C.marginOf(0, 100), null);
  assert.deepEqual(C.marginOf(20000, 8000), { amount: 12000, pct: 60 });
  assert.equal(C.marginOf(5000, 6000).amount, -1000);
});

test('catalogSummary: totals come from the data, with one definition of menipis / habis', () => {
  const s = C.catalogSummary(products, cats);
  assert.equal(s.categories, 3);
  assert.equal(s.menus, 6);
  assert.equal(s.active, 5);
  assert.equal(s.inactive, 1);
  assert.equal(s.available, 4);          // active and stock > 0: 1, 3, 5, 6
  assert.deepEqual([s.good, s.low, s.out], [4, 1, 1]);   // 5 is LOW_STOCK itself: still "aman"
  assert.equal(s.units, 12 + 0 + 3 + 40 + 9 + 5);
  assert.equal(s.stockValue, 12 * 20000 + 3 * 5000 + 40 * 12000 + 9 * 4000 + 5 * 3000);
  assert.equal(s.costKnown, 3);
  assert.equal(s.costValue, 12 * 8000 + 3 * 1500 + 40 * 4000);
});

test('categoryStats: per-category numbers; a menu whose category is gone counts as "Tanpa kategori"', () => {
  const { rows, loose } = C.categoryStats(products, cats);
  const mie = rows.find((r) => r.category.id === 'c1');
  assert.deepEqual([mie.count, mie.active, mie.units, mie.low, mie.out], [2, 2, 12, 0, 1]);
  assert.equal(rows.find((r) => r.category.id === 'c3').count, 0);
  assert.deepEqual(ids(loose).sort(), ['5', '6']);
});

test('sortCategories: busiest first, A-Z, newest', () => {
  const { rows } = C.categoryStats(products, cats);
  const names = (s) => C.sortCategories(rows, s).map((r) => r.category.name);
  assert.deepEqual(names('count'), ['Mie', 'Minuman', 'Kosong']);
  assert.deepEqual(names('name'), ['Kosong', 'Mie', 'Minuman']);
  assert.deepEqual(names('new'), ['Minuman', 'Kosong', 'Mie']);
});

test('filterMenu: search, category, status and sort combine', () => {
  const f = (v) => ids(C.filterMenu(products, { search: '', category: 'all', status: 'all', sort: 'name', ...v }, known));
  assert.deepEqual(f({}), ['3', '4', '2', '1', '5', '6']);
  assert.deepEqual(f({ search: 'mie' }), ['2', '1']);
  assert.deepEqual(f({ search: 'minuman' }).length, 0);                  // category names are only searched through p.categories
  assert.deepEqual(f({ category: 'c2' }), ['3', '4']);
  assert.deepEqual(f({ category: C.NO_CATEGORY }), ['5', '6']);
  assert.deepEqual(f({ status: 'out' }), ['2']);
  assert.deepEqual(f({ status: 'low' }), ['3']);
  assert.deepEqual(f({ status: 'inactive' }), ['4']);
  assert.deepEqual(f({ status: 'available' }), ['3', '1', '5', '6']);
  assert.deepEqual(f({ category: 'c1', status: 'out', search: 'goreng' }), ['2']);
  assert.deepEqual(f({ sort: 'stock-low' }), ['2', '3', '6', '5', '1', '4']);
  assert.deepEqual(f({ sort: 'stock-high' }), ['4', '1', '5', '6', '3', '2']);
  assert.deepEqual(f({ sort: 'price-high' }), ['2', '1', '4', '3', '5', '6']);
  assert.deepEqual(f({ sort: 'price-low' }), ['6', '5', '3', '4', '1', '2']);
});

test('filterMenu: margin sort ranks by percentage and puts menus without a cost price last', () => {
  const order = ids(C.filterMenu(products, { search: '', category: 'all', status: 'all', sort: 'margin' }, known));
  // 3: 70%, 4: 66.7%, 1: 60%; no cost price: 2, 5, 6 (by name)
  assert.deepEqual(order, ['3', '4', '1', '2', '5', '6']);
});

test('planStockChange: whole numbers only, never negative, never a no-op', () => {
  const ok = (m, a, cur = 10) => C.planStockChange(cur, m, a);
  assert.deepEqual(ok('add', '5'), { ok: true, current: 10, next: 15, delta: 5 });
  assert.deepEqual(ok('remove', '4'), { ok: true, current: 10, next: 6, delta: -4 });
  assert.deepEqual(ok('remove', '10'), { ok: true, current: 10, next: 0, delta: -10 });
  assert.deepEqual(ok('set', '0'), { ok: true, current: 10, next: 0, delta: -10 });
  assert.deepEqual(ok('set', '25'), { ok: true, current: 10, next: 25, delta: 15 });
  for (const [mode, amount, re] of [['remove', '11', /melebihi stok/], ['add', '0', /lebih dari 0/], ['add', '', /angka bulat/], ['add', '-3', /angka bulat/], ['add', '2.5', /angka bulat/], ['add', 'abc', /angka bulat/], ['set', '10', /sama dengan/], ['add', '9999999', /terlalu besar/], ['set', '', /stok yang baru/i]]) {
    const r = ok(mode, amount);
    assert.equal(r.ok, false, `${mode} ${amount}`);
    assert.match(r.error, re, `${mode} ${amount}`);
  }
  assert.equal(C.planStockChange(-4, 'add', '4').next, 4); // a corrupt negative stock is treated as 0 first
});

test('movement reason: written with the old prefix, read back for display; unknown reasons stay visible', () => {
  assert.equal(C.movementReason('Restock / barang masuk', ''), 'manual adjustment: Restock / barang masuk');
  assert.equal(C.movementReason('Koreksi', '  nota   #12 '), 'manual adjustment: Koreksi - nota #12');
  assert.equal(C.movementReason('', ''), 'manual adjustment');
  assert.ok(C.movementReason('x', 'y'.repeat(500)).length <= 'manual adjustment: '.length + 120);
  assert.deepEqual(C.describeMovement('cart reservation'), { label: 'Masuk pesanan kasir', source: 'kasir', detail: '' });
  assert.deepEqual(C.describeMovement('cart release'), { label: 'Dikembalikan dari pesanan', source: 'kasir', detail: '' });
  assert.deepEqual(C.describeMovement('sale'), { label: 'Penjualan', source: 'sale', detail: '' });
  assert.deepEqual(C.describeMovement('manual adjustment'), { label: 'Penyesuaian manual', source: 'manual', detail: '' });
  assert.deepEqual(C.describeMovement('manual adjustment: Rusak - jatuh'), { label: 'Penyesuaian manual', source: 'manual', detail: 'Rusak - jatuh' });
  assert.deepEqual(C.describeMovement('stock take'), { label: 'Stock take', source: 'other', detail: '' });
  assert.equal(C.describeMovement('').label, 'Perubahan stok');
});

test('movementMatches: filter chips of the history', () => {
  assert.equal(C.movementMatches('cart release', 'kasir'), true);
  assert.equal(C.movementMatches('sale', 'kasir'), true);
  assert.equal(C.movementMatches('manual adjustment: x', 'kasir'), false);
  assert.equal(C.movementMatches('manual adjustment: x', 'manual'), true);
  assert.equal(C.movementMatches('stock take', 'all'), true);
  assert.equal(C.movementMatches('stock take', 'manual'), false);
});

test('attentionIds: low and out only, lowest stock first, capped', () => {
  assert.deepEqual(C.attentionIds(products), ['2', '3']);
  assert.deepEqual(C.attentionIds(products, 1), ['2']);
});

test('deactivationBlock: a menu in the open order cannot be switched off', () => {
  assert.equal(C.deactivationBlock(['1', '2'], '3', 'Es Teh'), '');
  assert.match(C.deactivationBlock(['1', '2'], '2', 'Mie Goreng'), /Mie Goreng sedang ada di pesanan Kasir/);
});

test('DEFAULT_VIEW starts on Kategori with no filters', () => {
  assert.deepEqual({ ...C.DEFAULT_VIEW }, { tab: 'categories', search: '', category: 'all', status: 'all', sort: 'name', categorySort: 'count' });
});
