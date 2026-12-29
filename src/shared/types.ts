export type Role =
  | 'OWNER'
  | 'ADMIN'
  | 'GROUP_LEADER'
  | 'TROOP_LEADER'
  | 'VICE_LEADER'
  | 'ASSISTANT_LEADER'
  | 'TRAINER'
  | 'PATROL_LEADER'
  | 'VICE_PATROL_LEADER'
  | 'SECRETARY'
  | 'TREASURER'
  | 'MEMBER';

export type ScoutStage =
  | 'ASHBAL'
  | 'ZAHRAT'
  | 'FITYAN'
  | 'FATAYAT'
  | 'MUTAQADIM'
  | 'MURSHIDAT'
  | 'JAWALA'
  | 'DALILAT'
  | 'RUWAD'
  | 'MUSIC'
  | 'QADA';

export type MemberStatus = 'ACTIVE' | 'DISMISSED';

export type TroopCategory = 'SCOUT' | 'MUSIC';

export type ScopeType = 'GROUP' | 'TROOP' | 'PATROL';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';

export type ActivityCategory = 'CAMP' | 'HIKE' | 'SERVICE' | 'TRAINING' | 'CEREMONY' | 'OTHER';

export type AnnouncementPriority = 'NORMAL' | 'IMPORTANT' | 'URGENT';

export type RecordedVia = 'MANUAL' | 'QR';

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'مالك الفوج',
  ADMIN: 'مسؤول',
  GROUP_LEADER: 'عميد الفوج',
  TROOP_LEADER: 'قائد فرقة',
  VICE_LEADER: 'نائب قائد',
  ASSISTANT_LEADER: 'مساعد قائد',
  TRAINER: 'مرشد / مدرب',
  PATROL_LEADER: 'عريف طليعة',
  VICE_PATROL_LEADER: 'نائب عريف',
  SECRETARY: 'أمين سر',
  TREASURER: 'محاسب',
  MEMBER: 'عضو',
};

export const ALL_ROLES: Role[] = [
  'OWNER',
  'ADMIN',
  'GROUP_LEADER',
  'TROOP_LEADER',
  'VICE_LEADER',
  'ASSISTANT_LEADER',
  'TRAINER',
  'PATROL_LEADER',
  'VICE_PATROL_LEADER',
  'SECRETARY',
  'TREASURER',
  'MEMBER',
];

export const STAGE_LABELS: Record<ScoutStage, string> = {
  ASHBAL: 'الأشبال',
  ZAHRAT: 'الزهرات',
  FITYAN: 'الفتيان',
  FATAYAT: 'الفتيات',
  MUTAQADIM: 'المتقدم',
  MURSHIDAT: 'المرشدات',
  JAWALA: 'الجوالة',
  DALILAT: 'الدليلات',
  RUWAD: 'الرواد',
  MUSIC: 'الفريق الموسيقي',
  QADA: 'القادة',
};

export const NINE_SCOUT_STAGES: ScoutStage[] = [
  'ASHBAL',
  'ZAHRAT',
  'FITYAN',
  'FATAYAT',
  'MUTAQADIM',
  'MURSHIDAT',
  'JAWALA',
  'DALILAT',
  'RUWAD',
];

export const ALL_STAGES: ScoutStage[] = [
  ...NINE_SCOUT_STAGES,
  'MUSIC',
  'QADA',
];

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  ACTIVE: 'نشط',
  DISMISSED: 'مفصول من الفوج',
};

export const SCOPE_LABELS: Record<ScopeType, string> = {
  GROUP: 'عام للفوج',
  TROOP: 'خاص بالفرقة',
  PATROL: 'خاص بالطليعة',
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PRESENT: 'حاضر',
  ABSENT: 'غائب',
  EXCUSED: 'معتذر',
};

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  CAMP: 'مخيم',
  HIKE: 'رحلة ومسير',
  SERVICE: 'خدمة مجتمعية',
  TRAINING: 'ورشة وتدريب',
  CEREMONY: 'حفل ومناسبة',
  OTHER: 'نشاط عام',
};

export const PRIORITY_LABELS: Record<AnnouncementPriority, string> = {
  NORMAL: 'عادي',
  IMPORTANT: 'مهم',
  URGENT: 'عاجل',
};

export const MUSIC_LEVEL_LABELS: Record<string, string> = {
  first: 'مستوى أول',
  second: 'مستوى ثاني',
  beginners: 'مبتدئين',
};

export interface MemberAssignment {
  troopId: string;
  patrolId: string | null;
  role: Role;
  title?: string;
}

