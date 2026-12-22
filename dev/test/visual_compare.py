"""Compare two builds of Doska screen by screen.

Usage: python3 dev/test/visual_compare.py <old_dir> <new_dir>
Each dir is a folder with index.html, sw.js, fonts/, icons/ (e.g. a checkout of an older commit).
Opens the same scenarios in both, with the same seeded data and a fixed date,
and reports page errors and any screenshot that differs. Screenshots go to dev/test/out/.
"""
import sys, json, threading, functools, http.server, socketserver, pathlib
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
from PIL import Image, ImageChops

HERE = pathlib.Path(__file__).parent
OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)
SAMPLE = json.loads((HERE / 'sample.json').read_text(encoding='utf-8'))
FIXED = '2026-12-21T10:00:00'
TODAY = '2026-12-21'

def serve(d):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=d)
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), h); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_address[1]}/'

def seed_script(lang=None, theme=None, cross=False):
    data = json.loads(json.dumps(SAMPLE))
    if cross: data['cfg']['pastStyle'] = 'cross'
    ls = {'yearboard-v1': json.dumps(data, ensure_ascii=False),
          'doska-tour-board': '1', 'doska-tour-day': '1', 'doska-inst-off': '1'}
    if lang: ls['doska-locale'] = json.dumps({'lang': lang, 'week': 'mon', 'time': '24'})
    if theme: ls['doska-theme'] = theme
    return 'if(!sessionStorage.getItem("seeded")){sessionStorage.setItem("seeded","1");' + \
        ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v, ensure_ascii=False)});' for k, v in ls.items()) + '}'

PHONE = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
DESKTOP = dict(viewport={'width': 1280, 'height': 800})

def tap(page, sel):
    b = page.locator(sel).first.bounding_box()
    page.touchscreen.tap(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2)

def run(browser, url, name, ctx_opts, lang=None, theme=None, cross=False):
    ctx = browser.new_context(**ctx_opts, service_workers='block')
    page = ctx.new_page()
    page.clock.set_fixed_time(FIXED)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script(seed_script(lang, theme, cross))
    page.goto(url); page.wait_for_timeout(1500)
    shots = {}
    def shot(tag):
        p = OUT / f'{name}-{tag}.png'; page.screenshot(path=str(p), animations='disabled'); shots[tag] = p
    shot('board')
    if ctx_opts.get('has_touch'):
        tap(page, '#todayBtn'); page.wait_for_timeout(1200); shot('today')
        tap(page, f'.day[data-k="{TODAY}"]'); page.wait_for_timeout(900); shot('day')
        tap(page, '#dvBack'); page.wait_for_timeout(700)
        tap(page, '#settingsBtn'); page.wait_for_timeout(700); shot('settings')
    else:
        page.click('#settingsBtn'); page.wait_for_timeout(700); shot('settings')
    miss = page.evaluate('window.__i18nMiss?[...window.__i18nMiss]:[]')
    ctx.close()
    return shots, errs, miss

SCENARIOS = [
    ('ru-chalk-phone', PHONE, None, None),
    ('en-chalk-phone', PHONE, 'en', None),
    ('ru-classic-phone', PHONE, None, 'classic'),
    ('ru-chalk-desktop', DESKTOP, None, None),
    ('ru-cross-phone', PHONE, None, None, True),
]

def main(old_dir, new_dir):
    s1, u1 = serve(old_dir); s2, u2 = serve(new_dir)
    problems = 0
    with sync_playwright() as p:
        br = p.chromium.launch()
        for name, opts, lang, theme, *rest in SCENARIOS:
            cross = bool(rest and rest[0])
            a, ea, ma = run(br, u1, 'old-' + name, opts, lang, theme, cross)
            b, eb, mb = run(br, u2, 'new-' + name, opts, lang, theme, cross)
            for e in eb: print(f'[{name}] page error in new build: {e}'); problems += 1
            if lang == 'en' and mb: print(f'[{name}] untranslated strings: {mb[:5]}'); problems += 1
            for tag in a:
                d = ImageChops.difference(Image.open(a[tag]).convert('RGB'), Image.open(b[tag]).convert('RGB')).getbbox()
                status = 'same' if d is None else f'DIFFERENT in area {d}'
                if d: problems += 1
                print(f'[{name}] {tag}: {status}')
        br.close()
    s1.shutdown(); s2.shutdown()
    print('OK: no differences' if problems == 0 else f'{problems} problem(s)')
    sys.exit(1 if problems else 0)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
