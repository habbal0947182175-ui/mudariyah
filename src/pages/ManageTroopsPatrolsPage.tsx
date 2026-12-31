import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Compass,
  Flag,
  Loader2,
  Music,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  BootstrapPayload,
  Patrol,
  Role,
  ScoutStage,
  Troop,
  TroopCategory,
} from '../shared/types.ts';
import {
  ALL_ROLES,
  getMemberAssignments,
  getPermissions,
  isMemberInPatrol,
  isMemberInTroop,
  NINE_SCOUT_STAGES,
  ROLE_LABELS,
  STAGE_LABELS,
} from '../shared/types.ts';

interface ManageTroopsPatrolsPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

type TabKey = 'ASSIGN' | 'TROOPS' | 'PATROLS';

const ASSIGNABLE_ROLES: Role[] = ALL_ROLES.filter((r) => r !== 'OWNER');

export function ManageTroopsPatrolsPage({
  data,
  isOnline,
  onRefresh,
  onToast,
}: ManageTroopsPatrolsPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const canManage = perms.isOwner || perms.isFullGroupManager;

  const isMusicTroop = (t: Troop) =>
    t.category === 'MUSIC' || !!t.isIndependent || t.stage === 'MUSIC';

  const visibleTroops = useMemo(
    () => (perms.isOwner ? data.troops : data.troops.filter((t) => !isMusicTroop(t))),
    [data.troops, perms.isOwner]
  );

  const troopMap = useMemo(() => new Map(data.troops.map((t) => [t.id, t])), [data.troops]);
  const patrolMap = useMemo(() => new Map(data.patrols.map((p) => [p.id, p])), [data.patrols]);
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);

  const [activeTab, setActiveTab] = useState<TabKey>('ASSIGN');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // ================= TROOPS STATE =================
  const [troopFormOpen, setTroopFormOpen] = useState(false);
  const [editingTroop, setEditingTroop] = useState<Troop | null>(null);
  const [tName, setTName] = useState('');
  const [tStage, setTStage] = useState<ScoutStage>('FITYAN');
  const [tCategory, setTCategory] = useState<TroopCategory>('SCOUT');
  const [tMeetingDay, setTMeetingDay] = useState('');
  const [tDescription, setTDescription] = useState('');
  const [tLeaderId, setTLeaderId] = useState('');
  const [tViceLeaderId, setTViceLeaderId] = useState('');
  const [tAssistantLeaderId, setTAssistantLeaderId] = useState('');
  const [tTrainerId, setTTrainerId] = useState('');
  const [confirmDeleteTroopId, setConfirmDeleteTroopId] = useState<string | null>(null);

  // ================= PATROLS STATE =================
  const [patrolFilterTroopId, setPatrolFilterTroopId] = useState<string>('ALL');
  const [patrolFormOpen, setPatrolFormOpen] = useState(false);
  const [editingPatrol, setEditingPatrol] = useState<Patrol | null>(null);
  const [pTroopId, setPTroopId] = useState<string>(visibleTroops.find((t) => !isMusicTroop(t))?.id || '');
  const [pName, setPName] = useState('');
  const [pMotto, setPMotto] = useState('');
  const [pLeaderId, setPLeaderId] = useState('');
  const [pViceId, setPViceId] = useState('');
  const [pSecretaryId, setPSecretaryId] = useState('');
  const [pTreasurerId, setPTreasurerId] = useState('');
  const [confirmDeletePatrolId, setConfirmDeletePatrolId] = useState<string | null>(null);

  // ================= ASSIGN / MOVE STATE =================
  const [selectedTroopId, setSelectedTroopId] = useState<string>(visibleTroops[0]?.id || '');
  const [selectedPatrolFilter, setSelectedPatrolFilter] = useState<string>('ALL');
  const [memberSearch, setMemberSearch] = useState('');
  const [addRole, setAddRole] = useState<Role>('MEMBER');
  const [addPatrolId, setAddPatrolId] = useState<string>('');
  const [movingMemberId, setMovingMemberId] = useState<string | null>(null);
  const [moveTargetTroopId, setMoveTargetTroopId] = useState<string>('');
  const [moveTargetPatrolId, setMoveTargetPatrolId] = useState<string>('');
  const [moveTargetRole, setMoveTargetRole] = useState<Role>('MEMBER');

  const assignableRoles = useMemo(
    () => (perms.isOwner ? ASSIGNABLE_ROLES : ASSIGNABLE_ROLES.filter((r) => r !== 'ADMIN')),
    [perms.isOwner]
  );

  const selectedTroop = visibleTroops.find((t) => t.id === selectedTroopId) || visibleTroops[0] || null;
  const selectedTroopIsMusic = selectedTroop ? isMusicTroop(selectedTroop) : false;

  const selectedTroopPatrols = useMemo(
    () => (selectedTroop ? data.patrols.filter((p) => p.troopId === selectedTroop.id) : []),
    [data.patrols, selectedTroop]
  );

  const currentMembersInSelectedTroop = useMemo(() => {
    if (!selectedTroop) return [];
    return data.members
      .filter((m) => isMemberInTroop(m, selectedTroop.id))
      .map((m) => {
        const assignment = getMemberAssignments(m).find((a) => a.troopId === selectedTroop.id);
        return {
          member: m,
          patrolId: assignment?.patrolId ?? (m.troopId === selectedTroop.id ? m.patrolId : null),
          role: assignment?.role ?? (m.troopId === selectedTroop.id ? m.role : 'MEMBER'),
        };
      })
      .filter((entry) => {
        if (selectedPatrolFilter === 'ALL') return true;
        if (selectedPatrolFilter === 'NONE') return !entry.patrolId;
        return entry.patrolId === selectedPatrolFilter;
      })
      .sort((a, b) => a.member.fullName.localeCompare(b.member.fullName, 'ar'));
  }, [data.members, selectedTroop, selectedPatrolFilter]);

  const candidateMembers = useMemo(() => {
    if (!selectedTroop) return [];
    const q = memberSearch.trim().toLowerCase();
    return data.members
      .filter((m) => {
        if (isMemberInTroop(m, selectedTroop.id)) return false;
        if (!q) return true;
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.membershipNumber.toLowerCase().includes(q) ||
          (m.phone || '').includes(q)
        );
      })
      .sort((a, b) => {
        const aUnassigned = getMemberAssignments(a).length === 0 ? 0 : 1;
        const bUnassigned = getMemberAssignments(b).length === 0 ? 0 : 1;
        if (aUnassigned !== bUnassigned) return aUnassigned - bUnassigned;
        return a.fullName.localeCompare(b.fullName, 'ar');
      })
      .slice(0, 60);
  }, [data.members, selectedTroop, memberSearch]);

  if (!canManage) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center">
        <p className="font-display font-bold text-[#161B18]">صلاحية مقيدة</p>
        <p className="text-xs text-[#707974] mt-1">
          صفحة إدارة الفرق والطلائع متاحة لمالك الفوج والمسؤولين فقط.
        </p>
      </div>
    );
  }

  // ---- Troop handlers ----
  const openNewTroop = () => {
    setEditingTroop(null);
    setTName('');
    setTStage('FITYAN');
    setTCategory('SCOUT');
    setTMeetingDay('');
    setTDescription('');
    setTLeaderId('');
    setTViceLeaderId('');
    setTAssistantLeaderId('');
    setTTrainerId('');
    setTroopFormOpen(true);
  };

  const openEditTroop = (troop: Troop) => {
    setEditingTroop(troop);
    setTName(troop.name);
    setTStage(troop.stage);
    setTCategory(isMusicTroop(troop) ? 'MUSIC' : 'SCOUT');
    setTMeetingDay(troop.meetingDay || '');
    setTDescription(troop.description || '');
    setTLeaderId(troop.leaderId || '');
    setTViceLeaderId(troop.viceLeaderId || '');
    setTAssistantLeaderId(troop.assistantLeaderId || '');
    setTTrainerId(troop.trainerId || '');
    setTroopFormOpen(true);
  };

  const handleSaveTroop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('حفظ بيانات الفرقة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setBusyKey('save-troop');
    try {
      const payload = {
        name: tName.trim(),
        stage: tCategory === 'MUSIC' ? ('MUSIC' as ScoutStage) : tStage,
        meetingDay: tMeetingDay.trim(),
        description: tDescription.trim(),
        leaderId: tLeaderId || null,
        viceLeaderId: tViceLeaderId || null,
        assistantLeaderId: tAssistantLeaderId || null,
        trainerId: tTrainerId || null,
      };
      if (editingTroop) {
        await api.updateTroop(editingTroop.id, payload);
        onToast('تم الحفظ بنجاح – تم تحديث بيانات الفرقة.');
      } else {
        await api.createTroop({ ...payload, category: tCategory });
        onToast('تم الحفظ بنجاح – تم إنشاء الفرقة الجديدة.');
      }
      setTroopFormOpen(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ الفرقة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteTroop = async (troop: Troop) => {
    if (!isOnline) {
      onToast('حذف الفرقة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setBusyKey(`del-troop-${troop.id}`);
    try {
      await api.deleteTroop(troop.id);
      setConfirmDeleteTroopId(null);
      if (selectedTroopId === troop.id) {
        const next = visibleTroops.find((t) => t.id !== troop.id);
        setSelectedTroopId(next?.id || '');
      }
      await onRefresh();
      onToast(`تم حذف ${troop.name} وفك ارتباط أعضائها بأمان.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف الفرقة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  // ---- Patrol handlers ----
  const scoutTroopsOnly = visibleTroops.filter((t) => !isMusicTroop(t));

  const openNewPatrol = () => {
    setEditingPatrol(null);
    setPTroopId(
      patrolFilterTroopId !== 'ALL' ? patrolFilterTroopId : scoutTroopsOnly[0]?.id || ''
    );
    setPName('');
    setPMotto('');
    setPLeaderId('');
    setPViceId('');
    setPSecretaryId('');
    setPTreasurerId('');
    setPatrolFormOpen(true);
  };

  const openEditPatrol = (patrol: Patrol) => {
    setEditingPatrol(patrol);
    setPTroopId(patrol.troopId);
    setPName(patrol.name);
    setPMotto(patrol.motto || '');
    setPLeaderId(patrol.leaderId || '');
    setPViceId(patrol.viceLeaderId || '');
    setPSecretaryId(patrol.secretaryId || '');
    setPTreasurerId(patrol.treasurerId || '');
    setPatrolFormOpen(true);
  };

  const handleSavePatrol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('حفظ بيانات الطليعة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setBusyKey('save-patrol');
    try {
      if (editingPatrol) {
        await api.updatePatrol(editingPatrol.id, {
          name: pName.trim(),
          motto: pMotto.trim(),
          leaderId: pLeaderId || null,
          viceLeaderId: pViceId || null,
          secretaryId: pSecretaryId || null,
          treasurerId: pTreasurerId || null,
        });
        onToast('تم الحفظ بنجاح – تم تحديث بيانات الطليعة وقيادتها.');
      } else {
        await api.createPatrol({
          troopId: pTroopId,
          name: pName.trim(),
          motto: pMotto.trim(),
        });
        onToast('تم الحفظ بنجاح – تم إنشاء الطليعة الجديدة.');
      }
      setPatrolFormOpen(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ الطليعة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePatrol = async (patrol: Patrol) => {
    if (!isOnline) {
      onToast('حذف الطليعة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setBusyKey(`del-patrol-${patrol.id}`);
    try {
      await api.deletePatrol(patrol.id);
      setConfirmDeletePatrolId(null);
      if (selectedPatrolFilter === patrol.id) setSelectedPatrolFilter('ALL');
      await onRefresh();
      onToast(`تم حذف ${patrol.name} وبقاء أعضائها ضمن الفرقة.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حذف الطليعة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  // ---- Direct assignment / move handlers ----
  const handleAddMember = async (memberId: string) => {
    if (!selectedTroop || !isOnline) {
      onToast('هذا الإجراء يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setBusyKey(`add-${memberId}`);
    try {
      await api.manageMemberAssignment({
        memberId,
        action: 'ADD',
        targetTroopId: selectedTroop.id,
        targetPatrolId: selectedTroopIsMusic ? null : addPatrolId || null,
        role: addRole,
      });
      await onRefresh();
      onToast(`تم الحفظ بنجاح – تم ضم العضو إلى ${selectedTroop.name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إضافة العضو.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateInline = async (memberId: string, patrolId: string | null, role: Role) => {
    if (!selectedTroop || !isOnline) return;
    setBusyKey(`upd-${memberId}`);
    try {
      await api.manageMemberAssignment({
        memberId,
        action: 'UPDATE_ROLE',
        targetTroopId: selectedTroop.id,
        targetPatrolId: selectedTroopIsMusic ? null : patrolId,
        role,
      });
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم تحديث الطليعة/الدور مباشرة.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر التحديث.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveFromTroop = async (memberId: string) => {
    if (!selectedTroop || !isOnline) return;
    setBusyKey(`rem-${memberId}`);
    try {
      await api.manageMemberAssignment({
        memberId,
        action: 'REMOVE',
        targetTroopId: selectedTroop.id,
      });
      await onRefresh();
      onToast(`تمت إزالة العضو من ${selectedTroop.name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر الإزالة.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const openMoveBox = (memberId: string, currentRole: Role) => {
    const other = visibleTroops.find((t) => t.id !== selectedTroop?.id);
    setMovingMemberId(memberId);
    setMoveTargetTroopId(other?.id || '');
    setMoveTargetPatrolId('');
    setMoveTargetRole(currentRole === 'OWNER' ? 'MEMBER' : currentRole);
  };

  const handleConfirmMove = async (memberId: string) => {
    if (!selectedTroop || !moveTargetTroopId || !isOnline) return;
    setBusyKey(`move-${memberId}`);
    try {
      const dest = troopMap.get(moveTargetTroopId);
      await api.manageMemberAssignment({
        memberId,
        action: 'MOVE',
        sourceTroopId: selectedTroop.id,
        targetTroopId: moveTargetTroopId,
        targetPatrolId: dest && isMusicTroop(dest) ? null : moveTargetPatrolId || null,
        role: moveTargetRole,
      });
      setMovingMemberId(null);
      await onRefresh();
      onToast(`تم الحفظ بنجاح – تم نقل العضو إلى ${dest?.name || 'الفرقة الجديدة'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر نقل العضو.', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const filteredPatrols = data.patrols.filter((p) => {
    const tr = troopMap.get(p.troopId);
    if (!tr) return false;
    if (!perms.isOwner && isMusicTroop(tr)) return false;
    if (patrolFilterTroopId === 'ALL') return true;
    return p.troopId === patrolFilterTroopId;
  });

  const patrolFormMembers = editingPatrol
    ? data.members.filter((m) => isMemberInTroop(m, editingPatrol.troopId))
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">
            إدارة الفرق والطلائع
          </h1>
          <p className="text-xs text-[#707974] mt-1 leading-relaxed">
            أنشئ وعدّل واحذف الفرق والطلائع، ووزّع أو انقل الأعضاء بينها مباشرة من مكان واحد دون تعديل كل حساب على حدة.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold text-[#515A55]">
          <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DFD7]">
            {visibleTroops.length} فرق
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DFD7]">
            {filteredPatrols.length} طلائع
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DFD7]">
            {data.members.length} عضو
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2DFD7] pb-3">
        {(
          [
            { id: 'ASSIGN', label: 'توزيع ونقل الأعضاء', icon: ArrowLeftRight },
            { id: 'TROOPS', label: 'إدارة الفرق', icon: Flag },
            { id: 'PATROLS', label: 'إدارة الطلائع', icon: Compass },
          ] as Array<{ id: TabKey; label: string; icon: typeof Flag }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#143D2B] text-white'
                  : 'bg-white border border-[#E2DFD7] text-[#3A433E] hover:bg-[#F1EFEA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ================= TAB: ASSIGN & MOVE MEMBERS ================= */}
      {activeTab === 'ASSIGN' && (
        <div className="space-y-5">
          {/* Selector bar */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#2A332E] mb-1.5">
                اختر الفرقة المستهدفة
              </label>
              <select
                value={selectedTroop?.id || ''}
                onChange={(e) => {
                  setSelectedTroopId(e.target.value);
                  setSelectedPatrolFilter('ALL');
                  setAddPatrolId('');
                  setMovingMemberId(null);
                }}
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-semibold focus:bg-white focus:border-[#143D2B] focus:outline-none"
              >
                {visibleTroops.map((t) => {
                  const count = data.members.filter((m) => isMemberInTroop(m, t.id)).length;
                  return (
                    <option key={t.id} value={t.id}>
                      {t.name} ({STAGE_LABELS[t.stage]}) — {count} عضو
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2A332E] mb-1.5">
                تصفية حسب الطليعة داخل الفرقة
              </label>
              <select
                value={selectedPatrolFilter}
                disabled={selectedTroopIsMusic}
                onChange={(e) => {
                  setSelectedPatrolFilter(e.target.value);
                  if (e.target.value !== 'ALL' && e.target.value !== 'NONE') {
                    setAddPatrolId(e.target.value);
                  }
                }}
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm disabled:opacity-50 focus:bg-white focus:border-[#143D2B] focus:outline-none"
              >
                <option value="ALL">جميع أعضاء الفرقة</option>
                <option value="NONE">بدون طليعة</option>
                {selectedTroopPatrols.map((p) => {
                  const count = data.members.filter((m) => isMemberInPatrol(m, p.id)).length;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({count})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {selectedTroop && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Current members */}
              <section className="xl:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-[#E2DFD7] flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#161B18] flex items-center gap-2">
                      {selectedTroopIsMusic ? (
                        <Music className="w-4 h-4 text-[#B8862D]" />
                      ) : (
                        <Users className="w-4 h-4 text-[#143D2B]" />
                      )}
                      <span>الأعضاء في {selectedTroop.name}</span>
                    </h2>
                    <p className="text-[11px] text-[#707974] mt-0.5">
                      يمكنك تغيير الطليعة أو الدور فوراً، أو نقل العضو إلى فرقة أخرى أو إزالته.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#143D2B] font-mono-num shrink-0">
                    {currentMembersInSelectedTroop.length}
                  </span>
                </div>

                {currentMembersInSelectedTroop.length === 0 ? (
                  <div className="p-10 text-center text-xs text-[#707974]">
                    لا يوجد أعضاء ضمن هذا الاختيار حالياً. أضف أعضاء من القائمة المقابلة.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFECE6] max-h-[600px] overflow-y-auto">
                    {currentMembersInSelectedTroop.map(({ member, patrolId, role }) => {
                      const isMoving = movingMemberId === member.id;
                      const isBusy =
                        busyKey === `upd-${member.id}` ||
                        busyKey === `rem-${member.id}` ||
                        busyKey === `move-${member.id}`;
                      const destPatrols = data.patrols.filter((p) => p.troopId === moveTargetTroopId);
                      const destTroopObj = troopMap.get(moveTargetTroopId);

                      return (
                        <div key={member.id} className="p-3.5 sm:px-5 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#161B18] truncate">
                                {member.fullName}
                              </p>
                              <p className="text-[11px] text-[#707974] font-mono-num">
                                {member.membershipNumber}
                                {patrolId && patrolMap.get(patrolId)
                                  ? ` · ${patrolMap.get(patrolId)!.name}`
                                  : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!selectedTroopIsMusic && (
                                <select
                                  aria-label={`طليعة ${member.fullName}`}
                                  disabled={!isOnline || isBusy}
                                  value={patrolId || ''}
                                  onChange={(e) =>
                                    void handleUpdateInline(member.id, e.target.value || null, role)
                                  }
                                  className="min-h-[36px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:outline-none focus:border-[#143D2B] disabled:opacity-50"
                                >
                                  <option value="">بدون طليعة</option>
                                  {selectedTroopPatrols.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <select
                                aria-label={`دور ${member.fullName}`}
                                disabled={!isOnline || isBusy || (member.role === 'OWNER' && !perms.isOwner)}
                                value={role}
                                onChange={(e) =>
                                  void handleUpdateInline(member.id, patrolId, e.target.value as Role)
                                }
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:outline-none focus:border-[#143D2B] disabled:opacity-50"
                              >
                                {role === 'OWNER' && <option value="OWNER">{ROLE_LABELS.OWNER}</option>}
                                {assignableRoles.map((r) => (
                                  <option key={r} value={r}>
                                    {ROLE_LABELS[r]}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={!isOnline || isBusy || visibleTroops.length < 2}
                                onClick={() =>
                                  isMoving ? setMovingMemberId(null) : openMoveBox(member.id, role)
                                }
                                title="نقل إلى فرقة أخرى"
                                className="inline-flex items-center gap-1 px-2.5 min-h-[36px] rounded-lg border border-[#D4D0C6] text-[#143D2B] text-xs font-semibold hover:bg-[#F1EFEA] disabled:opacity-40 cursor-pointer"
                              >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                <span>نقل</span>
                              </button>

                              <button
                                type="button"
                                disabled={!isOnline || isBusy}
                                onClick={() => void handleRemoveFromTroop(member.id)}
                                title="إزالة من هذه الفرقة"
                                className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]/60 disabled:opacity-40 cursor-pointer"
                              >
                                {busyKey === `rem-${member.id}` ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <UserMinus className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isMoving && (
                            <div className="p-3 rounded-xl bg-[#F6F5F1] border border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center gap-2">
                              <select
                                value={moveTargetTroopId}
                                onChange={(e) => {
                                  setMoveTargetTroopId(e.target.value);
                                  setMoveTargetPatrolId('');
                                }}
                                className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-[#D4D0C6] bg-white text-xs font-semibold"
                              >
                                {visibleTroops
                                  .filter((t) => t.id !== selectedTroop.id)
                                  .map((t) => (
                                    <option key={t.id} value={t.id}>
                                      إلى: {t.name}
                                    </option>
                                  ))}
                              </select>

                              {destTroopObj && !isMusicTroop(destTroopObj) && (
                                <select
                                  value={moveTargetPatrolId}
                                  onChange={(e) => setMoveTargetPatrolId(e.target.value)}
                                  className="min-h-[36px] px-2.5 rounded-lg border border-[#D4D0C6] bg-white text-xs"
                                >
                                  <option value="">بدون طليعة</option>
                                  {destPatrols.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                              )}

                              <select
                                value={moveTargetRole}
                                onChange={(e) => setMoveTargetRole(e.target.value as Role)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#D4D0C6] bg-white text-xs"
                              >
                                {assignableRoles.map((r) => (
                                  <option key={r} value={r}>
                                    {ROLE_LABELS[r]}
                                  </option>
                                ))}
                              </select>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy || !moveTargetTroopId}
                                  onClick={() => void handleConfirmMove(member.id)}
                                  className="px-3 min-h-[36px] rounded-lg bg-[#143D2B] text-white text-xs font-bold hover:bg-[#1B4F38] cursor-pointer"
                                >
                                  تأكيد النقل
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMovingMemberId(null)}
                                  className="px-2 min-h-[36px] rounded-lg border border-[#D4D0C6] text-xs text-[#515A55] cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Add members to selected troop */}
              <section className="xl:col-span-5 bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-[#E2DFD7] space-y-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#161B18] flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-[#143D2B]" />
                      <span>ضم أعضاء إلى {selectedTroop.name}</span>
                    </h2>
                    <p className="text-[11px] text-[#707974] mt-0.5">
                      يمكن ضم العضو مع احتفاظه بأدواره في فرقه الأخرى (تعدد الأدوار).
                    </p>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[#707974] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="ابحث بالاسم أو رقم العضوية..."
                      className="w-full min-h-[40px] pr-9 pl-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {!selectedTroopIsMusic && (
                      <select
                        value={addPatrolId}
                        onChange={(e) => setAddPatrolId(e.target.value)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                      >
                        <option value="">الطليعة: بدون طليعة</option>
                        {selectedTroopPatrols.map((p) => (
                          <option key={p.id} value={p.id}>
                            الطليعة: {p.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      value={addRole}
                      onChange={(e) => setAddRole(e.target.value as Role)}
                      className={`min-h-[38px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs ${
                        selectedTroopIsMusic ? 'sm:col-span-2' : ''
                      }`}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>
                          الدور: {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {candidateMembers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#707974]">
                    {memberSearch.trim()
                      ? 'لا توجد نتائج مطابقة للبحث.'
                      : 'جميع الأعضاء مضافون بالفعل إلى هذه الفرقة.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#EFECE6] max-h-[480px] overflow-y-auto">
                    {candidateMembers.map((m) => {
                      const currentTroopNames = getMemberAssignments(m)
                        .map((a) => troopMap.get(a.troopId)?.name)
                        .filter(Boolean)
                        .join('، ');
                      return (
                        <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-[#161B18] truncate">
                              {m.fullName}
                            </p>
                            <p className="text-[11px] text-[#707974] truncate">
                              <span className="font-mono-num">{m.membershipNumber}</span>
                              {currentTroopNames ? ` · ${currentTroopNames}` : ' · غير موزع حالياً'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!isOnline || busyKey === `add-${m.id}`}
                            onClick={() => void handleAddMember(m.id)}
                            className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-lg bg-[#143D2B] text-white text-xs font-bold hover:bg-[#1B4F38] disabled:opacity-50 shrink-0 cursor-pointer"
                          >
                            {busyKey === `add-${m.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                            <span>إضافة</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB: TROOPS CRUD ================= */}
      {activeTab === 'TROOPS' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!isOnline}
              onClick={openNewTroop}
              className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#143D2B] text-white text-xs sm:text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء فرقة جديدة</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleTroops.map((troop) => {
              const memberCount = data.members.filter((m) => isMemberInTroop(m, troop.id)).length;
              const patrolCount = data.patrols.filter((p) => p.troopId === troop.id).length;
              const leaderName = troop.leaderId ? memberMap.get(troop.leaderId)?.fullName : null;
              const isConfirming = confirmDeleteTroopId === troop.id;
              const isMusic = isMusicTroop(troop);

              return (
                <div
                  key={troop.id}
                  className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#B8862D]">
                        {isMusic ? 'فريق مستقل' : STAGE_LABELS[troop.stage]}
                        {troop.meetingDay ? ` · ${troop.meetingDay}` : ''}
                      </p>
                      <h3 className="font-display text-lg font-extrabold text-[#161B18] truncate mt-0.5">
                        {troop.name}
                      </h3>
                      {troop.description && (
                        <p className="text-xs text-[#707974] mt-1 line-clamp-2">
                          {troop.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => openEditTroop(troop)}
                        aria-label={`تعديل ${troop.name}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#E2DFD7] text-[#143D2B] hover:bg-[#F1EFEA] cursor-pointer disabled:opacity-50"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => setConfirmDeleteTroopId(isConfirming ? null : troop.id)}
                        aria-label={`حذف ${troop.name}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]/60 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#515A55] pt-2 border-t border-[#EFECE6]">
                    <span>
                      <strong className="text-[#161B18] font-mono-num">{memberCount}</strong> عضو
                    </span>
                    {!isMusic && (
                      <>
                        <span>·</span>
                        <span>
                          <strong className="text-[#161B18] font-mono-num">{patrolCount}</strong> طلائع
                        </span>
                      </>
                    )}
                    {leaderName && (
                      <>
                        <span>·</span>
                        <span>القائد: {leaderName}</span>
                      </>
                    )}
                  </div>

                  {isConfirming && (
                    <div className="p-3.5 rounded-xl bg-[#FEE2E2]/70 border border-[#FCA5A5] space-y-2.5 text-xs">
                      <p className="font-bold text-[#991B1B]">
                        تأكيد حذف «{troop.name}»؟ سيتم فك ارتباط {memberCount} عضو وحذف {patrolCount} طلائع مرتبطة بها (تبقى حسابات الأعضاء محفوظة).
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `del-troop-${troop.id}`}
                          onClick={() => void handleDeleteTroop(troop)}
                          className="px-3.5 min-h-[36px] rounded-lg bg-[#B91C1C] text-white font-bold hover:bg-[#991B1B] cursor-pointer"
                        >
                          {busyKey === `del-troop-${troop.id}` ? 'جارٍ الحذف...' : 'نعم، حذف الفرقة'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTroopId(null)}
                          className="px-3 min-h-[36px] rounded-lg bg-white border border-[#D4D0C6] text-[#3A433E] font-semibold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB: PATROLS CRUD ================= */}
      {activeTab === 'PATROLS' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <select
              value={patrolFilterTroopId}
              onChange={(e) => setPatrolFilterTroopId(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl border border-[#D4D0C6] bg-white text-xs sm:text-sm font-semibold focus:outline-none focus:border-[#143D2B]"
            >
              <option value="ALL">جميع الفرق ({data.patrols.length} طلائع)</option>
              {scoutTroopsOnly.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({data.patrols.filter((p) => p.troopId === t.id).length})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!isOnline || scoutTroopsOnly.length === 0}
              onClick={openNewPatrol}
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#143D2B] text-white text-xs sm:text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء طليعة جديدة</span>
            </button>
          </div>

          {filteredPatrols.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center text-xs text-[#707974]">
              لا توجد طلائع مطابقة للتصفية الحالية.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPatrols.map((patrol) => {
                const tr = troopMap.get(patrol.troopId);
                const count = data.members.filter((m) => isMemberInPatrol(m, patrol.id)).length;
                const isConfirming = confirmDeletePatrolId === patrol.id;
                return (
                  <div
                    key={patrol.id}
                    className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#B8862D] truncate">
                          {tr?.name || ''}
                        </p>
                        <h3 className="font-display text-base font-extrabold text-[#161B18] truncate mt-0.5">
                          {patrol.name}
                        </h3>
                        {patrol.motto && (
                          <p className="text-xs text-[#707974] mt-1 truncate">{patrol.motto}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => openEditPatrol(patrol)}
                          aria-label={`تعديل ${patrol.name}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#E2DFD7] text-[#143D2B] hover:bg-[#F1EFEA] cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => setConfirmDeletePatrolId(isConfirming ? null : patrol.id)}
                          aria-label={`حذف ${patrol.name}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]/60 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-[#515A55] pt-2 border-t border-[#EFECE6] space-y-1">
                      <p>
                        عدد الأعضاء: <strong className="text-[#161B18] font-mono-num">{count}</strong>
                      </p>
                      {patrol.leaderId && memberMap.get(patrol.leaderId) && (
                        <p className="truncate">
                          العريف: {memberMap.get(patrol.leaderId)!.fullName}
                        </p>
                      )}
                    </div>

                    {isConfirming && (
                      <div className="p-3 rounded-xl bg-[#FEE2E2]/70 border border-[#FCA5A5] space-y-2 text-xs">
                        <p className="font-bold text-[#991B1B]">
                          حذف «{patrol.name}»؟ سيبقى الأعضاء ({count}) ضمن الفرقة بدون طليعة.
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `del-patrol-${patrol.id}`}
                            onClick={() => void handleDeletePatrol(patrol)}
                            className="px-3 min-h-[34px] rounded-lg bg-[#B91C1C] text-white font-bold cursor-pointer"
                          >
                            {busyKey === `del-patrol-${patrol.id}` ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePatrolId(null)}
                            className="px-3 min-h-[34px] rounded-lg bg-white border border-[#D4D0C6] text-[#3A433E] cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TROOP CREATE / EDIT MODAL ================= */}
      {troopFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setTroopFormOpen(false)}
        >
          <form
            onSubmit={handleSaveTroop}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E2DFD7] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-[#161B18]">
                {editingTroop ? `تعديل ${editingTroop.name}` : 'إنشاء فرقة جديدة'}
              </h2>
              <button
                type="button"
                onClick={() => setTroopFormOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#2A332E] mb-1">اسم الفرقة</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  placeholder="مثال: فرقة الفتيان"
                />
              </div>

              {!editingTroop && perms.isOwner && (
                <div>
                  <label className="block text-xs font-bold text-[#2A332E] mb-1">التصنيف</label>
                  <select
                    value={tCategory}
                    onChange={(e) => setTCategory(e.target.value as TroopCategory)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    <option value="SCOUT">فرقة كشفية</option>
                    <option value="MUSIC">فريق موسيقي مستقل</option>
                  </select>
                </div>
              )}

              {tCategory !== 'MUSIC' && (
                <div>
                  <label className="block text-xs font-bold text-[#2A332E] mb-1">المرحلة</label>
                  <select
                    value={tStage}
                    onChange={(e) => setTStage(e.target.value as ScoutStage)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {NINE_SCOUT_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {STAGE_LABELS[st]}
                      </option>
                    ))}
                    <option value="QADA">{STAGE_LABELS.QADA}</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">يوم الاجتماع</label>
                <input
                  type="text"
                  value={tMeetingDay}
                  onChange={(e) => setTMeetingDay(e.target.value)}
                  placeholder="مثال: الجمعة عصراً"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#2A332E] mb-1">وصف مختصر</label>
                <textarea
                  rows={2}
                  value={tDescription}
                  onChange={(e) => setTDescription(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">قائد الفرقة</label>
                <select
                  value={tLeaderId}
                  onChange={(e) => setTLeaderId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                >
                  <option value="">غير محدد</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">نائب القائد</label>
                <select
                  value={tViceLeaderId}
                  onChange={(e) => setTViceLeaderId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                >
                  <option value="">غير محدد</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">مساعد القائد</label>
                <select
                  value={tAssistantLeaderId}
                  onChange={(e) => setTAssistantLeaderId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                >
                  <option value="">غير محدد</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">المرشد / المدرب</label>
                <select
                  value={tTrainerId}
                  onChange={(e) => setTTrainerId(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                >
                  <option value="">غير محدد</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTroopFormOpen(false)}
                className="px-4 min-h-[42px] rounded-xl border border-[#D4D0C6] text-xs font-semibold text-[#3A433E] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-troop'}
                className="px-5 min-h-[42px] rounded-xl bg-[#143D2B] text-white text-xs font-bold hover:bg-[#1B4F38] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
              >
                {busyKey === 'save-troop' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editingTroop ? 'حفظ التعديلات' : 'إنشاء الفرقة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= PATROL CREATE / EDIT MODAL ================= */}
      {patrolFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setPatrolFormOpen(false)}
        >
          <form
            onSubmit={handleSavePatrol}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E2DFD7] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-[#161B18]">
                {editingPatrol ? `تعديل ${editingPatrol.name}` : 'إنشاء طليعة جديدة'}
              </h2>
              <button
                type="button"
                onClick={() => setPatrolFormOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {!editingPatrol && (
                <div>
                  <label className="block text-xs font-bold text-[#2A332E] mb-1">الفرقة التابعة لها</label>
                  <select
                    required
                    value={pTroopId}
                    onChange={(e) => setPTroopId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                  >
                    {scoutTroopsOnly.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">اسم الطليعة</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="مثال: طليعة الصقر"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2A332E] mb-1">الشعار (اختياري)</label>
                <input
                  type="text"
                  value={pMotto}
                  onChange={(e) => setPMotto(e.target.value)}
                  placeholder="مثال: دائماً مستعدون"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm"
                />
              </div>

              {editingPatrol && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFECE6]">
                  <div>
                    <label className="block text-xs font-bold text-[#2A332E] mb-1">عريف الطليعة</label>
                    <select
                      value={pLeaderId}
                      onChange={(e) => setPLeaderId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                    >
                      <option value="">غير محدد</option>
                      {patrolFormMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2A332E] mb-1">نائب العريف</label>
                    <select
                      value={pViceId}
                      onChange={(e) => setPViceId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                    >
                      <option value="">غير محدد</option>
                      {patrolFormMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2A332E] mb-1">أمين السر</label>
                    <select
                      value={pSecretaryId}
                      onChange={(e) => setPSecretaryId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                    >
                      <option value="">غير محدد</option>
                      {patrolFormMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#2A332E] mb-1">المحاسب</label>
                    <select
                      value={pTreasurerId}
                      onChange={(e) => setPTreasurerId(e.target.value)}
                      className="w-full min-h-[40px] px-2.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs"
                    >
                      <option value="">غير محدد</option>
                      {patrolFormMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPatrolFormOpen(false)}
                className="px-4 min-h-[42px] rounded-xl border border-[#D4D0C6] text-xs font-semibold text-[#3A433E] cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyKey === 'save-patrol'}
                className="px-5 min-h-[42px] rounded-xl bg-[#143D2B] text-white text-xs font-bold hover:bg-[#1B4F38] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
              >
                {busyKey === 'save-patrol' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editingPatrol ? 'حفظ التعديلات' : 'إنشاء الطليعة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
