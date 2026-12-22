"""Check the "My year" video: makes real clips through the UI and looks at the finished file and its frames.
Usage: python3 dev/test/video_check.py [dir]   (frames go to dev/test/out/video-*.png)
Privacy is checked by recording every string the painter draws while a clip is made."""
import sys, json, pathlib, functools, threading, http.server, socketserver, base64, io, struct
from concurrent.futures import ThreadPoolExecutor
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
TODAY = '2026-12-21'
blk = lambda i, s, n, t: {'id': i, 'title': t, 'start': s, 'dur': n, 'color': '#E2A857', 'done': False}
NOTE, BLOCK, GROUP = 'SECRETNOTE', 'BLOCKNAME', 'GROUPNAME'
def data(blocks=TODAY, start=2026, count=1, extra=[]):
    return {'v': 1, 'notes': {TODAY: NOTE, '2026-03-05': NOTE}, 'days': {blocks: [blk('a', 480, 360, BLOCK), blk('b', 900, 60, BLOCK), blk('c', 1380, 60, '')]} if blocks else {},
            'groups': {'g': {'name': GROUP, 'color': 'blue', 'days': [f'2026-01-{i:02d}' for i in range(5, 25)] + (['2025-06-10', '2027-02-03'] if count > 1 else []) + extra, 'comments': [], 'createdAt': 1}}, 'templates': {}, 'cfg': {'start': start, 'count': count}}
SPY = "window.__txt=new Set();window.__n=0;{const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s,...a){window.__n++;window.__txt.add(String(s));return f.call(this,s,...a);};}"
def mp4_order(b): # names of the top level boxes
    out, i = [], 0
    while i < len(b): n, t = struct.unpack('>I4s', b[i:i + 8]); out.append(t.decode()); i += n
    return out, i == len(b)
