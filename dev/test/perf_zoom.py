"""Measure how smooth zooming and panning are on a big board, on a slowed-down CPU.

Usage: python3 dev/test/perf_zoom.py [dir] [--cpu 6] [--years 3] [--lite]
Builds a heavy dataset (several years, many groups, blocks and notes), opens it on a
phone-sized screen with the CPU slowed down (6x ~ a cheap Android phone), then drives
zoom in/out and panning one step per frame and reports frame times.
"""
import sys, json, argparse, pathlib, functools, threading, http.server, socketserver
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from heavydata import heavy
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example

ap = argparse.ArgumentParser()
ap.add_argument('dir', nargs='?', default=str(pathlib.Path(__file__).parents[2]))
ap.add_argument('--cpu', type=float, default=6)
ap.add_argument('--years', type=int, default=3)
ap.add_argument('--css', default='', help='extra CSS to inject (for experiments)')
ap.add_argument('--js', default='', help='extra JS to run after load (for experiments)')
ap.add_argument('--gpu', action='store_true', help='draw through the GPU path (emulated), closer to a phone')
ap.add_argument('--theme', default=None)
ap.add_argument('--cross', action='store_true', help='past days crossed out instead of dimmed')
ap.add_argument('--gfx', default=None, help='graphics mode to force: full / lite (v10+)')
a = ap.parse_args()

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=a.dir)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
data = heavy(2025, a.years)
if a.cross: data['cfg']['pastStyle'] = 'cross'
ls = {'yearboard-v1': json.dumps(data, ensure_ascii=False), 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
if a.gfx: ls['doska-gfx'] = a.gfx
if a.theme: ls['doska-theme'] = a.theme
seed = 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(
    f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in ls.items()) + '}'

DRIVE = """async ({kind, n, step}) => {
  const vp = document.getElementById('vp'); const cx = innerWidth/2, cy = innerHeight/2;
  const ts = [];
  await new Promise(res => { let i = 0;
    const f = t => { ts.push(t);
      if (i++ >= n) return res();
      const o = {bubbles:true, cancelable:true, clientX:cx, clientY:cy};
      if (kind === 'zoom') vp.dispatchEvent(new WheelEvent('wheel', {...o, ctrlKey:true, deltaY: step}));
      else vp.dispatchEvent(new WheelEvent('wheel', {...o, deltaX: step, deltaY: step/3}));
      requestAnimationFrame(f); };
    requestAnimationFrame(f); });
  const d = ts.slice(1).map((t,i) => t - ts[i]).sort((x,y)=>x-y);
  return {avg: d.reduce((s,x)=>s+x,0)/d.length, med: d[Math.floor(d.length/2)], p95: d[Math.floor(d.length*.95)], max: d[d.length-1]};
}"""

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] if a.gpu else [])
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
    pg = ctx.new_page(); pg.add_init_script(seed)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(2500)
    if a.css: pg.add_style_tag(content=a.css)
    if a.js: pg.evaluate(a.js)
    pg.wait_for_timeout(300)
    cdp = ctx.new_cdp_session(pg)
    cdp.send('Emulation.setCPUThrottlingRate', {'rate': a.cpu}); cdp.send('Performance.enable')
    def metrics():
        m = {x['name']: x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
        return {k: m[k] for k in ('ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'TaskDuration')}
    print(f'{a.years} years, {len(data["days"])} days with blocks, {len(data["groups"])} groups, CPU x{a.cpu}, gfx={a.gfx or "default"}')
    pg.evaluate("document.getElementById('fitBtn').click()"); pg.wait_for_timeout(800)
    # medium zoom (~40%), where the board has many days drawn large
    pg.evaluate("(()=>{const vp=document.getElementById('vp');for(let i=0;i<40;i++)vp.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:innerWidth/2,clientY:innerHeight/2,ctrlKey:true,deltaY:-4}))})()"); pg.wait_for_timeout(800)
    print('medium scale:', pg.evaluate('getComputedStyle(document.getElementById("board")).transform'))
    for name, kind, n, step in [('pan medium', 'pan', 60, 12)]:
        m0 = metrics(); r = pg.evaluate(DRIVE, {'kind': kind, 'n': n, 'step': step}); m1 = metrics()
        dm = {k: round((m1[k] - m0[k]) * 1000 / n, 1) for k in m0}
        print(f'{name:12s} frame median {r["med"]:6.1f} ms  avg {r["avg"]:6.1f}  p95 {r["p95"]:6.1f}  max {r["max"]:6.1f}  | per frame: script {dm["ScriptDuration"]}, style {dm["RecalcStyleDuration"]}, layout {dm["LayoutDuration"]}, all tasks {dm["TaskDuration"]} ms')
    pg.evaluate("document.getElementById('fitBtn').click()"); pg.wait_for_timeout(800)
    print('fit scale:', pg.evaluate('getComputedStyle(document.getElementById("board")).transform'))
    for name, kind, n, step in [('pan at fit', 'pan', 60, 12), ('zoom in', 'zoom', 50, -6), ('pan near', 'pan', 60, 12), ('zoom out', 'zoom', 50, 6), ('zoom in 2', 'zoom', 50, -6), ('zoom out 2', 'zoom', 50, 6)]:
        m0 = metrics(); r = pg.evaluate(DRIVE, {'kind': kind, 'n': n, 'step': step}); m1 = metrics()
        dm = {k: round((m1[k] - m0[k]) * 1000 / n, 1) for k in m0}
        print(f'{name:12s} frame median {r["med"]:6.1f} ms  avg {r["avg"]:6.1f}  p95 {r["p95"]:6.1f}  max {r["max"]:6.1f}  | per frame: script {dm["ScriptDuration"]}, style {dm["RecalcStyleDuration"]}, layout {dm["LayoutDuration"]}, all tasks {dm["TaskDuration"]} ms')
    print('scale at end:', pg.evaluate('getComputedStyle(document.getElementById("board")).transform'))
    print('errors:', errs or 'none')
    br.close()
srv.shutdown()
