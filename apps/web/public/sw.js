// PORASUNA Progressive Web App Service Worker (v2)
// Security-hardened: strict public static allowlist, zero caching of API,
// authenticated pages, payment routes, media, reader streams, or APK files.

const SHELL_CACHE = 'porasuna-shell-v2';
const STATIC_CACHE = 'porasuna-static-v2';
const CURRENT_CACHES = [SHELL_CACHE, STATIC_CACHE];

const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/offline.html',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
];

const PRIVATE_OR_SENSITIVE_PREFIXES = [
  '/api/',
  '/media/',
  '/admin',
  '/dashboard',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-reset-otp',
  '/cart',
  '/checkout',
  '/orders',
  '/pay/',
  '/library',
  '/read/',
  '/reader',
  '/devices',
  '/partner',
  '/verify/',
];

const IMMUTABLE_STATIC_PREFIXES = [
  '/_next/static/',
  '/icons/',
  '/fonts/',
  '/pdfjs/',
];

function isSensitivePath(pathname) {
  return PRIVATE_OR_SENSITIVE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isImmutableStaticPath(pathname) {
  return IMMUTABLE_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !CURRENT_CACHES.includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CLEAR_USER_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      ).then(() => caches.open(SHELL_CACHE).then(async (cache) => {
        const reqs = await cache.keys();
        await Promise.all(
          reqs
            .filter((req) => {
              try {
                const p = new URL(req.url).pathname;
                return !SHELL_ASSETS.includes(p);
              } catch {
                return true;
              }
            })
            .map((req) => cache.delete(req))
        );
      }))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  // Never intercept authenticated requests carrying Authorization header.
  if (request.headers.get('Authorization')) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin requests; never cache cross-origin/third-party tokens or APIs.
  if (url.origin !== self.location.origin) return;

  // Always let APK downloads and sensitive/authenticated/payment paths go straight to network.
  if (url.pathname.toLowerCase().endsWith('.apk') || isSensitivePath(url.pathname)) {
    return;
  }

  // Cache-first strictly for immutable same-origin public static assets.
  if (isImmutableStaticPath(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const cacheControl = response.headers.get('Cache-Control') || '';
            if (!cacheControl.includes('no-store') && !cacheControl.includes('private')) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
          }
          return response;
        });
      })
    );
    return;
  }

  // Public HTML navigations: Network-First, never storing personalized HTML;
  // fall back to static bilingual /offline.html when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const offlinePage = await caches.match('/offline.html');
        if (offlinePage) return offlinePage;
        return new Response('Offline — please reconnect and try again.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
  }
});
