import * as webpush from 'web-push';
import crypto from 'node:crypto';
import type { DatabaseSchema, StoredMember, StoredPushSubscription } from './db.ts';
import { getDb, getMusicTroopIds, saveDb, toPublicMember } from './db.ts';
import { canViewScopedEvent } from './rbac.ts';
import type { ScopeType } from '../src/shared/types.ts';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.googleapis.com',
  '.google.com',
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.windows.com',
  '.services.mozilla.com',
  '.web.push.apple.com',
  '.samsungosp.com',
  '.cloud.huawei.com',
  '.vivopush.com',
  '.oppopush.com',
];

export function isValidPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > 2048) return false;
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Reject IPv4/IPv6 literals to prevent SSRF to internal networks
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return false;
  }
  return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}

function getVapidSubject(): string {
  const configured = (process.env.VAPID_SUBJECT || '').trim();
  if (configured && (configured.startsWith('mailto:') || configured.startsWith('https://'))) {
    return configured;
  }
  return 'mailto:admin@modariya-scouts.local';
}

export async function ensureVapidKeys(db: DatabaseSchema = getDb()): Promise<{ publicKey: string; privateKey: string }> {
  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    webpush.setVapidDetails(getVapidSubject(), envPub, envPriv);
    return { publicKey: envPub, privateKey: envPriv };
  }

  if (!db.vapidKeys || !db.vapidKeys.publicKey || !db.vapidKeys.privateKey) {
    db.vapidKeys = webpush.generateVAPIDKeys();
    await saveDb();
  }
  webpush.setVapidDetails(getVapidSubject(), db.vapidKeys.publicKey, db.vapidKeys.privateKey);
  return db.vapidKeys;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  kind?: 'MEETING' | 'ACTIVITY' | 'ANNOUNCEMENT' | 'TEST';
  eventId?: string;
}

async function sendToSubscriptions(
  db: DatabaseSchema,
  subscriptions: StoredPushSubscription[],
  payload: PushNotificationPayload
): Promise<{ sent: number; failed: number; pruned: number }> {
  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }
  await ensureVapidKeys(db);

  const bodyJson = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: '/pwa-192x192.png?v=4',
    badge: '/pwa-192x192.png?v=4',
    tag: payload.tag || `modariya-${payload.kind || 'event'}-${Date.now()}`,
    url: payload.url || '/',
    kind: payload.kind || 'ANNOUNCEMENT',
    eventId: payload.eventId || '',
    timestamp: Date.now(),
  });

  const staleIds = new Set<string>();
  let sent = 0;
  let failed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      if (!isValidPushEndpoint(sub.endpoint)) {
        staleIds.add(sub.id);
        failed += 1;
        return;
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
          },
          bodyJson,
          { TTL: 60 * 60 * 24, urgency: 'high' }
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410 || statusCode === 400) {
          staleIds.add(sub.id);
        } else {
          console.error('Web Push delivery error:', statusCode || err);
        }
      }
    })
  );

  if (staleIds.size > 0) {
    db.pushSubscriptions = db.pushSubscriptions.filter((s) => !staleIds.has(s.id));
    await saveDb();
  }

  return { sent, failed, pruned: staleIds.size };
}

export async function dispatchScopedPushNotification(params: {
  scope: ScopeType;
  troopId: string | null;
  patrolId: string | null;
  targetMemberIds?: string[];
  payload: PushNotificationPayload;
}): Promise<{ sent: number; failed: number; pruned: number }> {
  const db = getDb();
  if (!Array.isArray(db.pushSubscriptions) || db.pushSubscriptions.length === 0) {
    return { sent: 0, failed: 0, pruned: 0 };
  }
  const musicTroopIds = getMusicTroopIds(db);
  const explicitTargets =
    Array.isArray(params.targetMemberIds) && params.targetMemberIds.length > 0
      ? new Set(params.targetMemberIds)
      : null;

  const recipientMemberIds = new Set<string>();
  for (const m of db.members as StoredMember[]) {
    if (!m.active || m.status === 'DISMISSED') continue;
    const pub = toPublicMember(m);
    if (explicitTargets) {
      if (explicitTargets.has(m.id) && (pub.role === 'OWNER' || canViewScopedEvent(pub, params, musicTroopIds))) {
        recipientMemberIds.add(m.id);
      }
    } else if (canViewScopedEvent(pub, params, musicTroopIds)) {
      recipientMemberIds.add(m.id);
    }
  }

  const targetSubs = db.pushSubscriptions.filter((s) => recipientMemberIds.has(s.memberId));
  return sendToSubscriptions(db, targetSubs, params.payload);
}

export async function sendTestPushToMember(
  memberId: string,
  memberName: string
): Promise<{ sent: number; failed: number; total: number; pruned: number }> {
  const db = getDb();
  const subs = (db.pushSubscriptions || []).filter((s) => s.memberId === memberId);
  if (subs.length === 0) {
    return { sent: 0, failed: 0, total: 0, pruned: 0 };
  }
  const result = await sendToSubscriptions(db, subs, {
    title: 'إشعار تجريبي — الفوج الأول المضرية',
    body: `مرحباً ${memberName}! إشعارات النظام الفورية تعمل بنجاح حتى في الخلفية.`,
    tag: `modariya-test-${memberId}`,
    url: '/?open=profile',
    kind: 'TEST',
  });
  return { ...result, total: subs.length };
}

export function createSubscriptionRecord(params: {
  memberId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
}): StoredPushSubscription {
  const now = new Date().toISOString();
  return {
    id: `sub-${crypto.randomUUID().slice(0, 10)}`,
    memberId: params.memberId,
    endpoint: params.endpoint,
    keys: {
      p256dh: params.p256dh,
      auth: params.auth,
    },
    userAgent: params.userAgent.slice(0, 200),
    createdAt: now,
    updatedAt: now,
  };
}
