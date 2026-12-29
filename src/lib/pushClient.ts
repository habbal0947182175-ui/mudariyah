import { api } from './api.ts';

export type PushSupportState =
  | 'SUPPORTED'
  | 'IOS_NEEDS_INSTALL'
  | 'UNSUPPORTED';

export function getPushSupportState(): PushSupportState {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'UNSUPPORTED';
  }
  const hasSW = 'serviceWorker' in navigator;
  const hasPush = 'PushManager' in window;
  const hasNotif = 'Notification' in window;

  if (hasSW && hasPush && hasNotif) {
    return 'SUPPORTED';
  }

  const ua = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  if (isIOS && !isStandalone) {
    return 'IOS_NEEDS_INSTALL';
  }

  return 'UNSUPPORTED';
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration> {
  const ready = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Service Worker غير جاهز بعد، يرجى إعادة تحميل الصفحة.')), 8000)
    ),
  ]);
  return ready;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (getPushSupportState() !== 'SUPPORTED') return null;
  try {
    const reg = await getReadyRegistration();
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToWebPush(requestPrompt = true): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  message: string;
}> {
  const support = getPushSupportState();
  if (support === 'IOS_NEEDS_INSTALL') {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'على iPhone/iPad: أضف التطبيق إلى الشاشة الرئيسية أولاً لتفعيل الإشعارات الفورية.',
    };
  }
  if (support !== 'SUPPORTED') {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'المتصفح الحالي لا يدعم إشعارات النظام الفورية (Web Push).',
    };
  }

  let perm: NotificationPermission = Notification.permission;
  if (perm === 'default' && requestPrompt) {
    perm = await Notification.requestPermission();
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      permission: perm,
      message:
        perm === 'denied'
          ? 'تم رفض إذن الإشعارات من المتصفح. يرجى السماح بها من إعدادات الموقع في المتصفح.'
          : 'لم يتم منح إذن الإشعارات بعد.',
    };
  }

  const { publicKey } = await api.getPushPublicKey();
  const reg = await getReadyRegistration();

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('تعذر استخراج بيانات اشتراك الإشعارات من المتصفح.');
  }

  await api.subscribePush({
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  });

  return {
    ok: true,
    permission: 'granted',
    message: 'تم تفعيل الإشعارات الفورية على هذا الجهاز بنجاح.',
  };
}

export async function ensurePushSubscribedSilently(): Promise<void> {
  if (getPushSupportState() !== 'SUPPORTED') return;
  if (Notification.permission !== 'granted') return;
  try {
    await subscribeToWebPush(false);
  } catch {
    // Non-blocking background sync of subscription
  }
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (getPushSupportState() !== 'SUPPORTED') return;
  const reg = await getReadyRegistration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    const endpoint = sub.endpoint;
    try {
      await api.unsubscribePush(endpoint);
    } catch {
      // ignore network error
    }
    await sub.unsubscribe();
  }
}
