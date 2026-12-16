// Sakura Editor Web Service Worker (サブディレクトリ配備対応 & ネットワーク優先キャッシュ)
const CACHE_NAME = 'sakura-editor-web-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // GET リクエストのみキャッシュ対象とする
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // 同一オリジン外・HTTP(S) 以外のリクエストは除外
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }
        // ナビゲーションリクエストの場合は配備スコープ基準で index.html へフォールバック
        if (event.request.mode === 'navigate') {
          const scopeUrl = self.registration ? self.registration.scope : self.location.href;
          const scopeMatch = await caches.match(scopeUrl);
          if (scopeMatch) return scopeMatch;
          const indexMatch = await caches.match(new URL('index.html', scopeUrl).href);
          if (indexMatch) return indexMatch;
        }
        return Response.error();
      })
  );
});
