import { CheckCircle2, CloudOff, RefreshCw, Wifi } from 'lucide-react';
import type { SyncVisualState } from '../lib/useSyncEngine.ts';

interface SyncStatusBadgeProps {
  state: SyncVisualState;
  pendingCount: number;
  isSyncing: boolean;
  onSyncNow: () => void;
}

export function SyncStatusBadge({
  state,
  pendingCount,
  isSyncing,
  onSyncNow,
}: SyncStatusBadgeProps) {
  if (state === 'OFFLINE') {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E] whitespace-nowrap shrink-0">
        <CloudOff className="w-3.5 h-3.5 shrink-0" />
        <span>بدون اتصال</span>
        {pendingCount > 0 && (
          <span className="font-mono-num text-[#78350F]">({pendingCount})</span>
        )}
      </div>
    );
  }

  if (state === 'PENDING') {
    return (
      <button
        type="button"
        onClick={onSyncNow}
        disabled={isSyncing}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] hover:text-[#7C2D12] whitespace-nowrap shrink-0 cursor-pointer"
        title="اضغط للمزامنة الآن"
      >
        <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
        <span>بانتظار المزامنة</span>
        {pendingCount > 0 && <span className="font-mono-num">({pendingCount})</span>}
      </button>
    );
  }

  if (state === 'SYNCED') {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>تمت المزامنة</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] whitespace-nowrap shrink-0">
      <Wifi className="w-3.5 h-3.5 shrink-0" />
      <span>متصل</span>
    </div>
  );
}
