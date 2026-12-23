"""Check the block sheet: a tap that opens it presses nothing in it, Save and Delete are always in sight, "Done" on the keyboard saves, colors.
Usage: python3 dev/test/block_check.py [dir] [webkit]   (screens go to dev/test/out/block-*.png)"""
import sys, json, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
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
data = {'v': 1, 'notes': {}, 'templates': {}, 'days': {DAY: [{'id': 'big', 'title': 'Big', 'start': 570, 'dur': 720, 'color': '#A7CCEB', 'done': False}]},
        'groups': {'g1': {'name': 'Trip', 'color': 'blue', 'days': [f'2026-12-{n}' for n in range(7, 14)], 'comments': [], 'createdAt': 1}}, 'cfg': {'start': 2026, 'count': 1}}
def seed(theme, lang):
    kv = {'yearboard-v1': json.dumps(data), 'doska-locale': json.dumps({'lang': lang, 'week': 'mon', 'time': '24'}), 'doska-theme': theme, 'doska-gfx': 'lite', 'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    return 'if(!sessionStorage.getItem("s")){sessionStorage.setItem("s","1");' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in kv.items()) + '}'
fails = []
def check(n, ok, info=''): print(('ok   ' if ok else 'FAIL ') + n + (f'  {info}' if info else ''), flush=True); ok or fails.append(n)
with sync_playwright() as p:
    br = (p.webkit if WK else p.chromium).launch()
    # real time here: what a tap falls on depends on how far the sheet has slid in
    def page(theme='chalk', lang='ru', w=412, h=870, open_day=True):
        ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, service_workers='block')
        pg = ctx.new_page(); pg.set_default_timeout(8000); pg.clock.install(time=f'{DAY}T10:20:00'); pg.add_init_script(seed(theme, lang)); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
        pg.goto(url); pg.wait_for_selector('#board .day', state='attached'); W(pg, 900); pg.locator('#todayBtn').click(); W(pg, 700)
        if open_day: pg.touchscreen.tap(*spot(pg, f".day[data-k='{DAY}']")); W(pg, 600); pg.wait_for_selector('#nowl')
        return pg
    W = lambda pg, ms: pg.wait_for_timeout(ms)
    spot = lambda pg, sel: pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", sel)
    box = lambda pg, sel: pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}", sel)
    saved = lambda pg: (W(pg, 400), pg.evaluate("JSON.parse(localStorage.getItem('yearboard-v1'))"))[1]
    blocks = lambda pg: saved(pg)['days'].get(DAY, [])
    focus = lambda pg: pg.evaluate('document.activeElement.id||document.activeElement.tagName')
    state = lambda pg: pg.evaluate("[!!document.getElementById('bName'),document.getElementById('sheet').contains(document.activeElement)?document.activeElement.tagName:'',(document.querySelector('.bsw.on')||{dataset:{}}).dataset.bc,(document.getElementById('bDone')||{}).checked,document.querySelectorAll('.blk').length]")
    def tap(pg, sel): pg.touchscreen.tap(*spot(pg, sel)); W(pg, 120)
    def esc(pg): pg.keyboard.press('Escape'); W(pg, 80)

    pg = page(); pg.touchscreen.tap(200, 340); W(pg, 500)
    aims = {s: spot(pg, s) for s in ('#bName', '[data-a=blkDel]', '[data-a=blkSave]', '.bsw', '.bsw.more', '#bDone', '[data-a=blkCopy]') if pg.locator(s).count()}; esc(pg); W(pg, 600)
    good, bad = [True, '', '#A7CCEB', False, 1], []
    for name, (x, y) in aims.items():
        for dy in (0, 18, 36):   # the sheet slides up 40 px while it opens
            if y + dy > 800: continue
            pg.touchscreen.tap(x if x > 80 else 100, y + dy); W(pg, 260); s = state(pg)
            if s != good: bad.append((name, dy, s))
            if not s[0]: break
            esc(pg); W(pg, 60)
        if bad and not bad[-1][2][0]: break
    check('a tap on a block opens its sheet and presses nothing in it', not bad, str(bad)); W(pg, 400)
    check('and changes nothing', len(blocks(pg)) == 1 and blocks(pg)[0]['color'] == '#A7CCEB' and pg.locator('.blk').count() == 1)

    x, y = aims.get('[data-a=blkDel]', (330, 500)); pg.touchscreen.tap(x, y); W(pg, 60); pg.touchscreen.tap(*spot(pg, '[data-a=blkDel]')); W(pg, 200)
    check('a double tap on a block does not delete it', pg.locator('.blk').count() == 1 and state(pg)[0]); W(pg, 300)
    tap(pg, '[data-a=blkDel]'); check('the bin deletes the block with one tap, with Undo', pg.locator('.blk').count() == 0 and pg.locator('#toast .undo').is_visible() and not state(pg)[0])
    tap(pg, '#toast .undo'); check('undo brings it back', [b['id'] for b in blocks(pg)] == ['big'])

    # a new block: the name field is ready, "Done" saves; Save and Delete stay in sight above the keyboard, even with all colors open
    pg.touchscreen.tap(*pg.evaluate("(()=>{const t=document.getElementById('tlc').getBoundingClientRect();return [t.left+200,t.top+505/1440*t.height]})()")); W(pg, 600)
    check('a new block is ready to be named', focus(pg) == 'bName' and pg.locator('.blk').count() == 2)
    pg.evaluate("h=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>innerHeight-h});visualViewport.dispatchEvent(new Event('resize'))}", 320); W(pg, 100)
    inside = lambda: all(b[1] >= 0 and b[3] <= 870 - 320 and b[3] - b[1] >= 40 for b in (box(pg, '[data-a=blkDel]'), box(pg, '[data-a=blkSave]'), box(pg, '#bName')))
    a = inside(); tap(pg, '.bsw.more'); W(pg, 500); pg.evaluate("document.getElementById('sheet').scrollTop=9999"); W(pg, 100); hit = pg.evaluate("[...document.querySelectorAll('[data-a=blkDel],[data-a=blkSave]')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})")
    gap = pg.evaluate("document.querySelector('.bk-top').getBoundingClientRect().top-document.getElementById('sheet').getBoundingClientRect().top")
    check('name, Save and Delete stay above the keyboard, also when the sheet is scrolled', a and inside() and hit); check('nothing shows above them', gap <= 0, f'{gap}'); pg.screenshot(path=str(OUT / 'block-keyboard.png'))
    pg.evaluate("(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))})()"); pg.locator('#bName').fill('Walk'); pg.keyboard.press('Enter'); W(pg, 100); new = [b for b in blocks(pg) if b['id'] != 'big']
    check('"Done" on the keyboard saves the block and closes the sheet', not state(pg)[0] and len(new) == 1 and new[0]['title'] == 'Walk', str(new))

    # colors
    pg.touchscreen.tap(200, 340); W(pg, 500); main = pg.evaluate("[...document.querySelectorAll('.swatches.main [data-bc]')].map(b=>b.dataset.bc)"); seen = pg.locator('.bsw:visible').count()
    check('only the chalk colors and one button for the rest', main == ['#F2D266', '#EFA6B4', '#F5B98A', '#A8DCC0', '#A7CCEB', '#C9B8EE', '#E6E3D8'] and seen == 8, f'{seen} {main}')
    pg.screenshot(path=str(OUT / 'block-sheet.png')); tap(pg, '.bsw.more'); W(pg, 400); check('the button opens the other palettes and the custom color', pg.locator('.bsw:visible').count() == 8 + 6 + 6 + 7 + 1); pg.screenshot(path=str(OUT / 'block-colors.png'))
    tap(pg, '[data-bc="#3DA5F5"]'); on = pg.evaluate("[...document.querySelectorAll('.bsw.on')].map(b=>b.dataset.bc)"); tap(pg, '.bsw.more'); shows = pg.evaluate("(()=>{const m=document.querySelector('.bsw.more');return [m.classList.contains('has'),m.style.getPropertyValue('--cur'),document.getElementById('moreColors').hidden]})()")
    tap(pg, '[data-a=blkSave]'); col = {b['id']: b['color'] for b in blocks(pg)}['big']; check('a color from there is saved, and the button shows it', on == ['#3DA5F5'] and shows == [True, '#3DA5F5', True] and col == '#3DA5F5', f'{on} {shows} {col}')
    pg.touchscreen.tap(200, 340); W(pg, 500); again = pg.evaluate("document.querySelector('.bsw.more').classList.contains('has')"); tap(pg, '.swatches.main [data-bc="#F2D266"]'); off = not pg.evaluate("document.querySelector('.bsw.more').classList.contains('has')"); tap(pg, '[data-a=blkSave]')
    check('it is shown the next time too, until a chalk color is chosen', again and off and {b['id']: b['color'] for b in blocks(pg)}['big'] == '#F2D266')
    pg.touchscreen.tap(200, 340); W(pg, 500); tap(pg, '.bsw.more'); W(pg, 400); tap(pg, '[data-cp]'); W(pg, 400); pg.locator('#cpHex').fill('#123456'); W(pg, 60); has = pg.evaluate("document.querySelector('.bsw.more').style.getPropertyValue('--cur')"); tap(pg, '[data-a=blkSave]')
    # the picked color is told to screen readers, also when it is behind the button
    told = lambda: pg.evaluate("[[...document.querySelectorAll('.bsw[aria-pressed=true]')].map(b=>b.dataset.bc).join(),document.querySelector('.bsw.more').getAttribute('aria-label')]")
    enter = lambda code, comp: pg.evaluate("([code,comp])=>{const e=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:comp});Object.defineProperty(e,'keyCode',{get:()=>code});const n=document.getElementById('bName');n&&n.dispatchEvent(e)}", [code, comp])
    check('a custom color is saved', has == '#123456' and {b['id']: b['color'] for b in blocks(pg)}['big'] == '#123456')
    pg.touchscreen.tap(200, 340); W(pg, 500); a = told(); tap(pg, '.swatches.main [data-bc="#F2D266"]'); b = told(); check('screen readers hear which color is chosen', a[0] == '#123456' and '#123456' in a[1] and b == ['#F2D266', 'Ещё цвета'], f'{a} {b}')
    enter(229, True); W(pg, 100); a = state(pg)[0]; enter(13, True); W(pg, 100); b = state(pg)[0]; check('Enter that only ends a word of an input method does not save, "Done" does', a and not b, f'{a} {b}')
    # with little room, for example above the keyboard, nothing opens or gets the focus behind the buttons at the top
    pg.touchscreen.tap(200, 340); W(pg, 500); pg.evaluate("h=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>innerHeight-h});visualViewport.dispatchEvent(new Event('resize'))}", 480); W(pg, 100)
    low = lambda sel: round(pg.evaluate("s=>document.querySelector(s).getBoundingClientRect().top-document.querySelector('.bk-top').getBoundingClientRect().bottom", sel))
    pg.evaluate("document.querySelector('.bsw.more').click()"); W(pg, 900); a = [low('.bsw.more'), low('#moreColors')]; b = []
    for sel in ('#bDone', '#moreColors .bsw', '#bEnd'): pg.evaluate("s=>{document.getElementById('sheet').scrollTop=9999;document.querySelector(s).focus()}", sel); W(pg, 500); b.append(low(sel))
    check('opened colors and focused fields are not behind the top of the sheet', min(a + b) >= 0, f'{a} {b}'); pg.screenshot(path=str(OUT / 'block-low.png')); esc(pg)
    # another finger or the palm on the timeline while a button is being pressed
    pg.evaluate("document.getElementById('dvNext').addEventListener('pointerdown',()=>document.getElementById('tl').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:77,pointerType:'touch',isPrimary:false})),{once:true})"); tap(pg, '#dvNext'); W(pg, 300)
    check('a second finger on the timeline does not swallow a button', pg.locator('#dvDate').inner_text().startswith('22'), pg.locator('#dvDate').inner_text()); check('no page errors', not pg.errs, str(pg.errs or '')); pg.context.close()

    # the board has the same taps: a group label opens a sheet, a day opens the day view, both right under the finger
    pg = page(open_day=False); x, y = pg.evaluate("(()=>{const r=[...document.querySelectorAll('.chip')].map(c=>c.getBoundingClientRect()).find(r=>r.width>10);return [r.left+r.width/2,r.top+r.height/2]})()"); bad = []; cy = y
    for want in range(300, 800, 38):   # move the board so that the label is at different heights, over every part of the sheet to come
        pg.evaluate("dy=>document.getElementById('vp').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaX:0,deltaY:dy,shiftKey:true}))", cy - want); cy = want; W(pg, 170); pg.touchscreen.tap(x, cy); W(pg, 260)
        if not pg.locator('#gName').count(): bad.append((want, 'no sheet')); continue
        s = pg.evaluate("[document.getElementById('sheet').contains(document.activeElement)?document.activeElement.tagName:'',document.querySelector('.sw.on').dataset.c,document.querySelectorAll('.armed').length]")
        if s != ['', 'blue', 0]: bad.append((want, s))
        esc(pg); W(pg, 60)
    check('a tap on a group label presses nothing in the group sheet', not bad and saved(pg)['groups']['g1']['color'] == 'blue', str(bad))
    bad = []
    for want in range(20, 130, 14):   # over the buttons and the note of the day view
        b = box(pg, f".day[data-k='{DAY}']"); pg.evaluate("dy=>document.getElementById('vp').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaX:0,deltaY:dy,shiftKey:true}))", (b[1] + b[3]) / 2 - want); W(pg, 170); cx, cy = spot(pg, f".day[data-k='{DAY}']")
        if not pg.evaluate("([x,y])=>document.getElementById('vp').contains(document.elementFromPoint(x,y))", [cx, cy]): continue   # a button of the board is there
        pg.touchscreen.tap(cx, cy); W(pg, 600); s = pg.evaluate("[document.getElementById('dayView').hidden,document.getElementById('dnote').classList.contains('open'),document.getElementById('dvDate').textContent.slice(0,2),!document.getElementById('sheetWrap').hidden]")
        if s != [False, False, '21', False]: bad.append((want, s))
        if s[1]: tap(pg, '#dnToggle')
        pg.evaluate("document.getElementById('dvBack').click()"); W(pg, 550)
    check('a tap on a day presses nothing in the day view', not bad, str(bad))
    pg.touchscreen.tap(*spot(pg, f".day[data-k='{DAY}']")); W(pg, 500); pg.locator('#dvMore').focus(); pg.keyboard.press('Enter'); W(pg, 100)
    check('buttons still answer to the keyboard right after a tap', pg.locator('[data-a=clearDay]').count() == 1 and not pg.errs, str(pg.errs or '')); pg.context.close()

    pg = page('classic', 'en', 320, 640); pg.touchscreen.tap(200, 340); W(pg, 500); main = pg.evaluate("[...document.querySelectorAll('.swatches.main [data-bc]')].map(b=>b.dataset.bc)")
    wide = pg.evaluate("(()=>{const s=document.getElementById('sheet');return [s.scrollWidth-s.clientWidth,...[...s.querySelectorAll('.swatches.main .bsw')].map(b=>b.getBoundingClientRect().right<=s.clientWidth-15)]})()"); tap(pg, '.bsw.more'); pg.screenshot(path=str(OUT / 'block-classic.png'))
    check('classic theme shows its own colors, and a narrow phone fits them in one row', main[0] == '#FF5C5C' and len(main) == 7 and wide[0] == 0 and all(wide[1:]), str(wide)); check('no missing translations, no page errors', pg.evaluate('window.__i18nMiss.size') == 0 and not pg.errs, str(pg.errs or ''))
    br.close()
srv.shutdown()
print('FAILED: ' + ', '.join(fails) if fails else 'all ok'); sys.exit(1 if fails else 0)
