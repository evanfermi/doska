"""Check that the board ends up drawn with its own fonts even if the browser never tells that they have arrived.
Safari does so now and then: fonts.ready comes early and loadingdone does not come at all (fixed in v17).
Usage: python3 dev/test/font_check.py [dir] [webkit]   (default: repo root, Chromium; screens go to dev/test/out/font-*.png)"""
import sys, json, pathlib, functools, threading, http.server, socketserver, io, time
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
args = sys.argv[1:]; engine = 'webkit' if 'webkit' in args else 'chromium'
d = next((a for a in args if a != 'webkit'), str(HERE.parents[1]))
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 128   # with the usual 5 a busy computer refuses some of the font files
def serve(delay=0, missing=False, last=0):   # last: how late the font of the month names comes in the Classic theme
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def do_GET(self):
            if 'woff2' in self.path:
                time.sleep(last if last and 'unbounded' in self.path and '-500-' in self.path else delay)
                if missing: return self.send_error(404)
            try: super().do_GET()
            except ConnectionError: pass   # the page was closed meanwhile
    s = Server(('127.0.0.1', 0), functools.partial(H, directory=d))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_address[1]}/'
FAST, SLOW, LATE, LAST, NONE = serve(), serve(.5), serve(1.6), serve(.2, last=2.5), serve(missing=True)
SAMPLE = json.loads((HERE / 'sample.json').read_text(encoding='utf-8'))
SAMPLE['notes'].update({f'2026-12-{i}': 'Купить подарки и позвонить бабушке до шести вечера, потом каток' for i in range(18, 27)}); SAMPLE = json.dumps(SAMPLE, ensure_ascii=False)
MUTE = """{Object.defineProperty(Object.getPrototypeOf(document.fonts),'ready',{get:()=>Promise.resolve()});
const a=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,...r){if(t!=='loadingdone')return a.call(this,t,...r)};}"""
COUNT = "window.__draws=0;{const f=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...a){if(this.canvas.id==='paint')window.__draws++;return f.apply(this,a);};}"
VIDEO = "()=>{window.__video={n:0,bad:new Set()};const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){if(this.canvas.id!=='paint'){__video.n++;if(!document.fonts.check(this.font,s))__video.bad.add(this.font.slice(0,30)+' '+s);}return f.call(this,s,...a);};}"
def run(theme):
    res = []; check = lambda n, ok, info='': res.append((f'{theme}: {n}', bool(ok), str(info)))
    with sync_playwright() as p:
        br = getattr(p, engine).launch()
        def page(url, mute, start=theme, zoom=False, wait=2500):
            ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
            pg = ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.lost = []; pg.on('requestfailed', lambda q: pg.lost.append(q.url.split('/')[-1] + ' ' + str(q.failure))); pg.clock.set_fixed_time('2026-12-21T10:00:00')
            kv = {'yearboard-v1': SAMPLE, 'doska-theme': start, 'doska-gfx': 'full', 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
            zoom and kv.update({'yearboard-view': json.dumps(zoom)})
            pg.add_init_script(COUNT + (MUTE if mute else '') + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()))
            pg.goto(url, wait_until='commit')   # "load" would wait for the fonts
            pg.wait_for_selector('#board .day', state='attached'); pg.wait_for_timeout(wait); return pg
        def shot(pg, name=None):
            b = pg.screenshot(animations='disabled'); name and (OUT / f'font-{engine}-{theme}-{name}.png').write_bytes(b)
            return np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(int)
        wrong = lambda im, ref=None: int((np.abs(im - (whole if ref is None else ref)).max(axis=2) > 8).sum())
        force = lambda pg: (pg.evaluate("()=>{document.fonts.dispatchEvent(new Event('loadingdone'))}"), pg.wait_for_timeout(400))
        # how it must look: fonts are here, and the board is told to redraw
        pg = page(FAST, False); force(pg); whole = shot(pg, 'right'); check('the sample itself has all its fonts', not pg.lost and pg.evaluate("[...document.fonts].every(f=>f.status!=='error')"), pg.lost or ''); pg.context.close()
        for name, url in (('slow', SLOW), ('fast', FAST)):
            pg = page(url, True); n = wrong(shot(pg, name)); check(f'right fonts, {name} loading, silent browser', n == 0, f'{n} wrong pixels'); check(f'no page errors ({name})', not pg.errs, pg.errs or ''); pg.context.close()
        pg = page(SLOW, True, 'classic' if theme == 'chalk' else 'chalk'); pg.locator('#settingsBtn').click(); pg.locator(f'[data-th={theme}]').click(); pg.wait_for_timeout(400); pg.keyboard.press('Escape'); pg.wait_for_timeout(2000)
        n = wrong(shot(pg, 'switch')); check('right fonts after switching to this theme', n == 0 and not pg.errs, f'{n} wrong pixels {pg.errs or ""}'); pg.context.close()
        # close to today: note texts are wrapped by the width of their font; and the day view fits its date to its font
        date = "(()=>{const e=document.getElementById('dvDate');return [e.textContent,e.style.fontSize]})()"
        def day(pg): b = pg.evaluate("(()=>{const r=document.querySelector('.day[data-k=\"2026-12-24\"]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); pg.touchscreen.tap(*b); pg.wait_for_selector('#dayView:not([hidden])')
        pg = page(FAST, False); pg.locator('#todayBtn').tap(); pg.wait_for_timeout(1300); pg.locator('#zoomIn').tap(); pg.wait_for_timeout(1000); zoom = json.loads(pg.evaluate("localStorage.getItem('yearboard-view')")); pg.context.close()
        pg = page(FAST, False, zoom=zoom); pg.reload(); pg.wait_for_timeout(1500); force(pg); near = shot(pg, 'near-right'); pg.context.close()
        pg = page(FAST, False, zoom=zoom); day(pg); pg.wait_for_timeout(700); want = pg.evaluate(date); pg.context.close()
        pg = page(LATE, True, zoom=zoom, wait=3500); n = wrong(shot(pg, 'near'), near); check('notes are wrapped for the right font', n == 0, f'{n} wrong pixels'); pg.context.close()
        pg = page(LATE, True, zoom=zoom, wait=300); day(pg); early = pg.evaluate(date); pg.wait_for_timeout(3500); got = pg.evaluate(date); check('the date of the opened day fits its font', got == want, f'{early} -> {got}, must be {want}'); pg.context.close()
        # the video must wait for every font it draws with, also right after a theme switch
        pg = page(LAST, True, 'classic' if theme == 'chalk' else 'chalk', wait=3000); pg.evaluate(VIDEO); pg.locator('#settingsBtn').click(); pg.locator(f'[data-th={theme}]').click(); pg.locator('[data-a=openVideo]').click(); pg.wait_for_timeout(4500)
        a = pg.evaluate('[__video.n,[...__video.bad]]'); check('the video is drawn only with fonts that are here', a[0] > 100 and not a[1] and not pg.errs, f'{a[0]} texts, wrong: {a[1][:3]}'); pg.context.close()
        pg = page(NONE, True); a = pg.evaluate('__draws'); pg.wait_for_timeout(800); b = pg.evaluate('__draws'); im = shot(pg, 'missing')[250:1300]
        check('fonts that cannot be loaded: the board is drawn and does not redraw forever', a == b and a < 12 and im.std() > 4 and not pg.errs, f'{a} -> {b} draws {pg.errs or ""}'); br.close()
    return res
fails = 0
with ThreadPoolExecutor(2) as ex:
    for rows in ex.map(run, ('chalk', 'classic')):
        for n, ok, info in rows: print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else '')); fails += not ok
print(f'{engine}: ' + ('OK' if not fails else f'{fails} failed')); sys.exit(1 if fails else 0)
