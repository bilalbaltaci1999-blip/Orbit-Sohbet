/* Orbit Web Push & Background Notification Service Worker */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function parsePushPayload(event) {
  if (!event.data) {
    return {
      title: 'Orbit',
      body: 'Yeni bir bildirimin var.',
      data: { targetUrl: '/' },
    };
  }
  try {
    const raw = event.data.json();
    const notif = raw.notification || {};
    const data = raw.data || {};
    const title = notif.title || data.title || 'Orbit';
    const body = notif.body || data.body || 'Yeni bir etkinliğin var.';
    const targetUrl =
      data.targetUrl ||
      (raw.fcmOptions && raw.fcmOptions.link) ||
      '/';
    return {
      title,
      body,
      icon: notif.icon || '/pwa-192x192.png',
      badge: notif.badge || '/favicon-32x32.png',
      tag: notif.tag || data.dedupeKey || `orbit-${Date.now()}`,
      data: {
        ...data,
        targetUrl,
      },
    };
  } catch {
    const text = event.data.text ? event.data.text() : 'Yeni bir bildirimin var.';
    return {
      title: 'Orbit',
      body: text,
      icon: '/pwa-192x192.png',
      badge: '/favicon-32x32.png',
      tag: `orbit-${Date.now()}`,
      data: { targetUrl: '/' },
    };
  }
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/pwa-192x192.png',
      badge: payload.badge || '/favicon-32x32.png',
      tag: payload.tag,
      renotify: payload.data && payload.data.type === 'voice_call',
      requireInteraction: payload.data && payload.data.type === 'voice_call',
      data: payload.data || { targetUrl: '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = typeof data.targetUrl === 'string' && data.targetUrl ? data.targetUrl : '/';
  const resolvedUrl = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.postMessage({
              type: 'ORBIT_NAVIGATE',
              payload: {
                targetUrl,
                notificationId: data.notificationId || '',
                dmThreadId: data.dmThreadId || '',
                serverId: data.serverId || '',
                channelId: data.channelId || '',
                messageId: data.messageId || '',
                notifType: data.type || '',
              },
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(resolvedUrl);
        }
        return undefined;
      })
  );
});
