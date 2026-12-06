import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const N = load('lib/nav-mode');

test('viewportFor: phone <= 767, tablet 768-1024, desktop >= 1025', () => {
  for (const [w, v] of [[320, 'phone'], [767, 'phone'], [768, 'tablet'], [1024, 'tablet'], [1025, 'desktop'], [1440, 'desktop'], [2560, 'desktop']]) assert.equal(N.viewportFor(w), v, String(w));
});

test('navModeFor: bottom bar on phones, rail/overlay on tablets, full or rail on desktop', () => {
  assert.equal(N.navModeFor('phone', false, false), 'bottom');
  assert.equal(N.navModeFor('phone', true, true), 'bottom');
  assert.equal(N.navModeFor('tablet', false, false), 'rail');
  assert.equal(N.navModeFor('tablet', true, false), 'rail');
  assert.equal(N.navModeFor('tablet', false, true), 'overlay');
  assert.equal(N.navModeFor('desktop', false, false), 'full');
  assert.equal(N.navModeFor('desktop', true, false), 'rail');
  assert.equal(N.navModeFor('desktop', false, true), 'full'); // the overlay flag means nothing on desktop
});

test('every page is reachable: groups + settings cover all pages, bottom tabs + more cover all pages, no page twice', () => {
  const all = ['Overview', 'POS', 'Orders', 'Analytics', 'Products', 'Categories', 'Customers', 'Settings'];
  const grouped = N.NAV_GROUPS.flatMap((g) => g.pages);
  assert.deepEqual([...grouped, 'Settings'].sort(), [...all].sort());
  assert.deepEqual([...N.BOTTOM_TABS, ...N.MORE_PAGES].sort(), [...all].sort());
  assert.ok(N.BOTTOM_TABS.length <= 5, 'at most 5 items in the bottom bar (4 tabs + Lainnya)');
  assert.equal(new Set(grouped).size, grouped.length);
});

test('groupOf and isInMore', () => {
  assert.equal(N.groupOf('POS'), 'operasional');
  assert.equal(N.groupOf('Categories'), 'katalog');
  assert.equal(N.groupOf('Inventory'), null); // Inventory is no longer a page: its functions live in Categories (Persediaan tab)
  assert.equal(N.groupOf('Customers'), 'insight');
  assert.equal(N.groupOf('Settings'), null);
  assert.equal(N.isInMore('POS'), false);
  assert.equal(N.isInMore('Analytics'), true);
  assert.equal(N.isInMore('Settings'), true);
});

test('collapsed preference: round trip, default expanded, never throws on blocked or broken storage', () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, v) };
  assert.equal(N.readNavCollapsed(storage), false);
  N.storeNavCollapsed(true, storage);
  assert.equal(N.readNavCollapsed(storage), true);
  N.storeNavCollapsed(false, storage);
  assert.equal(N.readNavCollapsed(storage), false);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(N.readNavCollapsed(broken), false);
  assert.doesNotThrow(() => N.storeNavCollapsed(true, broken));
});
