/* مدرسه شهدای ادب — service worker (فقط اعلان‌ها؛ بدون کش صفحه‌ها) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function targetUrl(data) {
  try {
    const url = new URL(data && data.url ? data.url : '/', self.location.origin);
    return url.origin === self.location.origin ? url.href : self.location.origin + '/';
  } catch (e) {
    return self.location.origin + '/';
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = targetUrl(event.notification.data);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

/* اگر روزی Web Push واقعی فعال شد، همین‌جا نمایش داده می‌شود. */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = {};
  }
  const title = payload.title || 'مدرسه شهدای ادب';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || 'خبر یا اطلاعیهٔ تازه‌ای در سایت منتشر شد.',
      icon: '/static/icons/icon.svg',
      badge: '/static/icons/icon.svg',
      data: { url: payload.url || '/' },
      tag: payload.tag || 'adab-update',
    }),
  );
});
