import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const { StockLedger, clearOutcome } = load('lib/reservation');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('ledger: a confirmed reservation is held, a confirmed release gives it back, never below zero', () => {
  const l = new StockLedger();
  l.confirm('a', -1); l.confirm('a', -1); l.confirm('a', -1);
  assert.equal(l.heldOf('a'), 3);
  l.confirm('a', 2);
  assert.equal(l.heldOf('a'), 1);
  l.confirm('a', 5); // more than held: clamps, no negative balance
  assert.equal(l.heldOf('a'), 0);
  assert.equal(l.heldOf('unknown'), 0);
});

test('returnable: never more than the database really handed over', () => {
  const l = new StockLedger();
  l.confirm('a', -2);
  assert.equal(l.returnable('a', 5), 2);
  assert.equal(l.returnable('a', 1), 1);
  assert.equal(l.returnable('a', 0), 0);
  assert.equal(l.returnable('b', 3), 0);
  assert.equal(l.returnable('a', 2.9), 2);
});

test('reset forgets everything (the order was paid: the reservations became the sale)', () => {
  const l = new StockLedger();
  l.confirm('a', -4); l.confirm('b', -1);
  l.reset();
  assert.equal(l.heldOf('a') + l.heldOf('b'), 0);
});

test('enqueue: calls of one product run in tap order, even when an earlier one is slower', async () => {
  const l = new StockLedger();
  const log = [];
  const slow = l.enqueue('a', async () => { await wait(40); log.push('first'); });
  const fast = l.enqueue('a', async () => { log.push('second'); });
  await Promise.all([slow, fast]);
  assert.deepEqual(log, ['first', 'second']);
});

test('enqueue: different products do not wait for each other', async () => {
  const l = new StockLedger();
  const log = [];
  const slow = l.enqueue('a', async () => { await wait(40); log.push('a'); });
  const other = l.enqueue('b', async () => { log.push('b'); });
  await Promise.all([slow, other]);
  assert.deepEqual(log, ['b', 'a']);
});

test('enqueue: a failing job does not block the ones queued behind it', async () => {
  const l = new StockLedger();
  const first = l.enqueue('a', async () => { throw new Error('boom'); });
  const second = l.enqueue('a', async () => 'ok');
  await assert.rejects(first, /boom/);
  assert.equal(await second, 'ok');
});

/* The Kosongkan bug, replayed against the same rules pos.tsx uses: a release is clamped to what the database really confirmed. */
function makeShelf(stock) {
  const db = { stock };
  const ledger = new StockLedger();
  const reserve = (delta, fails = false, ms = 0) => ledger.enqueue('p', async () => {
    const amount = delta > 0 ? ledger.returnable('p', delta) : delta;
    if (amount === 0) return true;
    await wait(ms);
    if (fails) return false;
    if (db.stock + amount < 0) return false;
    db.stock += amount; ledger.confirm('p', amount);
    return true;
  });
  return { db, ledger, reserve };
}

test('REGRESSION Kosongkan: an add the database refused is not handed back (stock was 41 instead of 40)', async () => {
  const { db, reserve } = makeShelf(40);
  const add = reserve(-1, true, 30);   // tap: the database says no
  const clear = reserve(+1);           // cart showed 1, so "Kosongkan" releases 1
  assert.deepEqual(await Promise.all([add, clear]), [false, true]);
  assert.equal(db.stock, 40);
});

test('Kosongkan right after a confirmed add returns exactly that portion, once', async () => {
  const { db, reserve } = makeShelf(40);
  await Promise.all([reserve(-1, false, 10), reserve(-1, false, 10)]);
  assert.equal(db.stock, 38);
  const first = reserve(+2);
  const doubleTap = reserve(+2);       // a double tap on the confirm button must not return it twice
  await Promise.all([first, doubleTap]);
  assert.equal(db.stock, 40);
});

test('adding again after Kosongkan is not affected by the release still in flight', async () => {
  const { db, reserve } = makeShelf(10);
  await reserve(-3);
  const release = reserve(+3, false, 25);
  const again = reserve(-1);
  await Promise.all([release, again]);
  assert.equal(db.stock, 9);
});

test('clearOutcome: success names how many menus were returned, failure names the ones that stayed', () => {
  assert.deepEqual(clearOutcome(1, []), { ok: true, message: 'Pesanan dikosongkan. Stok 1 menu sudah dikembalikan.' });
  assert.equal(clearOutcome(5, []).message, 'Pesanan dikosongkan. Stok 5 menu sudah dikembalikan.');
  const bad = clearOutcome(5, ['Mie', 'Teh']);
  assert.equal(bad.ok, false);
  assert.match(bad.message, /^2 dari 5 menu belum terhapus/);
  assert.match(bad.message, /Mie, Teh/);
  assert.match(clearOutcome(9, ['A', 'B', 'C', 'D', 'E']).message, /A, B, C dan 2 lainnya/);
});
