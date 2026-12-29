import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';

// Minimal typing for ServiceWorkerGlobalScope without conflicting with DOM lib
interface SWClient {
  url: string;
  focused: boolean;
  focus: () => Promise<SWClient>;
  navigate?: (url: string) => Promise<SWClient | null>;
}

interface SWPushEvent extends Event {
  data?: {
    json: () => unknown;
    text: () => string;
  } | null;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SWNotificationEvent extends Event {
  notification: Notification & {
    data?: { url?: string; kind?: string; eventId?: string };
    close: () => void;
  };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SWGlobal {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  skipWaiting: () => Promise<void>;
  clients: {
    claim: () => Promise<void>;
    matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SWClient[]>;
    openWindow: (url: string) => Promise<SWClient | null>;
  };
  registration: ServiceWorkerRegistration;
  location: Location;
  addEventListener: {
    (type: 'push', listener: (event: SWPushEvent) => void): void;
    (type: 'notificationclick', listener: (event: SWNotificationEvent) => void): void;
    (type: 'activate', listener: (event: Event & { waitUntil: (p: Promise<unknown>) => void }) => void): void;
    (type: string, listener: EventListener): void;
  };
}

declare global {
  interface Window {
    __WB_MANIFEST?: Array<{ url: string; revision: string | null }>;
  }
}

const sw = self as unknown as SWGlobal;

// Activate updated service worker quickly so push listeners are always current
sw.addEventListener('activate', (event) => {
  event.waitUntil(sw.clients.claim());
});
void sw.skipWaiting();

// Offline PWA precaching (replaced at build time by vite-plugin-pwa injectManifest)
precacheAndRoute(self.__WB_MANIFEST || []);
cleanupOutdatedCaches();

// SPA navigation fallback (skip /api/* routes)
try {
  const navHandler = createHandlerBoundToURL('/index.html');
  const navRoute = new NavigationRoute(navHandler, {
    denylist: [/^\/api\//],
  });
  registerRoute(navRoute);
} catch {
  // In dev mode, __WB_MANIFEST may be empty so fallback to network transparently
}

// Runtime caching rules (preserving previous offline behavior)
registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /\/api\/uploads\/.*/i,
  new CacheFirst({
    cacheName: 'scout-uploads-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// ========================
// REAL-TIME WEB PUSH EVENTS
// ========================
sw.addEventListener('push', (event) => {
  let payload: {
    title?: string;
    body?: string;
    icon?: string;
    badge?: string;
    tag?: string;
    url?: string;
    kind?: string;
    eventId?: string;
  } = {};

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = parsed as typeof payload;
      }
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'الفوج الأول – المضرية';
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: payload.body || 'لديك إشعار جديد في نظام إدارة الفوج.',
    icon: payload.icon || '/pwa-192x192.png?v=4',
    badge: payload.badge || '/pwa-192x192.png?v=4',
    tag: payload.tag || `modariya-${Date.now()}`,
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    vibrate: [150, 80, 150],
    data: {
      url: payload.url || '/',
      kind: payload.kind || '',
      eventId: payload.eventId || '',
    },
  };

  event.waitUntil(sw.registration.showNotification(title, options));
});

sw.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/';
  // Strictly allow only same-origin relative URLs
  const safePath = rawUrl.startsWith('/') ? rawUrl : '/';
  const targetUrl = new URL(safePath, sw.location.origin).href;

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin)) {
          if ('focus' in client) {
            return client.focus().then((focused) => {
              if (focused && focused.navigate && focused.url !== targetUrl) {
                return focused.navigate(targetUrl).catch(() => focused);
              }
              return focused;
            });
          }
        }
      }
      if (sw.clients.openWindow) {
        return sw.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
