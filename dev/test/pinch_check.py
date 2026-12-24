"""Check the seamless pinch: board - day - hours and back, to another day, without lifting the fingers.
Usage: python3 dev/test/pinch_check.py [dir] [webkit] [1|2]   (1 = the way itself, 2 = interruptions and odd cases, no number = both; screens go to dev/test/out/pinch-*.png)
Chromium gets real two-finger touches; WebKit has no way to send them, so there the pointer events are made by hand."""
import sys, json, math, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
WK = 'webkit' in sys.argv[1:]; part = [a for a in sys.argv[1:] if a in ('1', '2', '3')] or ['1', '2', '3']; args = [a for a in sys.argv[1:] if a not in ('webkit', '1', '2', '3')]
d = args[0] if args else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
A, B, BLOCKS = '2026-12-16', '2026-12-18', [{'id': 'b1', 'title': 'One', 'start': 600, 'dur': 90, 'color': '#A7CCEB', 'done': False}]
data = {'v': 1, 'notes': {}, 'templates': {}, 'days': {A: BLOCKS, '2026-12-31': []}, 'groups': {'g1': {'name': 'Trip', 'color': 'blue', 'days': [f'2026-12-{n}' for n in range(14, 21)], 'comments': [], 'createdAt': 1}}, 'cfg': {'start': 2026, 'count': 1}}
def seed(gfx):
    kv = {'yearboard-v1': json.dumps(data), 'doska-locale': json.dumps({'lang': 'ru', 'week': 'mon', 'time': '24'}), 'doska-theme': 'chalk', 'doska-gfx': gfx, 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}window.__buzz=[];navigator.vibrate=p=>{window.__buzz.push(p);return true};'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else ''), flush=True); ok or fails.append(n)
