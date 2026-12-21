"""Check that the app installs its service worker and opens offline.
Usage: python3 dev/test/offline_check.py [dir]   (default: repo root)"""
import sys, pathlib, functools, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
d = sys.argv[1] if len(sys.argv) > 1 else str(pathlib.Path(__file__).parents[2])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=d)); s.daemon_threads = True
threading.Thread(target=s.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{s.server_address[1]}/'
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(); pg = ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_function('navigator.serviceWorker.controller!==null||(location.reload(),false)', timeout=15000)
    pg.wait_for_timeout(1500)
    caches = pg.evaluate('caches.keys()')
    ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(1500)
    ok = pg.locator('#board .day').count() > 300
    print('caches:', caches, '| offline board ok:', ok, '| errors:', errs or 'none')
    br.close()
s.shutdown()
sys.exit(0 if ok and not errs else 1)
