"""Record every frame of real two-finger zooming and look for frames where part of the board vanishes.

Usage: python3 dev/test/zoom_frames.py [dir] [--cpu 6] [--years 3] [--theme classic] [--gfx lite] [--sheet out.png]
Opens a heavy 3-year board, pinches far -> near -> far with touch events on a slowed-down CPU, records what the
screen shows, and for each frame counts how many of the month cards that should be on screen are drawn.
A month counts as missing when its area on the frame is flat (no days, no text).
"""
import sys, json, argparse, pathlib, functools, threading, http.server, socketserver, base64, io, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from heavydata import heavy
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
from PIL import Image
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('dir', nargs='?', default=str(pathlib.Path(__file__).parents[2]))
ap.add_argument('--cpu', type=float, default=6)
ap.add_argument('--years', type=int, default=3)
ap.add_argument('--theme', default=None)
ap.add_argument('--gfx', default='full')
ap.add_argument('--steps', type=int, default=45, help='touch moves per pinch (fewer = faster pinch)')
ap.add_argument('--gpu', action='store_true', help='draw through the GPU path (emulated), closer to a phone')
ap.add_argument('--sheet', default=None, help='save a contact sheet of the worst frames')
a = ap.parse_args()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=a.dir)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
data = heavy(2025, a.years); data['cfg']['pastStyle'] = 'cross'
ls = {'yearboard-v1': json.dumps(data, ensure_ascii=False), 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1', 'doska-gfx': a.gfx}
if a.theme: ls['doska-theme'] = a.theme
seed = 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(
    f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in ls.items()) + '}'
W, H = 390, 844
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] if a.gpu else [])
    ctx = br.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
    pg = ctx.new_page(); pg.add_init_script(seed); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/'); pg.wait_for_timeout(2500)
    # log the board transform with the time of every animation frame, to know where months should be
    pg.evaluate("""()=>{window.__log=[];const b=document.getElementById('board');
      window.__months=[...document.querySelectorAll('.month')].map(m=>[m.offsetLeft,m.offsetTop,m.offsetWidth,m.offsetHeight]);
      const f=()=>{const c=window.__cam;if(c)window.__log.push([Date.now(),c.s,c.x,c.y]);else{const m=new DOMMatrix(getComputedStyle(b).transform);window.__log.push([Date.now(),m.a,m.e,m.f]);}requestAnimationFrame(f);};requestAnimationFrame(f);}""")
    cdp = ctx.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate', {'rate': a.cpu})
    frames = []
    def on(ev):
        frames.append((ev['metadata']['timestamp'] * 1000, ev['data'])); cdp.send('Page.screencastFrameAck', {'sessionId': ev['sessionId']})
    cdp.on('Page.screencastFrame', on)
    cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 80, 'maxWidth': W, 'maxHeight': H, 'everyNthFrame': 1})
    def pinch(d0, d1):
        cx, cy = W / 2, H / 2 + 20
        pts = lambda d: [{'x': cx, 'y': cy - d / 2, 'id': 1}, {'x': cx, 'y': cy + d / 2, 'id': 2}]
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pts(d0)})
        for i in range(1, a.steps + 1):
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pts(d0 * (d1 / d0) ** (i / a.steps))}); pg.wait_for_timeout(14)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(700)
    for _ in range(2):
        pinch(100, 560); pinch(120, 500); pinch(560, 100); pinch(500, 120)
    pg.wait_for_timeout(500); cdp.send('Page.stopScreencast')
    log = pg.evaluate('window.__log'); months = pg.evaluate('window.__months'); br.close()
srv.shutdown()

ts = np.array([l[0] for l in log]); rows = []; gaps = []
for t, d in frames:
    im = Image.open(io.BytesIO(base64.b64decode(d))).convert('L'); g = np.asarray(im).astype(np.float32); sc = g.shape[1] / W
    # the frame shows some recent transform: take the best match over the last 250 ms
    best = None
    for i in np.where((ts <= t + 20) & (ts >= t - 250))[0]:
        _, s, x, y = log[i]; miss = tot = 0
        for (l, tp, w, h) in months:
            x0, y0, x1, y1 = l * s + x, tp * s + y, (l + w) * s + x, (tp + h) * s + y
            # grid part only, clipped to the area free of floating buttons
            y0 += 130 * s; x0 += 60 * s; x1 -= 30 * s; y1 -= 170 * s
            x0, x1, y0, y1 = max(x0, 4), min(x1, W - 4), max(y0, 78), min(y1, H - 78)
            if x1 - x0 < 24 or y1 - y0 < 24: continue
            tot += 1; r = g[int(y0 * sc):int(y1 * sc), int(x0 * sc):int(x1 * sc)]
            if r.std() < 2.2: miss += 1
        if tot and (best is None or miss / tot < best[0]): best = (miss / tot, miss, tot, s)
    if best: rows.append((t, best, d))
fr = np.diff([r[0] for r in rows])
bad = [r for r in rows if r[1][0] > 0]
print(f'{pathlib.Path(a.dir).resolve().name}: frames {len(rows)}, with missing months: {len(bad)} ({100*len(bad)/max(len(rows),1):.0f}%), '
      f'worst: {max((r[1][0] for r in rows), default=0)*100:.0f}% of months gone, frame interval median {np.median(fr):.0f} ms p95 {np.percentile(fr,95):.0f} ms, errors {errs or "none"}')
if a.sheet:
    pick = sorted(sorted(rows, key=lambda r: -r[1][0])[:10], key=lambda r: r[0]); sh = Image.new('RGB', (5 * 200, 2 * 433), 'white')
    for i, r in enumerate(pick): sh.paste(Image.open(io.BytesIO(base64.b64decode(r[2]))).convert('RGB').resize((195, 422)), ((i % 5) * 200, (i // 5) * 433))
    sh.save(a.sheet)
sys.exit(1 if bad or errs else 0)
