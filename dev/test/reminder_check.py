"""Check the reminders: off until switched on, the .ics file for the phone's calendar, sending again after a change, what is said when an event stays behind.
Usage: python3 dev/test/reminder_check.py [dir] [webkit] [1|2]   (1, 2: only one half, they can run at the same time; screens and files go to dev/test/out/reminder-*)"""
import sys, json, pathlib, functools, threading, http.server, socketserver, re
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
DAY, NEXT, SUMMER = '2026-12-21', '2026-12-22', '2027-07-01'
LONG = 'Встреча, обед; кофе \\ чай 🙂 ' * 5
B = lambda id, title, start, dur=60, **k: {'id': id, 'title': title, 'start': start, 'dur': dur, 'color': '#A7CCEB', 'done': False, **k}
DAYS = {DAY: [B('past', 'Past', 480), B('a', 'Gym', 720), B('b', 'Lunch', 840), B('n', 'Late', 1380)], NEXT: [B('c', LONG[:120], 600)], SUMMER: [B('s', 'Sea', 540, 90)]}
ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 7 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
def seed(days, lang, theme):
    kv = {'yearboard-v1': json.dumps({'v': 1, 'notes': {}, 'templates': {}, 'days': days, 'groups': {}, 'cfg': {'start': 2026, 'count': 1}}),
          'doska-locale': json.dumps({'lang': lang, 'week': 'mon', 'time': '24'}), 'doska-theme': theme, 'doska-gfx': 'lite', 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info and not ok else ''), flush=True); ok or fails.append(n)
