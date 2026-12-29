import type {
  Activity,
  Announcement,
  Meeting,
  PublicMember,
  Role,
  ScopeType,
  Troop,
} from '../src/shared/types.ts';
import {
  getMemberAssignments,
  hasRoleInTroop,
  isMemberInPatrol,
  isMemberInTroop,
  LEADER_ROLES,
} from '../src/shared/types.ts';

export const FULL_GROUP_ROLES: ReadonlySet<Role> = new Set([
  'OWNER',
  'ADMIN',
  'GROUP_LEADER',
]);

export const ADMIN_ROLES: ReadonlySet<Role> = new Set(['OWNER', 'ADMIN']);

export const TROOP_ROLES: ReadonlySet<Role> = new Set([
  'TROOP_LEADER',
  'VICE_LEADER',
  'ASSISTANT_LEADER',
  'TRAINER',
]);

export function isOwner(actor: PublicMember): boolean {
  return actor.role === 'OWNER';
}

export function isFullGroup(actor: PublicMember): boolean {
  return FULL_GROUP_ROLES.has(actor.role);
}

export function isAdmin(actor: PublicMember): boolean {
  return ADMIN_ROLES.has(actor.role);
}

export function isTroopScoped(actor: PublicMember): boolean {
  return TROOP_ROLES.has(actor.role);
}

export function isLeader(actor: PublicMember): boolean {
  return LEADER_ROLES.has(actor.role);
}

export function isMusicTroop(troop?: Pick<Troop, 'category' | 'isIndependent' | 'stage'> | null): boolean {
  if (!troop) return false;
  return troop.category === 'MUSIC' || troop.isIndependent === true || troop.stage === 'MUSIC';
}

export function isMemberInMusic(member: Pick<PublicMember, 'stage' | 'troopId'>, musicTroopIds: Set<string>): boolean {
  return member.stage === 'MUSIC' || (!!member.troopId && musicTroopIds.has(member.troopId));
}

export function hasMusicTeamAccess(
  member: Pick<PublicMember, 'role' | 'stage' | 'troopId' | 'inMusicTeam'>,
  musicTroopIds: Set<string>
): boolean {
  if (member.role === 'OWNER') return true;
  if (member.inMusicTeam === true) return true;
  return isMemberInMusic(member, musicTroopIds);
}

const MUSIC_LEADER_ROLES: ReadonlySet<Role> = new Set([
  'TROOP_LEADER',
  'VICE_LEADER',
  'ASSISTANT_LEADER',
  'TRAINER',
]);

export function isMusicTeamLeader(
  member: Pick<PublicMember, 'role' | 'stage' | 'troopId' | 'inMusicTeam' | 'musicRole'>,
  musicTroopIds: Set<string>
): boolean {
  if (member.role === 'OWNER') return true;
  if (isMemberInMusic(member, musicTroopIds) && TROOP_ROLES.has(member.role)) return true;
  if (member.inMusicTeam === true && !!member.musicRole && MUSIC_LEADER_ROLES.has(member.musicRole)) {
    return true;
  }
  return false;
}

export function canViewMember(
  actor: PublicMember,
  target: PublicMember,
  musicTroopIds: Set<string> = new Set()
): boolean {
  // Owner has full unrestricted visibility across ALL 9 troops AND Music Team
  if (isOwner(actor)) return true;
  if (actor.id === target.id) return true;

  // Music Team leaders can view all Music Team members (dual or independent)
  if (
    isMusicTeamLeader(actor, musicTroopIds) &&
    (target.inMusicTeam === true || isMemberInMusic(target, musicTroopIds))
  ) {
    return true;
  }

  const actorInMusicOnly = isMemberInMusic(actor, musicTroopIds);
  const targetInMusicOnly = isMemberInMusic(target, musicTroopIds);

  // Music-only members remain strictly isolated from the 9 scout troops!
  if (actorInMusicOnly !== targetInMusicOnly) return false;

  if (actorInMusicOnly && targetInMusicOnly) {
    return isTroopScoped(actor) && !!actor.troopId && isMemberInTroop(target, actor.troopId);
  }

  // Scout troops (9 troops)
  if (isFullGroup(actor)) return true;

  // If actor has ANY leader role in a troop that target belongs to, they can view target
  const actorAssignments = getMemberAssignments(actor);
  for (const a of actorAssignments) {
    if (TROOP_ROLES.has(a.role) && !musicTroopIds.has(a.troopId) && isMemberInTroop(target, a.troopId)) {
      return true;
    }
  }
  if (isTroopScoped(actor) && actor.troopId && isMemberInTroop(target, actor.troopId)) {
    return true;
  }

  // Regular members / patrol sub-roles see mates in any patrol they belong to
  for (const a of actorAssignments) {
    if (a.patrolId && isMemberInPatrol(target, a.patrolId)) return true;
  }
  return !!actor.patrolId && isMemberInPatrol(target, actor.patrolId);
}

