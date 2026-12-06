import sys, json
from playwright.sync_api import sync_playwright
from h import *
OUT = sys.argv[1]
with sync_playwright() as p:
    # ---------- A: the button itself (first tap = arm) ----------
    b, pg, errs = open_app(p, OUT)
    go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    for _ in range(2): pg.click('.ks-tile [aria-label="Tambah Mie Level 1"] >> nth=0') if False else pg.locator('button.ks-tile-add[aria-label="Tambah Mie Level 1"], .ks-tile-step button[aria-label="Tambah Mie Level 1"]').first.click()
    pg.locator('button.ks-tile-add[aria-label="Tambah Es Teh Manis"], .ks-tile-step button[aria-label="Tambah Es Teh Manis"]').first.click()
    pg.wait_for_timeout(400)
    print('A0 cart lines:', pg.locator('.ks-line').count(), '| DB stock p1,p5:', stock(pg,'p1'), stock(pg,'p5'))
    btn = pg.locator('.ks-ticket-tools .ks-tool').first
    btn.click(); pg.wait_for_timeout(150)
    st = btn.evaluate("e=>{const c=getComputedStyle(e);return {text:e.innerText,cls:e.className,color:c.color,bg:c.backgroundColor}}")
    print('A1 after FIRST tap:', json.dumps(st))
    pg.screenshot(path='shots/orig_armed.png', clip={'x':900,'y':60,'width':540,'height':260})
    btn.click(); pg.wait_for_timeout(500)
    print('A2 after SECOND tap: lines', pg.locator('.ks-line').count(), '| DB stock p1,p5:', stock(pg,'p1'), stock(pg,'p5'))
    b.close()
    # ---------- B: unconfirmed add fails, then Kosongkan: does stock get returned that was never taken? ----------
    b, pg, errs = open_app(p, OUT)
    go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pg.evaluate("window.__latency=300; window.__rpcFail=(n,a)=> (n==='adjust_product_stock'&&a.p_product_id==='p1'&&a.p_quantity_delta<0)?'Koneksi putus':null")
    pg.locator('button.ks-tile-add[aria-label="Tambah Mie Level 1"]').first.click()
    pg.wait_for_timeout(30)
    btn = pg.locator('.ks-ticket-tools .ks-tool').first
    btn.click(); btn.click()
    pg.wait_for_timeout(1500)
    print('B  DB stock p1 (started 40, nothing should have changed):', stock(pg,'p1'), '| cart lines:', pg.locator('.ks-line').count())
    b.close()
    # ---------- C: the release call is refused -> what does the user see? ----------
    b, pg, errs = open_app(p, OUT)
    go(pg, 'POS'); pg.wait_for_selector('.ks-tile')
    pg.locator('button.ks-tile-add[aria-label="Tambah Mie Level 1"]').first.click(); pg.wait_for_timeout(300)
    pg.evaluate("window.__rpcFail=(n,a)=> (n==='adjust_product_stock'&&a.p_quantity_delta>0)?'Koneksi putus':null")
    btn = pg.locator('.ks-ticket-tools .ks-tool').first
    btn.click(); btn.click(); pg.wait_for_timeout(800)
    print('C  cart lines after Kosongkan when the release fails:', pg.locator('.ks-line').count(), '| banner:', (pg.locator('.ks-error').first.inner_text() if pg.locator('.ks-error').count() else 'NONE'), '| success notice:', pg.locator('.ks-notice').count())
    b.close()
