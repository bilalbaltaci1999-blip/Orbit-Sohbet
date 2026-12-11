import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app, resolvedFirebaseMessagingSenderId } from './firebase';
import { resolveOrbitApiUrl } from './orbitApi';

export type BrowserPushPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface PushServerConfig {
  messagingSenderId: string;
  vapidPublicKey: string;
  vapidKeyConfigured: boolean;
  serviceWorkerPath: string;
}

export interface SyncFcmResult {
  ok: boolean;
  status: 'synced' | 'unsupported' | 'permission_denied' | 'permission_default' | 'vapid_missing' | 'sw_failed' | 'token_error';
  token?: string;
  message: string;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getBrowserNotificationPermission(): BrowserPushPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function detectPushPlatform(): 'android_web' | 'desktop_web' | 'web' {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android_web';
  if (/windows|macintosh|linux/i.test(ua) && !/mobile/i.test(ua)) return 'desktop_web';
  return 'web';
}

export async function registerOrbitServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;
    return registration;
  } catch (err) {
    console.warn('Orbit Service Worker registration failed:', err);
    return null;
  }
}

export async function fetchPushServerConfig(): Promise<PushServerConfig | null> {
  try {
    const res = await fetch(resolveOrbitApiUrl('/api/push/config'), { method: 'GET' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<PushServerConfig> & { ok?: boolean };
    if (!data.ok) return null;
    return {
      messagingSenderId: data.messagingSenderId || resolvedFirebaseMessagingSenderId || '',
      vapidPublicKey: data.vapidPublicKey || '',
      vapidKeyConfigured: Boolean(data.vapidKeyConfigured),
      serviceWorkerPath: data.serviceWorkerPath || '/firebase-messaging-sw.js',
    };
  } catch {
    return null;
  }
}

export async function resolveVapidPublicKey(): Promise<string> {
  const clientEnv =
    ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_FIREBASE_VAPID_KEY || '').trim();
  if (clientEnv) return clientEnv;
  const serverCfg = await fetchPushServerConfig();
  return (serverCfg?.vapidPublicKey || '').trim();
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPushPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function obtainFcmDeviceToken(): Promise<SyncFcmResult> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'Bu tarayıcı veya cihaz Web Push servisini desteklemiyor.',
    };
  }

  const permission = getBrowserNotificationPermission();
  if (permission === 'denied') {
    return {
      ok: false,
      status: 'permission_denied',
      message: 'Tarayıcı bildirim izni reddedildi. Tarayıcı site ayarlarından izin verin.',
    };
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      status: 'permission_default',
      message: 'Bildirim gönderebilmek için tarayıcı izni gerekiyor.',
    };
  }

  const registration = await registerOrbitServiceWorker();
  if (!registration) {
    return {
      ok: false,
      status: 'sw_failed',
      message: 'Service Worker kaydedilemedi.',
    };
  }

  const vapidKey = await resolveVapidPublicKey();
  if (!vapidKey) {
    return {
      ok: false,
      status: 'vapid_missing',
      message:
        'VITE_FIREBASE_VAPID_KEY tanımlı değil; kapalı sekme FCM push yerine tarayıcı/uygulama içi bildirimler aktif.',
    };
  }

  try {
    const supported = await isSupported();
    if (!supported) {
      return {
        ok: false,
        status: 'unsupported',
        message: 'Firebase Cloud Messaging bu tarayıcı bağlamında desteklenmiyor.',
      };
    }

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return {
        ok: false,
        status: 'token_error',
        message: 'Cihaz push tokenı alınamadı.',
      };
    }
    return {
      ok: true,
      status: 'synced',
      token,
      message: 'Web Push cihaz tokenı başarıyla senkronize edildi.',
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Token alınırken hata oluştu.';
    return {
      ok: false,
      status: 'token_error',
      message: detail,
    };
  }
}

export async function subscribeForegroundFcmMessages(
  onForegroundMessage: (payload: {
    title: string;
    body: string;
    data: Record<string, string>;
  }) => void
): Promise<() => void> {
  if (!isWebPushSupported()) return () => undefined;
  try {
    const supported = await isSupported();
    if (!supported) return () => undefined;
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const data = (payload.data || {}) as Record<string, string>;
      onForegroundMessage({
        title: payload.notification?.title || data.title || 'Orbit',
        body: payload.notification?.body || data.body || '',
        data,
      });
    });
  } catch {
    return () => undefined;
  }
}

export async function showOrbitSystemNotification(input: {
  title: string;
  body: string;
  tag: string;
  targetUrl: string;
  notificationId?: string;
  dmThreadId?: string;
  serverId?: string;
  channelId?: string;
  messageId?: string;
  type?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: input.body.slice(0, 240),
    icon: '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
    tag: input.tag,
    data: {
      targetUrl: input.targetUrl,
      notificationId: input.notificationId || '',
      dmThreadId: input.dmThreadId || '',
      serverId: input.serverId || '',
      channelId: input.channelId || '',
      messageId: input.messageId || '',
      type: input.type || '',
    },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await registerOrbitServiceWorker();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(input.title.slice(0, 120), options);
        return true;
      }
    }
  } catch {
    // Fallback to window Notification constructor below on desktop browsers
  }

  try {
    const n = new Notification(input.title.slice(0, 120), options);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      if (input.targetUrl && input.targetUrl !== '/') {
        window.dispatchEvent(
          new CustomEvent('orbit:navigate', {
            detail: options.data,
          })
        );
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
