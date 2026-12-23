"""Check undo after deleting (block, day, group, comment, template), the feedback letter and the "now" glow.
Usage: python3 dev/test/undo_check.py [dir]   (screens go to dev/test/out/undo-*.png)"""
import sys, json, re, urllib.parse, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
HERE = pathlib.Path(__file__).parent; OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
d = sys.argv[1] if len(sys.argv) > 1 else str(HERE.parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/'
DAY = '2026-12-21'
blk = lambda i, s: {'id': i, 'title': i, 'start': s, 'dur': 60, 'color': '#A7CCEB', 'done': False}
data = {'v': 1, 'notes': {}, 'days': {DAY: [blk('b1', 540), blk('b2', 660)]},
        'groups': {'g1': {'name': 'G', 'color': 'blue', 'days': [DAY], 'comments': [{'id': 'c1', 'text': 'hello', 'at': 1}], 'createdAt': 1}},
        'templates': {'t1': {'name': 'T', 'blocks': [blk('x', 600)], 'createdAt': 1}},
        'cfg': {'start': 2026, 'count': 1}}
def seed(lang, theme, gfx):
    kv = {'yearboard-v1': json.dumps(data), 'doska-locale': json.dumps({'lang': lang}), 'doska-theme': theme, 'doska-gfx': gfx,
          'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else '')); ok or fails.append(n)
with sync_playwright() as p:
    br = p.chromium.launch()
    def page(lang='ru', theme='chalk', gfx='full', **kw):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block', **kw)
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=f'{DAY}T10:20:00'); pg.add_init_script(seed(lang, theme, gfx))
        pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e))); pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 1500); return pg
    def W(pg, ms): pg.clock.run_for(ms); pg.wait_for_timeout(50)
    def click(pg, sel, n=1):
        for _ in range(n): pg.locator(sel).click(); W(pg, 60)
    # the app's code is private to its script, so the test uses real taps and reads what was saved
    saved = lambda pg: (W(pg, 400), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1'))"))[1]
    ids = lambda pg, k=DAY: sorted(b['id'] for b in saved(pg)['days'].get(k, []))
    def open_day(pg):
        click(pg, '#todayBtn'); W(pg, 800)
        b = pg.evaluate("k=>{const r=document.querySelector(`.day[data-k='${k}']`).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.75]}", DAY)
        pg.touchscreen.tap(*b); W(pg, 800); pg.wait_for_selector('#nowl')
    def tap_block(pg, i): pg.locator(f'.blk[data-id={i}] .t').click(); W(pg, 400)   # the bin ignores the second tap of a double tap
    undo = '#toast .undo'
    pg = page(); open_day(pg)

    tap_block(pg, 'b1'); click(pg, '[data-a=blkDel]')
    check('block is deleted', ids(pg) == ['b2'])
    b = pg.locator(undo).bounding_box(); check('undo button is at least 44 px high', b['height'] >= 44, str(b))
    pg.screenshot(path=str(OUT / 'undo-toast.png'))
    click(pg, undo); check('undo brings the block back, on screen and saved', pg.locator('.blk').count() == 2 and ids(pg) == ['b1', 'b2'])
    check('the message is gone after undo', not pg.locator('#toast').is_visible())

    tap_block(pg, 'b1'); click(pg, '[data-a=blkDel]'); click(pg, '#dvNext'); click(pg, undo)
    check('undo from another day restores the right day', pg.locator('.blk').count() == 0 and ids(pg) == ['b1', 'b2'] and ids(pg, '2026-12-22') == [])
    click(pg, '#dvPrev')

    click(pg, '#dvMore'); click(pg, '[data-a=clearDay]', 2); gone = pg.locator('.blk').count() == 0
    r = pg.locator('#tl').bounding_box(); pg.mouse.click(r['x'] + 200, r['y'] + r['height'] * .5); W(pg, 60); click(pg, '#sheet [data-a=close]')
    added = pg.locator('.blk').count() == 1; click(pg, undo); now = ids(pg)
    check('undo of a cleared day keeps a block added since', gone and added and len(now) == 3 and {'b1', 'b2'} <= set(now), str(now))

    click(pg, '#dvTpl'); click(pg, '[data-tdel=t1]', 2); gone = pg.locator('[data-tdel]').count() == 0
    click(pg, undo); check('undo brings the template back into the open list', gone and pg.locator('[data-tdel=t1]').count() == 1 and 't1' in saved(pg)['templates'])
    # the open list must refresh even with a half-made choice on it, and keep a name being typed
    click(pg, '[data-tdel=t1]', 2); pg.locator('#tplName').fill('My day'); gone = pg.locator('[data-tdel=t1]').count() == 0
    pg.evaluate("document.querySelector('#toast .undo').click()"); W(pg, 60)   # like iOS: the tap leaves the focus in the field
    check('template undo while typing: list refreshed, name and focus kept', gone and pg.locator('[data-tdel=t1]').count() == 1
          and pg.locator('#tplName').input_value() == 'My day' and pg.evaluate("document.activeElement.id") == 'tplName')
    click(pg, '[data-a=tplSave]'); W(pg, 3000)
    other = pg.evaluate("[...document.querySelectorAll('[data-tdel]')].map(b=>b.dataset.tdel).find(i=>i!=='t1')")
    for what, sel, mark in (('delete armed', f'[data-tdel="{other}"]', '.armed'), ('insert choice open', f'[data-tuse="{other}"]', '.choice')):
        click(pg, '[data-tdel=t1]', 2); pg.evaluate('s=>document.querySelector(s).click()', sel); W(pg, 60)   # the message may cover the button
        marked = pg.locator('#sheet ' + mark).count() == 1; click(pg, undo)
        check(f'template undo with {what} refreshes the list', marked and pg.locator('[data-tdel=t1]').count() == 1)
    click(pg, '#sheet [data-a=close]')

    for name, opener, probe in (('day menu', '#dvMore', '[data-a=dayCopyAll]:not([disabled])'), ('template list', '#dvTpl', '#tplName')):
        click(pg, '#dvMore'); click(pg, '[data-a=clearDay]', 2); click(pg, opener); empty = pg.locator(probe).count() == 0
        click(pg, undo); check(f'undo of a cleared day refreshes the open {name}', empty and pg.locator(probe).count() == 1)
        click(pg, '#sheet [data-a=close]')

    # an on-screen keyboard shrinks only the visual viewport; headless Chromium has none, so fake the size
    kb = lambda h: (pg.evaluate("h=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>innerHeight-h});visualViewport.dispatchEvent(new Event('resize'))}", h), W(pg, 60))
    click(pg, '#dvChips [data-g=g1]'); kb(336); click(pg, '[data-del=c1]', 2); b = pg.locator(undo).bounding_box()
    check('undo button stays above the keyboard', b['y'] >= 0 and b['y'] + b['height'] <= 844 - 336, str(b))
    pg.screenshot(path=str(OUT / 'undo-keyboard.png')); click(pg, undo); kb(0); click(pg, '#sheet [data-a=close]')

    click(pg, '#dvChips [data-g=g1]'); click(pg, '[data-del=c1]', 2); gone = pg.locator('.cm').count() == 0
    click(pg, undo); check('undo brings the comment back', gone and pg.locator('.cm').count() == 1 and len(saved(pg)['groups']['g1']['comments']) == 1)

    click(pg, '#delG', 2); gone = pg.locator('#dvChips [data-g]').count() == 0 and 'g1' not in saved(pg)['groups']
    click(pg, undo); g = saved(pg)['groups'].get('g1', {})
    check('undo brings the group back with its comment', gone and len(g.get('comments', [])) == 1 and pg.locator('#dvChips [data-g=g1]').count() == 1 and pg.locator('#board .chip').count() == 1)

    tap_block(pg, 'b1'); click(pg, '[data-a=blkDel]'); W(pg, 4000); there = pg.locator(undo).is_visible(); W(pg, 1200)
    check('undo stays about 5 seconds, then the deletion is final', there and not pg.locator('#toast').is_visible() and 'b1' not in ids(pg))

    glow = "(()=>{const c=getComputedStyle(document.getElementById('nowl'),'::after');return [c.animationName,+c.opacity]})()"
    check('now line glows today', pg.evaluate(glow)[0] == 'nowGlow' and pg.locator('#nowl').is_visible()); pg.screenshot(path=str(OUT / 'undo-glow-chalk.png'))
    click(pg, '#dvNext'); check('no now line on another day', not pg.locator('#nowl').is_visible())
    check('no page errors', not pg.errs, str(pg.errs or ''))

    ver = re.search(r"doska-(v\d+)", (pathlib.Path(d) / 'sw.js').read_text(encoding='utf-8'))[1]
    def mail(pg): # opens settings, returns address, subject and the lines of the ready letter
        click(pg, '#settingsBtn'); h = pg.locator('#feedback').get_attribute('href'); u = urllib.parse.urlsplit(h); q = urllib.parse.parse_qs(u.query)
        return u.scheme + ':' + u.path, q['subject'][0], [x for x in q['body'][0].split('\r\n') if x]
    en = page('en', 'classic', permissions=['clipboard-read', 'clipboard-write']); to, subj, body = mail(en)
    check('feedback opens a letter to the right address', to == 'mailto:evanfermi.media@gmail.com' and subj == 'Doska feedback', f'{to} | {subj}')
    # exactly these lines: nothing from notes, blocks, groups or templates may ever get in
    check('the letter has only version, device and graphics', body[:3] == ['What went wrong, or what is missing?', '---', f'Version: {ver}'] and body[3].startswith('Device: ') and body[4:] == ['Graphics: Full'], str(body))
    en.screenshot(path=str(OUT / 'undo-feedback.png')); click(en, '[data-a=copyMail]')
    check('the address can be copied', en.evaluate('navigator.clipboard.readText()') == 'evanfermi.media@gmail.com' and en.locator('#toast').inner_text() == 'Address copied')
    en.evaluate("()=>{navigator.clipboard.writeText=()=>Promise.reject(new Error('no'))}"); click(en, '[data-a=copyMail]')
    check('if copying fails, the message shows the address', 'evanfermi.media@gmail.com' in en.locator('#toast').inner_text()); click(en, '#sheet [data-a=close]')
    def phone(ua, model=None):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, service_workers='block', user_agent=ua); q = ctx.new_page()
        if model: ctx.new_cdp_session(q).send('Emulation.setUserAgentOverride', {'userAgent': ua, 'userAgentMetadata': {'platform': 'Android', 'platformVersion': '16.0.0', 'architecture': '', 'model': model, 'mobile': True}})
        else: q.add_init_script("Object.defineProperty(Navigator.prototype,'userAgentData',{get:()=>undefined})")
        q.clock.install(time=f'{DAY}T10:20:00'); q.add_init_script(seed('ru', 'chalk', 'auto')); q.goto(url); q.wait_for_selector('#board .day', state='attached'); W(q, 1500); r = mail(q)[2]; ctx.close(); return r
    A, I = 'Mozilla/5.0 (Linux; Android %s) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS %s like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) %sMobile/15E148'
    for name, want, got in (('Chrome on Android tells the model', 'Pixel 10a, Android 16', phone(A % '10; K', 'Pixel 10a')), ('Android without a model', 'Android', phone(A % '10; K')),
                            ('older Android browser', 'SM-G960F, Android 9', phone(A % '9; SM-G960F Build/PPR1')), ('iPhone in Safari', 'iPhone, iOS 26.1', phone(I % ('18_7', 'Version/26.1 '))), ('iPhone, installed app', 'iPhone, iOS 18.7+', phone(I % ('18_7', '')))):
        check(f'device in the letter: {name}', got == ['Что случилось или чего не хватает?', '---', f'Версия: {ver}', f'Устройство: {want}', 'Графика: Полная (Авто)'], got[3])
    open_day(en); en.screenshot(path=str(OUT / 'undo-glow-classic.png'))
    tap_block(en, 'b1'); click(en, '[data-a=blkDel]'); check('English undo label', en.locator(undo).inner_text() == 'Undo')
    check('no missing translations, no page errors', en.evaluate('window.__i18nMiss.size') == 0 and not en.errs, str(en.errs or ''))
    for n, pg2 in (('lite graphics', page(gfx='lite')), ('reduced motion', page(reduced_motion='reduce'))):
        open_day(pg2); check(f'glow is still with {n}', pg2.evaluate(glow) == ['none', 0.22])
    br.close()
srv.shutdown()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(1 if fails else 0)