class Hand:
    """fingers on the glass; pts: {id: (x, y)}"""
    def __init__(self, pg): self.pg = pg; self.pts = {}; self.cdp = None if WK else pg.context.new_cdp_session(pg); self.m = (206, 435); self.d = 100
    def send(self, new, cancel=False):
        old, self.pts = self.pts, dict(new)
        if WK:
            js = """l=>{const T=window.__tg||(window.__tg={});for(const [t,i,x,y,first] of l){if(t==='pointerdown')T[i]=document.elementFromPoint(x,y);
              T[i].dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:100+i,pointerType:'touch',isPrimary:first,clientX:x,clientY:y}));if(t==='pointerdown')T[i]=T[i].closest('#vp,#tl')||T[i]}}"""   # both capture the pointer
            self.pg.evaluate(js, [['pointerdown' if i not in old else 'pointermove', i, x, y, i == 1] for i, (x, y) in new.items() if old.get(i) != (x, y)]
                             + [['pointercancel' if cancel else 'pointerup', i, x, y, i == 1] for i, (x, y) in old.items() if i not in new])
        else:
            gone = {i: q for i, q in old.items() if i not in new}   # to lift one of two fingers, "touchEnd" must name it
            kind, pts = ('touchCancel', {}) if cancel else ('touchEnd', gone if new else {}) if gone else ('touchStart' if set(new) - set(old) else 'touchMove', new)
            self.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in pts.items()]})
    def pair(self, m, d): self.m, self.d = m, d; return {1: (m[0], m[1] - d / 2), 2: (m[0], m[1] + d / 2)}
    def down(self, m, d): p = self.pair(m, d); self.send({1: p[1]}); self.send(p)
    def to(self, d=None, m=None, n=14, ms=12):
        d0, m0 = self.d, self.m; d = d or d0; m = m or m0
        for i in range(1, n + 1): k = i / n; self.send(self.pair((m0[0] + (m[0] - m0[0]) * k, m0[1] + (m[1] - m0[1]) * k), d0 * (d / d0) ** k)); self.pg.wait_for_timeout(ms)
        self.pg.wait_for_timeout(50)   # the last move has been drawn
    def drag(self, m, n=26, ms=12, wob=.12, drift=.1, phase=0):
        # a real hand: while two fingers move the board, their distance sways (about twice a second) and slowly changes, and each of them trembles
        d0, m0 = self.d, self.m
        for i in range(1, n + 1):
            k = i / n; q = self.pair((m0[0] + (m[0] - m0[0]) * k, m0[1] + (m[1] - m0[1]) * k), d0 * (1 + wob * (math.sin(phase + i * .25) - math.sin(phase)) + drift * k))
            self.send({j: (x + 3 * math.sin(i * 2.1 + j), y + 2 * math.cos(i * 1.7 + j)) for j, (x, y) in q.items()}); self.pg.wait_for_timeout(ms)
        self.m = m; self.pg.wait_for_timeout(50)
    def rest(self, n=20):   # fingers that have stopped still tremble
        q = dict(self.pts)
        for i in range(1, n + 1): self.send({j: (x + i % 2, y) for j, (x, y) in q.items()}); self.pg.wait_for_timeout(16)
    def up(self, cancel=False): self.send({}, cancel)
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    W = lambda pg, ms: pg.wait_for_timeout(ms)
    def page(gfx='full', w=412, h=870, **kw):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=True, has_touch=True, service_workers='block', **kw)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time='2026-12-16T10:20:00'); pg.add_init_script(seed(gfx)); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 900); pg.locator('#todayBtn').click(); W(pg, 700); return pg, Hand(pg)
    def at(pg, k): W(pg, 170); return tuple(pg.evaluate("k=>{const r=document.querySelector(`#board .day[data-k='${k}']`).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", k))
    # what is seen: is the day shown, how big is its frame (1 = the whole screen), which date, hour scale in px, board scale
    LOOK = """()=>{const v=document.getElementById('dayView'),shown=!v.hidden&&v.style.visibility!=='hidden',t=new DOMMatrix(getComputedStyle(v).transform),l=document.querySelector('#tlc');
      return {day:shown,k:+t.a.toFixed(3),date:shown?document.getElementById('dvDate').textContent:'',hour:Math.round(parseFloat(l.style.height)/24)||0,s:+new DOMMatrix(getComputedStyle(document.getElementById('board')).transform).a.toFixed(2),
      blocks:document.querySelectorAll('.blk').length,opacity:v.style.opacity,dim:document.getElementById('vp').style.opacity,html:v.hidden}}"""
    look = lambda pg: pg.evaluate(LOOK)
    def settled(pg): W(pg, 600); return look(pg)
    saved = lambda pg: (W(pg, 450), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1'))"))[1]
    unit = lambda pg: W(pg, 170) or look(pg)['s']
    # from the board scale s: the finger distances where a day starts to unfold (3 * 1.06) and where it is open (1.5 times more)
    def marks(pg, d0): u = d0 * 3.18 / unit(pg); return u, u * 1.5

    if '1' in part:
        # one touch, never lifted: board -> A -> board -> B
        pg, hand = page(); c = at(pg, A); u, full = marks(pg, 60); hand.down(c, 60); hand.to(u * 1.25); half = look(pg); W(pg, 350); still = look(pg)
        check('the day unfolds with the fingers and waits when they wait', half['day'] and .4 < half['k'] < .95 and {**still, 's': 0} == {**half, 's': 0} and half['date'].startswith('16'), f'{half}'); pg.screenshot(path=str(OUT / 'pinch-half.png'))
        hand.to(u * 1.05, n=6); less = look(pg); hand.to(u * 1.4, n=6); more = look(pg); check('back and forth', less['k'] < half['k'] < more['k'] < 1, f"{less['k']} {half['k']} {more['k']}")
        hand.to(full * 1.02); opened = look(pg); buzz = pg.evaluate('window.__buzz.length'); check('it opens under the fingers, with one short buzz', opened['k'] == 1 and opened['blocks'] == 1 and buzz == 1, f'{opened} {buzz}')
        hand.to(full * 1.05 * 1.5); big = look(pg); check('further apart: the hours grow', big['hour'] > opened['hour'] * 1.3, f"{opened['hour']} -> {big['hour']}")
        hand.to(u * 1.2, n=20); fold = look(pg); check('together: hours back, then the day folds at once', fold['day'] and fold['k'] < 1 and fold['hour'] == opened['hour'], f'{fold}')
        hand.to(110, n=14); W(pg, 170); far = look(pg); check('the board is there again, still the same touch', not far['day'] and not far['dim'] and .3 < far['s'] < 2 and len(hand.pts) == 2, f'{far}'); pg.screenshot(path=str(OUT / 'pinch-board.png'))
        ring = lambda: pg.evaluate("(()=>{const e=document.getElementById('aimCell');if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        near = lambda p, q, r: bool(p and q) and math.dist(p, q) < r
        r0, a0 = ring(), at(pg, A); check('a frame shows the day that would open', near(r0, a0, 3), f'{r0} {a0}'); b0 = at(pg, B); s0 = unit(pg)
        aim = (hand.m[0] + a0[0] - b0[0], hand.m[1] + a0[1] - b0[1]); hand.drag(aim); b1 = at(pg, B); s1 = unit(pg); r1 = ring(); pg.screenshot(path=str(OUT / 'pinch-aim.png'))
        check('two fingers of a real hand move the board and do not zoom it', abs(s1 / s0 - 1) < .06 and near(b1, a0, 16), f'{s0} {s1} {b1} {a0}'); check('and bring another day into the frame', near(r1, b1, 3), f'{r1} {b1}')
        hand.to(hand.d * 7, n=24); other = look(pg); check('it opens and the frame is gone', ring() is None and other['k'] == 1 and other['date'].startswith('18') and other['blocks'] == 0, f'{other}'); hand.up(); end = settled(pg)
        check('it stays after the fingers lift', end['day'] and end['k'] == 1 and end['date'].startswith('18')); pg.locator('#dvBack').click(); W(pg, 600); s = look(pg); x, y = at(pg, B)
        check('“Board” leads back to that day', s['html'] and s['s'] == 3 and 0 < x < 412 and 60 < y < 810, f'{s} {x:.0f} {y:.0f}'); check('nothing in the data has changed', saved(pg)['days'].get(A) == BLOCKS and B not in saved(pg)['days'])
        pg.touchscreen.tap(x, y); W(pg, 600); s = look(pg); check('a tap opens a day as before', s['day'] and s['k'] == 1 and s['date'].startswith('18')); pg.locator('#dvBack').click(); W(pg, 500)

        # two fingers of a real hand from the start: on the board, in a day; a pinch with one finger at rest is still a pinch
        pg.locator('#todayBtn').click(); W(pg, 700); a0 = at(pg, A); s0 = unit(pg); hand.down((206, 435), 120); hand.drag((110, 500), phase=2); a1 = at(pg, A); s1 = unit(pg); hand.to(hand.d * 2, n=12); s2 = unit(pg); hand.up(); W(pg, 300)
        check('two fingers move the board as one does', abs(s1 / s0 - 1) < .06 and near(a1, (a0[0] - 96, a0[1] + 65), 18), f'{s0} {s1} {a0} {a1}'); check('then spread it without being lifted', 1.5 < s2 / s1 < 2.3, f'{s1} {s2}')
        pg.locator('#todayBtn').click(); W(pg, 700); s0 = unit(pg); hand.down((206, 435), 80)
        for i in range(1, 21): hand.send({1: hand.pts[1], 2: (206, 475 + i * 6)}); W(pg, 14)
        W(pg, 60); s1 = unit(pg); hand.up(); W(pg, 300); check('a pinch with one finger at rest', abs(s1 / s0 - 2.5) < .2, f'{s0} {s1}')
        pg.locator('#todayBtn').click(); W(pg, 700); pg.touchscreen.tap(*at(pg, A)); W(pg, 600); h0 = look(pg)['hour']; hours = lambda y: pg.evaluate("y=>(y-document.getElementById('tlc').getBoundingClientRect().top)/document.getElementById('tlc').offsetHeight*24", y); y0 = hours(600); hand.down((206, 600), 160); hand.drag((206, 440), phase=4); h1 = look(pg)['hour']; y1 = hours(440); hand.up(); W(pg, 200)
        check('two fingers scroll a day without changing its hours', abs(h1 / h0 - 1) < .06 and abs(y1 - y0) < .15, f'{h0} {h1} {y0:.2f} {y1:.2f}'); pg.locator('#dvBack').click(); W(pg, 500)   # the same hour stays between the fingers

        # letting go half way
        def half_way(turn, share, wait=0):
            pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60)
            if turn < 0: hand.to(full * .99)
            elif turn == 0: hand.to(u * 1.5 ** .5)
            hand.to(u * 1.5 ** share, n=8); W(pg, wait); hand.up(); r = settled(pg)
            if r['day']: pg.locator('#dvBack').click(); W(pg, 500)
            return r['day'], r['k'] == 1 or not r['day'], r['html'] != r['day'] and not r['dim'] + r['opacity'], r['s'] <= 3.01 or r['day']
        got = [half_way(1, .35), half_way(-1, .7), half_way(0, .7, 300), half_way(0, .3, 300)]
        check('let go half way: moving apart opens, moving together closes, at rest the nearer end', got == [(True,) * 4, (False, True, True, True), (True,) * 4, (False, True, True, True)], f'{got}')

        # caught while it settles; the system takes the touch away
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(u * 1.2); hand.up(); W(pg, 60); hand.down((206, 520), 200); a = look(pg); W(pg, 400); b = look(pg); hand.to(60); f = ring(); hand.up(); e = settled(pg)
        check('a day that settles can be caught and folded back', a['day'] and abs(a['k'] - b['k']) < .02 and b['k'] < 1 and not e['day'], f"{a['k']} {b['k']} {e}"); check('the frame is there only while two fingers are down', f and ring() is None, f'{f}')
        pg.locator('#todayBtn').click(); W(pg, 700); hand.down(at(pg, A), 60); hand.to(u * 1.3); hand.up(cancel=True); a = settled(pg); check('a touch taken away by the system leaves nothing half open', a['k'] == 1 and a['html'] != a['day'], f'{a}')
        if a['day']: pg.locator('#dvBack').click(); W(pg, 500)

        # one finger stays
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(full * 1.03); one = hand.pts[1]; hand.send({1: one}); W(pg, 40)
        y = lambda: pg.evaluate("new DOMMatrix(getComputedStyle(document.getElementById('tlc')).transform).f"); y0 = y()
        for i in range(1, 9): hand.send({1: (one[0], one[1] + i * 10)}); W(pg, 12)
        W(pg, 60); y1 = y(); hand.up(); W(pg, 500); check('the finger that stays scrolls the day', abs(y1 - y0 - 80) < 3 and look(pg)['day'] and saved(pg)['days'].get(A) == BLOCKS, f'{y0:.0f} {y1:.0f}')
        n = look(pg)['blocks']; hand.down((230, 500), 500); hand.to(70, n=20); one = hand.pts[2]; hand.send({2: one}); W(pg, 450); p0 = at(pg, A)
        for i in range(1, 9): hand.send({2: (one[0] - i * 8, one[1])}); W(pg, 12)
        p1 = at(pg, A); hand.up(); e = settled(pg); check('or moves the board', not e['day'] and e['html'] and abs(p0[0] - p1[0] - 64) < 3, f'{p0} {p1} {e}')

        # from an open day, with a note being written
        pg.touchscreen.tap(*at(pg, A)); W(pg, 600); pg.locator('#dnToggle').click(); W(pg, 300); pg.locator('#dnText').click(); pg.keyboard.type('hello'); hour = look(pg)['hour']; box = pg.evaluate("(()=>{const r=document.getElementById('tl').getBoundingClientRect();return [r.top,r.bottom]})()")
        my = (box[0] + box[1]) / 2; hand.down((200, my), box[1] - box[0] - 30); hand.to(50, n=24); W(pg, 170); f = look(pg); a = at(pg, A); hand.up(); W(pg, 300)
        check('from an open day to the board: its cell is between the fingers', not f['day'] and math.dist(a, (200, my)) < 25, f'{f} {a}'); check('the note is saved', saved(pg)['notes'].get(A) in ('hello', {'text': 'hello'}) or 'hello' in json.dumps(saved(pg)['notes']))
        pg.touchscreen.tap(*at(pg, A)); W(pg, 600); check('the hours were squeezed only on the way out', look(pg)['hour'] == hour, f"{look(pg)['hour']} {hour}"); pg.locator('#dnToggle').click(); W(pg, 250)
        pg.evaluate("document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:-9999,cancelable:true}))"); hand.down((200, 480), 200); hand.to(330); a = look(pg)['hour']; hand.up(); W(pg, 100); keep = pg.evaluate("localStorage.getItem('yearboard-hour')")
        check('the hour scale chosen by hand is kept', a > hour * 1.4 and abs(int(keep) - a) <= 1, f'{hour} {a} {keep}')

        # a block is being dragged when the second finger lands: it stays where it is
        r = pg.evaluate("(()=>{document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:-9999,cancelable:true}));document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:document.querySelector('.blk').offsetTop-100,cancelable:true}));const r=document.querySelector('.blk').getBoundingClientRect();return [r.left+60,r.top+20]})()")
        hand.send({1: tuple(r)}); W(pg, 300)
        for i in range(1, 6): hand.send({1: (r[0], r[1] + i * 12)}); W(pg, 16)
        hand.send({1: hand.pts[1], 2: (r[0] + 40, r[1] + 260)}); W(pg, 30); hand.up(); W(pg, 100); b = saved(pg)['days'][A]
        check('a block being dragged when the second finger lands is saved', len(b) == 1 and b[0]['start'] > 600 and pg.locator('.blk.lift,.ghost').count() == 0, f'{b}'); check('no page errors', not pg.errs, str(pg.errs or '')); pg.context.close()

    if '2' in part:
        # the browser never tells that a finger was lifted (once on the board, once in the middle of a pinch): the next touch works again
        pg, hand = page(); lose = lambda pts: pg.evaluate("l=>{for(const [i,x,y] of l)document.elementFromPoint(x,y).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:i,pointerType:'touch',isPrimary:i===50,clientX:x,clientY:y}))}", pts)
        def tap(k):   # the first touch after the loss may be spent on noticing it
            for _ in range(2):
                if not look(pg)['day']: pg.touchscreen.tap(*at(pg, k)); W(pg, 700)
            return look(pg)
        back = lambda ms=600: (pg.evaluate("document.getElementById('dvBack').click()"), W(pg, ms))
        lose([[50, 200, 435]]); a = tap(A); back(); lose([[50, 200, 380], [51, 200, 500]]); b = tap(A); check('a lost finger does not block the board', a['k'] == 1 and a['day'] and b['day'] and b['k'] == 1 and not pg.errs, f'{a} {b} {pg.errs}')

        # “Board” pressed and the board touched at once, while the day is still folding
        s0 = unit(pg); back(110); hand.down((206, 435), 640); W(pg, 500); hand.to(320, n=10); W(pg, 200); a = look(pg); hand.up(); W(pg, 500); check('two fingers on the board while the day is closing', not a['day'] and .42 < a['s'] / s0 < .58 and look(pg)['html'], f'{s0} {a}')
        tap(A); back(110); hand.send({1: (206, 120)}); W(pg, 40); hand.up(); W(pg, 700); a = look(pg); check('one finger then leaves the board at its scale', a['s'] <= 3 and a['html'], f'{a}'); b = tap(A); check('and a day opens again', b['day'] and b['k'] == 1, f'{b}')

        # Escape in the middle of a pinch: as if there had been no pinch
        h = b['hour']; hand.down((200, 500), 200); hand.to(300, n=6); g = look(pg)['hour']; pg.keyboard.press('Escape'); W(pg, 500); hand.up(); W(pg, 200); a = tap(A); hand.down((200, 500), 300); hand.to(155, n=6); l = look(pg); pg.keyboard.press('Escape'); W(pg, 500); hand.up(); W(pg, 200); b = tap(A)
        check('Escape during a pinch closes the day and forgets the pinch', g > h * 1.3 and l['hour'] < h * .7 and a['hour'] == b['hour'] == h and b['k'] == 1, f"{h} {g} {a['hour']} {l['hour']} {b['hour']}"); back()

        # one of two fingers is lifted and comes back (Safari may call it the first finger again)
        pg.locator('#todayBtn').click(); W(pg, 700); hand.down(at(pg, A), 100); hand.to(180, n=6); two = hand.pts; hand.send({2: two[2]}); W(pg, 60); s0 = unit(pg); hand.send(two); W(pg, 30); hand.to(330, n=8); s1 = unit(pg); hand.up(); W(pg, 400)
        check('a finger that comes back goes on with the pinch', 1.5 < s1 / s0 < 2.2, f'{s0} {s1}')

        # the phone is turned while the day is half open
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(u * 1.22); a = pg.evaluate("document.getElementById('dayView').style.clipPath"); pg.set_viewport_size({'width': 500, 'height': 800}); W(pg, 200); b = pg.evaluate("document.getElementById('dayView').style.clipPath"); hand.up(); e = settled(pg)
        check('turning the phone redraws the half-open day', a != b and (not e['day'] or e['k'] == 1) and not e['dim'], f'{a} | {b}'); check('no page errors after interruptions', not pg.errs, str(pg.errs or '')); pg.context.close()

        # selecting days, a gap between months, another year, lite graphics
        pg, hand = page('lite'); u, full = marks(pg, 60); pg.locator('#selectBtn').click(); W(pg, 200); hand.down(at(pg, A), 60); hand.to(full * 1.1); a = look(pg); hand.up(); W(pg, 500); b = look(pg); pg.locator('#selectBtn').click(); W(pg, 200)
        check('no day opens while days are being selected', not a['day'] and not b['day'] and b['s'] == 3, f'{a} {b}')
        pg.locator('#todayBtn').click(); W(pg, 700); a, b = at(pg, A), at(pg, '2026-12-17'); gap = ((a[0] + b[0]) / 2, a[1]); hand.down(gap, 60); hand.to(full * 1.02); s = look(pg); hand.up(); W(pg, 300); check('between two days the nearest opens (lite graphics too)', s['k'] == 1 and s['date'][:2] in ('16', '17'), f'{s}')
        while look(pg)['date'][:2] != '31': pg.locator('#dvNext').click(); W(pg, 30)
        pg.locator('#dvNext').click(); W(pg, 100); hand.down((200, 480), 600); hand.to(60, n=20); W(pg, 200); s = look(pg); a = at(pg, '2027-01-01'); hand.up(); W(pg, 200)
        check('a day of a year that is not on the board', not s['day'] and math.dist(a, (200, 480)) < 25, f'{s} {a}')
        u, full = marks(pg, 60); hand.down(at(pg, '2027-01-01'), 60); hand.to(full * 1.03); hand.up(); W(pg, 300)
        while look(pg)['date'].split()[-1] != '2028': pg.evaluate("for(let i=0;i<30&&document.getElementById('dvDate').textContent.slice(-4)!=='2028';i++)document.getElementById('dvNext').click()")
        hand.down((200, 480), 600); h = look(pg)['hour']; hand.to(600 * 38 / h / 1.05 / 1.1, n=12); s = look(pg); hand.to(600, n=12); hand.up(); W(pg, 200); pg.locator('#dvBack').click(); W(pg, 700); e = look(pg)
        check('a look back at such a year and on: “Board” shows that year', s['day'] and s['k'] < 1 and e['html'] and e['s'] < 1, f'{s} {e}'); check('no page errors in lite', not pg.errs, str(pg.errs or '')); pg.context.close()

        # reduced motion: no unfolding, but the same way without lifting; a phone on its side
        pg, hand = page(reduced_motion='reduce'); u, full = marks(pg, 60); seen = []; hand.down(at(pg, A), 60)
        for i in range(24): hand.to(60 * (full * 1.02 / 60) ** ((i + 1) / 24), n=1); s = look(pg); seen.append((s['day'], s['k']))
        hand.to(90, n=20); a = look(pg); hand.up(); W(pg, 200); check('reduced motion: the day is there or not, nothing between', seen[-1] == (True, 1) and all(k == 1 for _, k in seen) and not a['day'] and look(pg)['html'], f'{seen[-3:]} {a}'); check('no page errors in reduced motion', not pg.errs, str(pg.errs or '')); pg.context.close()
        pg, hand = page(w=870, h=412); c = at(pg, A); s = unit(pg); hand.down((c[0], 206), 40); hand.to(40 * 3.18 / s * 1.25 if 40 * 3.18 / s < 300 else 300); a = look(pg); pg.screenshot(path=str(OUT / 'pinch-side.png')); hand.up(); b = settled(pg); check('works on a phone on its side', a['day'] and .2 < a['k'] < 1 and b['day'] and b['k'] == 1 and not pg.errs, f'{a} {b} {pg.errs}')
    if '3' in part:
        ring = lambda: pg.evaluate("(()=>{const e=document.getElementById('aimCell');if(e.hidden)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        near = lambda p, q, r: bool(p and q) and math.dist(p, q) < r
        # after a movement a slow pinch answers too: both fingers, and one of them
        pg, hand = page()
        for name, one in (('both fingers', False), ('one finger', True)):
            pg.locator('#todayBtn').click(); W(pg, 700); hand.down((206, 435), 150); hand.drag((120, 480)); s0 = unit(pg); a, b = hand.pts[1], hand.pts[2]; d0 = math.dist(a, b)
            for i in range(1, 71): e = i * 1.5; hand.send({1: a if one else (a[0], a[1] - e / 2), 2: (b[0], b[1] + (e if one else e / 2))}); W(pg, 16)
            d1 = math.dist(hand.pts[1], hand.pts[2]); s1 = unit(pg); hand.up(); W(pg, 300); share = math.log(s1 / s0) / math.log(d1 / d0); check(f'a slow pinch after a movement: {name}', share > .5, f'{s0} {s1} {share:.2f}')
        # the fingers stop for a moment and then spread slowly: the zoom answers at once
        pg.locator('#todayBtn').click(); W(pg, 700); hand.down((206, 435), 150); hand.to(m=(100, 480), n=12); hand.rest()
        s0 = unit(pg); hand.to(150 * 1.3, n=36, ms=16); s1 = unit(pg); hand.up(); W(pg, 300); check('a slow pinch after a movement and a short stop', 1.22 < s1 / s0 < 1.36, f'{s0} {s1}')
        # a day opened half way on purpose does not close when the fingers move on
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(u * .97); hand.to(u * 1.22, m=(hand.m[0] + 10, hand.m[1]), n=8); a = look(pg); hand.to(m=(hand.m[0] + 90, hand.m[1]), n=16); b = look(pg); hand.up(); W(pg, 500); check('a half-open day stays half open when the fingers move', a['day'] and b['day'] and abs(a['k'] - b['k']) < .05, f"{a['k']} {b['day']} {b['k']}")
        if look(pg)['day']: pg.locator('#dvBack').click(); W(pg, 500)
        # move, zoom a little, move back: the little zoom stays
        pg.locator('#todayBtn').click(); W(pg, 700); hand.down((206, 435), 150); hand.to(m=(290, 435), n=14); hand.to(150 * 1.24, n=10); s0 = unit(pg); hand.to(m=(150, 435), n=16); s1 = unit(pg); hand.up(); W(pg, 300); check('a small zoom between two movements stays', abs(s1 / s0 - 1) < .05, f'{s0} {s1}')
        # a third finger that trembles does not turn a movement into a zoom
        pg.locator('#todayBtn').click(); W(pg, 700); s0 = unit(pg); hand.down((206, 435), 200); q = dict(hand.pts); hand.send({**q, 3: (60, 700)})
        for i in range(1, 25): hand.send({1: (q[1][0] - i * 5, q[1][1]), 2: (q[2][0] - i * 5, q[2][1]), 3: (60 + i % 3, 700 + i % 2)}); W(pg, 14)
        s1 = unit(pg); hand.up(); W(pg, 300); check('a third finger does not disturb a movement', abs(s1 / s0 - 1) < .05, f'{s0} {s1}')
        # close to the largest scale a movement with swaying fingers may open a day a little: it closes again, no frame, no jump
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(u * .96); s0 = unit(pg); m = hand.m; hand.drag((m[0] - 90, m[1] + 40), wob=.09, drift=0, phase=0); s = look(pg); r = ring(); hand.up(); e = settled(pg)
        check('moving a large board does not open days', not s['day'] and r is None and abs(s['s'] / s0 - 1) < .08 and e['html'], f'{s0} {s} {r}')
        # a half-open day lets go and is caught with the fingers on the next day; the settling itself shows no frame
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(u * 1.25); pg.evaluate("()=>{window.__fr=0;const e=document.getElementById('aimCell');new MutationObserver(()=>{if(!e.hidden)window.__fr++}).observe(e,{attributes:true,attributeFilter:['hidden']})}"); hand.to(u * 1.12, n=5); hand.up(); W(pg, 500)
        check('a day that folds after the fingers have gone shows no frame', pg.evaluate('window.__fr') == 0 and look(pg)['html'], f"{pg.evaluate('window.__fr')}")
        # turning the phone while the board is under the frame: the frame stays on the screen, the board does not jump
        pg.locator('#todayBtn').click(); W(pg, 700); u, full = marks(pg, 60); c = at(pg, A); hand.down(c, 60); hand.to(full * 1.02); hand.to(m=(c[0], 640), n=10); hand.to(110, n=16); W(pg, 200); s0 = unit(pg); pg.set_viewport_size({'width': 870, 'height': 412}); W(pg, 60)
        for y in (300, 240, 206): hand.send(hand.pair((435, y), 110)); W(pg, 16)
        W(pg, 200); r = ring(); s1 = unit(pg); d = at(pg, A); hand.to(110 * 6, n=20) if WK else hand.to(400, n=20); e = look(pg); hand.up(); W(pg, 400)
        check('the phone is turned under the frame', bool(r) and 0 < r[0] < 870 and 0 < r[1] < 412 and near(r, d, 4) and abs(s1 / s0 - 1) < .05 and (not e['day'] or e['date'].startswith('16')), f'{r} {d} {s0} {s1} {e}'); check('no page errors with two fingers', not pg.errs, str(pg.errs or '')); pg.context.close()
        # reduced motion: a day just folded stays folded when the fingers move on, the frame is there and the day under it opens
        pg, hand = page(reduced_motion='reduce'); u, full = marks(pg, 60); hand.down(at(pg, A), 60); hand.to(full * 1.02); hand.to(u * 1.5 ** .3, n=10); a = look(pg); r = ring(); hand.to(m=(hand.m[0] - 3 * 64 * a['s'] / 2, hand.m[1]), n=18); b = look(pg); r2 = ring(); hand.to(full * 1.1, n=12); c = look(pg); hand.up(); W(pg, 200)
        check('reduced motion: folded, moved, another day opened', not a['day'] and not b['day'] and near(r, r2, 40 * a['s']) and c['day'] and not c['date'].startswith('16') and not pg.errs, f"{a} {b['day']} {r} {r2} {c['date']} {pg.errs}")
        if look(pg)['day']: pg.locator('#dvBack').click(); W(pg, 500)
        hour = lambda: pg.evaluate("(435-document.getElementById('tlc').getBoundingClientRect().top)/document.getElementById('tlc').offsetHeight*24")
        pg.locator('#todayBtn').click(); W(pg, 700); pg.touchscreen.tap(*at(pg, A)); W(pg, 600); h0 = hour(); pg.locator('#dvBack').click(); W(pg, 500); pg.locator('#todayBtn').click(); W(pg, 700)
        u, full = marks(pg, 60); c = at(pg, A); hand.down(c, 60); hand.to(u * 1.36); hand.to(m=(c[0], c[1] - 200), n=12); h1 = hour(); hand.to(m=c, n=12); hand.to(m=(c[0], c[1] - 200), n=12); hand.rest(); hand.to(u * 1.5 ** .25, n=10); W(pg, 100); a = look(pg); hand.to(u * 1.36, m=(hand.m[0] + 8, hand.m[1]), n=8); h2 = hour(); hand.to(m=(hand.m[0] + 60, hand.m[1]), n=14); b = look(pg); hand.up(); W(pg, 200)
        check('reduced motion: a day opened again starts at its own hour and stays open', h1 > h0 + 1 and not a['day'] and abs(h2 - h0) < .5 and b['day'] and not pg.errs, f"{h0:.2f} {h1:.2f} {a['day']} {h2:.2f} {b['day']}"); pg.context.close()
    br.close()
srv.shutdown()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(1 if fails else 0)
