import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const P = load('lib/printer');
const R = load('lib/receipt');
const memory = (initial) => { const data = new Map(initial ? [[P.PRINTER_STORAGE_KEY, initial]] : []); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data }; };

test('parsePrinterPrefs: defaults, valid values, and every kind of damaged input', () => {
  assert.deepEqual(P.parsePrinterPrefs(null), { paper: '80', autoPrint: false });
  assert.deepEqual(P.parsePrinterPrefs('{"paper":"58","autoPrint":true}'), { paper: '58', autoPrint: true });
  assert.deepEqual(P.parsePrinterPrefs({ paper: '58' }), { paper: '58', autoPrint: false });
  assert.deepEqual(P.parsePrinterPrefs('not json'), { paper: '80', autoPrint: false });
  assert.deepEqual(P.parsePrinterPrefs('{"paper":"100","autoPrint":"yes"}'), { paper: '80', autoPrint: false });
  assert.deepEqual(P.parsePrinterPrefs('[1,2]'), { paper: '80', autoPrint: false });
  assert.deepEqual(P.parsePrinterPrefs('42'), { paper: '80', autoPrint: false });
});

test('store / read round trip, and blocked storage never throws', () => {
  const s = memory();
  assert.equal(P.storePrinterPrefs({ paper: '58', autoPrint: true }, s), true);
  assert.deepEqual(P.readPrinterPrefs(s), { paper: '58', autoPrint: true });
  assert.deepEqual(P.readPrinterPrefs(memory('{"paper":"80"}')), { paper: '80', autoPrint: false });
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(P.readPrinterPrefs(blocked), { paper: '80', autoPrint: false });
  assert.equal(P.storePrinterPrefs({ paper: '58', autoPrint: false }, blocked), false);
});

test('printRoutes: only the browser dialog is claimed as used; Bluetooth / USB / LAN are never reported as connected', () => {
  const full = P.printRoutes({ canPrint: true, bluetooth: true, usb: true, secure: true });
  assert.deepEqual(full.map((r) => [r.id, r.supported, r.implemented]), [['browser', true, true], ['bluetooth', true, false], ['usb', true, false], ['network', false, false]]);
  const none = P.printRoutes({ canPrint: true, bluetooth: false, usb: false, secure: true });
  assert.equal(none.find((r) => r.id === 'bluetooth').supported, false);
  assert.match(none.find((r) => r.id === 'bluetooth').note, /Tidak tersedia/);
  const insecure = P.printRoutes({ canPrint: true, bluetooth: true, usb: true, secure: false });
  assert.equal(insecure.find((r) => r.id === 'usb').supported, false);   // these APIs need HTTPS
  assert.equal(P.printRoutes({ canPrint: false, bluetooth: false, usb: false, secure: false })[0].supported, false);
  assert.ok(full.every((r) => r.implemented === (r.id === 'browser')));
});

test('sampleReceipt: arithmetic is right and it is marked as a test, never a real order number', () => {
  const r = P.sampleReceipt(new Date('2026-06-01T10:00:00Z'));
  assert.equal(r.total, 2 * 18000 + 5000);
  assert.equal(r.change_due, 50000 - r.total);
  assert.equal(r.order_number, 'TEST-CETAK');
});

test('buildPrintDocument: page width follows the paper, the title cannot inject markup', () => {
  const d58 = R.buildPrintDocument('58', 'MF-1', '<div class="premium-receipt thermal-58">x</div>');
  const d80 = R.buildPrintDocument('80', 'MF-1', '<div class="premium-receipt thermal-80">x</div>');
  assert.match(d58, /@page\{size:58mm auto;margin:0\}/);
  assert.match(d80, /@page\{size:80mm auto;margin:0\}/);
  assert.match(d58, /<body>.*thermal-58.*<\/body>/s);
  const evil = R.buildPrintDocument('80', '<script>alert(1)</script>', '');
  assert.ok(!evil.includes('<title>Struk <script>'));
  assert.match(evil, /<title>Struk scriptalert\(1\)\/script<\/title>/);
});
