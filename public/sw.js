const CACHE_NAME = 'personal-calendar-v5';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

/**
 * アプリ起動に最低限必要なファイルを事前キャッシュする。
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    // アプリ起動に最低限必要なファイルを先に保存し、初回後のオフライン閲覧を可能にする。
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

/**
 * 古いキャッシュを削除し、新しいService Workerをすぐ制御可能にする。
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    // CACHE_NAMEを変えたときに古いCSS/JSが残らないよう、旧キャッシュを破棄する。
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

/**
 * ページ側からの更新指示を受け取り、待機中のService Workerを有効化する。
 */
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/**
 * HTMLはネットワーク優先、静的ファイルはキャッシュ優先で返す。
 */
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const request = event.request;

  if (request.mode === 'navigate') {
    event.respondWith(
      // HTMLは更新を反映しやすくするためネットワーク優先。失敗時だけキャッシュに戻す。
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      // JS/CSSなどの静的ファイルは一度取得したら保存し、次回以降のオフライン表示に使う。
      return fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
