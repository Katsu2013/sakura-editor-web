// サクラエディタ Web Service Worker (オフライン動作 & キャッシュ対応)
const CACHE_NAME = 'sakura-editor-web-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // GET リクエストのみキャッシュ対象とする
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Chrome拡張機能や同一オリジン外のリクエストは除外
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // ネットワーク優先またはキャッシュフォールバック
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // オフライン時はキャッシュから返却
          if (cachedResponse) {
            return cachedResponse;
          }
          // ナビゲーションリクエストの場合はルート index.html を返却
          if (event.request.mode === 'navigate') {
            return caches.match('./') || caches.match('/index.html');
          }
        });
    })
  );
});
