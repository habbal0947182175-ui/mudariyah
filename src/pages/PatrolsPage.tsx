import { useState } from 'react';
import { Loader2, Plus, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload } from '../shared/types.ts';
import { getPermissions, isMemberInPatrol, ROLE_LABELS } from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { PhotoUploadButton } from '../components/PhotoUploadButton.tsx';

interface PatrolsPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onSelectMember: (id: string) => void;
  onOpenRolesPage: () => void;
  onZoomImage: (src: string, title: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function PatrolsPage({
  data,
  isOnline,
  onSelectMember,
  onOpenRolesPage,
  onZoomImage,
  onRefresh,
  onToast,
}: PatrolsPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const [showCreate, setShowCreate] = useState(false);
  const [troopId, setTroopId] = useState(data.user.troopId || data.troops[0]?.id || '');
  const [name, setName] = useState('');
  const [motto, setMotto] = useState('');
  const [saving, setSaving] = useState(false);

  const memberMap = new Map(data.members.map((m) => [m.id, m]));
  const troopMap = new Map(data.troops.map((t) => [t.id, t]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إنشاء طليعة جديدة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createPatrol({ troopId, name: name.trim(), motto: motto.trim() });
      setShowCreate(false);
      setName('');
      setMotto('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم إنشاء الطليعة.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إنشاء الطليعة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">الطلائع</h1>
          <p className="text-xs text-[#707974] mt-1">
            عرض الطلائع وأعضائها وشعاراتها وقياداتها.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {perms.canManagePatrolRoles && (
            <button
              type="button"
              onClick={onOpenRolesPage}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-lg border border-[#143D2B] text-[#143D2B] text-xs font-semibold hover:bg-[#E8EFEA] cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>تعيين قيادات الطلائع</span>
            </button>
          )}
          {perms.canManagePatrolRoles && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة طليعة</span>
            </button>
          )}
        </div>
      </div>

      {data.patrols.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center text-sm text-[#707974]">
          لا توجد طلائع متاحة ضمن نطاقك حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {data.patrols.map((patrol) => {
            const pMembers = data.members.filter((m) => isMemberInPatrol(m, patrol.id));
            const tName = troopMap.get(patrol.troopId)?.name || '';
            const canUpload =
              perms.isFullGroupManager ||
              ((data.user.role === 'TROOP_LEADER' || data.user.role === 'VICE_LEADER') &&
                data.user.troopId === patrol.troopId);

            return (
              <article
                key={patrol.id}
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-[#E8EFEA] overflow-hidden">
                  <EntityImage
                    src={patrol.photoUrl}
                    alt={patrol.name}
                    kind="PATROL"
                    className="w-full h-full rounded-none"
                    onZoom={patrol.photoUrl ? () => onZoomImage(patrol.photoUrl!, patrol.name) : undefined}
                  />
                  {canUpload && (
                    <div className="absolute bottom-3 left-3">
                      <PhotoUploadButton
                        targetType="PATROL"
                        targetId={patrol.id}
                        isOnline={isOnline}
                        label="صورة الطليعة"
                        onUploaded={async () => {
                          await onRefresh();
                          onToast('تم تحديث صورة الطليعة.');
                        }}
                        onError={(msg) => onToast(msg, 'error')}
                      />
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <p className="text-xs text-[#707974]">
                      {tName} · {pMembers.length} عضو
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#161B18] mt-0.5">{patrol.name}</h2>
                    {patrol.motto && <p className="text-xs text-[#515A55] mt-1">«{patrol.motto}»</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-3 border-t border-[#EFEDE7]">
                    <div>
                      <span className="text-[#707974]">العريف: </span>
                      <span className="font-semibold text-[#161B18]">
                        {patrol.leaderId ? memberMap.get(patrol.leaderId)?.fullName || '—' : 'غير معيّن'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#707974]">نائب العريف: </span>
                      <span className="font-semibold text-[#161B18]">
                        {patrol.viceLeaderId ? memberMap.get(patrol.viceLeaderId)?.fullName || '—' : 'غير معيّن'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#707974]">أمين السر: </span>
                      <span className="font-semibold text-[#161B18]">
                        {patrol.secretaryId ? memberMap.get(patrol.secretaryId)?.fullName || '—' : 'غير معيّن'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#707974]">المحاسب: </span>
                      <span className="font-semibold text-[#161B18]">
                        {patrol.treasurerId ? memberMap.get(patrol.treasurerId)?.fullName || '—' : 'غير معيّن'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EFEDE7] divide-y divide-[#F6F5F1]">
                    {pMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMember(m.id)}
                        className="w-full py-2 flex items-center justify-between text-xs hover:text-[#143D2B] cursor-pointer"
                      >
                        <span className="font-semibold">{m.fullName}</span>
                        <span className="text-[#707974]">{ROLE_LABELS[m.role]}</span>
                      </button>
                    ))}
                  </div>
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
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">إضافة طليعة جديدة</h2>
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
                <label className="block text-xs font-semibold mb-1">الفرقة التابعة لها *</label>
                <select
                  required
                  value={troopId}
                  disabled={data.user.role === 'TROOP_LEADER'}
                  onChange={(e) => setTroopId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60"
                >
                  {data.troops.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">اسم الطليعة *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  placeholder="مثال: طليعة الليث"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">شعار الطليعة</label>
                <input
                  value={motto}
                  onChange={(e) => setMotto(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>إنشاء الطليعة</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
