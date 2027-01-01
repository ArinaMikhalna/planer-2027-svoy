/* The builder replaces this exact list and revision with this package's assets. */
const FILES = ["kod/css/base.css", "kod/css/custom.css", "kod/css/event-editor.css", "kod/css/fonts.css", "kod/css/me.css", "kod/css/notes.css", "kod/css/safety.css", "kod/css/skin.css", "kod/css/start.css", "kod/css/today.css", "kod/css/week.css", "kod/css/year.css", "kod/fonts/Doto-latin.woff2", "kod/fonts/JetBrainsMono-cyrillic.woff2", "kod/fonts/JetBrainsMono-latin.woff2", "kod/fonts/Onest-cyrillic.woff2", "kod/fonts/Onest-latin.woff2", "kod/fonts/SofiaSansExtraCondensed-cyrillic.woff2", "kod/fonts/SofiaSansExtraCondensed-latin.woff2", "kod/img/art/art-book.webp", "kod/img/art/art-box.webp", "kod/img/art/art-chat.webp", "kod/img/art/art-coins.webp", "kod/img/art/art-cup.webp", "kod/img/art/art-drop.webp", "kod/img/art/art-dumbbell.webp", "kod/img/art/art-eye.webp", "kod/img/art/art-heart.webp", "kod/img/art/art-king.webp", "kod/img/art/art-medal.webp", "kod/img/art/art-mic.webp", "kod/img/art/art-moon.webp", "kod/img/art/art-news.webp", "kod/img/art/art-robot.webp", "kod/img/art/art-rocket.webp", "kod/img/art/art-star.webp", "kod/img/art/art-target.webp", "kod/img/art/fire-1.webp", "kod/img/art/fire-2.webp", "kod/img/art/fire-3.webp", "kod/img/art/fire-4.webp", "kod/img/art/fire-5.webp", "kod/img/art/sneg-1.webp", "kod/img/art/sneg-2.webp", "kod/img/art/sneg-3.webp", "kod/img/vetka.webp", "kod/js/core.js", "kod/js/custom.js", "kod/js/decor.js", "kod/js/event-editor.js", "kod/js/god.js", "kod/js/me.js", "kod/js/nastroyki-proverka.js", "kod/js/notes.js", "kod/js/pusk.js", "kod/js/safety.js", "kod/js/skin.js", "kod/js/start-planera.js", "kod/js/start.js", "kod/js/strazh.js", "kod/js/today.js", "kod/js/view.js", "kod/js/week.js", "kod/js/year.js", "manifest.webmanifest", "nastroyki.js", "planer.html", "znachki/znachok-180.png", "znachki/znachok-192.png", "znachki/znachok-512.png"];
const REVISION = 'c1f12f9e057df908e048';
const PREFIX = 'planer-2027:' + encodeURIComponent(self.registration.scope) + ':';
const CACHE = PREFIX + REVISION;
const allowed = new Set(FILES.filter(f => f !== 'moy-god.js').map(f => new URL(f, self.registration.scope).href));
const PAGE = new URL('planer.html', self.registration.scope).href, SHORT = PAGE.slice(0, -5);
// Some hosts send planer.html to /planer. A page may not be opened with a redirected answer, so it is stored as a plain one.
const plain = async response => {
  if (!response.redirected) return response;
  const headers = new Headers(response.headers); headers.delete('content-encoding'); headers.delete('content-length');
  return new Response(await response.blob(), {status:response.status, statusText:response.statusText, headers});
};
const moved = (key, response) => response.redirected && !(key === PAGE && response.url.split(/[?#]/)[0] === SHORT);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const answers = await Promise.all([...allowed].map(async url => {
      const response = await fetch(new Request(url, {cache:'reload'}));
      if (!response.ok || moved(url, response)) throw new Error('Unavailable: ' + url);
      return [url, await plain(response)];
    }));
    for (const [url, response] of answers) await cache.put(url, response);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  url.search = ''; url.hash = '';
  const key = url.href === SHORT ? PAGE : url.href;
  if (!allowed.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE), controller = new AbortController();
    let timer;
    const network = fetch(request, {signal:controller.signal, cache:'no-store'}).then(response => {
      // The browser follows this one itself, to the short address handled above.
      if (response.type === 'opaqueredirect' && request.mode === 'navigate' && key === PAGE) return response;
      if (!response.ok || response.redirected || response.type === 'opaque') throw new Error('Unavailable');
      const save = cache.put(key, response.clone()).catch(() => {});
      event.waitUntil(save);
      return response;
    });
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error('Timeout')); }, 3000);
    });
    try { return await Promise.race([network, deadline]); }
    catch (_) { return await cache.match(key) || new Response('Нет сохранённой копии. Открой планер с интернетом', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}); }
    finally { clearTimeout(timer); }
  })());
});
