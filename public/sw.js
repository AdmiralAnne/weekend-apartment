// Self-healing service worker for Tiny Apartments
// - Deletes older tiny-apartments-* caches on activate (tied to package.json version)
// - Cache-first for /sprites/**, /fonts/**, and hashed /assets/*.{js,mjs,css} bundles
// - Network-first with cache: 'no-store' for navigations, *.webmanifest, and /icons/*
// - Never precaches .webmanifest or /icons/* cache-first
// - Strictly NEVER intercepts Firebase / Firestore / Auth / Google APIs or /audio/ requests
const CACHE_NAME = 'tiny-apartments-v0.25.28';
const STATIC_ASSETS = ['/sprites/ui/loading_icon.png'];

const EXCLUDED_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebase.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'googleapis.com',
  'gstatic.com',
];

function shouldBypass(url, request) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never intercept Firebase / Firestore / Auth / external Google API calls
  const host = url.hostname.toLowerCase();
  if (EXCLUDED_HOSTS.some((h) => host === h || host.endsWith('.' + h))) {
    return true;
  }

  // Only handle same-origin app files
  if (url.origin !== self.location.origin) {
    return true;
  }

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('tiny-apartments-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypass(url, request)) {
    return;
  }

  // Never intercept or cache /audio/ so MP3 byte-range streaming works smoothly
  if (url.pathname.startsWith('/audio/')) {
    return;
  }

  // Cache-first for all sprites (/sprites/**) and static fonts (/fonts/**)
  const isStaticMedia =
    url.pathname.startsWith('/sprites/') || url.pathname.startsWith('/fonts/');

  if (isStaticMedia) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // Cache-first for Vite's content-hashed /assets/*.{js,mjs,css} bundles
  const isHashedAsset =
    url.pathname.startsWith('/assets/') &&
    (url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.mjs') ||
      url.pathname.endsWith('.css'));

  if (isHashedAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  const isNav = request.mode === 'navigate';
  const isManifest = url.pathname.endsWith('.webmanifest');
  const isIcon = url.pathname.startsWith('/icons/');
  const isBundle =
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.mjs') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.html');

  // Force fresh network fetch (no-store) for navigations, manifests, and icons
  if (isNav || isManifest || isIcon) {
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request, isIcon ? { ignoreSearch: true } : undefined)
            .then((cached) => cached || (isNav ? caches.match('/') : Response.error()))
        )
    );
    return;
  }

  if (isBundle) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(request).then((cached) => cached || Response.error()))
    );
  }
});
