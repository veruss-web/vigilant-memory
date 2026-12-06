import sys, json
from playwright.sync_api import sync_playwright
from h import *
OUT = sys.argv[1]
res = {}
def check(name, cond, extra=''):
    res[name] = bool(cond); print(('PASS' if cond else 'FAIL'), name, extra)
PATCH = """
window.__prints = []; window.__opened = []; window.__printMode = 'ok';
const d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { get() { const w = d.get.call(this); if (w && !w.__patched) { w.__patched = true; w.print = () => { if (window.__printMode === 'throw') throw new Error('blocked'); window.__prints.push(this.srcdoc); }; } return w; } });
window.open = () => { const doc = { _html: '', open() {}, write(h) { this._html += h; }, close() {}, readyState: 'complete' }; const w = { document: doc, focus() {}, print() { window.__opened.push(doc._html); } }; return w; };
"""
ADD = lambda pg, name: pg.locator(f'button.ks-tile-add[aria-label="Tambah {name}"], .ks-tile-step button[aria-label="Tambah {name}"]').first.click()
def pay(pg):
    ADD(pg, 'Mie Level 1'); ADD(pg, 'Mie Level 1'); pg.wait_for_timeout(400)
    pg.fill('.ks-ticket input[inputmode="numeric"]', '50000'); pg.click('.ks-pay-btn'); pg.wait_for_selector('.ks-sheet', timeout=5000)
