import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AttendanceRecord,
  AttendanceStatus,
  BootstrapPayload,
  RecordedVia,
  SyncAttendanceItem,
} from '../shared/types.ts';
import {
  clearLocalMirror,
  getLocalMirrorMeta,
  loadLocalMirror,
  loadPendingAttendanceMirror,
  saveLocalMirror,
  savePendingAttendanceMirror,
} from './localMirror.ts';

interface ModariyaDBSchema extends DBSchema {
  snapshot: {
    key: 'current';
    value: BootstrapPayload;
  };
  pendingQueue: {
    key: string; // clientId
    value: SyncAttendanceItem;
  };
  meta: {
    key: string;
    value: {
      key: string;
      value: string;
    };
  };
}

const DB_NAME = 'modariya-scout-db-v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<ModariyaDBSchema>> | null = null;

function getIDB(): Promise<IDBPDatabase<ModariyaDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<ModariyaDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('snapshot')) {
          db.createObjectStore('snapshot');
        }
        if (!db.objectStoreNames.contains('pendingQueue')) {
          db.createObjectStore('pendingQueue', { keyPath: 'clientId' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveCachedSnapshot(data: BootstrapPayload): Promise<void> {
  let merged = data;
  try {
    const db = await getIDB();
    // Merge any still-pending local attendance records on top so local offline work is never overwritten
    const pending = await db.getAll('pendingQueue');
    merged = applyPendingToSnapshot(data, pending);
    await db.put('snapshot', merged, 'current');
    await db.put('meta', { key: 'lastSyncedAt', value: data.syncedAt });
  } catch (err) {
    console.warn('IndexedDB save failed, falling back to localStorage mirror:', err);
    const pendingMirror = loadPendingAttendanceMirror();
    merged = applyPendingToSnapshot(data, pendingMirror);
  }
  saveLocalMirror(merged);
}

export async function loadCachedSnapshot(): Promise<BootstrapPayload | null> {
  try {
    const db = await getIDB();
    const snap = await db.get('snapshot', 'current');
    if (snap) {
      const pending = await db.getAll('pendingQueue');
      const merged = applyPendingToSnapshot(snap, pending);
      return merged;
    }
  } catch (err) {
    console.warn('IndexedDB load failed, falling back to localStorage mirror:', err);
  }
  const mirror = loadLocalMirror();
  if (!mirror) return null;
  const pendingMirror = loadPendingAttendanceMirror();
  return applyPendingToSnapshot(mirror, pendingMirror);
}

export async function clearCachedSnapshotOnLogout(): Promise<void> {
  try {
    const db = await getIDB();
    await db.delete('snapshot', 'current');
    await db.clear('pendingQueue');
    await db.delete('meta', 'lastSyncedAt');
  } catch {
    // ignore IDB errors during logout
  }
  clearLocalMirror();
}

export async function getPendingAttendanceQueue(): Promise<SyncAttendanceItem[]> {
  try {
    const db = await getIDB();
    const rows = await db.getAll('pendingQueue');
    if (rows.length > 0) return rows;
  } catch {
    // fallback to localStorage mirror
  }
  return loadPendingAttendanceMirror();
}

export async function enqueueAttendanceMutation(params: {
  kind: 'MEETING' | 'ACTIVITY';
  eventId: string;
  memberId: string;
  status: AttendanceStatus;
  excuseReason: string;
  recordedVia: RecordedVia;
  actorId: string;
}): Promise<{ item: SyncAttendanceItem; updatedSnapshot: BootstrapPayload | null }> {
  const db = await getIDB();
  const clientUpdatedAt = new Date().toISOString();
  // Key uniquely by kind + eventId + memberId so rapid re-edits coalesce safely without duplicates
  const clientId = `${params.kind}::${params.eventId}::${params.memberId}`;
  const item: SyncAttendanceItem = {
    clientId,
    kind: params.kind,
    eventId: params.eventId,
    memberId: params.memberId,
    status: params.status,
    excuseReason: params.status === 'EXCUSED' ? params.excuseReason.trim() : '',
    recordedVia: params.recordedVia,
    clientUpdatedAt,
  };

  let updatedSnapshot: BootstrapPayload | null = null;
  try {
    const db = await getIDB();
    await db.put('pendingQueue', item);
    const allPending = await db.getAll('pendingQueue');
    savePendingAttendanceMirror(allPending);

    // Immediately update local snapshot in IndexedDB so refresh/close offline preserves exact state!
    const snap = await db.get('snapshot', 'current');
    if (snap) {
      updatedSnapshot = upsertAttendanceIntoSnapshot(snap, item, params.actorId);
      await db.put('snapshot', updatedSnapshot, 'current');
      saveLocalMirror(updatedSnapshot);
    }
  } catch (err) {
    console.warn('IndexedDB queue failed, saving to localStorage mirror:', err);
    const existing = loadPendingAttendanceMirror().filter((x) => x.clientId !== clientId);
    existing.push(item);
    savePendingAttendanceMirror(existing);
    const mirror = loadLocalMirror();
    if (mirror) {
      updatedSnapshot = upsertAttendanceIntoSnapshot(mirror, item, params.actorId);
      saveLocalMirror(updatedSnapshot);
    }
  }

  return { item, updatedSnapshot };
}

export async function removeQueueItems(clientIds: string[]): Promise<void> {
  if (clientIds.length === 0) return;
  try {
    const db = await getIDB();
    const tx = db.transaction('pendingQueue', 'readwrite');
    for (const id of clientIds) {
      await tx.store.delete(id);
    }
    await tx.done;
    const remaining = await db.getAll('pendingQueue');
    savePendingAttendanceMirror(remaining);
  } catch {
    const remaining = loadPendingAttendanceMirror().filter((x) => !clientIds.includes(x.clientId));
    savePendingAttendanceMirror(remaining);
  }
}

export async function getLastSyncedAt(): Promise<string | null> {
  try {
    const db = await getIDB();
    const rec = await db.get('meta', 'lastSyncedAt');
    if (rec) return rec.value;
  } catch {
    // fallback to mirror meta
  }
  return getLocalMirrorMeta()?.syncedAt || null;
}

export async function patchCachedSnapshot(
  updater: (current: BootstrapPayload) => BootstrapPayload
): Promise<BootstrapPayload | null> {
  try {
    const db = await getIDB();
    const current = await db.get('snapshot', 'current');
    if (current) {
      const next = updater(current);
      await db.put('snapshot', next, 'current');
      saveLocalMirror(next);
      return next;
    }
  } catch {
    // fallback to mirror
  }
  const mirror = loadLocalMirror();
  if (!mirror) return null;
  const next = updater(mirror);
  saveLocalMirror(next);
  return next;
}

function upsertAttendanceIntoSnapshot(
  snap: BootstrapPayload,
  item: SyncAttendanceItem,
  actorId: string
): BootstrapPayload {
  const listKey = item.kind === 'MEETING' ? 'meetingAttendance' : 'activityAttendance';
  const existingList = [...snap[listKey]];
  const idx = existingList.findIndex(
    (r) => r.eventId === item.eventId && r.memberId === item.memberId
  );
  const newRec: AttendanceRecord = {
    id: idx >= 0 ? existingList[idx].id : `local-${item.clientId}`,
    kind: item.kind,
    eventId: item.eventId,
    memberId: item.memberId,
    status: item.status,
    excuseReason: item.excuseReason,
    recordedBy: actorId,
    recordedVia: item.recordedVia,
    clientUpdatedAt: item.clientUpdatedAt,
    updatedAt: item.clientUpdatedAt,
  };
  if (idx >= 0) existingList[idx] = newRec;
  else existingList.push(newRec);

  return {
    ...snap,
    [listKey]: existingList,
  };
}

function applyPendingToSnapshot(
  snap: BootstrapPayload,
  pending: SyncAttendanceItem[]
): BootstrapPayload {
  let result = snap;
  for (const item of pending) {
    result = upsertAttendanceIntoSnapshot(result, item, snap.user.id);
  }
  return result;
}
