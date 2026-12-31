import { useState } from 'react';
import { Calendar, CheckSquare, Loader2, MapPin, Plus, Trash2, Users, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, ScopeType } from '../shared/types.ts';
import { getPermissions, SCOPE_LABELS } from '../shared/types.ts';
import { TargetMembersPicker } from '../components/TargetMembersPicker.tsx';

interface MeetingsPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onOpenAttendance: (meetingId: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function MeetingsPage({
  data,
  isOnline,
  onOpenAttendance,
  onRefresh,
  onToast,
}: MeetingsPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const [scopeTab, setScopeTab] = useState<'ALL' | ScopeType>('ALL');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [scope, setScope] = useState<ScopeType>(
    perms.isFullGroupManager ? 'GROUP' : 'TROOP'
  );
  const [troopId, setTroopId] = useState(data.user.troopId || data.troops[0]?.id || '');
  const [patrolId, setPatrolId] = useState(data.user.patrolId || data.patrols[0]?.id || '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:30');
  const [location, setLocation] = useState('');
  const [agenda, setAgenda] = useState('');
  const [targetMemberIds, setTargetMemberIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const troopMap = new Map(data.troops.map((t) => [t.id, t]));
  const patrolMap = new Map(data.patrols.map((p) => [p.id, p]));

  const filtered = data.meetings.filter((m) => scopeTab === 'ALL' || m.scope === scopeTab);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إنشاء اجتماع جديد يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createMeeting({
        title: title.trim(),
        scope,
        troopId: scope === 'GROUP' ? null : troopId || data.user.troopId || null,
        patrolId: scope === 'PATROL' ? patrolId || data.user.patrolId || null : null,
        targetMemberIds: targetMemberIds.length > 0 ? targetMemberIds : undefined,
        date,
        startTime,
        endTime,
        location: location.trim(),
        agenda: agenda.trim(),
      });
      setShowCreate(false);
      setTitle('');
      setLocation('');
      setAgenda('');
      setTargetMemberIds([]);
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم جدولة الاجتماع وإرسال الإشعارات.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إنشاء الاجتماع.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isOnline) {
      onToast('حذف الاجتماع يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    try {
      await api.deleteMeeting(id);
      await onRefresh();
      onToast('تم حذف الاجتماع.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف الاجتماع.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">الاجتماعات</h1>
          <p className="text-xs text-[#707974] mt-1">
            اجتماعات الفوج العامة والخاصة بالفرق والطلائع — يمكنك فتح أي اجتماع وتسجيل الحضور حتى بدون إنترنت.
          </p>
        </div>
        {perms.canManageEvents && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة اجتماع</span>
          </button>
        )}
      </div>

      {/* Scope Filter Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFEDE7] border border-[#E2DFD7]">
        {(['ALL', 'GROUP', 'TROOP', 'PATROL'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setScopeTab(tab)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              scopeTab === tab
                ? 'bg-white text-[#143D2B] shadow-xs'
                : 'text-[#515A55] hover:text-[#161B18]'
            }`}
          >
            {tab === 'ALL' ? 'الكل' : SCOPE_LABELS[tab]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center text-sm text-[#707974]">
          لا توجد اجتماعات ضمن هذا التصنيف حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const recs = data.meetingAttendance.filter((a) => a.eventId === m.id);
            const present = recs.filter((a) => a.status === 'PRESENT').length;
            const absent = recs.filter((a) => a.status === 'ABSENT').length;
            const excused = recs.filter((a) => a.status === 'EXCUSED').length;
            const tName = m.troopId ? troopMap.get(m.troopId)?.name : null;
            const pName = m.patrolId ? patrolMap.get(m.patrolId)?.name : null;
            const canDelete =
              perms.isFullGroupManager ||
              (m.scope !== 'GROUP' && m.troopId === data.user.troopId && perms.canManageEvents);

            return (
              <article
                key={m.id}
                className="bg-white border border-[#E2DFD7] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#707974] mb-1.5">
                    <span className="font-semibold text-[#143D2B]">
                      {SCOPE_LABELS[m.scope]}
                      {tName ? ` · ${tName}` : ''}
                      {pName ? ` · ${pName}` : ''}
                    </span>
                    {canDelete && isOnline && (
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="text-[#707974] hover:text-[#B91C1C] p-1 cursor-pointer"
                        aria-label="حذف الاجتماع"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#161B18]">{m.title}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#515A55]">
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Calendar className="w-3.5 h-3.5 text-[#707974]" />
                      {m.date} · {m.startTime}
                      {m.endTime ? ` – ${m.endTime}` : ''}
                    </span>
                    {m.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#707974]" />
                        {m.location}
                      </span>
                    )}
                    {m.targetMemberIds && m.targetMemberIds.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#143D2B] font-semibold">
                        <Users className="w-3.5 h-3.5" />
                        موجه لـ {m.targetMemberIds.length} عضو
                      </span>
                    )}
                  </div>
                  {m.agenda && (
                    <p className="mt-2.5 text-xs text-[#515A55] leading-relaxed">{m.agenda}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#EFEDE7] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#707974] font-mono-num">
                    {recs.length > 0 ? (
                      <>
                        <span className="text-[#15803D] font-semibold">{present} حاضر</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#B45309] font-semibold">{excused} معتذر</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#B91C1C] font-semibold">{absent} غائب</span>
                      </>
                    ) : (
                      <span className="font-sans">لم يُسجل حضور بعد</span>
                    )}
                  </div>
                  {perms.canRecordAttendance && (
                    <button
                      type="button"
                      onClick={() => onOpenAttendance(m.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>تسجيل الحضور</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">إضافة اجتماع جديد</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان الاجتماع *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">النطاق</label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as ScopeType)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {perms.isFullGroupManager && <option value="GROUP">عام للفوج</option>}
                    {perms.canManageEvents && (
                      <option value="TROOP">خاص بالفرقة</option>
                    )}
                    <option value="PATROL">خاص بالطليعة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">التاريخ *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num"
                  />
                </div>
                {scope !== 'GROUP' && perms.isFullGroupManager && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">الفرقة</label>
                    <select
                      value={troopId}
                      onChange={(e) => setTroopId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                    >
                      {data.troops.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {scope === 'PATROL' && perms.canManageEvents && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">الطليعة</label>
                    <select
                      value={patrolId}
                      onChange={(e) => setPatrolId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                    >
                      {data.patrols
                        .filter((p) => !troopId || p.troopId === troopId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold mb-1">وقت البدء *</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">وقت الانتهاء</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المكان</label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">جدول الأعمال</label>
                <textarea
                  rows={2}
                  value={agenda}
                  onChange={(e) => setAgenda(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <TargetMembersPicker
                members={data.members}
                scope={scope}
                troopId={scope === 'GROUP' ? null : troopId || data.user.troopId || null}
                patrolId={scope === 'PATROL' ? patrolId || data.user.patrolId || null : null}
                selectedIds={targetMemberIds}
                onChange={setTargetMemberIds}
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>حفظ الاجتماع</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
