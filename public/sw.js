// 폰 알림만 받는다. 화면 파일은 저장하지 않는다(배포 뒤 옛 화면이 남지 않게).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const at = (path) => self.registration.scope.replace(/\/$/, '') + (typeof path === 'string' && path.startsWith('/') ? path : '/');
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* 글 없이 온 푸시 */ }
  e.waitUntil(self.registration.showNotification(d.title || '새 알림이 있습니다', { tag: d.tag, icon: at('/icon-192.png'), data: { url: at(d.url) } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data.url;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (w) => {
    const c = w.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { try { await c.focus(); if (await c.navigate(url)) return; } catch { /* 새 창으로 연다 */ } }
    await self.clients.openWindow(url);
  }));
});