def run(name, dt=None, theme='chalk', lang='ru', hide=False, init='', today=TODAY, act=None):
    res = []; check = lambda n, ok, info='': res.append((f'{name}: {n}', bool(ok), str(info)))
    with sync_playwright() as p:
        br = p.chromium.launch(); ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
        pg = ctx.new_page(); pg.set_default_timeout(8000); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.clock.set_fixed_time(today + 'T13:20:00')
        kv = {'yearboard-v1': json.dumps(dt or data()), 'doska-theme': theme, 'doska-locale': json.dumps({'lang': lang, 'week': 'mon', 'time': '24'}), 'doska-video-hide': '1' if hide else '',
              'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
        pg.add_init_script(SPY + init + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); pg.wait_for_timeout(700)
        board = lambda: np.asarray(Image.open(io.BytesIO(pg.screenshot(animations='disabled'))).convert('RGB')).astype(int)[200:1300]   # without buttons and messages
        before = board(); pg.locator('#settingsBtn').click(); pg.locator('[data-a=openVideo]').click(); pg.wait_for_selector('#vidStage canvas'); pg.wait_for_timeout(400); pg.evaluate('__txt.clear()')
        if act: act(pg, check)
        else:
            pg.locator('[data-a=vidMake]').click(); pg.wait_for_selector('#vidStage video', timeout=30000)
            pg.wait_for_function("document.querySelector('#vidStage video').readyState>1")
            size = pg.evaluate("(()=>{const v=document.querySelector('#vidStage video');v.pause();return [v.videoWidth,v.videoHeight,v.duration]})()"); check('1080×1920, 10-13 s', size[:2] == [1080, 1920] and 9.9 < size[2] < 13, size)
            with pg.expect_download() as dl: pg.locator('[data-a=vidSave]').click()
            f = OUT / f'video-{name.replace(" ", "-")}.mp4'; dl.value.save_as(f); b = f.read_bytes(); check('file name', dl.value.suggested_filename == ('my-year' if lang == 'en' else 'moy-god') + '-2026.mp4', dl.value.suggested_filename)
            def frame(t, save=None): # what a player shows at second t
                u = pg.evaluate("""async t=>{const v=document.querySelector('#vidStage video');await new Promise(r=>{v.onseeked=r;v.currentTime=t});const c=document.createElement('canvas');c.width=270;c.height=480;c.getContext('2d').drawImage(v,0,0,270,480);return c.toDataURL().split(',')[1]}""", t)
                im = Image.open(io.BytesIO(base64.b64decode(u))).convert('RGB'); save and im.save(OUT / f'video-{name.replace(" ", "-")}-{save}.png'); return np.asarray(im).astype(int)
            txt = pg.evaluate('[...__txt]'); has = lambda s: any(s[:5] in x for x in txt)
            check('note text is never drawn', not has(NOTE))
            ctxd = {'pg': pg, 'frame': frame, 'has': has, 'bytes': b, 'dur': size[2], 'check': check, 'txt': txt}
            EXTRA[name](ctxd)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(500); check('the board on the screen is unchanged after it', np.abs(board() - before).max() < 3)
        check('no missing translations, no page errors', pg.evaluate('window.__i18nMiss.size') == 0 and not errs, errs or ''); br.close()
    return res
def story(c):
    f, check = c['frame'], c['check']; jan = lambda a: a[90:112, 36:88]
    a, b, end = f(.1, 'start'), f(4.9, 'filled'), f(c['dur'] - .1, 'end'); day = f(10.7, 'day'); mid = f(7.2, 'month')
    check('January is empty at first and filled later', np.abs(jan(a) - jan(b)).mean() > 12, f'{np.abs(jan(a) - jan(b)).mean():.0f} levels')
    orange = lambda x: int((np.abs(x - [226, 168, 87]).max(axis=2) < 26).sum())
    check('blocks appear only when the day opens', orange(mid) < 400 < 8000 < orange(day), f'{orange(mid)} -> {orange(day)} px')
    check('the end is only the name and the year', (np.abs(end - end[3, 3]).max(axis=2) > 40).mean() < .06)
    order, whole = mp4_order(c['bytes']); check('index first, boxes add up', order == ['ftyp', 'moov', 'mdat'] and whole, order)
    check('names are drawn when not hidden', c['has'](BLOCK) and c['has'](GROUP))
def hidden(c): c['check']('no block or group names with "hide names"', not c['has'](BLOCK) and not c['has'](GROUP))
def other_day(c): c['check']('the closest day with blocks opens instead', any('18 декабря 2026' == x for x in c['txt']) and 'сегодня' not in c['txt'])
def no_blocks(c): c['check']('without blocks the clip is shorter and opens no day', c['dur'] < 10.5 and not any('21 декабря 2026' == x for x in c['txt']), c['dur'])
def plan_b(c): c['check']('names drawn', c['has'](BLOCK))
EXTRA = {'chalk': story, 'classic en': hidden, 'other day': other_day, 'no blocks': no_blocks, 'bad date': no_blocks, 'real time recorder': plan_b}
def cancel(pg, check):
    pg.locator('[data-a=vidMake]').click(); pg.wait_for_timeout(500); working = pg.locator('#vidBar').count() == 1; check('the button says Cancel', pg.locator('[data-a=vidStop]').inner_text() == 'Cancel'); pg.locator('[data-a=vidStop]').click(); pg.wait_for_timeout(300)
    check('"Cancel" returns to the preview', working and pg.locator('[data-a=vidMake]').count() == 1 and pg.locator('#vidStage canvas').count() == 1)
    pg.locator('label[for=vidHide]').click(); pg.wait_for_timeout(200); check('the hide switch is remembered', pg.evaluate("localStorage.getItem('doska-video-hide')") == '1')
    pg.locator('[data-a=vidMake]').click(); pg.wait_for_timeout(500); pg.locator('#sheet [data-a=close]').click(); pg.wait_for_timeout(400); a = pg.evaluate('__n'); pg.wait_for_timeout(500)
    check('closing the sheet stops all work', pg.evaluate('__n') == a and pg.locator('#sheetWrap').is_hidden())
def stuck(pg, check): # an encoder that never frees its queue, as a phone may do in the background
    pg.locator('[data-a=vidMake]').click(); pg.wait_for_timeout(500); pg.locator('[data-a=vidStop]').click(); pg.wait_for_timeout(400)
    check('"Cancel" frees a stuck encoder', pg.evaluate('__closed') == 1 and pg.locator('[data-a=vidMake]').count() == 1)
def background(pg, check):
    pg.locator('[data-a=vidMake]').click(); pg.wait_for_timeout(900); hide = lambda v: pg.evaluate("v=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>v});document.dispatchEvent(new Event('visibilitychange'))}", v)
    # in the background a browser holds back animation frames and gives them out again later
    pg.evaluate('()=>{const q=[],f=requestAnimationFrame;window.requestAnimationFrame=c=>{q.push(c);return 0;};window.__back=()=>{window.requestAnimationFrame=f;q.forEach(c=>f(c));};}'); pg.wait_for_timeout(150)
    hide(True); pg.wait_for_timeout(600); hide(False); pg.evaluate('__back()'); pg.wait_for_timeout(500)
    check('leaving the app stops a real time recording and says so', 'Не получилось создать видео' in pg.locator('#toast').inner_text() and pg.locator('#vidStage video').count() == 0 and pg.locator('[data-a=vidMake]').count() == 1); pg.wait_for_timeout(2600)
STUCK = "window.__closed=0;Object.defineProperty(VideoEncoder.prototype,'encodeQueueSize',{get:()=>9});{const c=VideoEncoder.prototype.close;VideoEncoder.prototype.close=function(){window.__closed++;return c.call(this)};}"
JOBS = [('chalk', {}), ('classic en', dict(theme='classic', lang='en', hide=True)), ('other day', dict(dt=data('2026-12-18', 2025, 3))), ('no blocks', dict(dt=data(None))),
        ('real time recorder', dict(init='delete window.VideoEncoder;')), ('cancel', dict(act=cancel, lang='en')),
        ('stuck encoder', dict(act=stuck, init=STUCK)), ('background', dict(act=background, init='delete window.VideoEncoder;')), ('bad date', dict(dt=data(None, extra=['2026-02-30'])))]
fails = []
with ThreadPoolExecutor(3) as ex:
    for fut in [ex.submit(run, n, **k) for n, k in JOBS]:
        try: rows = fut.result()
        except Exception as e: rows = [(f'crashed: {str(e)[:150]!r}', False, '')]
        for n, ok, info in rows: print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else '')); ok or fails.append(n)
srv.shutdown(); print('OK' if not fails else f'{len(fails)} failed'); sys.exit(1 if fails else 0)
