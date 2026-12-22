"""Check that the drawn board and the transparent DOM board agree, and that everything you do on the board shows up.
Usage: python3 dev/test/board_check.py [dir]   (screens go to dev/test/out/board-*.png)"""
import sys, json, pathlib, functools, threading, http.server, socketserver, io
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
from PIL import Image
import numpy as np
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
d = sys.argv[1] if len(sys.argv) > 1 else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
data = json.loads((HERE / 'sample.json').read_text(encoding='utf-8'))
data['notes']['2026-12-23'] = 'Купить подарки и позвонить бабушке, потом собрать рюкзак'
seed = 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in
    {'yearboard-v1': json.dumps(data, ensure_ascii=False), 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else '')); ok or fails.append(n)
tag = pathlib.Path(d).resolve().name
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
    pg = ctx.new_page(); pg.clock.install(time='2026-12-21T10:00:00'); pg.add_init_script(seed); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(pg)
    W = lambda ms: (pg.clock.run_for(ms), pg.wait_for_timeout(60))
    def grab(name=None):
        b = pg.screenshot(animations='disabled')   # the light around today breathes: freeze it
        if name: (OUT / f'board-{tag}-{name}.png').write_bytes(b)
        return np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(int)
    def box(k): return pg.evaluate("k=>{const r=document.querySelector(`.day[data-k='${k}']`).getBoundingClientRect();return [r.left,r.top,r.width,r.height]}", k)
    def area(im, b, pad=1): return im[int((b[1] + pad) * 2):int((b[1] + b[3] - pad) * 2), int((b[0] + pad) * 2):int((b[0] + b[2] - pad) * 2)]
    def tap(x, y): pg.touchscreen.tap(x, y); W(80)
    def tapk(k): b = box(k); tap(b[0] + b[2] / 2, b[1] + b[3] / 2)
    pg.goto(url); W(1500)
    # 1. flight to today, frame by frame. The clock stands still between the frames, or a busy computer would skip some of them
    pg.clock.pause_at('2026-12-21T10:00:30')
    pg.evaluate("document.getElementById('todayBtn').onclick()"); ss = []
    for _ in range(40): pg.clock.run_for(16); ss.append(pg.evaluate('window.__cam?window.__cam.s:0'))
    pg.clock.resume(); W(400)
    if ss[-1]:
        st = np.diff(np.log([x for x in ss])); check('flight to today is smooth (no jumps, never backwards)', st.min() > -1e-6 and st.max() < 0.35 * np.log(ss[-1] / ss[0]), f'{ss[0]:.2f} -> {ss[-1]:.2f}, biggest step {100*st.max()/np.log(ss[-1]/ss[0]):.0f}% of the way')
    base = grab('today')
    # 2. drawn cells sit exactly where taps land: the group fill ends at the DOM cell edge
    b = box('2026-12-24'); x, y, w, h = b; mid = int((y + h * .7) * 2)
    row = base[mid, int((x - 6) * 2):int((x + w + 6) * 2)]; inside = base[mid, int((x + w / 2) * 2)]
    on = np.where(np.abs(row - inside).max(axis=1) < 6)[0]; edgeL = (x - 6) + on[(on > 8) & (on < 30)].min() / 2
    check('drawn day matches the tappable day', abs(edgeL - x) <= 1.0, f'edge off by {edgeL - x:+.1f} px')
    # 3. select by long press + drag
    b1, b2 = box('2026-12-22'), box('2026-12-24'); P = lambda b: {'x': b[0] + b[2] / 2, 'y': b[1] + b[3] * .7}
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [P(b1)]}); W(600)
    for i in range(1, 7): q = P(b1); r = P(b2); cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': q['x'] + (r['x'] - q['x']) * i / 6, 'y': q['y']}]}); W(30)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); W(200)
    n = pg.locator('.day.sel').count(); im = grab('selected')
    check('long press and drag selects 3 days', n == 3, f'{n} selected')
    check('selected days are drawn selected', all(np.abs(area(im, box(k)) - area(base, box(k))).max() > 30 for k in ('2026-12-22', '2026-12-23', '2026-12-24')))
    check('days outside the selection did not change', np.abs(area(im, box('2026-12-26'), 3) - area(base, box('2026-12-26'), 3)).max() < 6)
    pg.evaluate("document.querySelector('[data-a=clear]').click()"); W(200)
    check('clearing the selection restores the picture', np.abs(area(grab(), box('2026-12-23')) - area(base, box('2026-12-23'))).max() < 6)
    # 4. tap a group label
    r = pg.evaluate('()=>{const r=[...document.querySelectorAll(".chip")].map(c=>c.getBoundingClientRect()).find(r=>r.top>90&&r.bottom<750&&r.left>0&&r.width>10);return [r.left+r.width/2,r.top+r.height/2]}'); tap(*r); W(300)
    check('tapping a group label opens the group', pg.locator('#sheetWrap').is_visible()); pg.keyboard.press('Escape'); W(400)
    # 5. open a day, close it
    tapk('2026-12-23'); mid_open = pg.locator('#dayView').is_visible(); W(600)
    check('tapping a day opens it', mid_open)
    pg.evaluate("document.getElementById('dvBack').click()"); W(700)
    check('closing the day returns to the same board', pg.locator('#dayView').is_hidden() and np.abs(grab()[200:1480] - base[200:1480]).max() < 12)
    # 6. close-up with notes
    pg.evaluate("()=>{const r=document.querySelector(`.day[data-k='2026-12-23']`).getBoundingClientRect();for(let i=0;i<20;i++)document.getElementById('vp').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.top,ctrlKey:true,deltaY:-5}))}"); W(600); grab('near')
    def note_fits(theme): # the 23rd has a long note, the 24th has none: their cells must differ, and the gaps right below them must not
        im = grab(f'note-{theme}'); a, b = box('2026-12-23'), box('2026-12-24'); below = box('2026-12-30')[1]; h, w = int(a[3] * 2), int(a[2] * 2)
        cut = lambda c, y0, y1: im[int(y0 * 2) + 2:int(y1 * 2) - 2, int(c[0] * 2) + 4:int(c[0] * 2) + w - 4]
        inside = np.abs(cut(a, a[1] + a[3] * .55, a[1] + a[3] * .95) - cut(b, b[1] + b[3] * .55, b[1] + b[3] * .95)).max(); gap = np.abs(cut(a, a[1] + a[3], below) - cut(b, b[1] + b[3], below)).max()
        check(f'a long note is shown and stays inside its cell ({theme})', inside > 60 and gap < 15, f'cell {a[2]:.0f} px wide, difference inside {inside}, below {gap}')
    note_fits('chalk')
    # 7. past days style, theme
    pg.evaluate("document.getElementById('settingsBtn').click()"); W(400); pg.locator('[data-ps=cross]').click(); W(200); pg.locator('[data-th=classic]').click(); W(500); pg.keyboard.press('Escape'); W(500); a1 = grab('classic-near')
    check('switching the theme redraws the board', a1[1000:1200].mean() > 150, f'mean brightness {a1[1000:1200].mean():.0f}')
    note_fits('classic')
    # 8. rotate the phone
    pg.set_viewport_size({'width': 844, 'height': 390}); W(500); im = grab('rotated')
    check('rotating redraws the full width', im[:, -200:].std() > 3)
    check('no page errors', not errs, str(errs) if errs else ''); br.close()
srv.shutdown(); print('OK' if not fails else f'{len(fails)} failed'); sys.exit(1 if fails else 0)
