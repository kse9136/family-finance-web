/* v26: app-shell cache only. Never cache private seeds, uploaded files or API requests. */
const CACHE='family-ledger-shell-v1-public-1';
const APP_SHELL=['./','./index.html','./styles/app.css','./src/core.js','./src/extensions.js','./src/v25.js','./src/card-planner-v30.js','./src/cloud-ledger-v30.js','./src/cloud-bridge-v30.js','./src/cloud-card-v31.js','./src/offline-review-v312.js','./src/approval-import-v313.js','./src/fixed-core-v33.js','./src/cloud-fixed-v33.js','./src/family-v37-core.js','./src/v37-migration.js','./src/family-v38-backup.js','./src/family-v37-ui.js','./src/v39-ui.js','./src/v391-review-core.js','./src/v391-review-ui.js','./src/v399-report-core.js','./src/v41-audit-core.js','./src/v41-audit-ui.js','./src/v392-import-core.js','./src/v392-import-ui.js','./src/pwa.js','./manifest.webmanifest','./assets/icon.svg','./assets/icon-192.png','./assets/icon-512.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(APP_SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('family-ledger-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{const req=event.request;const url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
if(url.pathname.includes('/private/')||url.pathname.includes('/api/')||!APP_SHELL.some(p=>new URL(p,self.registration.scope).pathname===url.pathname))return;
event.respondWith(fetch(req).then(res=>{if(res.ok){const clone=res.clone();caches.open(CACHE).then(cache=>cache.put(req,clone));}return res;}).catch(()=>caches.match(req)));
});
