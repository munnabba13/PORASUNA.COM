// PORASUNA Progressive Web App Service Worker (v3)
// Security-hardened: strict public static allowlist, zero caching of API,
// authenticated pages, payment routes, media, reader streams, or APK files.
// Exception: the stateless /reader/<id> HTML app shell (verified zero SSR user data)
// is cached network-first in READER_SHELL_CACHE so encrypted IndexedDB books can
// open offline in mobile & desktop browsers. Cleared automatically on logout.

const SHELL_CACHE = 'porasuna-shell-v3';
const STATIC_CACHE = 'porasuna-static-v3';
const READER_SHELL_CACHE = 'porasuna-reader-shell-v3';
const CURRENT_CACHES = [SHELL_CACHE, STATIC_CACHE, READER_SHELL_CACHE];

const SHELL_ASSETS = [
  '/manifest.webmanifest',
  '/offline.html',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
];

const OPTIONAL_READER_ASSETS = [
  '/vendor/paged.polyfill.min.js',
  '/vendor/tex-svg.js',
  '/fonts/hind-siliguri.css',
  '/fonts/hind-siliguri-400-bn.woff2',
  '/fonts/hind-siliguri-400-lat.woff2',
  '/fonts/hind-siliguri-500-bn.woff2',
  '/fonts/hind-siliguri-500-lat.woff2',
  '/fonts/hind-siliguri-600-bn.woff2',
  '/fonts/hind-siliguri-600-lat.woff2',
  '/fonts/hind-siliguri-700-bn.woff2',
  '/fonts/hind-siliguri-700-lat.woff2',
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
  '/devices',
  '/partner',
  '/verify/',
];

const IMMUTABLE_STATIC_PREFIXES = [
  '/_next/static/',
  '/icons/',
  '/fonts/',
  '/pdfjs/',
  '/vendor/',
];

const READER_ROUTE_RE = /^\/reader\/[^/]+\/?$/;

function isSensitivePath(pathname) {
  return PRIVATE_OR_SENSITIVE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isImmutableStaticPath(pathname) {
  return IMMUTABLE_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isReaderShellNavigation(request, url) {
  if (request.mode !== 'navigate') return false;
  if (request.headers.get('RSC')) return false;
  if (url.searchParams.has('_rsc')) return false;
  return READER_ROUTE_RE.test(url.pathname);
}

function normalizeReaderShellKey(url) {
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)),
      caches.open(STATIC_CACHE).then((cache) =>
        Promise.allSettled(
          OPTIONAL_READER_ASSETS.map((assetUrl) =>
            cache.match(assetUrl).then((existing) => {
              if (existing) return existing;
              return fetch(assetUrl).then((res) => {
                if (res && res.ok && res.type === 'basic') {
                  return cache.put(assetUrl, res);
                }
                return null;
              });
            })
          )
        )
      ),
    ])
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
    // Deletes READER_SHELL_CACHE and any unexpected caches while keeping public shell & static assets.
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

  // Cache-first strictly for immutable same-origin public static assets (including /vendor/ & /fonts/).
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

  // Stateless /reader/<id> HTML shell: Network-First, caching ONLY clean HTML without Set-Cookie
  // under a query-stripped key so offline saved books open directly even with no internet.
  if (isReaderShellNavigation(request, url)) {
    const shellKey = normalizeReaderShellKey(url);
    event.respondWith(
      fetch(request)
        .then((response) => {
          const contentType = response.headers.get('Content-Type') || '';
          const hasSetCookie = response.headers.has('Set-Cookie');
          if (
            response &&
            response.status === 200 &&
            response.type === 'basic' &&
            contentType.includes('text/html') &&
            !hasSetCookie
          ) {
            const copy = response.clone();
            caches.open(READER_SHELL_CACHE).then((cache) => cache.put(shellKey, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(READER_SHELL_CACHE);
          const cachedShell = await cache.match(shellKey);
          if (cachedShell) return cachedShell;
          const offlinePage = await caches.match('/offline.html');
          if (offlinePage) return offlinePage;
          return new Response('Offline — please reconnect and try again.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Other /read/ or /reader/ sub-requests (e.g., RSC fetches) go straight to network.
  if (url.pathname.startsWith('/read/') || url.pathname.startsWith('/reader')) {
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
