import { useState } from 'react';
import { Calendar, CheckSquare, Loader2, MapPin, Megaphone, Plus, Trash2, Users, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  ActivityCategory,
  AnnouncementPriority,
  BootstrapPayload,
  ScopeType,
} from '../shared/types.ts';
import {
  ACTIVITY_CATEGORY_LABELS,
  getPermissions,
  PRIORITY_LABELS,
  SCOPE_LABELS,
} from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { PhotoUploadButton } from '../components/PhotoUploadButton.tsx';
import { TargetMembersPicker } from '../components/TargetMembersPicker.tsx';

interface ActivitiesPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onOpenActivityAttendance: (activityId: string) => void;
  onZoomImage: (src: string, title: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function ActivitiesPage({
  data,
  isOnline,
  onOpenActivityAttendance,
  onZoomImage,
  onRefresh,
  onToast,
}: ActivitiesPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const [section, setSection] = useState<'ACTIVITIES' | 'ANNOUNCEMENTS'>('ACTIVITIES');
  const [showCreateAct, setShowCreateAct] = useState(false);
  const [showCreateAnn, setShowCreateAnn] = useState(false);

  // Activity form
  const [actTitle, setActTitle] = useState('');
  const [actCat, setActCat] = useState<ActivityCategory>('HIKE');
  const [actScope, setActScope] = useState<ScopeType>(perms.isFullGroupManager ? 'GROUP' : 'TROOP');
  const [actTroopId, setActTroopId] = useState(data.user.troopId || data.troops[0]?.id || '');
  const [actPatrolId, setActPatrolId] = useState(data.user.patrolId || data.patrols[0]?.id || '');
  const [actTargetMemberIds, setActTargetMemberIds] = useState<string[]>([]);
  const [actDate, setActDate] = useState(new Date().toISOString().slice(0, 10));
  const [actLoc, setActLoc] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [savingAct, setSavingAct] = useState(false);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<AnnouncementPriority>('NORMAL');
  const [annScope, setAnnScope] = useState<ScopeType>(perms.isFullGroupManager ? 'GROUP' : 'TROOP');
  const [savingAnn, setSavingAnn] = useState(false);

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إضافة نشاط جديد تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSavingAct(true);
    try {
      await api.createActivity({
        title: actTitle.trim(),
        category: actCat,
        scope: actScope,
        troopId: actScope === 'GROUP' ? null : actTroopId || data.user.troopId || data.troops[0]?.id || null,
        patrolId: actScope === 'PATROL' ? actPatrolId || data.user.patrolId || data.patrols[0]?.id || null : null,
        targetMemberIds: actTargetMemberIds.length > 0 ? actTargetMemberIds : undefined,
        date: actDate,
        location: actLoc.trim(),
        description: actDesc.trim(),
      });
      setShowCreateAct(false);
      setActTitle('');
      setActLoc('');
      setActDesc('');
      setActTargetMemberIds([]);
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم إضافة النشاط وإرسال الإشعارات.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة النشاط.', 'error');
    } finally {
      setSavingAct(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('نشر الإعلان يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSavingAnn(true);
    try {
      await api.createAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        scope: annScope,
        troopId: annScope === 'GROUP' ? null : data.user.troopId || data.troops[0]?.id || null,
        patrolId: annScope === 'PATROL' ? data.user.patrolId || data.patrols[0]?.id || null : null,
        priority: annPriority,
      });
      setShowCreateAnn(false);
      setAnnTitle('');
      setAnnBody('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم نشر الإعلان.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر نشر الإعلان.', 'error');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleDeleteAnn = async (id: string) => {
    if (!isOnline) {
      onToast('حذف الإعلان يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    try {
      await api.deleteAnnouncement(id);
      await onRefresh();
      onToast('تم حذف الإعلان.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف الإعلان.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">النشاطات والإعلانات</h1>
          <p className="text-xs text-[#707974] mt-1">
            المخيمات والرحلات مع تسجيل حضور منفصل عن الاجتماعات، إضافة إلى لوحة إعلانات الفوج.
          </p>
        </div>
        {perms.canManageEvents && (
          <div className="flex items-center gap-2 shrink-0">
            {section === 'ACTIVITIES' ? (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setShowCreateAct(true)}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة نشاط</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setShowCreateAnn(true)}
                className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>نشر إعلان</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFEDE7] border border-[#E2DFD7]">
        <button
          type="button"
          onClick={() => setSection('ACTIVITIES')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            section === 'ACTIVITIES' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
          }`}
        >
          النشاطات ({data.activities.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('ANNOUNCEMENTS')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            section === 'ANNOUNCEMENTS' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
          }`}
        >
          الإعلانات ({data.announcements.length})
        </button>
      </div>

      {section === 'ACTIVITIES' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.activities.map((act) => {
            const recs = data.activityAttendance.filter((a) => a.eventId === act.id);
            const present = recs.filter((a) => a.status === 'PRESENT').length;
            return (
              <article
                key={act.id}
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-40 bg-[#E8EFEA]">
                  <EntityImage
                    src={act.photoUrl}
                    alt={act.title}
                    kind="ACTIVITY"
                    className="w-full h-full rounded-none"
                    onZoom={act.photoUrl ? () => onZoomImage(act.photoUrl!, act.title) : undefined}
                  />
                  {perms.canManageEvents && (
                    <div className="absolute bottom-2.5 left-2.5">
                      <PhotoUploadButton
                        targetType="ACTIVITY"
                        targetId={act.id}
                        isOnline={isOnline}
                        label="صورة"
                        onUploaded={async () => {
                          await onRefresh();
                          onToast('تم تحديث صورة النشاط.');
                        }}
                        onError={(msg) => onToast(msg, 'error')}
                      />
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#707974]">
                      {ACTIVITY_CATEGORY_LABELS[act.category]} · {SCOPE_LABELS[act.scope]}
                    </p>
                    <h2 className="font-display text-base font-bold text-[#161B18] mt-1">{act.title}</h2>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#515A55]">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Calendar className="w-3.5 h-3.5" />
                        {act.date}
                      </span>
                      {act.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {act.location}
                        </span>
                      )}
                      {act.targetMemberIds && act.targetMemberIds.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[#143D2B] font-semibold">
                          <Users className="w-3.5 h-3.5" />
                          موجه لـ {act.targetMemberIds.length} عضو
                        </span>
                      )}
                    </div>
                    {act.description && (
                      <p className="mt-2 text-xs text-[#515A55] leading-relaxed line-clamp-3">
                        {act.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#EFEDE7] flex items-center justify-between gap-3">
                    <span className="text-xs text-[#707974] font-mono-num">
                      {recs.length > 0 ? `${present} / ${recs.length} حاضر` : 'بانتظار التسجيل'}
                    </span>
                    {perms.canRecordAttendance && (
                      <button
                        type="button"
                        onClick={() => onOpenActivityAttendance(act.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] cursor-pointer whitespace-nowrap"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>حضور النشاط</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {data.announcements.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center text-sm text-[#707974]">
              لا توجد إعلانات حالياً.
            </div>
          ) : (
            data.announcements.map((ann) => (
              <article
                key={ann.id}
                className="bg-white border border-[#E2DFD7] rounded-2xl p-5 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs mb-1">
                    <Megaphone className="w-3.5 h-3.5 text-[#B8862D]" />
                    <span
                      className={`font-bold ${
                        ann.priority === 'URGENT'
                          ? 'text-[#B91C1C]'
                          : ann.priority === 'IMPORTANT'
                            ? 'text-[#B45309]'
                            : 'text-[#515A55]'
                      }`}
                    >
                      {PRIORITY_LABELS[ann.priority]}
                    </span>
                    <span aria-hidden="true" className="text-[#C8C4BA]">·</span>
                    <span className="text-[#707974]">{SCOPE_LABELS[ann.scope]}</span>
                    <span aria-hidden="true" className="text-[#C8C4BA]">·</span>
                    <span className="font-mono-num text-[#707974]">{ann.createdAt.slice(0, 10)}</span>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#161B18]">{ann.title}</h2>
                  <p className="text-sm text-[#515A55] mt-1.5 leading-relaxed whitespace-pre-line">
                    {ann.body}
                  </p>
                </div>
                {perms.isFullGroupManager && isOnline && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAnn(ann.id)}
                    className="p-2 text-[#707974] hover:text-[#B91C1C] cursor-pointer shrink-0"
                    aria-label="حذف الإعلان"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Create Activity Modal */}
      {showCreateAct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCreateAct(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">إضافة نشاط جديد</h2>
              <button type="button" onClick={() => setShowCreateAct(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateActivity} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">اسم النشاط *</label>
                <input
                  required
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">النوع</label>
                  <select
                    value={actCat}
                    onChange={(e) => setActCat(e.target.value as ActivityCategory)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {(Object.keys(ACTIVITY_CATEGORY_LABELS) as ActivityCategory[]).map((k) => (
                      <option key={k} value={k}>{ACTIVITY_CATEGORY_LABELS[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">التاريخ *</label>
                  <input
                    type="date"
                    required
                    value={actDate}
                    onChange={(e) => setActDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">النطاق</label>
                  <select
                    value={actScope}
                    onChange={(e) => setActScope(e.target.value as ScopeType)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {perms.isFullGroupManager && <option value="GROUP">عام للفوج</option>}
                    <option value="TROOP">خاص بالفرقة</option>
                    <option value="PATROL">خاص بالطليعة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">المكان</label>
                  <input
                    value={actLoc}
                    onChange={(e) => setActLoc(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  />
                </div>
              </div>
              {(actScope !== 'GROUP' && perms.isFullGroupManager) || (actScope === 'PATROL' && perms.canManageEvents) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {perms.isFullGroupManager && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">الفرقة</label>
                      <select
                        value={actTroopId}
                        onChange={(e) => setActTroopId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                      >
                        {data.troops.map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {actScope === 'PATROL' && perms.canManageEvents && (
                    <div>
                      <label className="block text-xs font-semibold mb-1">الطليعة</label>
                      <select
                        value={actPatrolId}
                        onChange={(e) => setActPatrolId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                      >
                        {data.patrols
                          .filter((p) => !actTroopId || p.troopId === actTroopId)
                          .map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : null}
              <div>
                <label className="block text-xs font-semibold mb-1">التفاصيل</label>
                <textarea
                  rows={2}
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <TargetMembersPicker
                members={data.members}
                scope={actScope}
                troopId={actScope === 'GROUP' ? null : actTroopId || data.user.troopId || null}
                patrolId={actScope === 'PATROL' ? actPatrolId || data.user.patrolId || null : null}
                selectedIds={actTargetMemberIds}
                onChange={setActTargetMemberIds}
              />
              <button
                type="submit"
                disabled={savingAct}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingAct && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>حفظ النشاط</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Announcement Modal */}
      {showCreateAnn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setShowCreateAnn(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">نشر إعلان جديد</h2>
              <button type="button" onClick={() => setShowCreateAnn(false)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAnnouncement} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان الإعلان *</label>
                <input
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">الأولوية</label>
                  <select
                    value={annPriority}
                    onChange={(e) => setAnnPriority(e.target.value as AnnouncementPriority)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    <option value="NORMAL">عادي</option>
                    <option value="IMPORTANT">مهم</option>
                    <option value="URGENT">عاجل</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">النطاق</label>
                  <select
                    value={annScope}
                    onChange={(e) => setAnnScope(e.target.value as ScopeType)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {perms.isFullGroupManager && <option value="GROUP">عام للفوج</option>}
                    <option value="TROOP">خاص بالفرقة</option>
                    <option value="PATROL">خاص بالطليعة</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نص الإعلان *</label>
                <textarea
                  required
                  rows={4}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingAnn}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingAnn && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>نشر الإعلان</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