export interface PublicMember {
  id: string;
  membershipNumber: string;
  fullName: string;
  role: Role;
  troopId: string | null;
  patrolId: string | null;
  stage: ScoutStage;
  phone: string;
  birthDate: string;
  joinDate: string;
  guardianName: string;
  guardianPhone: string;
  notes: string;
  scoutRank?: string;
  jobTitle?: string;
  inMusicTeam?: boolean;
  musicRole?: Role | null;
  musicInstrument?: string;
  musicLevel?: string;
  memberships?: MemberAssignment[];
  photoUrl: string | null;
  mustChangePassword: boolean;
  active: boolean;
  status: MemberStatus;
  dismissedReason?: string;
  dismissedAt?: string | null;
  dismissedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Troop {
  id: string;
  name: string;
  stage: ScoutStage;
  category: TroopCategory; // 'SCOUT' (one of the 9 troops) | 'MUSIC' (independent music team)
  isIndependent?: boolean;
  leaderId: string | null;
  viceLeaderId: string | null;
  assistantLeaderId: string | null;
  trainerId: string | null;
  description: string;
  photoUrl: string | null;
  meetingDay: string;
  createdAt: string;
  updatedAt: string;
}

export interface Patrol {
  id: string;
  troopId: string;
  name: string;
  motto: string;
  leaderId: string | null;
  viceLeaderId: string | null;
  secretaryId: string | null;
  treasurerId: string | null;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Meeting {
  id: string;
  title: string;
  scope: ScopeType;
  troopId: string | null;
  patrolId: string | null;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  agenda: string;
  notes: string;
  targetMemberIds?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  title: string;
  category: ActivityCategory;
  scope: ScopeType;
  troopId: string | null;
  patrolId: string | null;
  date: string;
  location: string;
  description: string;
  photoUrl: string | null;
  targetMemberIds?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  scope: ScopeType;
  troopId: string | null;
  patrolId: string | null;
  priority: AnnouncementPriority;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  kind: 'MEETING' | 'ACTIVITY';
  eventId: string;
  memberId: string;
  status: AttendanceStatus;
  excuseReason: string;
  recordedBy: string;
  recordedVia: RecordedVia;
  clientUpdatedAt: string;
  updatedAt: string;
}

export interface TransferRecord {
  id: string;
  memberId: string;
  fromStage: ScoutStage;
  toStage: ScoutStage;
  fromTroopId: string | null;
  toTroopId: string | null;
  fromPatrolId: string | null;
  toPatrolId: string | null;
  reason: string;
  effectiveDate: string;
  recordedBy: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string;
  createdAt: string;
}

export interface BootstrapPayload {
  user: PublicMember;
  members: PublicMember[];
  dismissedMembers?: PublicMember[];
  troops: Troop[];
  patrols: Patrol[];
  meetings: Meeting[];
  activities: Activity[];
  announcements: Announcement[];
  meetingAttendance: AttendanceRecord[];
  activityAttendance: AttendanceRecord[];
  transfers: TransferRecord[];
  groupLogoUrl?: string | null;
  syncedAt: string;
}

export interface SyncAttendanceItem {
  clientId: string;
  kind: 'MEETING' | 'ACTIVITY';
  eventId: string;
  memberId: string;
  status: AttendanceStatus;
  excuseReason: string;
  recordedVia: RecordedVia;
  clientUpdatedAt: string;
}

export interface SyncAttendanceResultItem {
  clientId: string;
  outcome: 'SYNCED' | 'CONFLICT_SERVER_WINS' | 'REJECTED';
  message?: string;
  record?: AttendanceRecord;
}

export interface Permissions {
  isOwner: boolean;
  isFullGroupManager: boolean;
  canManageRoles: boolean;
  canAddMembers: boolean;
  canDismissMembers: boolean;
  canDeleteMembers: boolean;
  canResetPasswords: boolean;
  canViewAuditLogs: boolean;
  canManageAllTroops: boolean;
  canManageMusicTeam: boolean;
  canManageOwnTroop: boolean;
  canManagePatrolRoles: boolean;
  canManageEvents: boolean;
  canRecordAttendance: boolean;
  canManageTransfers: boolean;
  scopeLabel: string;
}

export const LEADER_ROLES: ReadonlySet<Role> = new Set([
  'OWNER',
  'ADMIN',
  'GROUP_LEADER',
  'TROOP_LEADER',
  'VICE_LEADER',
  'ASSISTANT_LEADER',
  'TRAINER',
]);

export function getPermissions(role: Role, stage?: ScoutStage): Permissions {
  const isOwner = role === 'OWNER';
  const isAdmin = role === 'ADMIN';
  const isGroupLeader = role === 'GROUP_LEADER';
  const isFullGroup = isOwner || isAdmin || isGroupLeader;
  const isLeader = LEADER_ROLES.has(role);
  const isMusicLeader =
    stage === 'MUSIC' &&
    (role === 'TROOP_LEADER' || role === 'VICE_LEADER' || role === 'ASSISTANT_LEADER' || role === 'TRAINER');

  let scopeLabel = 'عرض فقط (نطاق شخصي)';
  if (isOwner) scopeLabel = 'صلاحيات المالك الكاملة';
  else if (isAdmin || isGroupLeader) scopeLabel = 'قيادة الفرق الكشفية الـ 9';
  else if (isMusicLeader) scopeLabel = 'الفريق الموسيقي (مستقل)';
  else if (isLeader) scopeLabel = 'قيادة الفرقة فقط';
  else if (role === 'PATROL_LEADER' || role === 'VICE_PATROL_LEADER' || role === 'SECRETARY' || role === 'TREASURER') {
    scopeLabel = 'عرض نطاق الطليعة';
  }

  return {
    isOwner,
    isFullGroupManager: isFullGroup,
    canManageRoles: isOwner || isAdmin,
    // Only leaders (and Owner/Admin/Group Leader) can register/add members and record attendance!
    canAddMembers: isOwner || isAdmin || isGroupLeader || role === 'TROOP_LEADER',
    canDismissMembers: isOwner || isAdmin || isGroupLeader,
    canDeleteMembers: isOwner || isAdmin,
    canResetPasswords: isOwner || isAdmin,
    canViewAuditLogs: isOwner || isAdmin,
    canManageAllTroops: isOwner || isAdmin || isGroupLeader,
    // Music team is completely separate: only Owner (or its own leader) manages it!
    canManageMusicTeam: isOwner || isMusicLeader,
    canManageOwnTroop: isFullGroup || role === 'TROOP_LEADER' || role === 'VICE_LEADER',
    canManagePatrolRoles: isFullGroup || role === 'TROOP_LEADER' || role === 'VICE_LEADER',
    canManageEvents: isLeader,
    canRecordAttendance: isLeader,
    canManageTransfers: isOwner || isAdmin || isGroupLeader || role === 'TROOP_LEADER',
    scopeLabel,
  };
}

export function getMemberAssignments(
  member: Pick<
    PublicMember,
    'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'
  >
): MemberAssignment[] {
  if (Array.isArray(member.memberships) && member.memberships.length > 0) {
    return member.memberships;
  }
  const list: MemberAssignment[] = [];
  if (member.troopId) {
    list.push({
      troopId: member.troopId,
      patrolId: member.patrolId || null,
      role: member.role,
      title: member.jobTitle || undefined,
    });
  }
  if (member.inMusicTeam && member.troopId !== 'troop-music') {
    list.push({
      troopId: 'troop-music',
      patrolId: null,
      role: member.musicRole || 'MEMBER',
      title: member.musicInstrument || undefined,
    });
  }
  return list;
}

export function isMemberInTroop(
  member: Pick<PublicMember, 'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'>,
  troopId: string
): boolean {
  if (member.troopId === troopId) return true;
  if (troopId === 'troop-music' && member.inMusicTeam) return true;
  return getMemberAssignments(member).some((a) => a.troopId === troopId);
}

export function isMemberInPatrol(
  member: Pick<PublicMember, 'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'>,
  patrolId: string
): boolean {
  if (member.patrolId === patrolId) return true;
  return getMemberAssignments(member).some((a) => a.patrolId === patrolId);
}

export function getMemberRoleInTroop(
  member: Pick<PublicMember, 'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'>,
  troopId: string
): Role | null {
  const match = getMemberAssignments(member).find((a) => a.troopId === troopId);
  if (match) return match.role;
  if (member.troopId === troopId) return member.role;
  if (troopId === 'troop-music' && member.inMusicTeam) return member.musicRole || 'MEMBER';
  return null;
}

export function hasRoleInTroop(
  member: Pick<PublicMember, 'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'>,
  troopId: string,
  roles: ReadonlySet<Role>
): boolean {
  const assignments = getMemberAssignments(member).filter((a) => a.troopId === troopId);
  if (assignments.some((a) => roles.has(a.role))) return true;
  return member.troopId === troopId && roles.has(member.role);
}

export function memberMatchesRole(
  member: Pick<PublicMember, 'troopId' | 'patrolId' | 'role' | 'jobTitle' | 'memberships' | 'inMusicTeam' | 'musicRole' | 'musicInstrument'>,
  role: Role
): boolean {
  if (member.role === role) return true;
  return getMemberAssignments(member).some((a) => a.role === role);
}
