"""Check the breathing light around today: it sits on the drawn cell, breathes only in full graphics,
pauses in a hidden tab, stops when it is not seen, and never makes the board redraw.
Usage: python3 dev/test/glow_check.py [dir]   (screens go to dev/test/out/glow-*.png)"""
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
data = json.dumps({'v': 1, 'notes': {}, 'days': {}, 'groups': {}, 'templates': {}, 'cfg': {'start': 2026, 'count': 1}})
def seed(theme, gfx):
    kv = {'yearboard-v1': data, 'doska-theme': theme, 'doska-gfx': gfx, 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    # every redraw of the board starts with clearRect: count them
    return ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + \
        'window.__draws=0;{const f=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...a){window.__draws++;return f.apply(this,a);};}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else '')); ok or fails.append(n)
ANIM = "(()=>{const a=document.getAnimations().filter(a=>a.animationName==='todayBreath');return a.map(x=>[x.playState,x.currentTime])})()"
with sync_playwright() as p:
    br = p.chromium.launch()
    def page(theme='chalk', gfx='full', **kw):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', **kw)
        pg = ctx.new_page(); pg.clock.set_fixed_time('2026-12-16T10:00:00'); pg.add_init_script(seed(theme, gfx))
        pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); pg.wait_for_timeout(700)
        return pg
    def off(pg): # how far the light is from today's cell, px (the DOM board follows the drawn one after a short rest)
        pg.wait_for_timeout(700)
        return pg.evaluate("()=>{const a=document.getElementById('todayGlow').getBoundingClientRect(),b=document.querySelector('.day.today').getBoundingClientRect();return Math.max(...['left','top','width','height'].map(k=>Math.abs(a[k]-b[k])))}")
    shown = lambda pg: pg.locator('#todayGlow').is_visible()
    def shot(pg, name=None, breath=None): # breath: 0 = out, 1 = in
        if breath is not None: pg.evaluate("b=>document.getAnimations().filter(a=>a.animationName==='todayBreath').forEach(a=>{a.pause();a.currentTime=b*3200})", breath); pg.wait_for_timeout(80)
        b = pg.screenshot(); name and (OUT / f'glow-{name}.png').write_bytes(b); return np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(int)

    pg = page()
    e = off(pg); check('light sits on today, whole year', shown(pg) and e < 0.6, f'off by {e:.2f} px')
    pg.locator('#todayBtn').click(); e = off(pg); check('light sits on today, month', e < 0.6, f'off by {e:.2f} px')
    n0, t0 = pg.evaluate('__draws'), pg.evaluate(ANIM); pg.wait_for_timeout(900); n1, t1 = pg.evaluate('__draws'), pg.evaluate(ANIM)
    check('it breathes', len(t0) == 1 and t1[0][0] == 'running' and t1[0][1] > t0[0][1] + 500, f'{t0} -> {t1}')
    check('breathing does not redraw the board', n1 == n0, f'{n1 - n0} redraws in 0.9 s')
    hide = lambda v: pg.evaluate("v=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>v});document.dispatchEvent(new Event('visibilitychange'))}", v)
    hide(True); pg.wait_for_timeout(150); a = pg.evaluate(ANIM); pg.wait_for_timeout(300); b = pg.evaluate(ANIM); check('a hidden tab pauses it', a[0][0] == 'paused' and a == b, str(b))
    hide(False); pg.wait_for_timeout(100); check('it goes on when the tab is back', pg.evaluate(ANIM)[0][0] == 'running')
    pg.mouse.move(195, 420); pg.evaluate("document.getElementById('vp').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:195,clientY:420,deltaX:40,deltaY:-60}))"); e = off(pg)
    check('light follows a pan', e < 0.6, f'off by {e:.2f} px')
    pg.evaluate("document.getElementById('vp').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:195,clientY:420,deltaX:3000,deltaY:0}))"); pg.wait_for_timeout(300)
    check('off screen it is hidden and stopped', not shown(pg) and pg.evaluate(ANIM) == [])
    pg.locator('#todayBtn').click(); pg.wait_for_timeout(900); pg.locator('.day.today').tap(); pg.wait_for_timeout(900)
    check('under an open day it is hidden and stopped', pg.locator('#dayView').is_visible() and not shown(pg) and pg.evaluate(ANIM) == [])
    n0 = pg.evaluate("document.getAnimations().find(a=>a.animationName==='nowGlow').playState"); hide(True)
    check('the now line in the day pauses in a hidden tab too', n0 == 'running' and pg.evaluate("document.getAnimations().find(a=>a.animationName==='nowGlow').playState") == 'paused'); hide(False)
    pg.locator('#dvBack').click(); pg.wait_for_timeout(200); e = off(pg); check('it is back after closing the day', shown(pg) and e < 0.6 and len(pg.evaluate(ANIM)) == 1, f'off by {e:.2f} px')
    check('no page errors', not pg.errs, str(pg.errs or '')); pg.context.close()

    for theme in ('chalk', 'classic'):
        pg = page(theme); pg.locator('#todayBtn').click(); pg.wait_for_timeout(900)
        r = pg.evaluate("()=>{const r=document.querySelector('.day.today').getBoundingClientRect();return [r.left,r.top,r.width,r.height]}")
        lo, hi = shot(pg, theme + '-out', 0), shot(pg, theme + '-in', 1); df = np.abs(hi - lo).max(axis=2)
        gap = df[int((r[1] + 10) * 2):int((r[1] + r[3] - 10) * 2), int((r[0] - 2) * 2)].mean(); far = df[int((r[1] + 160) * 2):1500].max()
        check(f'{theme}: the breath is visible beside the cell, nothing changes far away', gap > 15 and far == 0, f'{gap:.0f} levels beside, {far} far'); pg.context.close()
    for name, pg in (('lite graphics', page(gfx='lite')), ('reduced motion', page(reduced_motion='reduce'))):
        pg.locator('#todayBtn').click(); pg.wait_for_timeout(700)
        check(f'with {name} it is there but still', shown(pg) and pg.evaluate(ANIM) == [] and pg.evaluate("+getComputedStyle(document.getElementById('todayGlow'),'::after').opacity") == .5); pg.context.close()
    br.close()
srv.shutdown(); print('OK' if not fails else f'{len(fails)} failed'); sys.exit(1 if fails else 0)
