import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const S = load('lib/orders-search');
const P = load('lib/payments');

// the exact expression the screen used before, kept as the oracle
const original = (o) => {
  const date = new Date(o.created_at);
  return [o.order_number, o.id, o.status, o.payment_method, P.paymentLabel(o.payment_method), o.customers?.name || '', o.customers?.phone || '', o.customers?.email || '', String(o.total), date.toLocaleString('id-ID'), date.toLocaleDateString('id-ID'), date.toISOString(), date.toISOString().slice(0, 10), date.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }), date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })].join(' ').toLowerCase();
};
const orders = [
  { id: 'a1', order_number: 'MF-1001', status: 'completed', payment_method: 'cash', total: 56000, created_at: '2026-11-26T10:15:00Z', customers: { name: 'Budi Santoso', phone: '0812', email: 'b@x.id' } },
  { id: 'a2', order_number: 'MF-1002', status: 'pending', payment_method: 'ewallet', total: 12000, created_at: '2026-01-05T23:59:00Z', customers: null },
  { id: 'a3', order_number: 'MF-1003', status: 'cancelled', payment_method: 'atm', total: 0, created_at: '2025-12-31T00:00:00Z' },
];

test('search text is identical to what the screen built before', () => {
  for (const o of orders) assert.equal(S.orderSearchText(o), original(o));
  const idx = S.buildOrderSearchIndex(orders);
  assert.equal(idx.size, 3);
  for (const o of orders) assert.equal(idx.get(o.id), original(o));
});

test('searching works on number, customer, status and amount', () => {
  const idx = S.buildOrderSearchIndex(orders);
  const hits = (q) => orders.filter((o) => idx.get(o.id).includes(q)).map((o) => o.id);
  assert.deepEqual(hits('mf-1001'), ['a1']);
  assert.deepEqual(hits('budi'), ['a1']);
  assert.deepEqual(hits('pending'), ['a2']);
  assert.deepEqual(hits('56000'), ['a1']);
});

test('one order with a broken date does not take the list down', () => {
  const idx = S.buildOrderSearchIndex([...orders, { id: 'bad', order_number: 'MF-X', status: 'completed', payment_method: 'cash', total: 1, created_at: 'not-a-date' }]);
  assert.equal(idx.size, 4);
  assert.ok(idx.get('bad').includes('mf-x'));
});

test('quantityByOrder sums every item once', () => {
  const m = S.quantityByOrder([{ order_id: 'a', quantity: 2 }, { order_id: 'b', quantity: 1 }, { order_id: 'a', quantity: 3 }, { order_id: 'c', quantity: undefined }]);
  assert.equal(m.get('a'), 5);
  assert.equal(m.get('b'), 1);
  assert.equal(m.get('c'), 0);
  assert.equal(m.get('zzz'), undefined);
});

test('status labels: only completed is a success', () => {
  assert.equal(S.orderStatusLabel('completed'), 'Berhasil');
  assert.equal(S.orderStatusLabel('pending'), 'Menunggu');
  assert.equal(S.orderStatusLabel('cancelled'), 'Dibatalkan');
  assert.equal(S.orderStatusLabel('weird'), 'weird');
});
