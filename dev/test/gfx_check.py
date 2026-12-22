"""Check the graphics setting (Auto / Full / Lite) and the automatic switch to lite on a slow phone.
Usage: python3 dev/test/gfx_check.py [dir]"""
import sys, json, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from heavydata import heavy
d = sys.argv[1] if len(sys.argv) > 1 else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
data = json.loads((HERE / 'sample.json').read_text(encoding='utf-8'))
def seed_for(data):
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(
        f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in
        {'yearboard-v1': json.dumps(data, ensure_ascii=False), 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}.items()) + '}'
seed_heavy = seed_for(heavy(2025, 3))
seed = 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(
    f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in
    {'yearboard-v1': json.dumps(data, ensure_ascii=False), 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}.items()) + '}'
PHONE = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
fails = []
def check(name, ok): print(('ok   ' if ok else 'FAIL ') + name); ok or fails.append(name)
def tap(pg, sel):
    b = pg.locator(sel).first.bounding_box(); pg.touchscreen.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)
gfx = lambda pg: pg.evaluate('document.documentElement.dataset.gfx')
with sync_playwright() as p:
    br = p.chromium.launch()
    # 1. manual switching
    ctx = br.new_context(**PHONE); pg = ctx.new_page(); pg.add_init_script(seed)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(1200)
    check('auto mode starts as full on a normal device', gfx(pg) == 'full')
    tap(pg, '#settingsBtn'); pg.wait_for_timeout(600)
    pg.locator('button[data-gq="lite"]').scroll_into_view_if_needed(); tap(pg, 'button[data-gq="lite"]'); pg.wait_for_timeout(500)
    check('choosing Lite switches the page to lite', gfx(pg) == 'lite')
    check('Lite button is highlighted', 'on' in (pg.locator('button[data-gq="lite"]').get_attribute('class') or ''))
    pg.keyboard.press('Escape'); pg.reload(); pg.wait_for_timeout(1200)
    check('lite survives a reload (set before first paint)', gfx(pg) == 'lite')
    check('no dot grid in lite', pg.evaluate("getComputedStyle(document.getElementById('vp')).backgroundImage") == 'none')
    pg.screenshot(path=str(HERE / 'out' / 'gfx-lite-board.png'))
    tap(pg, '#settingsBtn'); pg.wait_for_timeout(600)
    pg.locator('button[data-gq="full"]').scroll_into_view_if_needed(); tap(pg, 'button[data-gq="full"]'); pg.wait_for_timeout(400)
    check('choosing Full switches back', gfx(pg) == 'full')
    check('no page errors', not errs); errs and print(errs)
    ctx.close()
    # 2. automatic switch on a very slow phone (3-year board), auto mode. Every redraw of the board takes 70 ms: slowing down the CPU
    # through the browser gives ragged frames (17, 17, 350 ms), and the result depended on how busy the computer was
    slow = "{let on=0;window.__slow=v=>{on=v};const f=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...a){if(on&&this.canvas.id==='paint')for(const t=performance.now();performance.now()-t<on;);return f.apply(this,a);};addEventListener('pointerdown',e=>{window.__pid=e.pointerId},true);}"
    ctx = br.new_context(**PHONE); pg = ctx.new_page(); pg.add_init_script(seed_heavy + slow)
    pg.goto(url); pg.wait_for_timeout(2500); pg.evaluate("document.getElementById('fitBtn').click()"); pg.wait_for_timeout(800)
    cdp = ctx.new_cdp_session(pg); pg.evaluate('()=>__slow(70)')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 200, 'y': 420}]})
    # a real finger never pauses, so there is a move in every frame. Moves sent from here would come too late for the next frame,
    # and the app would measure the empty, fast frames in between
    pg.evaluate("""()=>{let i=0;const el=document.elementFromPoint(200,420);const f=()=>{if(__gfxProbe.done||i++>150)return;
      el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:__pid,pointerType:'touch',clientX:200+3*(30-Math.abs(i%60-30)),clientY:420+i%7}));requestAnimationFrame(f);};f();}""")
    pg.wait_for_function('__gfxProbe.done', timeout=30000)
    probe = pg.evaluate('({n: __gfxProbe.s.length, med: [...__gfxProbe.s].sort((a,b)=>a-b)[__gfxProbe.s.length>>1]})'); print('     probe:', probe)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    pg.evaluate('()=>__slow(0)'); pg.wait_for_timeout(1500)
    check('slow panning switches auto mode to lite', gfx(pg) == 'lite')
    check('a toast explains the switch', 'лёгкая' in (pg.locator('#toast').text_content() or ''))
    check('the decision is remembered', pg.evaluate("localStorage.getItem('doska-gfx-auto')") == 'lite')
    ctx.close()
    # 3. a normal-speed phone panning stays full
    ctx = br.new_context(**PHONE); pg = ctx.new_page(); pg.add_init_script(seed)
    pg.goto(url); pg.wait_for_timeout(1500)
    cdp = ctx.new_cdp_session(pg); x = 200
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': 420}]})
    for i in range(90):
        x += 3 if (i // 30) % 2 == 0 else -3
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': 420}]}); pg.wait_for_timeout(16)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(800)
    check('normal-speed panning stays full', gfx(pg) == 'full')
    ctx.close(); br.close()
srv.shutdown()
print('OK' if not fails else f'{len(fails)} failed'); sys.exit(1 if fails else 0)
