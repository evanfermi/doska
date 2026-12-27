"""Check the gestures that replace buttons (an experiment, off by default): the lever for a new block, sideways on a block, the card that saves by itself.
Usage: python3 dev/test/gear_check.py [dir] [webkit] [1|2|3]   (1, 2, 3: only one part, they can run at the same time; screens go to dev/test/out/gear-*)"""
import sys, json, pathlib, functools, threading, http.server, socketserver
from datetime import datetime
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
args = [a for a in sys.argv[1:] if a not in ('webkit', '1', '2', '3')]; WK = 'webkit' in sys.argv[1:]; PART = next((int(a) for a in sys.argv[1:] if a in ('1', '2', '3')), 0)
d = args[0] if args else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
DAY, NEXT = '2026-12-21', '2026-12-22'
B = lambda id, title, start, dur=60, color='#A7CCEB', **k: {'id': id, 'title': title, 'start': start, 'dur': dur, 'color': color, 'done': False, **k}
DAYS = {DAY: [B('a', 'Gym', 540, color='#EFA6B4')], '2026-12-17': [B('q', 'Lunch', 720, 30, '#A8DCC0'), B('w', 'Gym', 900, color='#F2D266')], '2026-12-18': [B('e', 'Lunch', 720, 30, '#A8DCC0'), B('r', 'Gym', 900, color='#EFA6B4'), B('t', 'English', 1000, color='#C9B8EE')], '2026-01-05': [B(f'o{i}', 'Old', 60 * i) for i in range(9)]}
ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 7 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
def seed(days, lang, theme, gear):
    kv = {'yearboard-v1': json.dumps({'v': 1, 'notes': {}, 'templates': {}, 'days': days, 'groups': {}, 'cfg': {'start': 2026, 'count': 1}}), 'yearboard-color': '#A7CCEB', 'doska-gear': '1' if gear else '',
          'doska-locale': json.dumps({'lang': lang, 'week': 'mon', 'time': '24'}), 'doska-theme': theme, 'doska-gfx': 'lite', 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info and not ok else ''), flush=True); ok or fails.append(n)
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    def page(days=DAYS, lang='ru', theme='chalk', w=412, h=870, gear=True):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', user_agent=ANDROID, timezone_id='Europe/Oslo', accept_downloads=True)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=datetime.fromisoformat(f'{DAY}T09:10:00+01:00')); pg.add_init_script(seed(days, lang, theme, gear)); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); day(pg); return pg
    W = lambda pg, ms: pg.wait_for_timeout(ms)
    def tap(pg, sel): pg.locator(sel).first.click(); W(pg, 150)
    def day(pg): tap(pg, '#todayBtn'); W(pg, 600); pg.touchscreen.tap(*pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", f".day[data-k='{DAY}']")); W(pg, 700)
    def way(pg, x, y, *steps, hold=420, up=True):   # a finger lands, waits, goes along the steps (dx,dy from where it landed), lifts
        m = pg.mouse; m.move(x, y); m.down(); W(pg, hold); a, b = 0, 0
        for dx, dy in steps:
            for k in (1, 2, 3, 4): m.move(x + a + (dx - a) * k / 4, y + b + (dy - b) * k / 4)
            a, b = dx, dy; W(pg, 30)
        if up: m.up(); W(pg, 200)
    BLK = "id=>{const r=document.querySelector(`.blk[data-id=\"${id}\"]`).getBoundingClientRect();return [r.left+r.width*.6,r.top+16]}"
    at = lambda pg, id='a': pg.evaluate(BLK, id)
    def card(pg, id='a'): W(pg, 100); pg.touchscreen.tap(*at(pg, id)); W(pg, 500)
    yof = lambda pg, m: pg.evaluate("m=>{const t=document.getElementById('tlc').getBoundingClientRect();return t.top+m/1440*t.height}", m)
    saved = lambda pg, k=DAY: (W(pg, 450), pg.evaluate("k=>JSON.parse(localStorage.getItem('yearboard-v1')).days[k]||[]", k))[1]
    new = lambda pg: [b for b in saved(pg) if b['id'] != 'a']
    short = lambda bs: [(b['title'], b['start'], b['dur'], b['color']) for b in bs]
    lever = lambda pg: pg.evaluate("[...document.querySelectorAll('#gear b')].map(b=>b.textContent+(b.classList.contains('on')?'*':'')).join(' ')")
    sheet = lambda pg: pg.locator('#bName').count() == 1
    toast = lambda pg: pg.locator('#toast').inner_text().split('\n')[0] if pg.locator('#toast').is_visible() else ''
    undo = lambda pg: tap(pg, '#toast .undo'); esc = lambda pg: (pg.keyboard.press('Escape'), W(pg, 150))
    clean = lambda pg: pg.evaluate("document.getElementById('gear').hidden&&!document.querySelector('.ghost,.blk.lift')")
    INSIDE = "[...document.querySelectorAll('#gear b,#gear .gr-say,#gear .gr-list')].every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.width>20})"
    X, M = 300, 720   # an empty place at noon
    if PART in (0, 1):
        # off by default
        pg = page(gear=False); y = yof(pg, M); way(pg, X, y, hold=700); a = [len(saved(pg)), pg.locator('#gear').is_visible()]; card(pg); b = [pg.locator(f'[data-a={q}]').count() for q in ('blkSave', 'blkDel', 'blkCopy')]; esc(pg)
        check('off by default: holding an empty place does nothing, the card has its buttons', a == [1, False] and b == [1, 1, 1], f'{a} {b}')
        tap(pg, '#dvBack'); W(pg, 600); tap(pg, '#settingsBtn'); pg.locator('#gearOn').check(); W(pg, 100); esc(pg); pg.reload(); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); day(pg)
        way(pg, X, y, up=False); a = lever(pg); one = pg.locator('.blk').count(); ins = pg.evaluate(INSIDE); pg.screenshot(path=str(OUT / 'gear-lever.png')); pg.mouse.up(); W(pg, 500)
        check('switched on in the settings, also after a restart: four slots around the finger', a == 'Название Длина Сохранить Убрать' and one == 2 and ins, f'{a} {one} {ins}')
        foc = pg.evaluate('document.activeElement.id'); b = [pg.locator(f'[data-a={q}]').count() for q in ('blkSave', 'blkDel', 'blkCopy')]; pg.locator('#bName').fill('Walk'); pg.keyboard.press('Enter'); W(pg, 200)
        check('lifted in the middle: the card opens to type a name, without the buttons; Done saves', foc == 'bName' and b == [0, 0, 0] and not sheet(pg) and short(new(pg)) == [('Walk', M, 60, '#A7CCEB')] and clean(pg), f'{foc} {b} {short(new(pg))}'); pg.context.close()

        pg = page(); y = yof(pg, M); way(pg, X, y, (-34, 34)); check('down and left: saved at once, no card', short(new(pg)) == [('', M, 60, '#A7CCEB')] and not sheet(pg) and clean(pg), str(short(new(pg)))); pg.context.close()
        pg = page(); y = yof(pg, M); way(pg, X, y, (34, 34), up=False); a = lever(pg); pg.mouse.move(X, y); W(pg, 50); b = lever(pg); pg.mouse.move(X + 34, y + 34); W(pg, 50); pg.mouse.up(); W(pg, 200)
        check('down and right: discarded when the finger lifts, one can change one’s mind', a.endswith('Убрать*') and '*' not in b and not new(pg) and not sheet(pg) and not toast(pg) and clean(pg), f'{a} | {b}')
        way(pg, X, y, (0, -60)); a = [len(new(pg)), sheet(pg)]; esc(pg); check('straight up is no slot', a == [1, True], str(a)); way(pg, *at(pg, new(pg)[0]['id']), (-80, 0))

        # names
        way(pg, X, y, (-34, -30), up=False); r = pg.evaluate("[...document.querySelectorAll('#gear p')].map(n=>n.textContent+(n.classList.contains('on')?'*':''))"); ins = pg.evaluate(INSIDE); pg.screenshot(path=str(OUT / 'gear-names.png')); pg.mouse.up(); W(pg, 200)
        check('up and left: the names used most lately, the best one under the finger, with its last color', 'Gym*' in r and sorted(r) == sorted(['Gym*', 'Lunch', 'English', 'Old', 'Своё название']) and ins and short(new(pg)) == [('Gym', M, 60, '#EFA6B4')] and not sheet(pg), f'{r} {ins} {short(new(pg))}')
        i = r.index('Lunch') - r.index('Gym*'); way(pg, *at(pg, new(pg)[0]['id']), (-80, 0)); way(pg, X, y, (-34, -30), (-34, -30 + 40 * i)); check('another name one row away', short(new(pg)) == [('Lunch', M, 60, '#A8DCC0')], str(short(new(pg)))); way(pg, *at(pg, new(pg)[0]['id']), (-80, 0))
        way(pg, X, y, (-34, -30), (-34, 200)); W(pg, 300); a = [sheet(pg), pg.locator('#bName').input_value()] if sheet(pg) else [False]; pg.locator('#bName').fill('Own'); tap(pg, '[data-a=close]'); check('a name of one’s own: the card, and closing it saves', a == [True, ''] and short(new(pg)) == [('Own', M, 60, '#A7CCEB')], f'{a} {short(new(pg))}'); way(pg, *at(pg, new(pg)[0]['id']), (-80, 0))

        # the whole way without lifting: name, back, length, back, save
        way(pg, X, y, (-34, -30), (10, -30), (50, -64), (50, 12), up=False); W(pg, 60); say = pg.locator('#gear .gr-say').inner_text(); pg.screenshot(path=str(OUT / 'gear-length.png')); n = pg.locator('.blk').count()
        [pg.mouse.move(X + q, y + 12) for q in (30, 10, 5)]; W(pg, 50); mid = lever(pg); [pg.mouse.move(X + 5 - k * 9, y + 12 + k * 9) for k in range(1, 5)]; W(pg, 50); end = lever(pg); pg.mouse.up(); W(pg, 200)
        check('in one go: name, length, save', say.startswith('12:00 – 13:') and say.endswith('· Gym') and n == 2 and mid == 'Название Длина Сохранить Убрать' and 'Сохранить*' in end and len(new(pg)) == 1, f'{say} {mid} {end} {short(new(pg))}'); b = new(pg)[0]; check('the length followed the finger', b['title'] == 'Gym' and 110 <= b['dur'] <= 130 and b['dur'] % 5 == 0, str(b)); way(pg, *at(pg, b['id']), (-80, 0))
        way(pg, X, y, (34, -30), (34, -230), (-10, -230), (-40, -200)); b = new(pg); check('it never gets shorter than five minutes', len(b) == 1 and b[0]['dur'] == 5, str(b)); pg.context.close()
        pg = page(); y = yof(pg, M); way(pg, X, y, (34, -30), up=False); bot = pg.evaluate("document.getElementById('tl').getBoundingClientRect().bottom")
        pg.mouse.move(X + 34, bot - 6)
        for _ in range(60):
            W(pg, 100)
            if pg.locator('#gear .gr-say').inner_text().startswith('12:00 – 24:00'): break
        pg.mouse.up(); W(pg, 300); b = new(pg); check('at the bottom edge the day scrolls along, midnight is the end', b[0]['dur'] == 720 and sheet(pg), str(b)); esc(pg); check('no page errors, nothing left of the lever', not pg.errs and clean(pg), str(pg.errs[:3])); pg.context.close()

        # what worked before still works
        pg = page(); y = yof(pg, M); t0 = yof(pg, 0); way(pg, X, y, (0, -90), hold=60); a = [round(yof(pg, 0) - t0), len(new(pg))]; W(pg, 700); way(pg, X, y, (-160, 0), hold=60); W(pg, 200); n = pg.locator('#dvMeta').inner_text(); tap(pg, '#dvPrev'); check('a quick movement scrolls the day, sideways it opens the next one', a[0] < -60 and a[1] == 0 and 'вторник' in n, f'{a} {n}')
        pg.touchscreen.tap(X, yof(pg, M)); W(pg, 500); a = sheet(pg); esc(pg); check('a tap still makes a block and opens its card', a and short(new(pg)) == [('', M, 60, '#A7CCEB')]); way(pg, *at(pg, new(pg)[0]['id']), (-80, 0)); W(pg, 100)
        EV = "([type,id,x,y])=>{const el=document.elementFromPoint(x,y);el.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:id===71,pointerType:'touch'}))}"
        P = lambda *a: pg.evaluate(EV, list(a)); y = yof(pg, M); P('pointerdown', 71, X, y); W(pg, 420); a = pg.locator('.blk').count(); P('pointerdown', 72, X - 150, y + 120); W(pg, 80); b = [pg.locator('.blk').count(), clean(pg)]; P('pointerup', 72, X - 150, y + 120); P('pointerup', 71, X, y); W(pg, 300)
        check('a second finger takes the lever away, with a block that has no name', a == 2 and b == [1, True] and not new(pg) and not sheet(pg), f'{a} {b}')
        P('pointerdown', 71, X, y); W(pg, 420); P('pointermove', 71, X - 20, y - 18); P('pointermove', 71, X - 34, y - 30); W(pg, 60); P('pointercancel', 71, X - 34, y - 30); W(pg, 200); check('a named one stays', [b['title'] for b in new(pg)] == ['Gym'] and clean(pg) and not sheet(pg), str(new(pg)))
        check('no page errors, no missing translations', not pg.errs and not pg.evaluate("[...(window.__i18nMiss||[])]"), str(pg.errs[:3])); pg.context.close()

    if PART in (0, 2):
        # on a block: aside copies or deletes
        pg = page(); base = saved(pg); way(pg, *at(pg), (80, 4), up=False); a = lever(pg); pg.screenshot(path=str(OUT / 'gear-copy.png')); pg.mouse.up(); W(pg, 200); check('to the right: copied, the block stays', a == '← Удалить Копировать →*' and toast(pg).startswith('Скопировано: 1 блок') and saved(pg) == base and pg.locator('#dvPaste').is_visible() and clean(pg), f'{a} {toast(pg)}'); tap(pg, '#dvPasteX')
        way(pg, *at(pg), (-80, 4)); t = toast(pg); n = pg.locator('.blk').count(); undo(pg); check('to the left: deleted, with undo', t == 'Удалено: 1 блок' and n == 0 and saved(pg) == base, f'{t} {n}')
        W(pg, 200); way(pg, *at(pg), (-80, 4), (-10, 4)); check('back again: nothing happens', saved(pg) == base and not sheet(pg) and not pg.locator('#dvPick').is_visible() and clean(pg)); way(pg, *at(pg), (40, 3)); check('nor when it was led aside only a little', saved(pg) == base and not pg.locator('#dvPaste').is_visible())
        way(pg, *at(pg), (3, 76), (90, 76)); s = saved(pg)[0]['start']; check('up and down moves it as before, also when the finger then goes aside', s == 600 and pg.locator('.blk').count() == 1 and not pg.locator('#dvPaste').is_visible() and clean(pg), str(s)); way(pg, *at(pg), (3, -76))
        way(pg, *at(pg), (-90, 2), hold=60); W(pg, 200); n = pg.locator('#dvMeta').inner_text(); check('a quick swipe on it opens the next day', 'вторник' in n, n); tap(pg, '#dvPrev')
        way(pg, *at(pg), hold=700); check('held still it is picked', pg.locator('#dvPick').is_visible() and pg.locator('.blk.picked').count() == 1); esc(pg)
        esc(pg); W(pg, 600); pg.context.close(); pg = page({DAY: [B('a', 'Gym', 540), B('b', 'Two', 660), B('c', 'Three', 780)]}); base = saved(pg); way(pg, *at(pg), hold=700); pg.touchscreen.tap(*at(pg, 'b')); W(pg, 150); way(pg, *at(pg, 'b'), (-80, 0)); t = toast(pg); l = [b['id'] for b in saved(pg)]; undo(pg)
        check('picked blocks go together', t == 'Удалено: 2 блока' and l == ['c'] and len(saved(pg)) == 3, f'{t} {l}'); way(pg, *at(pg), hold=700); pg.touchscreen.tap(*at(pg, 'b')); W(pg, 150); way(pg, *at(pg, 'a'), (80, 0)); check('copied together too', toast(pg).startswith('Скопировано: 2 блока') and not pg.locator('#dvPick').is_visible(), toast(pg)); check('no page errors', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # another finger presses a button before the lever is there
        EV = "([type,id,x,y])=>{const el=document.elementFromPoint(x,y);el.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:id===71,pointerType:'touch'}))}"
        P = lambda *a: pg.evaluate(EV, list(a)); press = lambda sel: pg.evaluate("s=>{const n=document.querySelector(s);n.dispatchEvent(new PointerEvent('pointerdown',{pointerId:73,bubbles:true,pointerType:'touch'}));n.click()}", sel)
        LONG = 'Очень длинное название блока, которое не помещается'; pg = page({DAY: [B('a', 'Gym', 540)], NEXT: [B('l', LONG, 540)]}); y = yof(pg, M); n = []
        for sel in ('#dvNext', '#dvMore'): P('pointerdown', 71, X, y); W(pg, 60); press(sel); W(pg, 500); n += [pg.locator('.blk').count(), pg.locator('#gear').is_visible()]; pg.evaluate("document.getElementById('tl').dispatchEvent(new PointerEvent('pointerup',{pointerId:71,bubbles:true,isPrimary:true,pointerType:'touch'}))"); W(pg, 150)   # a captured finger ends where it began
        kind = pg.locator('#sheet').inner_text(); esc(pg); tap(pg, '#dvPrev'); check('a button pressed right after the touch: no lever on the other day or under a sheet', n == [1, False, 1, False] and 'ДЕНЬ' in kind.upper() and len(saved(pg)) == 1 and len(saved(pg, NEXT)) == 1, f'{n} {kind[:40]}')
        r = pg.evaluate("innerWidth-16"); way(pg, r, y, (-34, -30), up=False); names = pg.evaluate("[...document.querySelectorAll('#gear p')].map(n=>n.textContent)"); k = names.index(LONG) - names.index('Gym'); on = pg.evaluate("document.querySelector('#gear p.on').textContent")
        if on != LONG: pg.mouse.move(r - 34, y - 30 + 40 * k); W(pg, 50)
        pg.mouse.move(r - 34, y - 30 + (40 * k if on != LONG else 0)); pg.mouse.move(r + 6, y - 30); W(pg, 80); say = pg.locator('#gear .gr-say'); ok = [say.count() == 1 and LONG[:10] in say.inner_text(), pg.evaluate(INSIDE)]; pg.mouse.up(); W(pg, 200); check('a long name fits beside the lever at the edge', all(ok), str(ok)); check('no page errors with two fingers', not pg.errs, str(pg.errs[:3])); pg.context.close()

    if PART in (0, 3):
        # the card saves when it is closed, in whatever way
        pg = page(); base = saved(pg)
        for how, go in (('the cross', lambda: tap(pg, '[data-a=close]')), ('a tap beside it', lambda: pg.touchscreen.tap(200, 60)), ('Escape', lambda: esc(pg)), ('pulling it down', lambda: way(pg, *pg.evaluate("(()=>{const r=document.querySelector('.grab').getBoundingClientRect();return [r.left+20,r.top+2]})()"), (0, 120), hold=30))):
            card(pg); pg.locator('#bName').fill('Swim'); pg.locator('#bStart').fill('10:00'); pg.locator('#bEnd').fill('11:30'); tap(pg, '[data-bc="#F2D266"]'); go(); W(pg, 200); a = short(saved(pg)); t = toast(pg); gone = not sheet(pg); undo(pg); check(f'{how} saves, undo puts all of it back', a == [('Swim', 600, 90, '#F2D266')] and t == 'Сохранено' and gone and saved(pg) == base, f'{a} {t} {gone} {saved(pg)}')
        card(pg); way(pg, 150, pg.evaluate("document.querySelector('.grab').getBoundingClientRect().top+2"), (0, 30), hold=30); check('pulled only a little it stays', sheet(pg) and not pg.evaluate("document.getElementById('sheet').style.transform")); pg.screenshot(path=str(OUT / 'gear-card.png')); c0 = pg.evaluate("localStorage.getItem('yearboard-color')"); esc(pg); check('nothing changed: nothing is said or saved', not toast(pg) and saved(pg) == base and pg.evaluate("localStorage.getItem('yearboard-color')") == c0, toast(pg))
        # left in other ways: another sheet, back to the board, the app in the background; closed while it is being pulled
        card(pg); pg.locator('#bName').fill('One'); pg.evaluate("document.getElementById('dvMore').click()"); W(pg, 100); a = saved(pg)[0]['title']; esc(pg); card(pg); pg.locator('#bName').fill('Two'); pg.evaluate("document.getElementById('dvBack').click()"); W(pg, 700); b = saved(pg)[0]['title']; day(pg)
        card(pg); pg.locator('#bName').fill('Three'); c = pg.evaluate("(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;return JSON.parse(localStorage.getItem('yearboard-v1')).days['2026-12-21'][0].title})()"); still = sheet(pg)
        g = pg.evaluate("(()=>{const r=document.querySelector('.grab').getBoundingClientRect();return [r.left+20,r.top+2]})()"); way(pg, *g, (0, 50), hold=30, up=False); esc(pg); pg.mouse.up(); card(pg); s = pg.evaluate("document.getElementById('sheet').style.transform"); pg.locator('#bName').fill('Gym'); esc(pg)
        check('another sheet, the board and the background save the card too; a broken off pull leaves nothing', [a, b, c, still, s] == ['One', 'Two', 'Three', True, ''] and saved(pg) == base, f'{a} {b} {c} {still} {s} {saved(pg)}')
        card(pg); pg.locator('#bName').fill('Swim'); pg.locator('#bStart').evaluate("n=>{n.value='';n.dispatchEvent(new Event('input',{bubbles:true}))}"); esc(pg); check('a cleared time is left as it was, the name is saved', short(saved(pg)) == [('Swim', 540, 60, '#EFA6B4')], str(short(saved(pg)))); undo(pg)
        pg.context.close(); pg = page({DAY: [B('a', 'Gym', 660)]}); base = saved(pg)
        card(pg); pg.locator('#bRem').evaluate("n=>n.click()"); esc(pg); a = [saved(pg)[0].get('rem'), pg.locator('#dvCal').is_visible()]; undo(pg); W(pg, 200); check('a reminder switched on is saved, undo switches it off', a == [True, True] and saved(pg) == base and not pg.locator('#dvCal').is_visible(), f'{a} {saved(pg)}')
        card(pg); pg.locator('#bRem').evaluate("n=>n.click()"); esc(pg); tap(pg, '#dvCalBtn'); W(pg, 200); sent = saved(pg)[0]['cal']; card(pg); pg.locator('#bRem').evaluate("n=>n.click()"); esc(pg); check('switched off: that the event stays is said', 'Событие осталось в календаре' in toast(pg) and sent['s'] != '' and 'rem' not in saved(pg)[0], toast(pg)); check('no page errors', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # a whole day reads 00:00-00:00 in the card and must not shrink, with and without the mode
        for gear in (True, False):
            pg = page({DAY: [B('a', 'Trip', 0, 1440)]}, gear=gear); x, y = at(pg); y = pg.evaluate("document.getElementById('tl').getBoundingClientRect().top+200"); pg.touchscreen.tap(x, y); W(pg, 500); pg.locator('#bName').fill('Tour'); esc(pg) if gear else tap(pg, '[data-a=blkSave]'); b = short(saved(pg)); check(f'a block of a whole day keeps its length ({"gestures" if gear else "buttons"})', b == [('Tour', 0, 1440, '#A7CCEB')], str(b)); pg.context.close()
        # narrow phones, places near the edges
        for lang, theme, w, low in (('ru', 'chalk', 320, False), ('en', 'classic', 360, True)):
            pg = page(lang=lang, theme=theme, w=w); way(pg, *at(pg), up=False); ok = [pg.evaluate(INSIDE)]; pg.screenshot(path=str(OUT / f'gear-{lang}-{w}.png')); pg.mouse.up(); W(pg, 500); esc(pg)
            t = pg.evaluate("(()=>{const r=document.getElementById('tl').getBoundingClientRect();return [r.top,r.bottom]})()"); x, y = (w - 8, t[1] - 8) if low else (70, t[0] + 24)
            way(pg, x, y, up=False); ok.append(pg.evaluate(INSIDE)); pg.mouse.move(x - 34, y - 30); W(pg, 60); ok += [pg.evaluate(INSIDE), pg.locator('#gear p').count() == 5]; pg.mouse.up(); W(pg, 150); miss = pg.evaluate("[...(window.__i18nMiss||[])]")
            check(f'{lang} {theme} {w}, {"bottom right" if low else "top left"}: everything stays on the screen', all(ok) and len(new(pg)) == 1 and not miss and not pg.errs, f'{ok} {new(pg)} {miss} {pg.errs}'); pg.context.close()
    br.close()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(bool(fails))