with sync_playwright() as p:
    # 1. payment keeps a paid sale; stock is not given back; no automatic print by default
    b, pg, errs = open_app(p, OUT); pg.evaluate(PATCH); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    seed = json.dumps(pg.evaluate("window.__db.orders[0]"))
    pay(pg); pg.wait_for_timeout(900)
    n = pg.evaluate("window.__db.orders.length")
    check('G1 payment created exactly one more order with its items', n == 2 and pg.evaluate("window.__db.order_items.filter(i=>i.order_id===window.__db.orders[0].id).length") == 1)
    check('G2 stock stays reserved (38), the sale did not return it', stock(pg, 'p1') == 38)
    check('G3 older transaction untouched', json.dumps(pg.evaluate("window.__db.orders.find(o=>o.id==='o1')")) == seed)
    check('G4 default: no automatic print', len(pg.evaluate("window.__prints")) == 0 and pg.locator('.pr-note').count() == 0)
    check('G5 ticket is empty and Kosongkan is gone after payment', pg.locator('.ks-line').count() == 0 and pg.locator('.ks-clear').count() == 0)
    # manual print: popup route with 80 mm
    pg.click('.ks-sheet-foot .ks-btn.solid'); pg.wait_for_timeout(800)
    opened = pg.evaluate("window.__opened")
    check('P1 manual print sends the 80mm receipt', len(opened) == 1 and '@page{size:80mm auto' in opened[0] and 'MF-TEST' in opened[0])
    pg.click('.ks-paper button >> nth=0'); pg.wait_for_timeout(100)
    check('P2 choosing 58mm is remembered on this device', json.loads(pg.evaluate("localStorage.getItem('mieflow:printer')"))['paper'] == '58')
    pg.click('.ks-sheet-foot .ks-btn.solid'); pg.wait_for_timeout(800)
    check('P3 manual print now uses 58mm', '@page{size:58mm auto' in pg.evaluate("window.__opened")[-1])
    b.close()
    # 2. automatic printing on (preference stored) -> one print into a hidden frame, honest wording; Struk terakhir does NOT print again
    b, pg, errs = open_app(p, OUT); pg.add_init_script("localStorage.setItem('mieflow:printer', JSON.stringify({paper:'58', autoPrint:true}))"); pg.reload(); pg.wait_for_selector('.sidebar, .mnav'); pg.evaluate(PATCH); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pay(pg); pg.wait_for_timeout(1800)
    prints = pg.evaluate("window.__prints")
    check('A1 automatic print fired exactly once, 58mm, with the order number', len(prints) == 1 and '@page{size:58mm auto' in prints[0] and 'MF-TEST' in prints[0], f'{len(prints)} prints')
    msg = pg.locator('.pr-note').first.inner_text() if pg.locator('.pr-note').count() else ''
    check('A2 message says the command was sent, not that paper came out', 'dikirim' in msg and 'berhasil mencetak' not in msg.lower(), msg[:90])
    check('A3 no popup used for auto print', len(pg.evaluate("window.__opened")) == 0)
    pg.click('.ks-sheet-x'); pg.wait_for_timeout(300)
    pg.click('text=Struk terakhir') if pg.locator('text=Struk terakhir').count() else None
    pg.wait_for_timeout(1500)
    check('A4 reopening the last receipt does not print again', len(pg.evaluate("window.__prints")) == 1)
    b.close()
    # 3. automatic print refused by the browser
    b, pg, errs = open_app(p, OUT); pg.add_init_script("localStorage.setItem('mieflow:printer', JSON.stringify({paper:'80', autoPrint:true}))"); pg.reload(); pg.wait_for_selector('.sidebar, .mnav'); pg.evaluate(PATCH); pg.evaluate("window.__printMode='throw'"); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pay(pg); pg.wait_for_timeout(1800)
    msg = pg.locator('.pr-note.failed').first.inner_text() if pg.locator('.pr-note.failed').count() else ''
    check('A5 refused auto print is reported and the manual button remains', 'tidak menjalankan cetak otomatis' in msg and pg.locator('.ks-sheet-foot .ks-btn.solid').count() == 1, msg[:80])
    b.close()
    # 4. Settings > Printer
    b, pg, errs = open_app(p, OUT, 1280, 900); pg.evaluate(PATCH); go(pg, 'Settings'); pg.wait_for_timeout(300)
    pg.click('#st-tab-printer'); pg.wait_for_selector('.pr-card')
    check('S1 printer tab shows preview of the 80mm sample receipt', pg.locator('.pr-preview .premium-receipt.thermal-80').count() == 1 and 'STRUK UJI CETAK' in pg.locator('.pr-preview').inner_text())
    pg.click('.pr-seg button >> nth=0'); pg.wait_for_timeout(100)
    check('S2 switching to 58mm updates the preview and is stored', pg.locator('.pr-preview .premium-receipt.thermal-58').count() == 1 and json.loads(pg.evaluate("localStorage.getItem('mieflow:printer')"))['paper'] == '58')
    pg.click('.pr-switch'); pg.wait_for_timeout(100)
    check('S3 auto-print switch is stored', json.loads(pg.evaluate("localStorage.getItem('mieflow:printer')"))['autoPrint'] is True and pg.get_attribute('.pr-switch', 'aria-checked') == 'true')
    pg.click('.pr-test'); pg.wait_for_timeout(1200)
    check('S4 test print goes through a hidden frame with the sample receipt', len(pg.evaluate("window.__prints")) == 1 and 'TEST-CETAK' in pg.evaluate("window.__prints")[0])
    check('S5 wording does not claim a printer printed', 'tidak bisa memastikan' in pg.locator('.pr-note.sent').first.inner_text())
    routes = pg.locator('.pr-routes li').all_inner_texts()
    check('S6 four routes listed; only the browser dialog says "Dipakai aplikasi"', len(routes) == 4 and sum('Dipakai aplikasi' in r for r in routes) == 1, ' | '.join(r.replace('\n', ' / ')[:60] for r in routes))
    txt = pg.locator('.pr-card').inner_text().lower()
    check('S7 the screen never says a printer is connected', 'printer terhubung' not in txt and 'tersambung ke printer' not in txt and 'status koneksi printer tidak dapat dibaca' in txt)
    pg.screenshot(path='shots/printer_settings.png', full_page=False)
    check('S8 no page errors', not [e for e in errs if 'PAGEERROR' in e], str(errs[:2]))
    b.close()
print(json.dumps(res)); sys.exit(0 if all(res.values()) else 1)
