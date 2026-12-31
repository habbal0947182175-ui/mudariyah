import { useState } from 'react';
import { ArrowRight, KeyRound, Loader2, Plus, RotateCcw, Save, Trash2, UserMinus } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, MemberAssignment, Role, ScoutStage } from '../shared/types.ts';
import {
  ALL_ROLES,
  ALL_STAGES,
  ATTENDANCE_LABELS,
  getMemberAssignments,
  getPermissions,
  MUSIC_LEVEL_LABELS,
  ROLE_LABELS,
  STAGE_LABELS,
} from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { PhotoUploadButton } from '../components/PhotoUploadButton.tsx';
import { MemberQRCode } from '../components/MemberQRCode.tsx';

interface MemberDetailPageProps {
  data: BootstrapPayload;
  memberId: string;
  isOnline: boolean;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onZoomImage: (src: string, title: string) => void;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function MemberDetailPage({
  data,
  memberId,
  isOnline,
  onBack,
  onRefresh,
  onZoomImage,
  onToast,
}: MemberDetailPageProps) {
  const member =
    data.members.find((m) => m.id === memberId) ||
    (data.dismissedMembers || []).find((m) => m.id === memberId);
  const perms = getPermissions(data.user.role, data.user.stage);

  const [fullName, setFullName] = useState(member?.fullName || '');
  const [role, setRole] = useState<Role>(member?.role || 'MEMBER');
  const [stage, setStage] = useState<ScoutStage>(member?.stage || 'FITYAN');
  const [troopId, setTroopId] = useState<string>(member?.troopId || '');
  const [patrolId, setPatrolId] = useState<string>(member?.patrolId || '');
  const [phone, setPhone] = useState(member?.phone || '');
  const [guardianName, setGuardianName] = useState(member?.guardianName || '');
  const [guardianPhone, setGuardianPhone] = useState(member?.guardianPhone || '');
  const [notes, setNotes] = useState(member?.notes || '');
  const [saving, setSaving] = useState(false);

  const [resetPwd, setResetPwd] = useState('');
  const [resetting, setResetting] = useState(false);

  const [showDismiss, setShowDismiss] = useState(false);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissing, setDismissing] = useState(false);
  const [reinstating, setReinstating] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [newAssignTroopId, setNewAssignTroopId] = useState<string>(data.troops[0]?.id || '');
  const [newAssignPatrolId, setNewAssignPatrolId] = useState<string>('');
  const [newAssignRole, setNewAssignRole] = useState<Role>('MEMBER');
  const [newAssignTitle, setNewAssignTitle] = useState<string>('');
  const [savingAssignments, setSavingAssignments] = useState(false);

