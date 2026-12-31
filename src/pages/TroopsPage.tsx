import { useState } from 'react';
import { Loader2, Music, Plus, Settings2, Users, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, ScoutStage, TroopCategory } from '../shared/types.ts';
import {
  getMemberRoleInTroop,
  getPermissions,
  isMemberInTroop,
  MUSIC_LEVEL_LABELS,
  NINE_SCOUT_STAGES,
  ROLE_LABELS,
  STAGE_LABELS,
} from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { PhotoUploadButton } from '../components/PhotoUploadButton.tsx';

interface TroopsPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onSelectMember: (id: string) => void;
  onOpenManageStructure?: () => void;
  onZoomImage: (src: string, title: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function TroopsPage({
  data,
  isOnline,
  onSelectMember,
  onOpenManageStructure,
  onZoomImage,
  onRefresh,
  onToast,
}: TroopsPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);

  const scoutTroops = data.troops.filter((t) => t.category !== 'MUSIC' && !t.isIndependent && t.stage !== 'MUSIC');
  const musicTeams = data.troops.filter((t) => t.category === 'MUSIC' || t.isIndependent || t.stage === 'MUSIC');

  const [activeTab, setActiveTab] = useState<'SCOUT' | 'MUSIC'>(
    scoutTroops.length === 0 && musicTeams.length > 0 ? 'MUSIC' : 'SCOUT'
  );
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [stage, setStage] = useState<ScoutStage>('FITYAN');
  const [category, setCategory] = useState<TroopCategory>('SCOUT');
  const [meetingDay, setMeetingDay] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const memberMap = new Map(data.members.map((m) => [m.id, m]));
  const displayedTroops = activeTab === 'MUSIC' ? musicTeams : scoutTroops;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إنشاء فرقة جديدة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createTroop({
        name: name.trim(),
        stage: category === 'MUSIC' ? 'MUSIC' : stage,
        category,
        meetingDay: meetingDay.trim(),
        description: description.trim(),
      });
      setShowCreate(false);
      setName('');
      setMeetingDay('');
      setDescription('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم إنشاء الفرقة.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إنشاء الفرقة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">الفرق الكشفية</h1>
          <p className="text-xs text-[#707974] mt-1">
            الفرق الكشفية التسع المعتمدة في الفوج الأول – المضرية، مع قسم مستقل تماماً للفريق الموسيقي.
          </p>
        </div>
        {(perms.isOwner || perms.canManageAllTroops) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenManageStructure && (
              <button
                type="button"
                onClick={onOpenManageStructure}
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-white border border-[#D4D0C6] text-[#143D2B] text-sm font-semibold hover:bg-[#F1EFEA] cursor-pointer shrink-0"
              >
                <Settings2 className="w-4 h-4" />
                <span>إدارة الفرق والطلائع</span>
              </button>
            )}
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                setCategory(activeTab);
                setShowCreate(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة فرقة</span>
            </button>
          </div>
        )}
      </div>

      {/* Distinct tabs separating the 9 Scout Troops from the Independent Music Team */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFEDE7] border border-[#E2DFD7]">
          <button
            type="button"
            onClick={() => setActiveTab('SCOUT')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
              activeTab === 'SCOUT' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
            }`}
          >
            الفرق الكشفية ({scoutTroops.length})
          </button>
          {(musicTeams.length > 0 || perms.isOwner || data.user.inMusicTeam) && (
            <button
              type="button"
              onClick={() => setActiveTab('MUSIC')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                activeTab === 'MUSIC' ? 'bg-white text-[#7A5410] shadow-xs' : 'text-[#515A55]'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>الفريق الموسيقي (مستقل)</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'MUSIC' && (
        <div className="p-4 rounded-xl bg-[#FDF9F0] border border-[#E9D7B2] text-xs text-[#6B4F19] leading-relaxed">
          <strong>ملاحظة:</strong> الفريق الموسيقي وحدة مستقلة تماماً عن الفرق الكشفية التسع؛ له أعضاؤه واجتماعاته وصلاحياته المنفصلة، ولا يملك قادة الفرق الكشفية صلاحية الوصول إلى بياناته (صلاحية الإشراف الكامل محصورة بمالك الفوج وقائد الفريق الموسيقي).
        </div>
      )}

      {displayedTroops.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-12 text-center text-sm text-[#707974]">
          لا توجد فرق متاحة ضمن هذا القسم حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedTroops.map((troop) => {
            const isMusic = troop.category === 'MUSIC' || troop.isIndependent || troop.stage === 'MUSIC';
            const troopMembers = data.members.filter((m) => isMemberInTroop(m, troop.id));
            const troopPatrols = data.patrols.filter((p) => p.troopId === troop.id);
            const leader = troop.leaderId ? memberMap.get(troop.leaderId) : null;
            const vice = troop.viceLeaderId ? memberMap.get(troop.viceLeaderId) : null;
            const assistant = troop.assistantLeaderId ? memberMap.get(troop.assistantLeaderId) : null;
            const musicTrainers = isMusic
              ? troopMembers.filter((m) => m.musicRole === 'TRAINER')
              : [];
            const canUpload =
              perms.isOwner ||
              (!isMusic && perms.isFullGroupManager) ||
              ((data.user.role === 'TROOP_LEADER' || data.user.role === 'VICE_LEADER') &&
                data.user.troopId === troop.id);

            return (
              <article
                key={troop.id}
                className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-[#E8EFEA] overflow-hidden">
                  <EntityImage
                    src={troop.photoUrl}
                    alt={troop.name}
                    kind="TROOP"
                    className="w-full h-full rounded-none"
                    onZoom={troop.photoUrl ? () => onZoomImage(troop.photoUrl!, troop.name) : undefined}
                  />
                  {canUpload && (
                    <div className="absolute bottom-2.5 left-2.5">
                      <PhotoUploadButton
                        targetType="TROOP"
                        targetId={troop.id}
                        isOnline={isOnline}
                        label="صورة"
                        onUploaded={async () => {
                          await onRefresh();
                          onToast('تم تحديث صورة الفرقة.');
                        }}
                        onError={(msg) => onToast(msg, 'error')}
                      />
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col gap-3.5">
                  <div>
                    <p className="text-xs font-medium text-[#707974]">
                      {troop.category === 'MUSIC' ? 'وحدة مستقلة' : STAGE_LABELS[troop.stage]}
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono-num">{troopMembers.length}</span> عضو
                      {troop.category !== 'MUSIC' ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono-num">{troopPatrols.length}</span> طليعة
                        </>
                      ) : null}
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#161B18] mt-1">{troop.name}</h2>
                    {troop.meetingDay && (
                      <p className="text-[11px] text-[#707974] mt-0.5">{troop.meetingDay}</p>
                    )}
                    {troop.description && (
                      <p className="text-xs text-[#515A55] mt-1.5 leading-relaxed line-clamp-2">
                        {troop.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs pt-3 border-t border-[#EFEDE7]">
                    <div>
                      <span className="text-[#707974] block">القائد</span>
                      <span className="font-bold text-[#161B18] mt-0.5 block truncate">
                        {leader?.fullName || 'غير معيّن'}
                      </span>
                    </div>
                    {isMusic ? (
                      <div>
                        <span className="text-[#707974] block">المدربون</span>
                        <span className="font-bold text-[#161B18] mt-0.5 block truncate">
                          {musicTrainers.length > 0
                            ? musicTrainers.map((t) => t.fullName).join('، ')
                            : 'غير معيّن'}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <span className="text-[#707974] block">نائب القائد</span>
                        <span className="font-bold text-[#161B18] mt-0.5 block truncate">
                          {vice?.fullName || 'غير معيّن'}
                        </span>
                      </div>
                    )}
                    {!isMusic && assistant && (
                      <div className="col-span-2 pt-1">
                        <span className="text-[#707974]">مساعد القائد: </span>
                        <span className="font-bold text-[#161B18]">{assistant.fullName}</span>
                      </div>
                    )}
                  </div>

                  {troopMembers.length > 0 && (
                    <div className="pt-3 border-t border-[#EFEDE7]">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#515A55] mb-1.5">
                        {isMusic ? <Music className="w-3.5 h-3.5 text-[#7A5410]" /> : <Users className="w-3.5 h-3.5" />}
                        <span>{isMusic ? `العازفون والأعضاء (${troopMembers.length})` : 'الأعضاء'}</span>
                      </div>
                      {isMusic ? (
                        <div className="max-h-56 overflow-y-auto divide-y divide-[#F3F1EC] text-xs pr-0.5">
                          {troopMembers.map((m) => {
                            const levelLabel = m.musicLevel ? MUSIC_LEVEL_LABELS[m.musicLevel] || m.musicLevel : '';
                            return (
                              <div key={m.id} className="py-1.5 flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => onSelectMember(m.id)}
                                  className="text-[#143D2B] hover:underline font-medium cursor-pointer text-right truncate"
                                >
                                  {m.fullName}
                                  {m.musicRole === 'TROOP_LEADER' ? ' (قائد)' : m.musicRole === 'TRAINER' ? ' (مدرب)' : ''}
                                </button>
                                <span className="text-[11px] text-[#707974] shrink-0">
                                  {m.musicInstrument || '—'}
                                  {levelLabel ? ` · ${levelLabel}` : ''}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                          {troopMembers.slice(0, 8).map((m) => {
                            const rInTroop = getMemberRoleInTroop(m, troop.id);
                            const isLeaderInTroop =
                              rInTroop &&
                              ['TROOP_LEADER', 'VICE_LEADER', 'ASSISTANT_LEADER', 'TRAINER'].includes(rInTroop);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => onSelectMember(m.id)}
                                className="text-[#143D2B] hover:underline font-medium cursor-pointer"
                              >
                                {m.fullName}
                                {isLeaderInTroop ? ` (${ROLE_LABELS[rInTroop]})` : ''}
                              </button>
                            );
                          })}
                          {troopMembers.length > 8 && (
                            <span className="text-[#707974] font-mono-num">
                              +{troopMembers.length - 8}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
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
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold">إضافة فرقة جديدة</h2>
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
                <label className="block text-xs font-semibold mb-1">اسم الفرقة *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              {perms.isOwner && (
                <div>
                  <label className="block text-xs font-semibold mb-1">التصنيف</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TroopCategory)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    <option value="SCOUT">فرقة كشفية</option>
                    <option value="MUSIC">وحدة مستقلة (الفريق الموسيقي)</option>
                  </select>
                </div>
              )}
              {category === 'SCOUT' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">المرحلة الكشفية</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as ScoutStage)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {NINE_SCOUT_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold mb-1">موعد اللقاء الأسبوعي</label>
                <input
                  value={meetingDay}
                  onChange={(e) => setMeetingDay(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  placeholder="الجمعة 4:00 مساءً"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">وصف مختصر</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>إنشاء الفرقة</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
