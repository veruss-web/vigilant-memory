import sys, json
from playwright.sync_api import sync_playwright
from h import *
OUT = sys.argv[1]
ADD = lambda pg, name: pg.locator(f'button.ks-tile-add[aria-label="Tambah {name}"], .ks-tile-step button[aria-label="Tambah {name}"]').first.click()
res = {}
def check(name, cond, extra=''):
    res[name] = bool(cond); print(('PASS' if cond else 'FAIL'), name, extra)
with sync_playwright() as p:
    # A: button visible when armed; first tap does not clear, second does; everything reset; stock returned once
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    ADD(pg, 'Mie Level 1'); ADD(pg, 'Mie Level 1'); ADD(pg, 'Es Teh Manis'); pg.wait_for_timeout(400)
    pg.fill('input[inputmode="numeric"] >> nth=-1', '50000') if pg.locator('input[inputmode="numeric"]').count() else None
    check('A0 cart has 2 lines, stock reserved', pg.locator('.ks-line').count() == 2 and stock(pg,'p1') == 38 and stock(pg,'p5') == 59)
    btn = pg.locator('.ks-ticket-tools .ks-clear').first
    btn.click(); pg.wait_for_timeout(120)
    st = btn.evaluate("e=>{const c=getComputedStyle(e);return {text:e.innerText,color:c.color,bg:c.backgroundColor}}")
    check('A1 armed label is readable (text colour differs from background)', st['color'] != st['bg'] and 'Yakin' in st['text'], json.dumps(st))
    pg.screenshot(path='shots/new_armed.png', clip={'x':900,'y':60,'width':540,'height':260})
    check('A1b first tap alone clears nothing', pg.locator('.ks-line').count() == 2)
    btn.click(); pg.wait_for_timeout(600)
    check('A2 cart empty after confirm', pg.locator('.ks-line').count() == 0)
    check('A3 stock returned exactly once', stock(pg,'p1') == 40 and stock(pg,'p5') == 60, f"p1={stock(pg,'p1')} p5={stock(pg,'p5')}")
    note = pg.locator('.ks-notice').first.inner_text() if pg.locator('.ks-notice').count() else ''
    check('A4 success message only after stock confirmed', 'dikosongkan' in note.lower() and 'dikembalikan' in note.lower(), note)
    check('A5 no error banner', pg.locator('.ks-error').count() == 0)
    check('A6 totals zero', 'Rp 0' in pg.locator('.ks-ticket').first.inner_text() or pg.locator('.ks-line').count() == 0)
    ADD(pg, 'Kopi Susu'); pg.wait_for_timeout(300)
    check('A7 can add a new product right after', pg.locator('.ks-line').count() == 1 and stock(pg,'p7') == 24)
    check('A8 history untouched (seed order still there, 1 order)', pg.evaluate("window.__db.orders.length") == 1)
    check('A9 no page errors', not [e for e in errs if 'PAGEERROR' in e], str(errs[:2]))
    b.close()
    # B: five products with different quantities, food + drink
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    before = {k: stock(pg,k) for k in ['p1','p2','p5','p7','p8']}
    for n,q in [('Mie Level 1',3),('Mie Level 3',1),('Es Teh Manis',4),('Kopi Susu',2),('Pangsit Goreng',5)]:
        for _ in range(q): ADD(pg, n)
    pg.wait_for_timeout(600)
    check('B0 five menus in cart', pg.locator('.ks-line').count() == 5)
    btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(900)
    after = {k: stock(pg,k) for k in before}
    check('B1 five menus cleared, stock identical to before', pg.locator('.ks-line').count() == 0 and before == after, f'{before} -> {after}')
    b.close()
    # C: reservation in flight (slow database) then Kosongkan
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pg.evaluate("window.__latency=250")
    ADD(pg, 'Mie Level 1'); ADD(pg, 'Mie Level 1'); ADD(pg, 'Es Teh Manis'); pg.wait_for_timeout(30)
    btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(1800)
    check('C1 cleared while reservations were still in flight; stock consistent', pg.locator('.ks-line').count() == 0 and stock(pg,'p1') == 40 and stock(pg,'p5') == 60, f"p1={stock(pg,'p1')} p5={stock(pg,'p5')}")
    b.close()
    # D: the add is refused, Kosongkan pressed meanwhile -> stock must NOT grow (was 41)
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pg.evaluate("window.__latency=300; window.__rpcFail=(n,a)=> (n==='adjust_product_stock'&&a.p_product_id==='p1'&&a.p_quantity_delta<0)?'Koneksi putus':null")
    ADD(pg, 'Mie Level 1'); pg.wait_for_timeout(30)
    btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(1500)
    check('D1 stock stays 40 (original code made it 41)', stock(pg,'p1') == 40 and pg.locator('.ks-line').count() == 0, f"p1={stock(pg,'p1')}")
    b.close()
    # E: release refused -> honest failure, line back on the ticket
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    ADD(pg, 'Mie Level 1'); pg.wait_for_timeout(300)
    pg.evaluate("window.__rpcFail=(n,a)=> (n==='adjust_product_stock'&&a.p_quantity_delta>0)?'Koneksi putus':null")
    btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(800)
    banner = pg.locator('.ks-error').first.inner_text() if pg.locator('.ks-error').count() else ''
    check('E1 refused release: line stays, explained, no success message', pg.locator('.ks-line').count() == 1 and 'belum terhapus' in banner and pg.locator('.ks-notice').count() == 0, banner[:120])
    pg.evaluate("window.__rpcFail=null"); btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(600)
    check('E2 retry works once the connection is back', pg.locator('.ks-line').count() == 0 and stock(pg,'p1') == 40, f"p1={stock(pg,'p1')}")
    b.close()
    # F: leaving Kasir and coming back keeps the ledger (release must still return stock)
    b, pg, errs = open_app(p, OUT); go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    ADD(pg, 'Es Jeruk'); ADD(pg, 'Es Jeruk'); pg.wait_for_timeout(400)
    go(pg, 'Overview'); pg.wait_for_timeout(300); go(pg, 'POS'); pg.wait_for_selector('.ks-tile'); pg.wait_for_timeout(300)
    btn = pg.locator('.ks-ticket-tools .ks-clear').first; btn.click(); btn.click(); pg.wait_for_timeout(700)
    check('F1 after leaving and returning to Kasir, Kosongkan still returns the stock', stock(pg,'p6') == 3 and pg.locator('.ks-line').count() == 0, f"p6={stock(pg,'p6')}")
    b.close()
print(json.dumps(res)); sys.exit(0 if all(res.values()) else 1)
