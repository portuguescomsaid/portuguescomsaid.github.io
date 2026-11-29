/* عامل خدمة كنوز: الصفحة من الشبكة أولًا (لتصل التحديثات)، والصوت والأيقونات من الذاكرة أولًا (للعمل دون إنترنت).
   بيانات الأطفال لا تمر من هنا أبدًا؛ التقدّم الكامل في localStorage وIndexedDB، وملخّصه فقط يُرسل لـ Firestore (cloud.js). غيّر VERSION عند كل نشر. */
const VERSION = 'konoz-v0.5.0';
const SFX = ['open','tap','select','correct','wrong','points','star','win','badge','chest','lesson','levelup','match','gamewin','daily','achieve'].map((n) => 'audio/sfx/' + n + '.mp3');
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'audio/narration/manifest.json', 'audio/quran/manifest.json'].concat(SFX);
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.indexOf('konoz-') === 0 && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  if (u.pathname.endsWith('admin.html')) return; // لوحة الإدارة دائمًا من الشبكة
  const isPage = r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html');
  if (isPage) {
    e.respondWith(fetch(r, { cache: 'no-cache' }).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put('index.html', cp)); } return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (u.pathname.endsWith('manifest.json')) {
    e.respondWith(fetch(r, { cache: 'no-cache' }).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((hit) => hit || new Response('{}', { headers: { 'Content-Type': 'application/json' } }))));
    return;
  }
  if (/\/audio\/samples\//.test(u.pathname)) { e.respondWith(fetch(r).catch(() => caches.match(r))); return; } // العينات تتغير: من الشبكة أولًا
  // الملفات الصوتية (الراوي والتلاوة) في ذاكرة منفصلة لا تُمسح عند تحديث التطبيق
  const bucket = /\/audio\/(narration|quran|samples)\//.test(u.pathname) ? 'kaudio-v1' : VERSION;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then((hit) => hit || fetch(r).then((res) => {
    if (res.ok && res.status === 200) { const cp = res.clone(); caches.open(bucket).then((c) => c.put(r, cp)); }
    return res;
  })));
});
