// Uygulama dosyalarını telefonda tutar. Dosyalar değişince SURUM sayısını artır.
const SURUM = 'spor-defteri-1';
const DOSYALAR = ["./", "./index.html", "./manifest.webmanifest", "./css/stil.css", "./js/app.js", "./js/depo.js", "./js/esitle.js", "./js/github.js", "./js/mantik.js", "./ikon/180.png", "./ikon/192.png", "./ikon/512.png"];

self.addEventListener('install', e => e.waitUntil(
  caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: 'reload' })))),
));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const ad of await caches.keys()) if (ad.startsWith('spor-defteri-') && ad !== SURUM) await caches.delete(ad);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // GitHub istekleri önbelleğe girmez
  e.respondWith((async () => {
    const c = await caches.open(SURUM);
    const v = await c.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true });
    return v ?? fetch(e.request);
  })());
});
