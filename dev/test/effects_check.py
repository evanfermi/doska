"""Check the chalk effects in the day view: a new block is drawn, a deleted one turns to dust, nothing waits for them and nothing is left behind.
Usage: python3 dev/test/effects_check.py [dir] [webkit]   (screens go to dev/test/out/effects-*.png)"""
import sys, json, io, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
args = [a for a in sys.argv[1:] if a != 'webkit']; WK = 'webkit' in sys.argv[1:]
d = args[0] if args else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
DAY = '2026-12-21'
blk = lambda i, s, l, c: {'id': i, 'title': i, 'start': s, 'dur': l, 'color': c, 'done': False}
DAYS = {DAY: [blk('b1', 540, 60, '#A7CCEB'), blk('b2', 660, 90, '#F2D266'), blk('b3', 660, 90, '#EFA6B4'), blk('b4', 1320, 60, '#A8DCC0')]}
data = {'v': 1, 'notes': {}, 'days': DAYS, 'groups': {}, 'cfg': {'start': 2026, 'count': 1},
        'templates': {'t1': {'name': 'T', 'blocks': [blk('x', 780, 30, '#C9B8EE'), blk('y', 840, 30, '#C9B8EE')], 'createdAt': 1}}}
def seed(theme, gfx):
    kv = {'yearboard-v1': json.dumps(data), 'doska-locale': json.dumps({'lang': 'ru', 'week': 'mon', 'time': '24'}), 'doska-theme': theme, 'doska-gfx': gfx,
          'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return ('window.__buzz=[];Object.defineProperty(Navigator.prototype,"vibrate",{configurable:true,value:p=>{window.__buzz.push(p);return true;}});'
            'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}')
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else ''), flush=True); ok or fails.append(n)
# every effect picture: its layer, whether it takes taps, and the colors painted over each block's place ("x,y,w,h" in #tlc units)
FX = """places=>[...document.querySelectorAll('#tlc .fx')].map(c=>{const s=getComputedStyle(c),L=parseFloat(c.style.left),T=parseFloat(c.style.top),k=c.width/parseFloat(c.style.width),g=c.getContext('2d');
  const at=places.map(([x,y,w,h])=>{const X=Math.round((x-L)*k),Y=Math.round((y-T)*k);if(X+w*k<=0||Y+h*k<=0||X>=c.width||Y>=c.height)return [0,0,0,0];
    const d=g.getImageData(X,Y,Math.round(w*k),Math.round(h*k)).data;let n=0,r=0,gg=0,b=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200){n++;r+=d[i];gg+=d[i+1];b+=d[i+2];}return [n/(d.length/4),r/n,gg/n,b/n];});
  return {z:+s.zIndex,taps:s.pointerEvents!=='none',at};})"""
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    def page(theme='chalk', gfx='full', **kw):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', **kw)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=f'{DAY}T10:20:00'); pg.add_init_script(seed(theme, gfx))
        pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); run(pg, 1500)
        pg.locator('#todayBtn').click(); run(pg, 900)
        b = pg.evaluate("k=>{const r=document.querySelector(`.day[data-k='${k}']`).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.75]}", DAY)
        pg.touchscreen.tap(*b); run(pg, 900); pg.wait_for_selector('#nowl')
        pg.clock.pause_at(pg.evaluate('Date.now()') / 1000 + 1)   # from here on time moves only when the test says so
        return pg
    def run(pg, ms): pg.clock.run_for(ms)
    js = lambda pg, sel: pg.evaluate('s=>document.querySelector(s).click()', sel)
    saved = lambda pg: (run(pg, 400), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1'))"))[1]
    ids = lambda pg, k=DAY: sorted(b['id'] for b in saved(pg)['days'].get(k, []))
    shown = lambda pg: sorted(pg.evaluate("[...document.querySelectorAll('#tlc .blk')].map(b=>b.dataset.id)"))
    count = lambda pg: pg.locator('#tlc .fx').count()
    place = lambda pg, i: pg.evaluate("i=>{const s=document.querySelector(`.blk[data-id='${i}']`).style;return [s.left,s.top,s.width,s.height].map(parseFloat)}", i)
    fx = lambda pg, *places: pg.evaluate(FX, list(places))
    drawn = lambda pg: sorted(pg.evaluate("[...document.querySelectorAll('#tlc .blk.drawn')].map(b=>b.dataset.id)"))
    def open_block(pg, i): pg.touchscreen.tap(*pg.evaluate("i=>{const r=document.querySelector(`.blk[data-id='${i}']`).getBoundingClientRect();return [r.left+40,r.top+12]}", i)); run(pg, 360)   # the bin ignores the second tap of a double tap
    def delete(pg, i): open_block(pg, i); js(pg, '[data-a=blkDel]')
    def clear(pg): js(pg, '#dvMore'); js(pg, '[data-a=clearDay]'); js(pg, '[data-a=clearDay]')
    def free_spot(pg, minute):   # screen point at this minute of the day, near the left edge of the blocks
        return pg.evaluate("m=>{const t=document.getElementById('tlc').getBoundingClientRect(),h=t.height/1440;return [t.left+120,t.top+m*h]}", minute)
    near = lambda got, want: got[0] > .5 and max(abs(a - b) for a, b in zip(got[1:], want)) < 12

    pg = page()
    check('opening a day starts no effect', count(pg) == 0 and not drawn(pg)); run(pg, 31000); check('the half-minute refresh starts no effect', count(pg) == 0 and not drawn(pg))
    before = pg.screenshot(animations='disabled')

    # deleting: gone at once, its color crumbles in the same place
    at = place(pg, 'b1'); delete(pg, 'b1'); now = shown(pg); f = fx(pg, at)
    check('the deleted block turns to chalk of its own color at once', 'b1' not in now and len(f) == 1 and near(f[0]['at'][0], (167, 204, 235)), str(f))
    check('the dust takes no taps', not f[0]['taps'])
    run(pg, 60); a = fx(pg, at)[0]['at'][0][0]; run(pg, 120); b = fx(pg, at)[0]['at'][0][0]; pg.screenshot(path=str(OUT / 'effects-dust.png')); run(pg, 150); c = fx(pg, at)[0]['at'][0][0]
    check('it is wiped away step by step', a > b > c and a > .4 and c < .05, f'{a:.2f} {b:.2f} {c:.2f}')
    run(pg, 700); check('no dust is left behind', count(pg) == 0); check('the deletion is saved', ids(pg) == ['b2', 'b3', 'b4'])

    # undo: drawn again under the real block, then only the block is left
    js(pg, '#toast .undo'); run(pg, 150); f = fx(pg, at); z = pg.evaluate("+getComputedStyle(document.querySelector('.blk')).zIndex")
    check('undo draws the block with chalk, below the real one', shown(pg) == ['b1', 'b2', 'b3', 'b4'] and drawn(pg) == ['b1'] and len(f) == 1 and f[0]['z'] < z and .1 < f[0]['at'][0][0] < .95, str(f))
    pg.screenshot(path=str(OUT / 'effects-draw.png')); run(pg, 700); check('no strokes are left behind', count(pg) == 0 and ids(pg) == ['b1', 'b2', 'b3', 'b4'])
    pg.wait_for_function("!document.getAnimations().some(a=>/^fx/.test(a.animationName))")
    check('afterwards the day looks exactly as before', ImageChops.difference(*(Image.open(io.BytesIO(x)).convert('RGB') for x in (before, pg.screenshot(animations='disabled')))).getbbox() is None)

    # nothing waits: tap into the dust, open a block while it is being drawn, delete while the strokes appear
    delete(pg, 'b1'); run(pg, 40); x, y = free_spot(pg, 555); pg.touchscreen.tap(x, y); run(pg, 40)
    new = [i for i in shown(pg) if i not in ('b2', 'b3', 'b4')]
    check('a tap into falling dust makes a new block there', len(new) == 1 and pg.locator('#bName').count() == 1)
    pg.locator('#bName').fill('New one'); js(pg, '[data-a=blkSave]'); run(pg, 20)
    f = fx(pg, place(pg, new[0])); check('a new block is drawn when its sheet closes, with its name', drawn(pg) == new and pg.locator(f'.blk[data-id="{new[0]}"] .t').text_content() == 'New one' and any(q['z'] < z for q in f))
    open_block(pg, new[0]); check('it opens while being drawn', pg.locator('#bName').input_value() == 'New one')
    js(pg, '[data-a=blkDel]'); run(pg, 30); js(pg, '#toast .undo'); run(pg, 30); delete(pg, 'b2'); run(pg, 30); js(pg, '#toast .undo'); delete(pg, 'b3'); run(pg, 30); js(pg, '#toast .undo'); busy = count(pg); run(pg, 1500)
    check('quick deleting and undoing loses nothing and leaves nothing', busy > 1 and count(pg) == 0 and ids(pg) == sorted(['b2', 'b3', 'b4'] + new), f'{busy} pictures at once')
    x, y = free_spot(pg, 930); pg.touchscreen.tap(x, y); run(pg, 60); js(pg, '#sheet [data-a=close]'); run(pg, 20); closed = drawn(pg)
    check('a new block closed without a name is drawn too', len(closed) == 1); run(pg, 900); open_block(pg, closed[0]); js(pg, '[data-a=blkSave]'); run(pg, 20)
    check('saving a block again draws nothing', count(pg) == 0 and not drawn(pg)); delete(pg, closed[0]); run(pg, 900)

    # strokes go away together with the block they belong to
    at = place(pg, 'b3'); delete(pg, 'b3'); run(pg, 900); js(pg, '#toast .undo'); run(pg, 100); delete(pg, 'b3'); run(pg, 40)
    f = [q['at'][0][0] for q in fx(pg, at) if q['z'] == 1]; check('deleting a block that is being drawn takes its strokes away', max(f, default=0) == 0, str(f))
    run(pg, 900); js(pg, '#toast .undo'); run(pg, 200); g = pg.evaluate("(()=>{const r=document.querySelector(\".blk[data-id='b3'] .grip\").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    pg.mouse.move(*g); pg.mouse.down(); pg.mouse.move(g[0], g[1] - 30); run(pg, 40); f = [q['at'][0][0] for q in fx(pg, at)]; pg.mouse.move(*g); pg.mouse.up(); run(pg, 900)
    check('stretching a block that is being drawn takes its strokes away', max(f, default=0) == 0, str(f))

    # leaving the day or changing the scale ends an effect at once
    delete(pg, 'b2'); run(pg, 40); had = count(pg); js(pg, '#dvNext'); check('another day has no dust from this one', had == 1 and count(pg) == 0)
    js(pg, '#toast .undo'); check('undo from another day shows nothing there', count(pg) == 0 and not drawn(pg)); js(pg, '#dvPrev'); check('coming back shows the block without an effect', 'b2' in shown(pg) and count(pg) == 0 and not drawn(pg))
    delete(pg, 'b2'); run(pg, 40); had = count(pg); pg.evaluate("document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:-20,bubbles:true,cancelable:true,clientX:200,clientY:400}))")
    check('changing the scale ends the effect', had == 1 and count(pg) == 0); js(pg, '#toast .undo'); run(pg, 900); check('no page errors', not pg.errs, str(pg.errs or ''))

    # clearing the day, and a template: every visible block takes part, those off the screen do not
    pg = page(); pl = {i: place(pg, i) for i in ('b1', 'b2', 'b3', 'b4')}; clear(pg); f = fx(pg, *pl.values()); at = f[0]['at'] if f else []
    check('clearing the day crumbles every visible block in its color', len(f) == 1 and near(at[0], (167, 204, 235)) and near(at[1], (242, 210, 102)) and near(at[2], (239, 166, 180)) and at[3][0] == 0 and not shown(pg), str(at))
    size = pg.evaluate("(()=>{const c=document.querySelector('#tlc .fx');return [c.width/2,c.height/2,document.getElementById('tl').clientHeight]})()"); check('the picture is no larger than the screen', size[0] <= 390 and size[1] <= size[2] + 41, str(size))
    pg.screenshot(path=str(OUT / 'effects-clear.png')); run(pg, 40); js(pg, '#toast .undo'); run(pg, 40); back = drawn(pg); run(pg, 1500)
    check('undo draws them all, except the one off the screen', back == ['b1', 'b2', 'b3'] and count(pg) == 0 and ids(pg) == ['b1', 'b2', 'b3', 'b4'], str(back))
    js(pg, '#dvTpl'); js(pg, '[data-tuse=t1]'); js(pg, '[data-tapply=add]'); run(pg, 60); check('blocks of a template are drawn', len(drawn(pg)) == 2 and count(pg) == 1); run(pg, 1500)
    open_block(pg, 'b1'); js(pg, '[data-a=blkCopy]'); js(pg, '#dvPasteBtn'); run(pg, 60); check('a pasted block is drawn', len(drawn(pg)) == 1 and count(pg) == 1); run(pg, 1500); check('nothing is left, no page errors', count(pg) == 0 and not pg.errs, str(pg.errs or ''))

    # a phone out of memory gives no canvas: everything must still work, only without the effect
    pg.evaluate("HTMLCanvasElement.prototype.getContext=()=>null"); delete(pg, 'b1'); gone = 'b1' not in shown(pg) and pg.locator('#toast .undo').is_visible() and not pg.locator('#sheet .sh-head').count()
    js(pg, '#toast .undo'); check('without a canvas deleting and undoing still work', gone and 'b1' in shown(pg) and count(pg) == 0 and not pg.errs)
    pg = page(); pg.evaluate("(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(...a){return this.className==='fx'?g.apply(this,a):null;}})()")
    delete(pg, 'b1'); gone = 'b1' not in shown(pg) and pg.locator('#toast .undo').is_visible(); js(pg, '#toast .undo'); run(pg, 40); check('the same without the chalk texture', gone and 'b1' in shown(pg) and count(pg) == 0 and not pg.errs)

    # one tap, one short tick; the chalk is felt when the block is drawn
    pg = page(); pg.evaluate('window.__buzz.length=0'); pg.touchscreen.tap(*free_spot(pg, 930)); run(pg, 60); a = pg.evaluate('window.__buzz.splice(0)'); n = count(pg); js(pg, '[data-a=blkSave]'); b = pg.evaluate('window.__buzz.splice(0)')
    check('a new block is drawn once, not also behind its sheet', a == [10] and n == 0 and b == [[8, 42, 6, 42, 6]] and count(pg) == 1, f'{a} {n} {b}')

    # quiet modes: no pictures at all; the chalk theme still answers with vibration
    for name, kw, pattern in (('lite graphics', {'gfx': 'lite'}, True), ('reduced motion', {'reduced_motion': 'reduce'}, True), ('classic theme', {'theme': 'classic'}, False)):
        pg = page(**kw); pg.evaluate('window.__buzz.length=0'); delete(pg, 'b1'); a = count(pg); js(pg, '#toast .undo'); n = count(pg) + len(drawn(pg))
        bz = pg.evaluate('window.__buzz'); check(f'{name}: no animation, {"chalk vibration" if pattern else "vibration as before"}', a == n == 0 and shown(pg) == ['b1', 'b2', 'b3', 'b4'] and any(isinstance(q, list) for q in bz) == pattern and not pg.errs, str(bz))
        pg.context.close()
    br.close()
srv.shutdown()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(1 if fails else 0)