  if (!member) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center">
        <p className="text-sm text-[#515A55]">لم يتم العثور على هذا العضو ضمن نطاق صلاحياتك.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold cursor-pointer"
        >
          العودة إلى قائمة الأعضاء
        </button>
      </div>
    );
  }

  const isDismissed = !member.active || member.status === 'DISMISSED';
  const troop = data.troops.find((t) => t.id === member.troopId);
  const patrol = data.patrols.find((p) => p.id === member.patrolId);
  const canEdit =
    perms.isOwner ||
    perms.isFullGroupManager ||
    data.user.id === member.id ||
    (data.user.role === 'TROOP_LEADER' && member.troopId === data.user.troopId);

  const canUpload =
    perms.isOwner ||
    perms.isFullGroupManager ||
    data.user.id === member.id ||
    ((data.user.role === 'TROOP_LEADER' || data.user.role === 'VICE_LEADER') &&
      member.troopId === data.user.troopId);

  const meetMap = new Map(data.meetings.map((m) => [m.id, m]));
  const actMap = new Map(data.activities.map((a) => [a.id, a]));
  const meetHistory = data.meetingAttendance.filter((a) => a.memberId === member.id);
  const actHistory = data.activityAttendance.filter((a) => a.memberId === member.id);
  const combinedHistory = [...meetHistory, ...actHistory].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('تعديل بيانات العضو والصلاحيات يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.updateMember(member.id, {
        fullName: fullName.trim(),
        role: perms.canManageRoles ? role : undefined,
        stage: perms.isOwner || perms.isFullGroupManager ? stage : undefined,
        troopId: perms.isOwner || perms.isFullGroupManager ? troopId || null : undefined,
        patrolId: perms.isOwner || perms.isFullGroupManager || data.user.role === 'TROOP_LEADER' ? patrolId || null : undefined,
        phone: phone.trim(),
        guardianName: guardianName.trim(),
        guardianPhone: guardianPhone.trim(),
        notes: notes.trim(),
      });
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم تحديث بيانات العضو.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDismiss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('فصل العضو يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setDismissing(true);
    try {
      await api.dismissMember(member.id, dismissReason.trim());
      setShowDismiss(false);
      setDismissReason('');
      await onRefresh();
      onToast('تم فصل العضو من الفوج وإيقاف حسابه.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر فصل العضو.', 'error');
    } finally {
      setDismissing(false);
    }
  };

  const handleReinstate = async () => {
    if (!isOnline) {
      onToast('إعادة التفعيل تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setReinstating(true);
    try {
      await api.reinstateMember(member.id);
      await onRefresh();
      onToast('تم إعادة تفعيل العضو وإعادته إلى القوائم النشطة.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إعادة التفعيل.', 'error');
    } finally {
      setReinstating(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إعادة تعيين كلمة المرور تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setResetting(true);
    try {
      await api.resetMemberPassword(member.id, resetPwd);
      setResetPwd('');
      onToast('تم إعادة تعيين كلمة مرور العضو وإلغاء جلساته السابقة.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إعادة تعيين كلمة المرور.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async () => {
    if (!isOnline) {
      onToast('حذف العضو نهائياً يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setDeleting(true);
    try {
      await api.deleteMember(member.id);
      await onRefresh();
      onToast('تم حذف العضو نهائياً من النظام.');
      onBack();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف العضو.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const currentAssignments: MemberAssignment[] = getMemberAssignments(member);
  const canManageMultiRoles = perms.isOwner || perms.isFullGroupManager;
  const assignableTroops = perms.isOwner
    ? data.troops
    : data.troops.filter((t) => t.category !== 'MUSIC' && !t.isIndependent && t.stage !== 'MUSIC');

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إضافة دور أو عضوية جديدة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    if (!newAssignTroopId) return;
    setSavingAssignments(true);
    try {
      const next: MemberAssignment[] = [
        ...currentAssignments,
        {
          troopId: newAssignTroopId,
          patrolId: newAssignPatrolId || null,
          role: newAssignRole,
          title: newAssignTitle.trim() || undefined,
        },
      ];
      await api.updateMember(member.id, { memberships: next });
      setNewAssignPatrolId('');
      setNewAssignTitle('');
      await onRefresh();
      onToast('تمت إضافة الدور والعضوية للعضو بنجاح.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة الدور.', 'error');
    } finally {
      setSavingAssignments(false);
    }
  };

  const handleRemoveAssignment = async (index: number) => {
    if (!isOnline) {
      onToast('تعديل الأدوار يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSavingAssignments(true);
    try {
      const next = currentAssignments.filter((_, i) => i !== index);
      await api.updateMember(member.id, { memberships: next });
      await onRefresh();
      onToast('تمت إزالة الدور من العضو.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إزالة الدور.', 'error');
    } finally {
      setSavingAssignments(false);
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#515A55] hover:text-[#143D2B] cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>العودة إلى قائمة الأعضاء</span>
      </button>

      {isDismissed && (
        <div className="p-4 rounded-xl bg-[#FEE2E2]/80 border border-[#FCA5A5] text-xs text-[#991B1B] space-y-1">
          <p className="font-bold">هذا العضو مفصول حالياً من الفوج ولا يستطيع تسجيل الدخول.</p>
          {member.dismissedReason && <p>السبب: {member.dismissedReason}</p>}
          {member.dismissedAt && (
            <p className="font-mono-num">تاريخ الفصل: {member.dismissedAt.slice(0, 10)}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[#E2DFD7]">
              <EntityImage
                src={member.photoUrl}
                alt={member.fullName}
                fallbackLabel={member.fullName}
                className="w-24 h-24 rounded-2xl border border-[#E2DFD7]"
                onZoom={member.photoUrl ? () => onZoomImage(member.photoUrl!, member.fullName) : undefined}
              />
              <div className="space-y-1 flex-1 min-w-0">
                <h1 className="font-display text-2xl font-extrabold text-[#161B18]">{member.fullName}</h1>
                <p className="text-xs text-[#515A55]">
                  {ROLE_LABELS[member.role]} · {STAGE_LABELS[member.stage]}
                  {troop ? ` · ${troop.name}` : ''}
                  {patrol ? ` · ${patrol.name}` : ''}
                </p>
                <p className="text-xs text-[#707974] font-mono-num">
                  رقم العضوية: {member.membershipNumber} · تاريخ الانتساب: {member.joinDate}
                </p>
                {(member.scoutRank || member.jobTitle) && (
                  <p className="text-xs text-[#2A332E]">
                    {member.scoutRank ? `الرتبة: ${member.scoutRank}` : ''}
                    {member.scoutRank && member.jobTitle ? ' · ' : ''}
                    {member.jobTitle ? `الصفة: ${member.jobTitle}` : ''}
                  </p>
                )}
                {member.inMusicTeam && (
                  <p className="text-xs text-[#7A5410] font-medium">
                    عضو في الفريق الموسيقي المستقل
                    {member.musicRole ? ` (${ROLE_LABELS[member.musicRole]})` : ''}
                    {member.musicInstrument ? ` · الآلة: ${member.musicInstrument}` : ''}
                    {member.musicLevel
                      ? ` · ${MUSIC_LEVEL_LABELS[member.musicLevel] || member.musicLevel}`
                      : ''}
                  </p>
                )}
                {canUpload && (
                  <div className="pt-2">
                    <PhotoUploadButton
                      targetType="MEMBER"
                      targetId={member.id}
                      isOnline={isOnline}
                      label={member.photoUrl ? 'تغيير الصورة' : 'رفع صورة للعضو'}
                      onUploaded={async () => {
                        await onRefresh();
                        onToast('تم تحديث صورة العضو بنجاح.');
                      }}
                      onError={(msg) => onToast(msg, 'error')}
                    />
                  </div>
                )}
              </div>
            </div>

            {canEdit ? (
              <form onSubmit={handleSave} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">الاسم الكامل</label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">الدور / الصلاحية</label>
                    <select
                      value={role}
                      disabled={!perms.canManageRoles || (member.role === 'OWNER' && !perms.isOwner)}
                      onChange={(e) => setRole(e.target.value as Role)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60 focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">المرحلة / الفريق</label>
                    <select
                      value={stage}
                      disabled={!perms.isOwner && !perms.isFullGroupManager}
                      onChange={(e) => setStage(e.target.value as ScoutStage)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60 focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      {(perms.isOwner ? ALL_STAGES : ALL_STAGES.filter((s) => s !== 'MUSIC')).map((s) => (
                        <option key={s} value={s}>
                          {STAGE_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">الفرقة</label>
                    <select
                      value={troopId}
                      disabled={!perms.isOwner && !perms.isFullGroupManager}
                      onChange={(e) => {
                        setTroopId(e.target.value);
                        setPatrolId('');
                      }}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60 focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      <option value="">قيادة الفوج</option>
                      {data.troops.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.category === 'MUSIC' ? `${t.name} (مستقل)` : t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">الطليعة</label>
                    <select
                      value={patrolId}
                      disabled={!perms.isOwner && !perms.isFullGroupManager && data.user.role !== 'TROOP_LEADER'}
                      onChange={(e) => setPatrolId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60 focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      <option value="">بدون طليعة</option>
                      {data.patrols
                        .filter((p) => !troopId || p.troopId === troopId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">رقم الهاتف</label>
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      dir="ltr"
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">اسم ولي الأمر</label>
                    <input
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">هاتف ولي الأمر</label>
                    <input
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      dir="ltr"
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">ملاحظات</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving || !isOnline}
                  className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>حفظ التعديلات</span>
                </button>
              </form>
            ) : (
              <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[#707974]">الهاتف</dt>
                  <dd className="font-mono-num font-medium mt-0.5">{member.phone || 'غير مسجل'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#707974]">ولي الأمر</dt>
                  <dd className="font-medium mt-0.5">
                    {member.guardianName || 'غير مسجل'}
                    {member.guardianPhone ? ` (${member.guardianPhone})` : ''}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Multi-Role Memberships */}
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-4">
            <div className="pb-3 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold text-[#161B18]">
                الأدوار والعضويات في الفوج ({currentAssignments.length})
              </h2>
              <p className="text-xs text-[#707974] mt-0.5">
                يمكن للعضو الواحد أن يكون عضواً في فرقة وطليعة، وقائداً أو مساعد قائد أو مدرباً في فرقة أخرى بنفس الوقت.
              </p>
            </div>

            {currentAssignments.length === 0 ? (
              <p className="text-xs text-[#707974] py-2">لا توجد أدوار مسندة بعد.</p>
            ) : (
              <div className="divide-y divide-[#EFEDE7]">
                {currentAssignments.map((a, idx) => {
                  const tObj = data.troops.find((t) => t.id === a.troopId);
                  const pObj = a.patrolId ? data.patrols.find((p) => p.id === a.patrolId) : null;
                  const canRemoveThis =
                    canManageMultiRoles &&
                    (perms.isOwner || (tObj?.category !== 'MUSIC' && tObj?.stage !== 'MUSIC'));
                  return (
                    <div key={`${a.troopId}-${a.patrolId || 'none'}-${a.role}-${idx}`} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#161B18]">
                          {ROLE_LABELS[a.role]}
                          <span className="text-[#707974] font-normal"> · </span>
                          <span className="text-[#143D2B]">{tObj?.name || a.troopId}</span>
                          {pObj ? (
                            <span className="text-[#515A55] font-normal"> · {pObj.name}</span>
                          ) : null}
                        </p>
                        {a.title && <p className="text-xs text-[#707974] mt-0.5">{a.title}</p>}
                      </div>
                      {canRemoveThis && (
                        <button
                          type="button"
                          disabled={savingAssignments || !isOnline}
                          onClick={() => handleRemoveAssignment(idx)}
                          className="text-xs text-[#B91C1C] hover:underline font-medium shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {canManageMultiRoles && assignableTroops.length > 0 && (
              <form onSubmit={handleAddAssignment} className="pt-4 border-t border-[#EFEDE7] space-y-3">
                <p className="text-xs font-bold text-[#2A332E]">إضافة دور أو عضوية إضافية</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <select
                    value={newAssignTroopId}
                    onChange={(e) => {
                      setNewAssignTroopId(e.target.value);
                      setNewAssignPatrolId('');
                    }}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                  >
                    {assignableTroops.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.category === 'MUSIC' ? `${t.name} (مستقل)` : t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newAssignPatrolId}
                    onChange={(e) => setNewAssignPatrolId(e.target.value)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                  >
                    <option value="">بدون طليعة</option>
                    {data.patrols
                      .filter((p) => p.troopId === newAssignTroopId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <select
                    value={newAssignRole}
                    onChange={(e) => setNewAssignRole(e.target.value as Role)}
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                  >
                    {ALL_ROLES.filter((r) => perms.isOwner || (r !== 'OWNER' && r !== 'ADMIN')).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newAssignTitle}
                    onChange={(e) => setNewAssignTitle(e.target.value)}
                    placeholder="وصف الدور (اختياري)"
                    className="min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingAssignments || !isOnline}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
                >
                  {savingAssignments ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>إضافة الدور</span>
                </button>
              </form>
            )}
          </section>

          {/* Attendance History */}
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-[#161B18] pb-3 border-b border-[#E2DFD7]">
              سجل الحضور ({combinedHistory.length})
            </h2>
            {combinedHistory.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#707974]">لا توجد سجلات حضور لهذا العضو بعد.</p>
            ) : (
              <div className="divide-y divide-[#EFEDE7]">
                {combinedHistory.slice(0, 15).map((rec) => {
                  const title =
                    rec.kind === 'MEETING'
                      ? meetMap.get(rec.eventId)?.title || 'اجتماع'
                      : actMap.get(rec.eventId)?.title || 'نشاط';
                  return (
                    <div key={rec.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#161B18] truncate">{title}</p>
                        <p className="text-xs text-[#707974] mt-0.5">
                          {rec.kind === 'MEETING' ? 'اجتماع' : 'نشاط'} ·{' '}
                          {rec.recordedVia === 'QR' ? 'مسح QR' : 'يدوي'}
                          {rec.excuseReason ? ` · السبب: ${rec.excuseReason}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold shrink-0 ${
                          rec.status === 'PRESENT'
                            ? 'text-[#15803D]'
                            : rec.status === 'EXCUSED'
                              ? 'text-[#B45309]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {ATTENDANCE_LABELS[rec.status]}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sensitive Admin Actions: Reset Password / Dismiss / Reinstate / Permanent Delete */}
          {(perms.canResetPasswords || perms.canDismissMembers) && member.role !== 'OWNER' && member.id !== data.user.id && (
            <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-[#E2DFD7]">
                <KeyRound className="w-4 h-4 text-[#B8862D]" />
                <h3 className="font-display text-base font-bold text-[#161B18]">
                  إدارة الحساب والفصل والحذف (يتطلب اتصالاً بالإنترنت)
                </h3>
              </div>

              {perms.canResetPasswords && (
                <form onSubmit={handleResetPassword} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetPwd}
                    onChange={(e) => setResetPwd(e.target.value)}
                    placeholder="كلمة مرور مؤقتة جديدة (6 أحرف+)"
                    className="flex-1 min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={resetting || !isOnline}
                    className="px-4 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {resetting ? 'جارٍ التعيين...' : 'إعادة تعيين كلمة المرور'}
                  </button>
                </form>
              )}

              {/* Dismiss or Reinstate */}
              {perms.canDismissMembers && (
                <div className="pt-4 border-t border-[#EFEDE7] space-y-3">
                  {isDismissed ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#515A55]">
                        إعادة هذا العضو إلى القوائم النشطة والسماح له بتسجيل الدخول مجدداً.
                      </p>
                      <button
                        type="button"
                        disabled={!isOnline || reinstating}
                        onClick={handleReinstate}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{reinstating ? 'جارٍ التفعيل...' : 'إعادة تفعيل العضو'}</span>
                      </button>
                    </div>
                  ) : !showDismiss ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#707974]">
                        فصل العضو من الفوج مع حفظ سجل حضوره وتاريخ انتقالاته.
                      </p>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => setShowDismiss(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FDBA74] text-[#9A3412] text-xs font-semibold hover:bg-[#FFEDD5] disabled:opacity-50 cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>فصل من الفوج</span>
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleDismiss} className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FDBA74] space-y-3">
                      <label className="block text-xs font-bold text-[#9A3412]">سبب الفصل من الفوج *</label>
                      <textarea
                        required
                        minLength={3}
                        rows={2}
                        value={dismissReason}
                        onChange={(e) => setDismissReason(e.target.value)}
                        className="w-full p-2.5 rounded-lg border border-[#FDBA74] bg-white text-xs focus:outline-none"
                        placeholder="أدخل سبب الفصل..."
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowDismiss(false)}
                          className="px-3 py-1.5 text-xs font-medium text-[#515A55] cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          disabled={dismissing || !isOnline}
                          className="px-3.5 py-1.5 rounded-lg bg-[#9A3412] text-white text-xs font-semibold cursor-pointer"
                        >
                          {dismissing ? 'جارٍ الفصل...' : 'تأكيد الفصل'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Permanent Delete */}
              {perms.canDeleteMembers && (
                <div className="pt-4 border-t border-[#EFEDE7] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#707974]">
                    حذف العضو نهائياً من النظام (لا يمكن التراجع).
                  </p>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2]/60 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف نهائي</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 text-xs font-medium text-[#515A55] cursor-pointer"
                      >
                        تراجع
                      </button>
                      <button
                        type="button"
                        disabled={deleting || !isOnline}
                        onClick={handleDelete}
                        className="px-3.5 py-2 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] cursor-pointer"
                      >
                        {deleting ? 'جارٍ الحذف...' : 'تأكيد الحذف النهائي'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#E2DFD7] rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-[#161B18] mb-5 text-center">
            بطاقة QR الخاصة بالعضو
          </h2>
          <MemberQRCode member={member} troopName={troop?.name} patrolName={patrol?.name} />
        </aside>
      </div>
    </div>
  );
}
