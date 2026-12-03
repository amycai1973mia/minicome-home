/* 秘书小助手 离线缓存：只缓存本站自己的文件，不联网上传任何东西 */
const VER = 'ms-v0.1.0';
const CORE = ['./', 'index.html', 'photo.html', 'form.html', 'scan.html', 'pdf.html', 'css/app.css', 'js/common.js', 'js/sigpad.js', 'js/quadedit.js', 'js/cv.js', 'js/photo.js', 'js/form.js', 'js/scan.js', 'js/pdf.js', 'vendor/pdf-lib.min.js', 'vendor/jszip.min.js', 'vendor/exifr-lite.umd.js', 'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 页面和脚本：先网络后缓存（更新及时）；大库（opencv、字体等）：先缓存
  const big = /vendor\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(VER);
    if (big) { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (err) { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
