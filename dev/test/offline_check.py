"""Check that the app installs its service worker and opens with no network, also after another page was opened
under the same address (up to v15 that page replaced the offline copy of the app).
Usage: python3 dev/test/offline_check.py [dir]   (default: repo root)"""
import sys, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
socketserver.ThreadingTCPServer.request_queue_size = 128   # with the usual 5 a busy computer refuses some files, fonts for example
d = sys.argv[1] if len(sys.argv) > 1 else str(pathlib.Path(__file__).parents[2])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()   # or the browser's own cache hides mistakes
fails = 0
with sync_playwright() as p:
    br = p.chromium.launch()
    for name, visit in (('after a normal visit', None), ('after opening another page', 'dev/README.md'), ('after a missing page', 'no-such-page')):
        s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); s.daemon_threads = True
        threading.Thread(target=s.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{s.server_address[1]}/'
        ctx = br.new_context(); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_function('navigator.serviceWorker.controller!==null||(location.reload(),false)', timeout=15000); pg.wait_for_timeout(1000)
        if visit:
            pg.evaluate("u=>new Promise(r=>{const f=document.createElement('iframe');f.onload=r;f.src=u;document.body.appendChild(f)})", visit); pg.wait_for_timeout(500)
        caches = pg.evaluate('caches.keys()'); s.shutdown(); s.server_close()   # really no network
        pg.goto(url); pg.wait_for_timeout(1000); n = pg.locator('#board .day').count(); ok = n > 300 and not errs; fails += not ok
        print(('ok   ' if ok else 'FAIL ') + f'opens offline {name}  {caches}, {n} days, errors: {errs or "none"}'); ctx.close()
    br.close()
print('OK' if not fails else f'{fails} failed'); sys.exit(1 if fails else 0)
