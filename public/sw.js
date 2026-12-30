// Sakura Editor Web Service Worker (サブディレクトリ配備対応・ネットワーク優先キャッシュ・COOP/COEP 付与)
const CACHE_NAME = 'sakura-editor-web-v8';

/**
 * 同一オリジン応答へ crossOriginIsolated 成立用ヘッダー（COOP/COEP/CORP）を付与する。
 * - opaque / opaqueredirect 応答（status 0）は書き換え不可のためそのまま返す。
 * - ナビゲーション応答には COOP: same-origin と COEP: require-corp を付与する。
 * - サブリソースにも念のため CORP: same-origin を付与する。
 */
function withCrossOriginIsolationHeaders(response, isNavigate) {
  if (!response || response.status === 0 || response.type === 'opaqueredirect') {
    return response;
  }
  const headers = new Headers(response.headers);
  if (isNavigate) {
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  }
  if (!headers.has('Cross-Origin-Resource-Policy')) {
    headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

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

  const isNavigate = event.request.mode === 'navigate';

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return withCrossOriginIsolationHeaders(networkResponse, isNavigate);
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request);
        if (cachedResponse) {
          return withCrossOriginIsolationHeaders(cachedResponse, isNavigate);
        }
        // ナビゲーションリクエストの場合は配備スコープ基準で index.html へフォールバック
        if (isNavigate) {
          const scopeUrl = self.registration ? self.registration.scope : self.location.href;
          const scopeMatch = await caches.match(scopeUrl);
          if (scopeMatch) return withCrossOriginIsolationHeaders(scopeMatch, true);
          const indexMatch = await caches.match(new URL('index.html', scopeUrl).href);
          if (indexMatch) return withCrossOriginIsolationHeaders(indexMatch, true);
        }
        return Response.error();
      })
  );
});
