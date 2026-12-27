"""Check several blocks at once: picking by holding a block, shifting, moving to another day, copying, deleting, undo.
Usage: python3 dev/test/several_check.py [dir] [webkit] [1|2]   (1, 2: only one half, they can run at the same time; screens go to dev/test/out/several-*)"""
import sys, json, pathlib, functools, threading, http.server, socketserver
from datetime import datetime
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
args = [a for a in sys.argv[1:] if a not in ('webkit', '1', '2')]; WK = 'webkit' in sys.argv[1:]; PART = 1 if '1' in sys.argv[1:] else 2 if '2' in sys.argv[1:] else 0
d = args[0] if args else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
DAY, NEXT, FAR = '2026-12-21', '2026-12-22', '2026-12-24'
B = lambda id, title, start, dur=60, **k: {'id': id, 'title': title, 'start': start, 'dur': dur, 'color': '#A7CCEB', 'done': False, **k}
DAYS = {DAY: [B('a', 'Gym', 600, color='#EFA6B4'), B('b', 'Lunch', 733, 45), B('c', 'Work', 840, 90, done=True), B('z', 'Late', 1380)], NEXT: [B('n', 'Own', 600)]}
ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 7 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
def seed(days, lang, theme):
    kv = {'yearboard-v1': json.dumps({'v': 1, 'notes': {}, 'templates': {}, 'days': days, 'groups': {}, 'cfg': {'start': 2026, 'count': 1}}),
          'doska-locale': json.dumps({'lang': lang, 'week': 'mon', 'time': '24'}), 'doska-theme': theme, 'doska-gfx': 'lite', 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info and not ok else ''), flush=True); ok or fails.append(n)
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    def page(days=DAYS, lang='ru', theme='chalk', w=412, h=870):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', user_agent=ANDROID, timezone_id='Europe/Oslo', accept_downloads=True)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=datetime.fromisoformat(f'{DAY}T09:10:00+01:00')); pg.add_init_script(seed(days, lang, theme)); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); cell(pg, DAY); return pg
    W = lambda pg, ms: pg.wait_for_timeout(ms)
    def tap(pg, sel): pg.locator(sel).first.click(); W(pg, 150)
    def cell(pg, k):   # a tap on a day of the board
        if k == DAY: tap(pg, '#todayBtn'); W(pg, 600)
        pg.touchscreen.tap(*pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", f".day[data-k='{k}']")); W(pg, 700)
    BLK = "id=>{const r=document.querySelector(`.blk[data-id=\"${id}\"]`).getBoundingClientRect(),t=document.getElementById('tl').getBoundingClientRect();return [r.left+60,r.top+14,t.top,t.bottom]}"
    def at(pg, id):   # scrolled into sight, where to touch it
        x, y, top, bot = pg.evaluate(BLK, id)
        if not top + 90 < y < bot - 120: pg.evaluate("dy=>document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:dy,bubbles:true,cancelable:true}))", y - (top + bot) / 2); W(pg, 60); x, y, *_ = pg.evaluate(BLK, id)
        return x, y
    def touch(pg, id): pg.touchscreen.tap(*at(pg, id)); W(pg, 150)
    def hold(pg, id, ms=620, dy=0, scroll=True):   # the finger trembles, then goes by dy
        x, y = at(pg, id) if scroll else pg.evaluate(BLK, id)[:2]; pg.mouse.move(x, y); pg.mouse.down()
        for i in range(4): W(pg, ms // 4); pg.mouse.move(x + i % 2 * 2, y + i % 3)
        tick = pg.evaluate("id=>document.querySelector(`.blk[data-id=\"${id}\"]`).classList.contains('picked')", id)
        if dy: [pg.mouse.move(x, y + dy * k / 4) for k in range(1, 5)]
        pg.mouse.up(); W(pg, 150); return tick
    saved = lambda pg: (W(pg, 450), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1')).days"))[1]
    starts = lambda pg, k=DAY: {b['id']: b['start'] for b in saved(pg).get(k, [])}
    picked = lambda pg: ''.join(sorted(pg.evaluate("[...document.querySelectorAll('.blk.picked')].map(n=>n.dataset.id)")))
    shown = lambda pg, sel: pg.locator(sel).inner_text() if pg.locator(sel).is_visible() else ''
    msg = lambda pg: shown(pg, '#dvPickMsg'); toast = lambda pg: shown(pg, '#toast').split('\n')[0]; undo = lambda pg: tap(pg, '#toast .undo')
    sheet = lambda pg: pg.locator('#sheetWrap').is_visible(); esc = lambda pg: (pg.keyboard.press('Escape'), W(pg, 150))
    FIT = """(bar=>{const r=n=>n.getBoundingClientRect(),w=r(bar),t=r(document.getElementById('tl')),b=[...bar.querySelectorAll('button')].filter(n=>n.offsetParent).map(n=>[n.textContent,r(n),n.scrollWidth-n.clientWidth]);
      return [Math.abs(t.bottom-w.top)<1.5&&w.bottom<=innerHeight+.5,b.every(([,q,o])=>q.left>=w.left&&q.right<=w.right+.5&&q.width>=44&&q.height>=43.5&&o<=0),b.map(([s,q,o])=>s+' '+Math.round(q.width)+'/'+o).join(', ')]})"""

    if PART != 2:
        # holding a block: a short hold still opens its card, a longer one starts picking, a move drags it
        pg = page(); t = hold(pg, 'a', 280); a = [t, sheet(pg), msg(pg)]; esc(pg); check('a short hold opens the card as before', a == [False, True, ''], str(a))
        t = hold(pg, 'a', 620, 76); s = starts(pg); check('held and dragged: this block moves, nothing is picked', t and s == {'a': 660, 'b': 733, 'c': 840, 'z': 1380} and not msg(pg) and not picked(pg) and not toast(pg), f'{t} {s} {msg(pg)}'); hold(pg, 'a', 300, -76)
        t = hold(pg, 'a'); check('held still and let go: a tick, picking starts, no card', t and picked(pg) == 'a' and msg(pg) == 'Выбрано: 1 блок' and not sheet(pg) and starts(pg)['a'] == 600, f'{t} {picked(pg)} {msg(pg)}')
        touch(pg, 'b'); m = msg(pg); touch(pg, 'a'); hold(pg, 'c'); check('taps add and remove, a hold does the same', m == 'Выбрано: 2 блока' and picked(pg) == 'bc' and msg(pg) == m, f'{m} {picked(pg)}')
        tap(pg, '#dvPickAll'); check('«Все» picks the whole day, also what is out of sight', picked(pg) == 'abcz' and msg(pg) == 'Выбрано: 4 блока' and pg.locator('#dvPickAll').is_disabled(), msg(pg)); touch(pg, 'z')
        f = pg.evaluate(FIT + "(document.getElementById('dvPick'))"); check('the bar stands under the day, its buttons fit', f[0] and f[1], str(f)); pg.screenshot(path=str(OUT / 'several-pick.png'))

        # shifting
        hold(pg, 'b', 300, 95); s = starts(pg); dd = s['b'] - 733; check('dragging one takes the others along, gaps stay', dd > 60 and s == {'a': 600 + dd, 'b': 733 + dd, 'c': 840 + dd, 'z': 1380} and toast(pg) == 'Сдвинуто: 3 блока' and picked(pg) == 'abc', f'{s} {toast(pg)}'); pg.screenshot(path=str(OUT / 'several-shift.png'))
        over = pg.evaluate("(()=>{const t=document.getElementById('toast').getBoundingClientRect(),b=document.getElementById('dvPick').getBoundingClientRect();return b.top-t.bottom})()"); undo(pg); check('undo puts them back; its button does not cover the bar', starts(pg) == {'a': 600, 'b': 733, 'c': 840, 'z': 1380} and over >= 0 and picked(pg) == 'abc', f'{starts(pg)} {over}')
        hold(pg, 'a', 300, 76); esc(pg); hold(pg, 'b', 300, 38); s = starts(pg); undo(pg); u = starts(pg); check('undo leaves alone what was changed since', u['a'] == 600 and u['c'] == 840 and u['b'] == s['b'] != 733, f'{s} {u}'); check('no leftovers of a drag', not pg.locator('.ghost,.blk.lift').count())
        hold(pg, 'a'); tap(pg, '#dvPickAll'); hold(pg, 'c', 300, 300); s = starts(pg); check('nothing is pushed out of the day', s['z'] == 1380 and s['a'] == 600, str(s))
        touch(pg, 'z'); x, y = at(pg, 'a'); pg.mouse.move(x, y); pg.mouse.down(); W(pg, 300); pg.mouse.move(x, y - 60); pg.mouse.move(x, pg.evaluate(BLK, 'a')[2] + 4); W(pg, 100)
        for _ in range(80):
            if pg.evaluate("document.getElementById('tlc').style.transform").split(',')[1].strip() in ('0px', '-0px', '0.0px', '-0.0px'): break
            W(pg, 100)
        W(pg, 200); pg.mouse.up(); s = starts(pg); check('to the top edge the day scrolls along, the first block stops at midnight', s['a'] == 0 and s['c'] == 240 and s['z'] == 1380, str(s)); undo(pg)

        # a block near the edge of the screen is only held; near the bottom the bar does not cover it
        esc(pg); esc(pg); cell(pg, DAY); y = pg.evaluate(BLK, 'c'); pg.evaluate("dy=>document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:dy,bubbles:true,cancelable:true}))", y[1] - y[3] + 20); W(pg, 60); n0 = pg.evaluate(BLK, 'c'); hold(pg, 'c', scroll=False); n1 = pg.evaluate(BLK, 'c')
        check('held at the edge it does not creep away, the bar does not cover it', starts(pg)['c'] == 840 and picked(pg) == 'c' and n0[3] - n0[1] < 25 and n1[1] + 20 < n1[3], f'{n0} {n1} {starts(pg)}')

        # copying, deleting
        touch(pg, 'a'); tap(pg, '#dvPickCopy'); t = toast(pg); tap(pg, '#dvNext'); tap(pg, '#dvPasteBtn'); n = saved(pg)[NEXT]; check('copied together: new blocks in the other day', t.startswith('Скопировано: 2 блока') and sorted(b['title'] for b in n) == ['Gym', 'Own', 'Work'] and not {'a', 'c'} & {b['id'] for b in n}, f'{t} {n}'); tap(pg, '#dvPasteX'); tap(pg, '#dvPrev')
        was = saved(pg)[DAY]; hold(pg, 'a'); touch(pg, 'b'); touch(pg, 'c'); tap(pg, '#dvPickDel'); t = toast(pg); left = list(starts(pg)); undo(pg); check('deleted together, and back with one undo', t == 'Удалено: 3 блока' and left == ['z'] and sorted(saved(pg)[DAY], key=lambda b: b['id']) == sorted(was, key=lambda b: b['id']) and not msg(pg), f'{t} {left}')
        tap(pg, '#dvMore'); tap(pg, '[data-a=dayPick]'); a = [msg(pg), pg.locator('#dvPickDel').is_disabled(), pg.locator('#dvPickMove').is_disabled()]; esc(pg); b = [msg(pg), pg.locator('#dayView').is_visible()]; check('from the day menu it starts empty; Escape ends picking, not the day', a == ['Нажимай на блоки', True, True] and b == ['', True], f'{a} {b}')
        hold(pg, 'a'); tap(pg, '#dvNext'); m = msg(pg); tap(pg, '#dvPrev'); check('another day: nothing is picked any more', not m and not picked(pg) and pg.locator('#dvBot').is_visible())

        # a second finger lands while a group is being dragged
        EV = "([type,id,x,y])=>{const el=document.elementFromPoint(x,y);el.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:id===71,pointerType:'touch'}))}"
        P = lambda *a: pg.evaluate(EV, list(a)); hold(pg, 'a'); touch(pg, 'c'); s0 = starts(pg); x, y = at(pg, 'a'); P('pointerdown', 71, x, y); W(pg, 330); P('pointermove', 71, x, y + 40); P('pointermove', 71, x, y + 76); P('pointerdown', 72, x + 100, y + 200); W(pg, 100); P('pointerup', 72, x + 100, y + 200); P('pointerup', 71, x, y + 76); W(pg, 400)
        s = starts(pg); t = toast(pg); undo(pg); check('a second finger ends the drag where it is, undo still works', s['a'] - s0['a'] == s['c'] - s0['c'] > 0 and t == 'Сдвинуто: 2 блока' and starts(pg) == s0 and not pg.locator('.ghost,.blk.lift').count(), f'{s0} {s} {t}')
        # another finger presses a button while a block is held: the arrow, then the bin
        press = lambda sel: (pg.evaluate("s=>document.querySelector(s).dispatchEvent(new PointerEvent('pointerdown',{pointerId:73,bubbles:true,pointerType:'touch'}))", sel), pg.evaluate("s=>document.querySelector(s).click()", sel), W(pg, 60))
        x, y = at(pg, 'a'); P('pointerdown', 71, x, y); W(pg, 330); P('pointermove', 71, x, y + 40); P('pointermove', 71, x, y + 76); press('#dvNext'); W(pg, 500); P('pointermove', 71, x, y + 120); P('pointerup', 71, x, y + 120); s = starts(pg); n = [b['start'] for b in saved(pg)[NEXT]]; t = toast(pg); undo(pg); tap(pg, '#dvPrev')
        check('the arrow during a drag: the group is laid down in its own day, undo works from the other one', s['a'] - s0['a'] == s['c'] - s0['c'] > 0 and t == 'Сдвинуто: 2 блока' and starts(pg) == s0 and len(n) == 3 and not pg.errs, f'{s} {n} {t} {pg.errs}')
        x, y = at(pg, 'a'); P('pointerdown', 71, x, y); W(pg, 60); press('#dvNext'); W(pg, 600); P('pointerup', 71, x, y); tap(pg, '#dvPrev'); hold(pg, 'a'); x, y = at(pg, 'a'); P('pointerdown', 71, x, y); W(pg, 330); P('pointermove', 71, x, y + 76); press('#dvPickDel'); P('pointermove', 71, x, y + 90); P('pointerup', 71, x, y + 90); s = starts(pg); undo(pg)
        check('so does the bin, and an arrow right after the touch', 'a' not in s and 'a' in starts(pg) and not sheet(pg) and not pg.locator('.ghost,.blk.lift').count() and not pg.errs, f'{s} {pg.errs}'); hold(pg, 'a', 300, -76)

        # a day cleared while blocks are picked
        hold(pg, 'b'); tap(pg, '#dvMore'); tap(pg, '[data-a=clearDay]'); tap(pg, '[data-a=clearDay]'); a = [msg(pg), pg.locator('#dvBot').is_visible(), DAY in saved(pg)]; undo(pg); check('a cleared day has nothing picked', a == ['', True, False] and len(starts(pg)) == 4 and not picked(pg), str(a))
        # overlapping blocks get their columns at once when the drag is broken off
        x, y = at(pg, 'b'); P('pointerdown', 71, x, y); W(pg, 330); P('pointermove', 71, x, y + 60); P('pointermove', 71, x, y + 110); P('pointerdown', 72, x + 100, y + 200); W(pg, 100); w = pg.evaluate("['b','c'].map(i=>document.querySelector(`.blk[data-id=\"${i}\"]`).offsetWidth)"); P('pointerup', 72, x + 100, y + 200); P('pointerup', 71, x, y + 110); W(pg, 300)
        check('a broken off drag leaves the blocks side by side', w[0] < 200 and w[1] < 200, str(w))
        check('no page errors, no missing translations', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # narrow phones, both languages and themes
        for lang, theme, w in (('ru', 'chalk', 320), ('en', 'classic', 320), ('ru', 'classic', 360)):
            pg = page(lang=lang, theme=theme, w=w, h=640); hold(pg, 'a'); tap(pg, '#dvPickAll'); f = pg.evaluate(FIT + "(document.getElementById('dvPick'))"); pg.screenshot(path=str(OUT / f'several-{lang}-{theme}-{w}.png'))
            tap(pg, '#dvPickMove'); g = pg.evaluate(FIT + "(document.getElementById('dvMove'))"); pg.screenshot(path=str(OUT / f'several-from-{lang}-{theme}-{w}.png')); tap(pg, '#dvNext'); h = pg.evaluate(FIT + "(document.getElementById('dvMove'))"); pg.screenshot(path=str(OUT / f'several-to-{lang}-{theme}-{w}.png'))
            miss = pg.evaluate("[...(window.__i18nMiss||[])]"); check(f'{lang} {theme} {w}: everything fits', all(q[0] and q[1] for q in (f, g, h)) and not miss and not pg.errs, f'{f} {g} {h} {miss} {pg.errs}'); pg.context.close()

    if PART != 1:
        # to the next day
        pg = page(); base = saved(pg); hold(pg, 'a'); touch(pg, 'c'); tap(pg, '#dvPickMove'); m = shown(pg, '#dvMove'); dim = pg.evaluate("[...document.querySelectorAll('.blk.moving')].map(n=>n.dataset.id).sort().join('')")
        check('on their way: still in their day, pale, with a hint', 'Открой день, куда перенести 2 блока' in m and 'сюда' not in m and dim == 'ac' and saved(pg) == base and not msg(pg), f'{m} {dim}'); pg.screenshot(path=str(OUT / 'several-moving.png'))
        tap(pg, '#dvNext'); m = shown(pg, '#dvMoveBtn'); tap(pg, '#dvMoveX'); check('given up: nothing has changed', m == 'Перенести сюда: 2 блока' and saved(pg) == base and pg.locator('#dvBot').is_visible(), m)
        tap(pg, '#dvPrev'); check('and nothing is pale', not pg.locator('.blk.moving').count()); hold(pg, 'a'); touch(pg, 'c'); tap(pg, '#dvPickMove'); tap(pg, '#dvNext'); tap(pg, '#dvMoveBtn'); s = saved(pg); by = {b['id']: b for b in base[DAY]}
        check('moved: the same blocks with time, color and tick, the others stay', [b['id'] for b in s[DAY]] == ['b', 'z'] and s[NEXT] == base[NEXT] + [by['a'], by['c']] and toast(pg) == 'Перенесено: 2 блока' and pg.locator('#dvBot').is_visible(), f'{s} {toast(pg)}')
        see = pg.evaluate(BLK, 'a'); check('and they can be seen', see[2] < see[1] < see[3], str(see)); pg.screenshot(path=str(OUT / 'several-moved.png'))
        undo(pg); s = saved(pg); check('undo takes them back', s[NEXT] == base[NEXT] and sorted(s[DAY], key=lambda b: b['id']) == sorted(base[DAY], key=lambda b: b['id']), str(s))

        # through the board
        tap(pg, '#dvPrev'); hold(pg, 'a'); tap(pg, '#dvPickAll'); tap(pg, '#dvPickMove'); tap(pg, '#dvBack'); W(pg, 600); m = shown(pg, '#actionbar'); pg.screenshot(path=str(OUT / 'several-board.png')); cell(pg, FAR); tap(pg, '#dvMoveBtn'); s = saved(pg)
        check('on the board a line says what to do; an empty day takes them all', 'Открой день, куда перенести 4 блока' in m and DAY not in s and sorted(b['id'] for b in s[FAR]) == ['a', 'b', 'c', 'z'], f'{m} {s}'); undo(pg); tap(pg, '#dvBack'); W(pg, 600); check('back on the board the line is gone, the day has its mark again', not shown(pg, '#actionbar') and len(saved(pg)[DAY]) == 4)
        cell(pg, DAY); hold(pg, 'a'); tap(pg, '#dvPickMove'); tap(pg, '#dvBack'); W(pg, 600); tap(pg, '[data-a=cutCancel]'); check('it can be given up on the board', not shown(pg, '#actionbar') and FAR not in saved(pg)); cell(pg, DAY)

        # one block from its card, with what has just been typed
        touch(pg, 'b'); pg.locator('#bName').fill('Dinner'); pg.locator('#bStart').fill('18:00'); pg.locator('#bEnd').fill('19:30'); tap(pg, '[data-a=blkMove]'); m = shown(pg, '#dvMoveMsg'); tap(pg, '#dvNext'); tap(pg, '#dvMoveBtn'); b = saved(pg)[NEXT][-1]
        check('a single block from its card, its new name and time are kept', '1 блок' in m and not sheet(pg) and [b[k] for k in ('id', 'title', 'start', 'dur')] == ['b', 'Dinner', 1080, 90], f'{m} {b}'); undo(pg); tap(pg, '#dvPrev')
        touch(pg, 'b'); pg.locator('#bName').fill('Supper'); tap(pg, '[data-a=blkCopy]'); a = [b['title'] for b in saved(pg)[DAY]]; tap(pg, '#dvNext'); tap(pg, '#dvPasteBtn'); check('copied from the card: the new name too', 'Supper' in a and saved(pg)[NEXT][-1]['title'] == 'Supper', str(a))

        # copied blocks wait while others are moved; copying ends a move; so does deleting
        tap(pg, '#dvPrev'); hold(pg, 'a'); tap(pg, '#dvPickMove'); c1 = [pg.locator(q).is_visible() for q in ('#dvMove', '#dvPaste', '#dvBot')]; tap(pg, '#dvNext'); tap(pg, '#dvMoveBtn'); c2 = [pg.locator(q).is_visible() for q in ('#dvMove', '#dvPaste', '#dvBot')]; undo(pg); tap(pg, '#dvPrev')
        check('one bar at a time, the copied blocks are not forgotten', c1 == [True, False, False] and c2 == [False, True, False], f'{c1} {c2}'); tap(pg, '#dvPasteX')
        hold(pg, 'a'); tap(pg, '#dvPickMove'); hold(pg, 'c'); tap(pg, '#dvPickCopy'); c = [pg.locator(q).is_visible() for q in ('#dvMove', '#dvPaste')]; tap(pg, '#dvPasteX'); check('copying something ends the move', c == [False, True] and not pg.locator('.blk.moving').count(), str(c))
        hold(pg, 'a'); touch(pg, 'c'); tap(pg, '#dvPickMove'); touch(pg, 'a'); W(pg, 300); tap(pg, '[data-a=blkDel]'); m1 = shown(pg, '#dvMoveMsg'); touch(pg, 'c'); W(pg, 300); tap(pg, '[data-a=blkDel]'); m2 = shown(pg, '#dvMove'); undo(pg); check('deleted on the way: the count follows, with none left the bar goes', '1 блок' in m1 and not m2 and 'c' in starts(pg), f'{m1} {m2}')
        hold(pg, 'c'); tap(pg, '#dvPickMove'); s = saved(pg); pg.reload(); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); check('the app was closed half way: nothing is lost', saved(pg) == s and not shown(pg, '#actionbar')); check('no page errors', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # undo while the card of such a block is open; a backup restored half way
        pg = page(); hold(pg, 'a'); tap(pg, '#dvPickMove'); tap(pg, '#dvNext'); tap(pg, '#dvMoveBtn'); touch(pg, 'a'); a = sheet(pg); undo(pg); b = [sheet(pg), 'a' in starts(pg)]; tap(pg, '#dvPrev'); hold(pg, 'a'); touch(pg, 'b'); hold(pg, 'b', 300, 76); esc(pg); touch(pg, 'b'); c = sheet(pg); undo(pg)
        check('undo closes the card of a block it takes away or moves back', a and b == [False, True] and c and not sheet(pg) and starts(pg)['b'] == 733, f'{a} {b} {c}')
        hold(pg, 'a'); tap(pg, '#dvPickMove'); tap(pg, '#dvBack'); W(pg, 600); tap(pg, '#settingsBtn')
        with pg.expect_file_chooser() as fc: pg.locator('[data-a=backupLoad]').click()
        (OUT / 'several-backup.json').write_text(json.dumps({'app': 'doska', 'data': {'notes': {}, 'groups': {}, 'templates': {}, 'days': DAYS}}), encoding='utf-8'); fc.value.set_files(str(OUT / 'several-backup.json')); W(pg, 400); tap(pg, '[data-a=importConfirm]'); W(pg, 500)
        check('a restored backup ends the move', not shown(pg, '#actionbar') and len(saved(pg)[DAY]) == 4 and not pg.errs, f"{shown(pg, '#actionbar')} {pg.errs}"); pg.context.close()

        # reminders go with their blocks
        pg = page(); touch(pg, 'b'); pg.locator('#bRem').check(); tap(pg, '[data-a=blkSave]'); tap(pg, '#dvCalBtn'); W(pg, 200); c0 = next(b for b in saved(pg)[DAY] if b['id'] == 'b')['cal']; bell = lambda: pg.evaluate("(()=>{const b=document.querySelector('.blk[data-id=\"b\"] .bell');return b?(b.classList.contains('on')?'sent':'waits'):''})()"); b0 = bell()
        hold(pg, 'b'); tap(pg, '#dvPickDel'); t = toast(pg); undo(pg); check('deleting picked ones says that the event stays', 'Удалено: 1 блок. Событие осталось в календаре' in t, t)
        hold(pg, 'b'); tap(pg, '#dvPickMove'); tap(pg, '#dvNext'); tap(pg, '#dvMoveBtn'); b1 = [bell(), shown(pg, '#dvCalBtn')]; tap(pg, '#dvCalBtn'); W(pg, 200); b = next(b for b in saved(pg)[NEXT] if b['id'] == 'b')
        check('a moved reminder waits to be sent again, as the same event with a higher number', b0 == 'sent' and b1 == ['waits', 'Добавить в календарь: 1'] and bell() == 'sent' and b['rem'] and b['cal']['n'] > c0['n'] and b['cal']['t'] - c0['t'] == 864e5, f'{b0} {b1} {c0} {b}')
        touch(pg, 'b'); pg.locator('#bRem').uncheck(); tap(pg, '[data-a=blkCopy]'); check('copied with the reminder switched off: that the event stays is not hidden', 'Событие осталось в календаре' in toast(pg) and pg.locator('#dvPaste').is_visible(), toast(pg))
        check('no page errors here either', not pg.errs, str(pg.errs[:3])); pg.context.close()
    br.close()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(bool(fails))
