import sys, json
from playwright.sync_api import sync_playwright
from h import *
OUT = sys.argv[1]; SH = 'shots/'
res = {}
def check(name, cond, extra=''):
    res[name] = bool(cond); print(('PASS' if cond else 'FAIL'), name, extra)
OVER = """() => { const vw = innerWidth; const bad = []; document.querySelectorAll('.cg-page *, .cg-sheet *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1 && !e.closest('.cg-table')) bad.push(e.className + ':' + Math.round(r.right)); }); return { doc: document.documentElement.scrollWidth - vw, page: (document.querySelector('.cg-page')||{scrollWidth:0,clientWidth:0}); bad: bad.slice(0,5) }; }""".replace("page: (document.querySelector('.cg-page')||{scrollWidth:0,clientWidth:0});", "page: (()=>{const p=document.querySelector('.cg-page');return p? p.scrollWidth-p.clientWidth:0})(),")
VIEWS = [('m320', 320, 700), ('m360', 360, 740), ('m390', 390, 844), ('tab820', 820, 1180), ('lap1100', 1100, 800), ('desk1440', 1440, 900)]
with sync_playwright() as p:
    for tag, w, h in VIEWS:
        for dark in (False, True) if tag in ('m390', 'desk1440') else (False,):
            suffix = tag + ('-dark' if dark else '')
            b, pg, errs = open_app(p, OUT, w, h, dark=dark); go(pg, 'Categories'); pg.wait_for_selector('.cg-page'); pg.wait_for_timeout(250)
            for tabk in ('categories', 'menu', 'stock'):
                pg.click(f'#cg-tab-{tabk}'); pg.wait_for_timeout(250)
                o = pg.evaluate(OVER)
                check(f'{suffix}/{tabk}: no horizontal overflow', o['doc'] <= 1 and o['page'] <= 1 and not o['bad'], json.dumps(o))
                pg.screenshot(path=f'{SH}{suffix}_{tabk}.png', full_page=False)
            # drawer + dialog stay on screen and above the bottom nav
            pg.click('#cg-tab-menu'); pg.wait_for_timeout(150)
            pg.locator('.cg-tbody > li .cg-open').first.click(); pg.wait_for_selector('.cg-sheet-drawer'); pg.wait_for_timeout(350)
            r = pg.evaluate("(()=>{const r=document.querySelector('.cg-sheet-drawer').getBoundingClientRect();const f=document.querySelector('.cg-drawer-foot').getBoundingClientRect();return {l:r.left,t:r.top,rr:r.right,b:r.bottom,fb:f.bottom,vw:innerWidth,vh:innerHeight}})()")
            check(f'{suffix}: drawer inside viewport, footer buttons reachable', r['l'] >= -1 and r['rr'] <= r['vw'] + 1 and r['t'] >= -1 and r['fb'] <= r['vh'] + 1, json.dumps({k: round(v) for k, v in r.items()}))
            check(f'{suffix}: drawer has no horizontal overflow', pg.evaluate(OVER)['bad'] == [], '')
            pg.screenshot(path=f'{SH}{suffix}_drawer.png')
            pg.click('.cg-drawer-foot .solid'); pg.wait_for_selector('.cg-sheet-dialog'); pg.wait_for_timeout(300); pg.fill('.cg-sheet-dialog .cg-field input', '5'); pg.wait_for_timeout(100)
            r = pg.evaluate("(()=>{const r=document.querySelector('.cg-sheet-dialog').getBoundingClientRect();return {l:r.left,t:r.top,rr:r.right,b:r.bottom,vw:innerWidth,vh:innerHeight}})()")
            check(f'{suffix}: dialog inside viewport', r['l'] >= -1 and r['rr'] <= r['vw'] + 1 and r['t'] >= -1 and r['b'] <= r['vh'] + 1, json.dumps({k: round(v) for k, v in r.items()}))
            pg.screenshot(path=f'{SH}{suffix}_dialog.png')
            check(f'{suffix}: no page errors', not [e for e in errs if 'PAGEERROR' in e], str(errs[:2]))
            b.close()
    # smallest tap targets on a phone (WCAG 2.5.8 asks >= 24px; we aim for >= 32 on controls)
    b, pg, errs = open_app(p, OUT, 390, 844); go(pg, 'Categories'); pg.wait_for_selector('.cg-page')
    small = []
    for tabk in ('categories', 'menu', 'stock'):
        pg.click(f'#cg-tab-{tabk}'); pg.wait_for_timeout(200)
        small += pg.evaluate("[...document.querySelectorAll('.cg-page button, .cg-page select, .cg-page input')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect();return [e.className.slice(0,28)||e.tagName, Math.round(r.width), Math.round(r.height)]}).filter(x=>x[1]<30||x[2]<30)")
    small = [x for x in small if not (x[0].startswith('cg-switch') and x[1] >= 40 and x[2] >= 24)]  # switches: 44x26 visual + 44px hit area (::after)
    check('m390: every control is at least 30x30 px (switches 44x26 with larger hit area)', len(small) == 0, str(small[:6]))
    b.close()
    # the phone bottom bar must never cover the last row of a tab
    for (w, h) in ((390, 844), (360, 640)):
        b, pg, errs = open_app(p, OUT, w, h); go(pg, 'Categories'); pg.wait_for_selector('.cg-page')
        for tabk in ('categories', 'menu', 'stock'):
            pg.click(f'#cg-tab-{tabk}'); pg.wait_for_timeout(200)
            r = pg.evaluate("""()=>{const els=[document.scrollingElement,...document.querySelectorAll('.content,.main,main,.shell')];els.forEach(e=>{try{e.scrollTop=e.scrollHeight}catch(_){}});window.scrollTo(0,document.body.scrollHeight);const page=document.querySelector('.cg-page');const kids=[...page.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().height>0);const lastBottom=Math.max(...kids.map(e=>e.getBoundingClientRect().bottom));const nav=document.querySelector('.mnav');return {lastBottom:Math.round(lastBottom),navTop:Math.round(nav?nav.getBoundingClientRect().top:innerHeight)}}""")
            check(f'm{w}x{h}/{tabk}: last content ends above the bottom bar', r['lastBottom'] <= r['navTop'] + 1, json.dumps(r))
        b.close()
print(json.dumps({'pass': sum(res.values()), 'fail': [k for k, v in res.items() if not v]}))
