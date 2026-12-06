import json, sys
from playwright.sync_api import sync_playwright
def open_app(p, out, w=1440, h=900, dark=False):
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': w, 'height': h}, color_scheme='dark' if dark else 'light')
    if dark: ctx.add_init_script("localStorage.setItem('mieflow-theme','dark')")
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
    pg.on('console', lambda m: errs.append('CONSOLE.' + m.type + ' ' + m.text) if m.type in ('error',) else None)
    pg.goto(f'file://{out}/index.html')
    if dark: assert pg.evaluate("document.documentElement.classList.contains('dark')"), 'dark theme did not apply'
    pg.wait_for_selector('.sidebar, .mnav', timeout=8000, state='attached'); pg.wait_for_timeout(300)
    return b, pg, errs
def go(pg, page_key):
    sel = f'.sidebar [data-page="{page_key}"], .mnav [data-page="{page_key}"]'
    loc = pg.locator(sel).first
    if pg.locator(sel).count() == 0 or not loc.is_visible():
        heads = pg.locator('.sidebar .nav-group-head[aria-expanded="false"]')
        if pg.locator('.mnav').count() and pg.locator('.mnav').first.is_visible():
            more = pg.locator('.mnav [data-more], .mnav button:has-text("Lainnya")').first
            more.click(); pg.locator(f'.more-sheet [data-page="{page_key}"]').first.click(); return
        for i in range(heads.count()):
            heads.nth(0).click() if heads.count() else None
            if pg.locator(sel).first.is_visible(): break
    pg.locator(sel).first.click()
def stock(pg, pid): return pg.evaluate(f"window.__db.products.find(p=>p.id==='{pid}').stock")
