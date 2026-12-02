/**
 * Service Worker — مدرسه شهدای ادب
 *
 * راهبردها:
 *  - پوستهٔ برنامه (CSS/JS/آیکون‌ها/صفحهٔ آفلاین): پیش‌کش + stale-while-revalidate
 *  - صفحات عمومی: network-first و در صورت قطع اتصال، آخرین نسخهٔ ذخیره‌شده
 *  - پنل‌ها، ورود، راه‌اندازی و API: هرگز ذخیره نمی‌شوند (دادهٔ شخصی و پویا)
 */
const VERSION = 'sa-v1';
const SHELL_CACHE = `${VERSION}-shell`;
const PAGES_CACHE = `${VERSION}-pages`;
const ASSETS_CACHE = `${VERSION}-assets`;
const OFFLINE_URL = '/offline/';

const PRECACHE = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/static/css/style.css',
  '/static/css/pages.css',
  '/static/css/about.css',
  '/static/css/schedule.css',
  '/static/career/career.css',
  '/static/js/main.js',
  '/static/career/career.js',
];

/** مسیرهایی که هرگز نباید در حافظهٔ دستگاه ذخیره شوند */
const NEVER_CACHE = [/^\/admin/, /^\/panel/, /^\/login/, /^\/logout/, /^\/setup/, /^\/api\//];

const ASSET_CACHE_LIMIT = 120;
const MEDIA_CACHE_LIMIT = 60;
const PAGE_CACHE_LIMIT = 40;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response && response.ok) await cache.put(url, response.clone());
          } catch {
            /* اگر یک فایل در دسترس نبود، نصب کامل متوقف نشود */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.some((pattern) => pattern.test(url.pathname))) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (
    url.pathname.startsWith('/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(staleWhileRevalidate(event, request, ASSETS_CACHE, ASSET_CACHE_LIMIT));
    return;
  }

  if (url.pathname.startsWith('/media/')) {
    event.respondWith(staleWhileRevalidate(event, request, ASSETS_CACHE, MEDIA_CACHE_LIMIT));
  }
});

/** صفحه‌ها: ابتدا شبکه، بعد کش، در نهایت صفحهٔ آفلاین */
async function networkFirstPage(request) {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) await putWithLimit(cache, request, fresh.clone(), PAGE_CACHE_LIMIT);
    return fresh;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const offline = await caches.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response(
      '<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>آفلاین</title>' +
        '<p style="font-family:Tahoma;padding:2rem;text-align:center;line-height:2">' +
        'اتصال اینترنت برقرار نیست. لطفاً اتصال خود را بررسی کنید.</p></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

/** فایل‌ها: پاسخ کش‌شده فوراً و به‌روزرسانی در پس‌زمینه */
async function staleWhileRevalidate(event, request, cacheName, limit) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const update = fetch(request)
    .then(async (response) => {
      if (response && response.ok) await putWithLimit(cache, request, response.clone(), limit);
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(update);
    return cached;
  }

  const fresh = await update;
  return fresh || Response.error();
}

/** ذخیرهٔ پاسخ و نگه‌داشتن حداکثر `limit` مورد در کش */
async function putWithLimit(cache, request, response, limit) {
  try {
    await cache.put(request, response);
    const keys = await cache.keys();
    if (keys.length > limit) {
      await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
    }
  } catch {
    /* حافظهٔ کش پر است یا پاسخ قابل ذخیره نیست */
  }
}
