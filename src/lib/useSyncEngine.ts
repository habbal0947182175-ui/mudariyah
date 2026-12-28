import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import {
  getPendingAttendanceQueue,
  removeQueueItems,
  saveCachedSnapshot,
} from './offlineDb.ts';
import type { BootstrapPayload } from '../shared/types.ts';

export type SyncVisualState = 'ONLINE' | 'OFFLINE' | 'PENDING' | 'SYNCED';

export function useSyncEngine(
  enabled: boolean,
  onAfterSync: (fresh: BootstrapPayload | null) => void
) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [recentlySynced, setRecentlySynced] = useState(false);
  const [syncMessages, setSyncMessages] = useState<string[]>([]);
  const syncingRef = useRef(false);

  const refreshPendingCount = useCallback(async () => {
    const q = await getPendingAttendanceQueue();
    setPendingCount(q.length);
    return q.length;
  }, []);

  const flushQueue = useCallback(async () => {
    if (!enabled || syncingRef.current || !navigator.onLine) return;
    const queue = await getPendingAttendanceQueue();
    setPendingCount(queue.length);
    if (queue.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);
    try {
      const res = await api.syncAttendance(queue);
      const doneIds: string[] = [];
      const notices: string[] = [];

      for (const r of res.results) {
        if (r.outcome === 'SYNCED') {
          doneIds.push(r.clientId);
        } else if (r.outcome === 'CONFLICT_SERVER_WINS') {
          doneIds.push(r.clientId);
          notices.push(r.message || 'تم اعتماد سجل أحدث محفوظ على الخادم.');
        } else if (r.outcome === 'REJECTED') {
          doneIds.push(r.clientId);
          notices.push(r.message || 'تم رفض أحد السجلات لعدم توفر الصلاحية.');
        }
      }

      await removeQueueItems(doneIds);
      const remaining = await refreshPendingCount();
      if (notices.length > 0) {
        setSyncMessages((prev) => [...notices.slice(0, 3), ...prev].slice(0, 5));
      }

      if (remaining === 0) {
        setRecentlySynced(true);
        setTimeout(() => setRecentlySynced(false), 4500);
      }

      // Pull fresh server snapshot after flushing
      const fresh = await api.bootstrap();
      await saveCachedSnapshot(fresh);
      onAfterSync(fresh);
    } catch {
      // Keep items safely in IndexedDB queue when network flakes
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [enabled, onAfterSync, refreshPendingCount]);

  useEffect(() => {
    refreshPendingCount();
  }, [refreshPendingCount]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void flushQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      setRecentlySynced(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  // Periodic background retry every 20s if there are queued offline attendance records
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine) {
        void flushQueue();
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [enabled, flushQueue]);

  const visualState: SyncVisualState = !isOnline
    ? 'OFFLINE'
    : pendingCount > 0 || isSyncing
      ? 'PENDING'
      : recentlySynced
        ? 'SYNCED'
        : 'ONLINE';

  return {
    isOnline,
    pendingCount,
    isSyncing,
    visualState,
    syncMessages,
    clearSyncMessages: () => setSyncMessages([]),
    refreshPendingCount,
    flushQueue,
  };
}
