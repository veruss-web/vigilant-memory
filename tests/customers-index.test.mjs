// The indexed / cached customer lookups must return EXACTLY what the original (naive) implementation returned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const C = load('lib/customers');

// ---- reference implementation: the original code, kept verbatim as the oracle ----
const NUMBER_WORDS = { nol: '0', satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', enam: '6', tujuh: '7', delapan: '8', sembilan: '9', sepuluh: '10', sebelas: '11', duabelas: '12', tigabelas: '13', empatbelas: '14', limabelas: '15', enambelas: '16', tujuhbelas: '17', delapanbelas: '18', sembilanbelas: '19', 'dua puluh': '20', 'tiga puluh': '30', 'empat puluh': '40', 'lima puluh': '50', 'enam puluh': '60', 'tujuh puluh': '70', 'delapan puluh': '80', 'sembilan puluh': '90' };
const refNormalize = (value) => {
  let text = String(value || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length).forEach(([word, digit]) => { text = text.replace(new RegExp(`\\b${word.replace(/ /g, '\\s+')}\\b`, 'g'), digit); });
  return text.replace(/\s+/g, ' ').trim();
};
const refFulfillment = (customerId, targets, orders, orderItems, products = []) => {
  const completedItems = orders.filter((o) => o.customer_id === customerId && o.status === 'completed').flatMap((o) => orderItems.filter((i) => i.order_id === o.id));
  return targets.map((target) => {
    const wanted = refNormalize(target.name);
    const product = products.find((p) => refNormalize(p.name) === wanted);
    const fulfilled = completedItems.filter((i) => (product ? i.product_id === product.id : !i.product_id && refNormalize(i.product_name) === wanted)).reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    return { ...target, name: product?.name || target.name, fulfilled: Math.min(fulfilled, target.qty), productExists: !!product, productId: product?.id || null };
  });
};
const refComplete = (customer, orders, orderItems, products = []) => {
  const targets = C.parseCustomerTargets(customer);
  if (!targets.length) return orders.some((o) => o.customer_id === customer.id && o.status === 'completed');
  return refFulfillment(customer.id, targets, orders, orderItems, products).every((x) => x.fulfilled >= x.qty);
};

let seed = 99; const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296); const int = (n) => Math.floor(rnd() * n);
const WORDS = ['mie', 'level', 'tiga', 'dua puluh', 'satu', 'sepuluh', 'es', 'teh', 'manis', 'kopi', 'susu', 'lima', 'sebelas', 'Ayam', 'SPESIAL', 'goreng', '3', '12', 'x', 'tiga  puluh', 'dua', 'enam belas', 'duabelas', '#', 'é'];
const phrase = () => Array.from({ length: 1 + int(4) }, () => WORDS[int(WORDS.length)]).join(rnd() < .2 ? '  ' : ' ');

test('normalizeProductName: identical to the original on 5000 random phrases (and stable when cached)', () => {
  for (let i = 0; i < 5000; i++) { const p = phrase(); assert.equal(C.normalizeProductName(p), refNormalize(p), p); assert.equal(C.normalizeProductName(p), refNormalize(p), p + ' (cached)'); }
  assert.equal(C.normalizeProductName('Mie Level Tiga'), 'mie level 3');
  assert.equal(C.normalizeProductName(null), '');
  assert.equal(C.normalizeProductName('  Dua   Puluh  '), '20');
});

test('fulfilment and completeness: index version === original on random shops', () => {
  for (let round = 0; round < 12; round++) {
    const products = Array.from({ length: 6 + int(10) }, (_, i) => ({ id: 'p' + i, name: [phrase(), 'Mie Level ' + i][int(2)] }));
    if (round % 3 === 0 && products.length > 2) products[1] = { id: 'dup', name: products[0].name }; // duplicate names: first one must win, like Array.find
    const customers = Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, name: 'C' + i, notes: rnd() < .15 ? '' : Array.from({ length: 1 + int(3) }, () => `${(rnd() < .7 ? products[int(products.length)].name : phrase())} ${1 + int(9)}`).join(['\n', ', ', '; '][int(3)]) }));
    const orders = Array.from({ length: 80 }, (_, i) => ({ id: 'o' + i, customer_id: rnd() < .8 ? 'c' + int(30) : null, status: ['completed', 'completed', 'pending', 'cancelled'][int(4)] }));
    const orderItems = Array.from({ length: 300 }, () => { const p = products[int(products.length)]; return { order_id: 'o' + int(80), product_id: rnd() < .85 ? p.id : null, product_name: rnd() < .5 ? p.name : phrase(), quantity: 1 + int(4) }; });
    const index = C.buildOrderIndex(orders, orderItems, products);
    for (const c of customers) {
      const targets = C.parseCustomerTargets(c);
      assert.deepEqual(C.getCustomerFulfillment(c.id, targets, orders, orderItems, products, index), refFulfillment(c.id, targets, orders, orderItems, products), 'fulfilment ' + c.id);
      assert.deepEqual(C.getCustomerFulfillment(c.id, targets, orders, orderItems, products), refFulfillment(c.id, targets, orders, orderItems, products), 'fulfilment (no index) ' + c.id);
      assert.equal(C.isCustomerOrderComplete(c, orders, orderItems, products, index), refComplete(c, orders, orderItems, products), 'complete ' + c.id);
      assert.equal(C.isCustomerOrderComplete(c, orders, orderItems, products), refComplete(c, orders, orderItems, products), 'complete (no index) ' + c.id);
    }
  }
});

test('buildOrderIndex groups items by order and only counts completed orders per customer', () => {
  const orders = [{ id: 'o1', customer_id: 'a', status: 'completed' }, { id: 'o2', customer_id: 'a', status: 'pending' }, { id: 'o3', customer_id: null, status: 'completed' }];
  const items = [{ order_id: 'o1', product_id: 'p', quantity: 2 }, { order_id: 'o2', product_id: 'p', quantity: 9 }, { order_id: 'o3', product_id: 'p', quantity: 1 }];
  const idx = C.buildOrderIndex(orders, items, []);
  assert.deepEqual(idx.itemsByCustomer.get('a').map((i) => i.quantity), [2]);
  assert.equal(idx.itemsByOrder.get('o2').length, 1);
  assert.ok(idx.completedCustomers.has('a'));
  assert.equal(idx.completedCustomers.size, 1);
});
