import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, PublicMember, Role, ScoutStage } from '../shared/types.ts';
import {
  ALL_ROLES,
  ALL_STAGES,
  getMemberAssignments,
  getPermissions,
  isMemberInPatrol,
  isMemberInTroop,
  memberMatchesRole,
  ROLE_LABELS,
  STAGE_LABELS,
} from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';

interface MembersPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onSelectMember: (memberId: string) => void;
  onZoomImage: (src: string, title: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function MembersPage({
  data,
  isOnline,
  onSelectMember,
  onZoomImage,
  onRefresh,
  onToast,
}: MembersPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const dismissedList = data.dismissedMembers || [];

  const [viewTab, setViewTab] = useState<'ACTIVE' | 'DISMISSED'>('ACTIVE');
  const [query, setQuery] = useState('');
  const [troopFilter, setTroopFilter] = useState('ALL');
  const [patrolFilter, setPatrolFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [showCreate, setShowCreate] = useState(false);
  const [dismissTarget, setDismissTarget] = useState<PublicMember | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissing, setDismissing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PublicMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reinstatingId, setReinstatingId] = useState<string | null>(null);

  // Create form state
  const [membershipNumber, setMembershipNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('MEMBER');
  const [stage, setStage] = useState<ScoutStage>('FITYAN');
  const [troopId, setTroopId] = useState<string>(data.user.troopId || data.troops[0]?.id || '');
  const [patrolId, setPatrolId] = useState<string>('');
  const [phone, setPhone] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const troopMap = useMemo(() => new Map(data.troops.map((t) => [t.id, t])), [data.troops]);
  const patrolMap = useMemo(() => new Map(data.patrols.map((p) => [p.id, p])), [data.patrols]);

  const sourceList = viewTab === 'ACTIVE' ? data.members : dismissedList;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceList.filter((m) => {
      if (troopFilter !== 'ALL' && !isMemberInTroop(m, troopFilter)) return false;
      if (patrolFilter !== 'ALL' && !isMemberInPatrol(m, patrolFilter)) return false;
      if (roleFilter !== 'ALL' && !memberMatchesRole(m, roleFilter as Role)) return false;
      if (q) {
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.membershipNumber.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sourceList, query, troopFilter, patrolFilter, roleFilter]);

  const selectedTroopObj = data.troops.find((t) => t.id === troopId);
  const availablePatrolsForCreate = data.patrols.filter((p) => p.troopId === troopId);
  const allowedRolesForCreate: Role[] = perms.canManageRoles
    ? ALL_ROLES
    : ['MEMBER', 'PATROL_LEADER', 'VICE_PATROL_LEADER', 'SECRETARY', 'TREASURER'];
  const allowedStagesForCreate: ScoutStage[] = perms.isOwner
    ? ALL_STAGES
    : ALL_STAGES.filter((s) => s !== 'MUSIC' && s !== 'QADA');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('إضافة عضو جديد تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createMember({
        membershipNumber: membershipNumber.trim(),
        fullName: fullName.trim(),
        password,
        role,
        stage: selectedTroopObj ? selectedTroopObj.stage : stage,
        troopId: troopId || null,
        patrolId: selectedTroopObj?.category === 'MUSIC' ? null : patrolId || null,
        phone: phone.trim(),
        guardianName: guardianName.trim(),
        guardianPhone: guardianPhone.trim(),
      });
      setShowCreate(false);
      setMembershipNumber('');
      setFullName('');
      setPassword('');
      setPhone('');
      setGuardianName('');
      setGuardianPhone('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم إضافة العضو الجديد.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة العضو.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDismiss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dismissTarget) return;
    if (!isOnline) {
      onToast('فصل العضو يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setDismissing(true);
    try {
      await api.dismissMember(dismissTarget.id, dismissReason.trim());
      setDismissTarget(null);
      setDismissReason('');
      await onRefresh();
      onToast(`تم فصل ${dismissTarget.fullName} من الفوج وإيقاف حسابه.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر فصل العضو.', 'error');
    } finally {
      setDismissing(false);
    }
  };

  const handleReinstate = async (member: PublicMember) => {
    if (!isOnline) {
      onToast('إعادة تفعيل العضو تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setReinstatingId(member.id);
    try {
      await api.reinstateMember(member.id);
      await onRefresh();
      onToast(`تم إعادة تفعيل ${member.fullName} بنجاح.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إعادة تفعيل العضو.', 'error');
    } finally {
      setReinstatingId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!deleteTarget) return;
    if (!isOnline) {
      onToast('الحذف النهائي يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setDeleting(true);
    try {
      await api.deleteMember(deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
      onToast(`تم حذف ${deleteTarget.fullName} نهائياً من النظام.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف العضو.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">الأعضاء</h1>
          <p className="text-xs text-[#707974] mt-1 font-mono-num">
            {filtered.length} <span className="font-sans">من أصل</span> {sourceList.length}{' '}
            <span className="font-sans">
              {viewTab === 'ACTIVE' ? 'عضو نشط متاح محلياً' : 'عضو مفصول في الأرشيف'}
            </span>
          </p>
        </div>
        {perms.canAddMembers && (
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة عضو جديد</span>
          </button>
        )}
      </div>

      {/* Active vs Dismissed Tabs */}
      {perms.canDismissMembers && (
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFEDE7] border border-[#E2DFD7]">
          <button
            type="button"
            onClick={() => setViewTab('ACTIVE')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
              viewTab === 'ACTIVE' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
            }`}
          >
            النشطون ({data.members.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('DISMISSED')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
              viewTab === 'DISMISSED' ? 'bg-white text-[#9A3412] shadow-xs' : 'text-[#515A55]'
            }`}
          >
            المفصولون والأرشيف ({dismissedList.length})
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search className="w-4 h-4 text-[#707974] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالاسم أو رقم العضوية أو الهاتف..."
            className="w-full min-h-[42px] pr-9 pl-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
          />
        </div>

        <select
          value={troopFilter}
          onChange={(e) => {
            setTroopFilter(e.target.value);
            setPatrolFilter('ALL');
          }}
          className="min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:bg-white focus:border-[#143D2B] focus:outline-none"
        >
          <option value="ALL">جميع الفرق</option>
          {data.troops.map((t) => (
            <option key={t.id} value={t.id}>
              {t.category === 'MUSIC' ? `${t.name} (مستقل)` : t.name}
            </option>
          ))}
        </select>

        <select
          value={patrolFilter}
          onChange={(e) => setPatrolFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:bg-white focus:border-[#143D2B] focus:outline-none"
        >
          <option value="ALL">جميع الطلائع</option>
          {data.patrols
            .filter((p) => troopFilter === 'ALL' || p.troopId === troopFilter)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:bg-white focus:border-[#143D2B] focus:outline-none"
        >
          <option value="ALL">جميع الأدوار</option>
          {ALL_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {/* Member Directory */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-[#515A55]">
              {viewTab === 'DISMISSED'
                ? 'لا يوجد أعضاء مفصولون حالياً.'
                : 'لا يوجد أعضاء مطابقون لخيارات البحث.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFEDE7]">
            {filtered.map((m) => {
              const troopName = m.troopId ? troopMap.get(m.troopId)?.name : 'قيادة الفوج';
              const patrolName = m.patrolId ? patrolMap.get(m.patrolId)?.name : null;
              const assignments = getMemberAssignments(m);
              const secondaryAssignments = assignments.filter(
                (a) => !(a.troopId === m.troopId && a.patrolId === m.patrolId && a.role === m.role)
              );
              const canDismissThis =
                viewTab === 'ACTIVE' &&
                perms.canDismissMembers &&
                m.role !== 'OWNER' &&
                m.id !== data.user.id;
              const canDeleteThis =
                perms.canDeleteMembers && m.role !== 'OWNER' && m.id !== data.user.id;

              return (
                <div
                  key={m.id}
                  className="p-4 hover:bg-[#FAF9F6] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <EntityImage
                      src={m.photoUrl}
                      alt={m.fullName}
                      fallbackLabel={m.fullName}
                      className="w-12 h-12 rounded-xl border border-[#E2DFD7]"
                      onZoom={m.photoUrl ? () => onZoomImage(m.photoUrl!, m.fullName) : undefined}
                    />
                    <button
                      type="button"
                      onClick={() => onSelectMember(m.id)}
                      className="text-right min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-bold text-[#161B18] truncate hover:text-[#143D2B]">
                        {m.fullName}
                        {viewTab === 'DISMISSED' && (
                          <span className="mr-2 text-xs font-semibold text-[#B91C1C]">(مفصول)</span>
                        )}
                      </p>
                      <p className="text-xs text-[#707974] mt-0.5 truncate">
                        <span className="font-mono-num">{m.membershipNumber}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{ROLE_LABELS[m.role]}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{troopName}</span>
                        {patrolName ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{patrolName}</span>
                          </>
                        ) : null}
                      </p>
                      {secondaryAssignments.length > 0 && (
                        <p className="text-[11px] text-[#7A5410] mt-0.5 truncate">
                          {secondaryAssignments
                            .map((a) => {
                              const tName = troopMap.get(a.troopId)?.name || a.troopId;
                              const pName = a.patrolId ? patrolMap.get(a.patrolId)?.name : null;
                              return `${ROLE_LABELS[a.role]} في ${tName}${pName ? ` (${pName})` : ''}`;
                            })
                            .join(' · ')}
                        </p>
                      )}
                      {viewTab === 'DISMISSED' && m.dismissedReason && (
                        <p className="text-xs text-[#9A3412] mt-1 truncate">
                          سبب الفصل: {m.dismissedReason}
                        </p>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {viewTab === 'DISMISSED' && perms.canDeleteMembers && (
                      <button
                        type="button"
                        disabled={!isOnline || reinstatingId === m.id}
                        onClick={() => handleReinstate(m)}
                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7]/70 rounded-lg cursor-pointer disabled:opacity-50"
                        title="إعادة تفعيل العضو"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إعادة تفعيل</span>
                      </button>
                    )}

                    {canDismissThis && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => {
                          setDismissTarget(m);
                          setDismissReason('');
                        }}
                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#9A3412] hover:bg-[#FFEDD5] rounded-lg cursor-pointer disabled:opacity-50"
                        title="فصل من الفوج"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                        <span>فصل</span>
                      </button>
                    )}

                    {canDeleteThis && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => setDeleteTarget(m)}
                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]/80 rounded-lg cursor-pointer disabled:opacity-50"
                        title="حذف نهائي"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectMember(m.id)}
                      className="min-h-[38px] px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#143D2B] hover:bg-[#E8EFEA] rounded-lg cursor-pointer"
                    >
                      <span className="hidden sm:inline">التفاصيل</span>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Member Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[#E2DFD7]">
              <h2 className="font-display text-lg font-bold text-[#161B18]">إضافة عضو جديد</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">رقم العضوية *</label>
                  <input
                    required
                    value={membershipNumber}
                    onChange={(e) => setMembershipNumber(e.target.value)}
                    dir="ltr"
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    placeholder="4050"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">الاسم الكامل *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">كلمة المرور الأولية *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    placeholder="6 أحرف على الأقل"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">الدور / الصلاحية</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  >
                    {allowedRolesForCreate.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">الفرقة / الفريق</label>
                  <select
                    value={troopId}
                    disabled={data.user.role === 'TROOP_LEADER'}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setTroopId(nextId);
                      setPatrolId('');
                      const t = data.troops.find((x) => x.id === nextId);
                      if (t) setStage(t.stage);
                    }}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-60 focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  >
                    <option value="">قيادة الفوج العامة</option>
                    {data.troops.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.category === 'MUSIC' ? `${t.name} (مستقل)` : t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1">المرحلة</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as ScoutStage)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  >
                    {allowedStagesForCreate.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                {selectedTroopObj?.category !== 'MUSIC' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">الطليعة</label>
                    <select
                      value={patrolId}
                      onChange={(e) => setPatrolId(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      <option value="">بدون طليعة</option>
                      {availablePatrolsForCreate.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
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

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2DFD7]">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 min-h-[42px] rounded-lg border border-[#D4D0C6] text-sm font-medium text-[#515A55] hover:bg-[#EFEDE7] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>حفظ العضو</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dismiss Modal */}
      {dismissTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDismissTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-[#9A3412]">فصل عضو من الفوج</h2>
            <p className="text-xs text-[#515A55] mt-1.5 leading-relaxed">
              سيتم إيقاف حساب <strong>{dismissTarget.fullName}</strong> ومنعه من تسجيل الدخول وإلغاء جميع جلساته، مع الاحتفاظ بسجلات حضوره في أرشيف المفصولين.
            </p>
            <form onSubmit={handleDismiss} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#2A332E] mb-1">سبب الفصل *</label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={dismissReason}
                  onChange={(e) => setDismissReason(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#9A3412] focus:outline-none"
                  placeholder="مثال: انقطاع طويل بدون عذر أو بناءً على طلب ولي الأمر..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDismissTarget(null)}
                  className="px-4 min-h-[40px] rounded-lg border border-[#D4D0C6] text-xs font-medium cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={dismissing}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg bg-[#9A3412] text-white text-xs font-semibold hover:bg-[#7C2D12] disabled:opacity-50 cursor-pointer"
                >
                  {dismissing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>تأكيد الفصل من الفوج</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-lg font-bold text-[#B91C1C]">تأكيد الحذف النهائي</h2>
            <p className="text-xs text-[#515A55] mt-2 leading-relaxed">
              هل أنت متأكد من حذف العضو <strong>{deleteTarget.fullName}</strong> ({deleteTarget.membershipNumber}) نهائياً؟ لا يمكن التراجع عن هذه العملية. إذا أردت إبقاء سجله، استخدم خيار <strong>«فصل من الفوج»</strong> بدلاً من الحذف.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 min-h-[40px] rounded-lg border border-[#D4D0C6] text-xs font-medium cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handlePermanentDelete}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>حذف نهائي</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
