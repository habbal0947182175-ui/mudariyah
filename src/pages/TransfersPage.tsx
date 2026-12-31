import { useState } from 'react';
import { ArrowLeft, Loader2, Plus, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, ScoutStage } from '../shared/types.ts';
import { ALL_STAGES, getPermissions, STAGE_LABELS } from '../shared/types.ts';

interface TransfersPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function TransfersPage({
  data,
  isOnline,
  onRefresh,
  onToast,
}: TransfersPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const [showCreate, setShowCreate] = useState(false);

  const [memberId, setMemberId] = useState(data.members[0]?.id || '');
  const [toStage, setToStage] = useState<ScoutStage>('FITYAN');
  const [toTroopId, setToTroopId] = useState(data.troops[0]?.id || '');
  const [toPatrolId, setToPatrolId] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const memberMap = new Map(data.members.map((m) => [m.id, m]));
  const troopMap = new Map(data.troops.map((t) => [t.id, t]));
  const patrolMap = new Map(data.patrols.map((p) => [p.id, p]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('تنفيذ الانتقالات بين المراحل يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createTransfer({
        memberId,
        toStage,
        toTroopId: toTroopId || null,
        toPatrolId: toPatrolId || null,
        effectiveDate,
        reason: reason.trim(),
      });
      setShowCreate(false);
      setReason('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم توثيق انتقال العضو وتحديث مرحلته وفرقته.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تنفيذ الانتقال.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">
            سجل الانتقالات بين المراحل الكشفية
          </h1>
          <p className="text-xs text-[#707974] mt-1">
            توثيق تاريخي لترقيات الأعضاء وانتقالاتهم بين المراحل والفرق والطلائع.
          </p>
        </div>
        {perms.canManageTransfers && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل انتقال جديد</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E2DFD7] rounded-2xl divide-y divide-[#EFEDE7] overflow-hidden">
        {data.transfers.length === 0 ? (
          <p className="p-12 text-center text-sm text-[#707974]">
            لا توجد سجلات انتقالات موثّقة حتى الآن.
          </p>
        ) : (
          data.transfers.map((tr) => {
            const m = memberMap.get(tr.memberId);
            const fromTroop = tr.fromTroopId ? troopMap.get(tr.fromTroopId)?.name : null;
            const toTroop = tr.toTroopId ? troopMap.get(tr.toTroopId)?.name : null;
            const fromPatrol = tr.fromPatrolId ? patrolMap.get(tr.fromPatrolId)?.name : null;
            const toPatrol = tr.toPatrolId ? patrolMap.get(tr.toPatrolId)?.name : null;

            return (
              <div key={tr.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#161B18]">
                      {m?.fullName || 'عضو'}
                    </span>
                    <span className="text-xs font-mono-num text-[#707974]">
                      {tr.effectiveDate}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#2A332E]">
                    <span>
                      {STAGE_LABELS[tr.fromStage]}
                      {fromTroop ? ` (${fromTroop}` : ''}
                      {fromPatrol ? ` · ${fromPatrol})` : fromTroop ? ')' : ''}
                    </span>
                    <ArrowLeft className="w-3.5 h-3.5 text-[#B8862D]" />
                    <span className="font-bold text-[#143D2B]">
                      {STAGE_LABELS[tr.toStage]}
                      {toTroop ? ` (${toTroop}` : ''}
                      {toPatrol ? ` · ${toPatrol})` : toTroop ? ')' : ''}
                    </span>
                  </div>

                  <p className="text-xs text-[#515A55]">{tr.reason}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">تسجيل انتقال كشفي</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">العضو *</label>
                <select
                  required
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                >
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({STAGE_LABELS[m.stage]})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">المرحلة الجديدة *</label>
                  <select
                    value={toStage}
                    onChange={(e) => setToStage(e.target.value as ScoutStage)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {ALL_STAGES.filter((s) => perms.isOwner || s !== 'MUSIC').map((s) => (
                      <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">تاريخ الانتقال *</label>
                  <input
                    type="date"
                    required
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">الفرقة الجديدة</label>
                  <select
                    value={toTroopId}
                    onChange={(e) => {
                      setToTroopId(e.target.value);
                      setToPatrolId('');
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    <option value="">بدون فرقة</option>
                    {data.troops.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">الطليعة الجديدة</label>
                  <select
                    value={toPatrolId}
                    onChange={(e) => setToPatrolId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    <option value="">بدون طليعة</option>
                    {data.patrols
                      .filter((p) => !toTroopId || p.troopId === toTroopId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">سبب الانتقال *</label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  placeholder="مثال: اجتياز متطلبات المرحلة وإتمام السن القانوني"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>توثيق الانتقال</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
