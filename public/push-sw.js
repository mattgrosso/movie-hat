/* eslint-disable no-undef */
// Push handlers, pulled into the generated Workbox service worker via
// workboxOptions.importScripts (vue.config.js). Kept in public/ so the file
// ships verbatim next to service-worker.js.
//
// The server sends DECLARATIVE web push payloads (the `web_push: 8030`
// envelope) — on iOS Safari 18.4+ the system renders those without waking
// this code at all, which is the reliable path on the platform this app
// actually gets installed on. These handlers are the fallback for Chrome/
// Android and older Safari: same JSON, rendered by hand.

self.addEventListener('push', (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch (e) {
    data = { notification: { title: 'Movie Hat', body: event.data ? event.data.text() : '' } };
  }
  const notification = data && data.notification;
  if (!notification || !notification.title) return;

  const options = {
    body: notification.body || '',
    icon: '/img/icons/android-chrome-192x192.png',
    badge: '/img/icons/android-chrome-192x192.png',
    data: { navigate: notification.navigate || '/' },
    tag: notification.tag || undefined
  };

  const work = [self.registration.showNotification(notification.title, options)];
  if (typeof notification.app_badge === 'number' && navigator.setAppBadge) {
    work.push(navigator.setAppBadge(notification.app_badge).catch(() => {}));
  }
  event.waitUntil(Promise.all(work));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const navigate = (event.notification.data && event.notification.data.navigate) || '/';
  event.waitUntil((async () => {
    const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // An already-open app wins — focus it and steer it, rather than opening
    // a second copy of a standalone PWA.
    for (const client of clientList) {
      if ('focus' in client) {
        await client.focus();
        // Tell the app itself too. iOS can leave an installed app on the
        // screen it was left on and ignore navigate() below (report of
        // 2026-12-03: the "ready" notification opened the home screen), so
        // App.vue steers its own router on this message. The string is
        // PUSH_NAVIGATE_MESSAGE in src/utils/requestMovie.js.
        if (navigate !== '/') {
          try { client.postMessage({ type: 'movie-hat:navigate', url: navigate }); } catch (e) { /* gone */ }
        }
        if ('navigate' in client && navigate !== '/') {
          try { await client.navigate(navigate); } catch (e) { /* cross-origin or detached */ }
        }
        return;
      }
    }
    await self.clients.openWindow(navigate);
  })());
});
