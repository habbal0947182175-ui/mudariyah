import type { BootstrapPayload, SyncAttendanceItem } from '../shared/types.ts';

const MIRROR_KEY = 'modariya_data_mirror_v1';
const MIRROR_META_KEY = 'modariya_data_mirror_meta_v1';
const PENDING_QUEUE_KEY = 'modariya_pending_attendance_mirror_v1';

interface MirrorMeta {
  savedAt: string;
  syncedAt: string;
  strippedImages: boolean;
}

function stripLargeDataUrls(snapshot: BootstrapPayload): BootstrapPayload {
  const cleanUrl = (u: string | null | undefined): string | null => {
    if (!u) return null;
    if (u.startsWith('data:') && u.length > 2048) return null;
    return u;
  };
  return {
    ...snapshot,
    groupLogoUrl: cleanUrl(snapshot.groupLogoUrl),
    user: { ...snapshot.user, photoUrl: cleanUrl(snapshot.user.photoUrl) },
    members: snapshot.members.map((m) => ({ ...m, photoUrl: cleanUrl(m.photoUrl) })),
    dismissedMembers: (snapshot.dismissedMembers || []).map((m) => ({
      ...m,
      photoUrl: cleanUrl(m.photoUrl),
    })),
    troops: snapshot.troops.map((t) => ({ ...t, photoUrl: cleanUrl(t.photoUrl) })),
    patrols: snapshot.patrols.map((p) => ({ ...p, photoUrl: cleanUrl(p.photoUrl) })),
    activities: snapshot.activities.map((a) => ({ ...a, photoUrl: cleanUrl(a.photoUrl) })),
  };
}

/**
 * Mirrors the current snapshot into localStorage so edits and group records
 * survive even if IndexedDB is unavailable or Firebase/server is temporarily unreachable.
 */
export function saveLocalMirror(snapshot: BootstrapPayload): boolean {
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(snapshot));
    const meta: MirrorMeta = {
      savedAt: new Date().toISOString(),
      syncedAt: snapshot.syncedAt,
      strippedImages: false,
    };
    localStorage.setItem(MIRROR_META_KEY, JSON.stringify(meta));
    return true;
  } catch {
    // QuotaExceededError fallback: strip large embedded base64 images and retry
    try {
      const compact = stripLargeDataUrls(snapshot);
      localStorage.setItem(MIRROR_KEY, JSON.stringify(compact));
      const meta: MirrorMeta = {
        savedAt: new Date().toISOString(),
        syncedAt: snapshot.syncedAt,
        strippedImages: true,
      };
      localStorage.setItem(MIRROR_META_KEY, JSON.stringify(meta));
      return true;
    } catch (err) {
      console.warn('Could not save localStorage mirror:', err);
      return false;
    }
  }
}

export function loadLocalMirror(): BootstrapPayload | null {
  try {
    const raw = localStorage.getItem(MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BootstrapPayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.user || !Array.isArray(parsed.members)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePendingAttendanceMirror(items: SyncAttendanceItem[]): void {
  try {
    localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota error
  }
}

export function loadPendingAttendanceMirror(): SyncAttendanceItem[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncAttendanceItem[]) : [];
  } catch {
    return [];
  }
}

export function getLocalMirrorMeta(): MirrorMeta | null {
  try {
    const raw = localStorage.getItem(MIRROR_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MirrorMeta;
  } catch {
    return null;
  }
}

export function clearLocalMirror(): void {
  try {
    localStorage.removeItem(MIRROR_KEY);
    localStorage.removeItem(MIRROR_META_KEY);
    localStorage.removeItem(PENDING_QUEUE_KEY);
  } catch {
    // ignore storage errors
  }
}