export function canViewTroop(actor: PublicMember, troop: Troop): boolean {
  if (isOwner(actor)) return true;
  if (isMusicTroop(troop)) {
    // Only Owner or members belonging to the Music Team (primary or dual) can see it!
    return actor.troopId === troop.id || actor.stage === 'MUSIC' || actor.inMusicTeam === true || isMemberInTroop(actor, troop.id);
  }
  // Music-only members cannot see the 9 scout troops!
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  return isMemberInTroop(actor, troop.id);
}

export function canManageTroop(actor: PublicMember, troop: Troop): boolean {
  if (isOwner(actor)) return true;
  if (isMusicTroop(troop)) {
    return isMusicTeamLeader(actor, new Set([troop.id]));
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  return hasRoleInTroop(actor, troop.id, new Set<Role>(['TROOP_LEADER', 'VICE_LEADER']));
}

export function canViewPatrol(
  actor: PublicMember,
  patrolTroop: Troop | undefined,
  patrolTroopId: string,
  patrolId: string
): boolean {
  if (isOwner(actor)) return true;
  if (patrolTroop && isMusicTroop(patrolTroop)) {
    return hasMusicTeamAccess(actor, new Set([patrolTroopId]));
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  if (hasRoleInTroop(actor, patrolTroopId, TROOP_ROLES)) return true;
  return isMemberInPatrol(actor, patrolId);
}

export function canManagePatrol(
  actor: PublicMember,
  patrolTroop: Troop | undefined,
  patrolTroopId: string
): boolean {
  if (isOwner(actor)) return true;
  if (patrolTroop && isMusicTroop(patrolTroop)) {
    return isMusicTeamLeader(actor, new Set([patrolTroopId]));
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  return hasRoleInTroop(actor, patrolTroopId, new Set<Role>(['TROOP_LEADER', 'VICE_LEADER']));
}

export function canViewScopedEvent(
  actor: PublicMember,
  item: { scope: ScopeType; troopId: string | null; patrolId: string | null; targetMemberIds?: string[] },
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  const actorInMusicOnly = isMemberInMusic(actor, musicTroopIds);
  const eventInMusic = !!item.troopId && musicTroopIds.has(item.troopId);

  // Music Team events are strictly separate from Scout Group events!
  if (eventInMusic) {
    return hasMusicTeamAccess(actor, musicTroopIds);
  }
  if (actorInMusicOnly) {
    return false;
  }

  // Specific-member targeted events: visible to targeted members, full-group managers, and leaders of that troop
  if (Array.isArray(item.targetMemberIds) && item.targetMemberIds.length > 0) {
    if (isFullGroup(actor)) return true;
    if (item.targetMemberIds.includes(actor.id)) return true;
    if (item.troopId && hasRoleInTroop(actor, item.troopId, TROOP_ROLES)) return true;
    return false;
  }

  if (isFullGroup(actor)) return true;
  if (item.scope === 'GROUP') return true;
  if (item.scope === 'TROOP') {
    return !!item.troopId && isMemberInTroop(actor, item.troopId);
  }
  if (item.scope === 'PATROL') {
    if (item.troopId && hasRoleInTroop(actor, item.troopId, TROOP_ROLES)) {
      return true;
    }
    return !!item.patrolId && isMemberInPatrol(actor, item.patrolId);
  }
  return false;
}

export function canManageScopedEvent(
  actor: PublicMember,
  scope: ScopeType,
  troopId: string | null,
  _patrolId: string | null,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  const targetInMusic = !!troopId && musicTroopIds.has(troopId);
  if (targetInMusic) {
    return scope !== 'GROUP' && isMusicTeamLeader(actor, musicTroopIds);
  }

  if (isMemberInMusic(actor, musicTroopIds)) {
    return false;
  }

  if (isFullGroup(actor)) return true;
  if (scope === 'GROUP') return false;
  return !!troopId && hasRoleInTroop(actor, troopId, TROOP_ROLES);
}

export function canRecordAttendanceForMember(
  actor: PublicMember,
  target: PublicMember,
  event: Pick<Meeting | Activity, 'scope' | 'troopId' | 'patrolId'>,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  const eventInMusic = !!event.troopId && musicTroopIds.has(event.troopId);
  if (eventInMusic) {
    return (
      isMusicTeamLeader(actor, musicTroopIds) &&
      (target.inMusicTeam === true || isMemberInMusic(target, musicTroopIds))
    );
  }

  // STRICT: ONLY LEADERS can record attendance! Patrol sub-roles & members cannot!
  if (!isLeader(actor)) return false;

  if (!canViewScopedEvent(actor, event, musicTroopIds)) return false;

  const actorInMusicOnly = isMemberInMusic(actor, musicTroopIds);
  const targetInMusicOnly = isMemberInMusic(target, musicTroopIds);
  if (actorInMusicOnly || targetInMusicOnly) return false;

  if (isFullGroup(actor)) return true;

  if (event.scope === 'TROOP' && event.troopId) {
    return hasRoleInTroop(actor, event.troopId, TROOP_ROLES) && isMemberInTroop(target, event.troopId);
  }
  if (event.scope === 'PATROL' && event.patrolId && event.troopId) {
    return hasRoleInTroop(actor, event.troopId, TROOP_ROLES) && isMemberInPatrol(target, event.patrolId);
  }
  if (event.scope === 'GROUP') {
    const actorAssignments = getMemberAssignments(actor);
    return actorAssignments.some(
      (a) => TROOP_ROLES.has(a.role) && !musicTroopIds.has(a.troopId) && isMemberInTroop(target, a.troopId)
    );
  }

  return false;
}

export function canEditMember(
  actor: PublicMember,
  target: PublicMember,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;
  if (actor.id === target.id) return true;

  const actorInMusicOnly = isMemberInMusic(actor, musicTroopIds);
  const targetInMusicOnly = isMemberInMusic(target, musicTroopIds);
  if (actorInMusicOnly !== targetInMusicOnly) return false;

  if (actorInMusicOnly && targetInMusicOnly) {
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && actor.troopId === target.troopId;
  }

  if (isAdmin(actor)) {
    if (target.role === 'OWNER') return false;
    return true;
  }
  if (actor.role === 'GROUP_LEADER' && target.role !== 'OWNER' && target.role !== 'ADMIN') return true;

  const actorAssignments = getMemberAssignments(actor);
  for (const a of actorAssignments) {
    if (a.role === 'TROOP_LEADER' && !musicTroopIds.has(a.troopId) && isMemberInTroop(target, a.troopId) && !FULL_GROUP_ROLES.has(target.role)) {
      return true;
    }
  }
  return false;
}

export function canDismissMember(
  actor: PublicMember,
  target: PublicMember,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (target.role === 'OWNER') return false;
  if (actor.id === target.id) return false;
  if (isOwner(actor)) return true;

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = isMemberInMusic(target, musicTroopIds);
  if (actorInMusic !== targetInMusic) return false;

  if (isAdmin(actor)) return true;
  if (actor.role === 'GROUP_LEADER' && target.role !== 'ADMIN') return true;
  return false;
}

export function canDeleteMemberPermanently(actor: PublicMember, target: PublicMember): boolean {
  if (target.role === 'OWNER') return false;
  if (actor.id === target.id) return false;
  return isOwner(actor) || (isAdmin(actor) && target.role !== 'ADMIN');
}

export function canUploadPhoto(
  actor: PublicMember,
  targetType: 'MEMBER' | 'TROOP' | 'PATROL' | 'ACTIVITY',
  targetTroopId: string | null,
  targetMemberId: string | undefined,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  const targetInMusic = !!targetTroopId && musicTroopIds.has(targetTroopId);
  if (targetInMusic) {
    return isMusicTeamLeader(actor, musicTroopIds);
  }
  if (isMemberInMusic(actor, musicTroopIds)) {
    return targetType === 'MEMBER' && targetMemberId === actor.id;
  }

  if (isFullGroup(actor)) return true;
  if (targetType === 'MEMBER') {
    if (targetMemberId && actor.id === targetMemberId) return true;
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && !!actor.troopId && actor.troopId === targetTroopId;
  }
  return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && !!actor.troopId && actor.troopId === targetTroopId;
}

export type ScopedAnnouncement = Pick<Announcement, 'scope' | 'troopId' | 'patrolId'>;
