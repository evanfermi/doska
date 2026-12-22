/* Service worker: keeps the app working offline. Bump VERSION on every release. */
const VERSION='doska-v16';
const ASSETS=[
  './','./index.html','./manifest.webmanifest','./manifest.en.webmanifest',
  './icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png',
  "./fonts/neucha-cyrillic-400-normal.woff2",  "./fonts/neucha-latin-400-normal.woff2",  "./fonts/onest-cyrillic-400-normal.woff2",  "./fonts/onest-cyrillic-500-normal.woff2",  "./fonts/onest-cyrillic-600-normal.woff2",  "./fonts/onest-cyrillic-700-normal.woff2",  "./fonts/onest-latin-400-normal.woff2",  "./fonts/onest-latin-500-normal.woff2",  "./fonts/onest-latin-600-normal.woff2",  "./fonts/onest-latin-700-normal.woff2",  "./fonts/unbounded-cyrillic-500-normal.woff2",  "./fonts/unbounded-cyrillic-700-normal.woff2",  "./fonts/unbounded-latin-500-normal.woff2",  "./fonts/unbounded-latin-700-normal.woff2",
];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    // network first, so a new version arrives on the next start; cache when offline
    // only the app itself may replace the offline copy, not an error page or another page opened under this address
    const home=new URL('./',self.location).pathname,isApp=url.pathname===home||url.pathname===home+'index.html';
    e.respondWith(fetch(req).then(r=>{if(isApp&&r.ok){const cp=r.clone();caches.open(VERSION).then(c=>c.put('./index.html',cp));}return r;})
      .catch(()=>caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{
    if(r.ok){const cp=r.clone();caches.open(VERSION).then(c=>c.put(req,cp));}return r;})));
});