def parse(raw):   # a strict reader of its own: line ends, folding, nesting, escaping
    assert raw.endswith(b'\r\n') and b'\n' not in raw.replace(b'\r\n', b''), 'line ends'
    assert all(len(l) <= 75 for l in raw.split(b'\r\n')), 'a line is too long'
    lines = raw.decode('utf-8').replace('\r\n ', '').split('\r\n')[:-1]; evs, stack = [], []
    for l in lines:
        name, val = l.split(':', 1)
        if name == 'BEGIN': stack.append(val); val == 'VEVENT' and evs.append({})
        elif name == 'END': assert stack.pop() == val, 'nesting'
        elif stack == ['VCALENDAR', 'VEVENT']: assert name not in evs[-1], name; evs[-1][name] = re.sub(r'\\(.)', r'\1', val)
        elif stack[-1] == 'VALARM' and name == 'TRIGGER': evs[-1]['TRIGGER'] = val
    assert not stack and lines[0] == 'BEGIN:VCALENDAR' and all(re.fullmatch(r'\d{8}T\d{6}Z', e[k]) for e in evs for k in ('DTSTART', 'DTEND', 'DTSTAMP')); return evs
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    def page(days=DAYS, ua=ANDROID, lang='ru', theme='chalk', w=412, h=870, tz='Europe/Oslo', now=f'{DAY}T10:20:00+01:00'):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', user_agent=ua, timezone_id=tz, accept_downloads=True)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=datetime.fromisoformat(now)); pg.add_init_script(seed(days, lang, theme)); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.files = []; pg.on('download', lambda f: pg.files.append(f))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); return pg
    W = lambda pg, ms: pg.wait_for_timeout(ms)
    def tap(pg, sel): pg.locator(sel).first.click(); W(pg, 150)
    def day(pg):   # today
        if pg.locator('#dayView').is_visible(): tap(pg, '#dvToday')
        else: tap(pg, '#todayBtn'); W(pg, 600); pg.touchscreen.tap(*pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", f".day[data-k='{DAY}']")); W(pg, 700)
    def block(pg, id): pg.evaluate("id=>{const r=document.querySelector(`.blk[data-id=\"${id}\"]`).getBoundingClientRect(),t=document.getElementById('tl').getBoundingClientRect();document.getElementById('tl').dispatchEvent(new WheelEvent('wheel',{deltaY:r.top-t.top-120,cancelable:true}))}", id); W(pg, 80); tap(pg, f'.blk[data-id="{id}"] .t'); W(pg, 400)
    def remind(pg, id, on=True): block(pg, id); pg.locator('#bRem').set_checked(on); tap(pg, '[data-a=blkSave]')
    def file(pg, sel):
        n = len(pg.files); pg.locator(sel).first.click()
        for _ in range(60):
            if len(pg.files) > n: break
            W(pg, 50)
        assert len(pg.files) > n, 'no file'; f = pg.files[-1]; raw = pathlib.Path(f.path()).read_bytes(); (OUT / f'reminder-last{PART}.ics').write_bytes(raw); W(pg, 100); return parse(raw)
    saved = lambda pg: (W(pg, 400), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1')).days"))[1]
    get = lambda pg, id: next((b for l in saved(pg).values() for b in l if b['id'] == id), None)
    bell = lambda pg, id: pg.evaluate("id=>{const b=document.querySelector(`.blk[data-id=\"${id}\"] .bell`);return b?(b.classList.contains('on')?'sent':'waits'):''}", id)
    bar = lambda pg: pg.locator('#dvCalBtn').inner_text() if pg.locator('#dvCal').is_visible() else ''
    toast = lambda pg: pg.locator('#toast').inner_text() if pg.locator('#toast').is_visible() else ''
    note = lambda pg: pg.locator('#remNote').inner_text() if pg.locator('#remNote').is_visible() else ''
    esc = lambda pg: (pg.keyboard.press('Escape'), W(pg, 120))
    def menu(pg): tap(pg, '#dvMore'); s = pg.locator('[data-a=openRems] span').inner_text(); return s

    if PART != 2:
        pg = page(); day(pg)
        check('off by default: no bell, no bar, nothing in the data', not pg.locator('.bell').count() and not bar(pg) and 'rem' not in json.dumps(saved(pg)))
        block(pg, 'a'); a = [pg.locator('#bRem').is_checked(), note(pg)]; pg.locator('#bRem').check(); W(pg, 400); n1 = note(pg); inside = pg.evaluate("(()=>{const r=document.getElementById('remNote').getBoundingClientRect();return r.bottom<=innerHeight})()"); pg.screenshot(path=str(OUT / 'reminder-sheet.png'))
        check('the switch is off, once on it says who reminds and what is sent', a == [False, ''] and 'календарь телефона' in n1 and 'название и время' in n1 and inside, f'{a} {n1} {inside}')
        esc(pg); check('closed without saving: nothing changes', not bell(pg, 'a') and not bar(pg))
        remind(pg, 'a'); check('saved: an empty bell and a bar to send it', bell(pg, 'a') == 'waits' and bar(pg) == 'Добавить в календарь: 1', f'{bell(pg, "a")} {bar(pg)}'); pg.screenshot(path=str(OUT / 'reminder-bar.png'))
        fits = pg.evaluate("(()=>{const t=document.getElementById('tl').getBoundingClientRect(),b=document.getElementById('dvCal').getBoundingClientRect(),o=document.getElementById('dvBot').getBoundingClientRect(),x=document.getElementById('dvCalBtn');return t.bottom<=b.top+1&&b.bottom<=o.top+1&&o.bottom<=innerHeight+1&&x.scrollWidth<=x.clientWidth+1})()")
        check('the bar has its own place under the day', fits)

        ev = file(pg, '#dvCalBtn'); e = ev[0]
        check('one event with name, time in UTC, id and an alarm', len(ev) == 1 and [e[k] for k in ('SUMMARY', 'DTSTART', 'DTEND', 'UID', 'TRIGGER')] == ['Gym', '20261221T110000Z', '20261221T120000Z', 'doska-a@evanfermi.github.io', '-PT10M'], str(ev)); seq0 = int(e['SEQUENCE'])
        check('then the bell is filled, the bar is gone, the app asks to confirm in the calendar', bell(pg, 'a') == 'sent' and not bar(pg) and 'календаре' in toast(pg) and pg.locator('#dayView').is_visible(), toast(pg)); pg.screenshot(path=str(OUT / 'reminder-sent.png'))
        block(pg, 'a'); n2 = note(pg); tap(pg, '[data-bc="#EFA6B4"]'); tap(pg, '[data-a=blkSave]'); check('the sheet says it was sent; another color changes nothing for the calendar', n2.startswith('Отправлено') and bell(pg, 'a') == 'sent' and not bar(pg), n2)

        # moved with the finger, renamed
        y = pg.evaluate("(()=>{const r=document.querySelector('.blk[data-id=\"a\"]').getBoundingClientRect();return [r.left+60,r.top+20]})()")
        pg.mouse.move(*y); pg.mouse.down(); W(pg, 330); pg.mouse.move(y[0], y[1] + 40); pg.mouse.move(y[0], y[1] + 76); pg.mouse.up(); W(pg, 200); moved = get(pg, 'a')['start']
        check('a moved block waits to be sent again', moved > 720 and bell(pg, 'a') == 'waits' and bar(pg) == 'Добавить в календарь: 1', f'{moved} {bar(pg)}')
        e = file(pg, '#dvCalBtn')[0]; check('the same id with a higher number moves the event', e['UID'] == 'doska-a@evanfermi.github.io' and int(e['SEQUENCE']) > seq0 > 500000 and e['DTSTART'] == f'20261221T{moved // 60 - 1:02}{moved % 60:02}00Z', str(e))
        block(pg, 'a'); pg.locator('#bName').fill('Swim'); tap(pg, '[data-a=blkSave]'); check('a new name too', bell(pg, 'a') == 'waits'); file(pg, '#dvCalBtn')
        block(pg, 'a'); pg.locator('#bName').fill('Swi'); n3 = note(pg); pg.locator('#bName').fill('Swim'); n4 = note(pg); pg.locator('#bEnd').fill('23:00'); n5 = note(pg); esc(pg); check('the sheet says at once when the calendar would be out of date', n4.startswith('Отправлено') and all(n.startswith('В календаре осталось прежнее') for n in (n3, n5)), f'{n3} | {n4} | {n5}')

        # several days in one file
        remind(pg, 'b'); remind(pg, 'n'); tap(pg, '#dvNext'); W(pg, 200); check('no bar on a day with nothing to send', not bar(pg)); remind(pg, 'c'); check('the bar counts all days', bar(pg) == 'Добавить в календарь: 3', bar(pg))
        s = menu(pg); tap(pg, '[data-a=openRems]'); W(pg, 300); rows = pg.locator('#sheet .remst').all_inner_texts(); pg.screenshot(path=str(OUT / 'reminder-list.png'))
        check('the day menu says how many wait, the list shows each', s.endswith(': 3') and rows == ['отправлено', 'ждёт отправки', 'ждёт отправки', 'ждёт отправки'], f'{s} {rows}')
        ev = file(pg, '[data-a=remSend]'); by = {e['UID'][6:].split('@')[0]: e for e in ev}
        check('one file with all three days, the sent one left out', sorted(by) == ['b', 'c', 'n'], str(sorted(by)))
        check('long names with commas, emoji and backslashes come through', by.get('c', {}).get('SUMMARY') == LONG[:120].strip(), by.get('c', {}).get('SUMMARY'))
        check('a block until midnight ends on the next day', by.get('n', {}).get('DTEND') == '20261221T230000Z')
        rows = pg.locator('#sheet .remst').all_inner_texts(); old = {e['UID']: int(e['SEQUENCE']) for e in ev}; ev = file(pg, '[data-a=remAgain]'); check('all can be sent again, with a higher number', rows == ['отправлено'] * 4 and len(ev) == 4 and all(int(e['SEQUENCE']) > old.get(e['UID'], 0) for e in ev), f'{rows}')
        ev = file(pg, '[data-a=remFile]'); check('or saved as a file with a name', len(ev) == 4 and pg.files[-1].suggested_filename == f'doska-{DAY}.ics', pg.files[-1].suggested_filename); esc(pg)

        # what stays behind in the calendar
        day(pg); block(pg, 'b'); tap(pg, '[data-a=blkDel]'); t = toast(pg); tap(pg, '#toast .undo'); check('deleting says that the event stays; undo brings the block back as sent', 'Блок удалён. Событие осталось в календаре' in t and bell(pg, 'b') == 'sent' and not bar(pg), f'{t} {bell(pg, "b")}')
        remind(pg, 'b', False); t = toast(pg); check('switching off says it too', 'Напоминание выключено' in t and 'удали его там' in t and not bell(pg, 'b'), t); seq = get(pg, 'b')['cal']['n']
        remind(pg, 'b'); w = bell(pg, 'b'); e = file(pg, '#dvCalBtn')[0]; check('switched on again: sent with the same id and a higher number', w == 'waits' and e['UID'].startswith('doska-b@') and int(e['SEQUENCE']) > seq, f'{w} {e}')
        block(pg, 'past'); tap(pg, '[data-a=blkDel]'); check('a block without a reminder is deleted without a word about it', toast(pg).startswith('Блок удалён') and 'календар' not in toast(pg), toast(pg)); tap(pg, '#toast .undo')

        # a second finger lands while a sent block is being moved: the bar waits for the end of the gesture
        ev2 = "([type,id,x,y])=>{const el=document.elementFromPoint(x,y);el.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,isPrimary:id===71,pointerType:'touch'}))}"
        P = lambda *a: pg.evaluate(ev2, list(a)); block(pg, 'b'); esc(pg); x, y = pg.evaluate("(()=>{const r=document.querySelector('.blk[data-id=\"b\"]').getBoundingClientRect();return [r.left+60,r.top+20]})()")
        P('pointerdown', 71, x, y); W(pg, 330); P('pointermove', 71, x, y + 40); P('pointermove', 71, x, y + 76); P('pointerdown', 72, x + 100, y + 200); W(pg, 100); mid = bar(pg); P('pointerup', 72, x + 100, y + 200); P('pointerup', 71, x, y + 76); W(pg, 400)
        check('no bar in the middle of a gesture, right after it bell and bar agree', mid == '' and get(pg, 'b')['start'] > 840 and bell(pg, 'b') == 'waits' and bar(pg) == 'Добавить в календарь: 1', f'{mid} {get(pg, "b")["start"]} {bell(pg, "b")} {bar(pg)}'); file(pg, '#dvCalBtn')
        block(pg, 'b'); pg.locator('#bDone').check(); tap(pg, '[data-a=blkSave]'); s = menu(pg); esc(pg); check('completed early, its event is still counted', bell(pg, 'b') == 'sent' and s.endswith('4 напоминания'), f'{bell(pg, "b")} {s}'); block(pg, 'b'); pg.locator('#bDone').uncheck(); tap(pg, '[data-a=blkSave]')
        kept = saved(pg)

        # copies, past, done
        block(pg, 'a'); tap(pg, '[data-a=blkCopy]'); tap(pg, '#dvNext'); tap(pg, '#dvPasteBtn'); W(pg, 200); cop = [b for b in saved(pg)[NEXT] if b['title'] == 'Swim']; check('a copy has no reminder', len(cop) == 1 and 'rem' not in cop[0] and 'cal' not in cop[0] and not bar(pg), str(cop)); tap(pg, '#dvPasteX')
        day(pg); block(pg, 'past'); pg.locator('#bRem').check(); W(pg, 200); t = note(pg); tap(pg, '[data-a=blkSave]'); check('a time that has passed is not sent, and the sheet says so', 'прошло' in t and not bar(pg) and not bell(pg, 'past'), f'{t} {bar(pg)}')
        tap(pg, '#dvMore'); tap(pg, '[data-a=openTpls]'); tap(pg, '[data-a=tplSave]'); esc(pg); tpl = pg.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('yearboard-v1')).templates)") if not W(pg, 400) else ''; check('a template keeps no reminders', '"title":"Swim"' in tpl and '"rem"' not in tpl and '"cal"' not in tpl, tpl[:200])
        tap(pg, '#dvMore'); tap(pg, '[data-a=clearDay]'); tap(pg, '[data-a=clearDay]'); t = toast(pg); check('clearing a day speaks of several events', 'События остались в календаре' in t, t); tap(pg, '#toast .undo'); check('undo brings them all back as sent', [bell(pg, i) for i in 'abn'] == ['sent'] * 3)
        check('no page errors', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # the same data in another time zone: the event in the calendar is at another hour now
        pg = page(kept, tz='Europe/London'); day(pg); w = bell(pg, 'a'); pg.context.close(); pg = page(kept); day(pg); check('in another time zone the reminders wait to be sent again, at home they are fine', w == 'waits' and bell(pg, 'a') == 'sent', f'{w} {bell(pg, "a")}')
        pg.context.close();

    if PART != 1:
        # cross, sent from the list, switched off and on again: the bar is back; a time that comes takes bar and bell away
        pg = page({DAY: DAYS[DAY][:2]}); day(pg); remind(pg, 'a'); tap(pg, '#dvCalX'); c = bar(pg); remind(pg, 'a'); c2 = bar(pg); tap(pg, '#dvCalX'); remind(pg, 'a', False); remind(pg, 'a'); c3 = bar(pg)
        pg.clock.fast_forward(2 * 3600 * 1000); W(pg, 200); check('saving with the switch on brings the bar back; when the time has come bar and bell are gone', c == '' and c2 == c3 == 'Добавить в календарь: 1' and not bar(pg) and not bell(pg, 'a') and pg.locator('.blk').count() == 2, f'{c} {c2} {c3} {bar(pg)} {bell(pg, "a")}'); pg.context.close()
        # the list does not go stale
        pg = page({DAY: DAYS[DAY][:2]}); day(pg); remind(pg, 'a'); menu(pg); tap(pg, '[data-a=openRems]'); pg.clock.fast_forward(2 * 3600 * 1000); W(pg, 100); tap(pg, '[data-a=remSend]')
        check('a reminder whose time has come leaves the open list', pg.locator('#sheet .remst').count() == 0 and not pg.files and pg.locator('#sheet .empty').is_visible() and not bar(pg)); pg.context.close()

        # the cross, reload, damaged data
        pg = page(); day(pg); remind(pg, 'a'); tap(pg, '#dvCalX'); c1 = bar(pg); W(pg, 500); pg.reload(); pg.wait_for_selector('#board .day', state='attached'); W(pg, 700); day(pg); c2 = [bar(pg), bell(pg, 'a')]; s = menu(pg); esc(pg)
        remind(pg, 'b'); check('the cross hides the bar, also after a restart, until there is something new', c1 == '' and c2 == ['', 'waits'] and s.endswith(': 1') and bar(pg) == 'Добавить в календарь: 2', f'{c1} {c2} {s} {bar(pg)}')
        block(pg, 'b'); pg.locator('#bDone').check(); tap(pg, '[data-a=blkSave]'); check('a completed block is not sent', [e['SUMMARY'] for e in (tap(pg, '#dvMore'), tap(pg, '[data-a=openRems]'), file(pg, '[data-a=remSend]'))[2]] == ['Gym']); pg.context.close()
        bad = {DAY: [B('x\r\nBEGIN:VEVENT', 'One\r\nEND:VCALENDAR', 720, rem=True, cal={'s': 5, 'n': 'z'}), B('y', 'Two', 800, rem='yes', cal=[1]), B('z', '', 900, rem=True, cal={'s': 'old', 'n': 1e99, 't': 'q'})], '2027-03-28': [B('dst', 'Night', 60, 180, rem=True)], SUMMER: [B('s', 'Sea', 540, 90, rem=True)]}
        pg = page(bad); day(pg); ev = file(pg, '#dvCalBtn'); got = [(e['SUMMARY'], e['DTSTART'], e['DTEND'][9:]) for e in ev]; big = [int(e['SEQUENCE']) for e in ev]
        check('damaged data cannot break the file; summer time is right', got == [('One END:VCALENDAR', '20261221T110000Z', '120000Z'), ('Без названия', '20261221T140000Z', '150000Z'), ('Night', '20270328T000000Z', '020000Z'), ('Sea', '20270701T070000Z', '083000Z')] and max(big) < 2**31, f'{got} {big}'); check('no page errors with it', not pg.errs, str(pg.errs[:3])); pg.context.close()

        # English, Classic, a narrow phone; iPhone gets a file with a name and the app stays open
        pg = page(ua=IPHONE, lang='en', theme='classic', w=320, h=640); day(pg); remind(pg, 'a'); wide = pg.evaluate("(()=>{const b=document.getElementById('dvCal'),x=document.getElementById('dvCalBtn');return b.scrollWidth<=b.clientWidth&&x.scrollWidth<=x.clientWidth&&x.scrollHeight<=x.clientHeight})()"); m = bar(pg); pg.screenshot(path=str(OUT / 'reminder-en.png'))
        ev = file(pg, '#dvCalBtn'); check('iPhone: a file with a name, the app stays open', len(ev) == 1 and pg.files[-1].suggested_filename == f'doska-{DAY}.ics' and pg.locator('#dayView').is_visible() and 'Open it' in toast(pg), toast(pg))
        s = menu(pg); tap(pg, '[data-a=openRems]'); pg.screenshot(path=str(OUT / 'reminder-en-list.png')); f = pg.locator('[data-a=remFile]').count(); esc(pg); block(pg, 'a'); esc(pg)
        miss = pg.evaluate('window.__i18nMiss?[...(window.__i18nMiss.keys?window.__i18nMiss.keys():window.__i18nMiss)]:[]')
        check('English is complete and fits a narrow phone', m == 'Add to calendar: 1' and wide and s == 'All sent: 1 reminder' and f == 0 and not miss and not pg.errs, f'{m} {wide} {s} {f} {miss} {pg.errs[:2]}')
    br.close()
print('ALL OK' if not fails else f'{len(fails)} FAILED: {fails}'); sys.exit(bool(fails))
