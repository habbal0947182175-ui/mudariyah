import type {
  Activity,
  Announcement,
  Meeting,
  PublicMember,
  Role,
  ScopeType,
  Troop,
} from '../src/shared/types.ts';
import { LEADER_ROLES } from '../src/shared/types.ts';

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

export function canViewMember(
  actor: PublicMember,
  target: PublicMember,
  musicTroopIds: Set<string> = new Set()
): boolean {
  // Owner has full unrestricted visibility across ALL 9 troops AND Music Team
  if (isOwner(actor)) return true;
  if (actor.id === target.id) return true;

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = isMemberInMusic(target, musicTroopIds);

  // Music Team is strictly isolated from the 9 scout troops!
  if (actorInMusic !== targetInMusic) return false;

  if (actorInMusic && targetInMusic) {
    return isTroopScoped(actor) && !!actor.troopId && actor.troopId === target.troopId;
  }

  // Scout troops (9 troops)
  if (isFullGroup(actor)) return true;
  if (isTroopScoped(actor)) {
    return !!actor.troopId && target.troopId === actor.troopId;
  }
  // Regular members / patrol sub-roles only see basic info of their own patrol mates
  return !!actor.patrolId && target.patrolId === actor.patrolId;
}

export function canViewTroop(actor: PublicMember, troop: Troop): boolean {
  if (isOwner(actor)) return true;
  if (isMusicTroop(troop)) {
    // Only Owner or members belonging to the Music Team can see it!
    return actor.troopId === troop.id || actor.stage === 'MUSIC';
  }
  // Music team members cannot see the 9 scout troops!
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  return actor.troopId === troop.id;
}

export function canManageTroop(actor: PublicMember, troop: Troop): boolean {
  if (isOwner(actor)) return true;
  if (isMusicTroop(troop)) {
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && actor.troopId === troop.id;
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  if (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') {
    return actor.troopId === troop.id;
  }
  return false;
}

export function canViewPatrol(
  actor: PublicMember,
  patrolTroop: Troop | undefined,
  patrolTroopId: string,
  patrolId: string
): boolean {
  if (isOwner(actor)) return true;
  if (patrolTroop && isMusicTroop(patrolTroop)) {
    return actor.troopId === patrolTroopId;
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  if (isTroopScoped(actor)) return actor.troopId === patrolTroopId;
  return actor.patrolId === patrolId;
}

export function canManagePatrol(
  actor: PublicMember,
  patrolTroop: Troop | undefined,
  patrolTroopId: string
): boolean {
  if (isOwner(actor)) return true;
  if (patrolTroop && isMusicTroop(patrolTroop)) {
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && actor.troopId === patrolTroopId;
  }
  if (actor.stage === 'MUSIC') return false;
  if (isFullGroup(actor)) return true;
  if (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') {
    return actor.troopId === patrolTroopId;
  }
  return false;
}

export function canViewScopedEvent(
  actor: PublicMember,
  item: { scope: ScopeType; troopId: string | null; patrolId: string | null },
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const eventInMusic = !!item.troopId && musicTroopIds.has(item.troopId);

  // Music Team events are strictly separate from Scout Group events!
  if (eventInMusic) {
    return actorInMusic && actor.troopId === item.troopId;
  }
  if (actorInMusic) {
    return false;
  }

  if (isFullGroup(actor)) return true;
  if (item.scope === 'GROUP') return true;
  if (item.scope === 'TROOP') {
    return !!actor.troopId && item.troopId === actor.troopId;
  }
  if (item.scope === 'PATROL') {
    if (isTroopScoped(actor)) {
      return !!actor.troopId && item.troopId === actor.troopId;
    }
    return !!actor.patrolId && item.patrolId === actor.patrolId;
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

  // STRICT: Only Leaders can create/manage events!
  if (!isLeader(actor)) return false;

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = !!troopId && musicTroopIds.has(troopId);

  if (actorInMusic || targetInMusic) {
    return actorInMusic && targetInMusic && actor.troopId === troopId && scope !== 'GROUP';
  }

  if (isFullGroup(actor)) return true;
  if (isTroopScoped(actor)) {
    if (scope === 'GROUP') return false;
    return !!actor.troopId && troopId === actor.troopId;
  }
  return false;
}

export function canRecordAttendanceForMember(
  actor: PublicMember,
  target: PublicMember,
  event: Pick<Meeting | Activity, 'scope' | 'troopId' | 'patrolId'>,
  musicTroopIds: Set<string> = new Set()
): boolean {
  if (isOwner(actor)) return true;

  // STRICT: ONLY LEADERS can record attendance! Patrol sub-roles & members cannot!
  if (!isLeader(actor)) return false;

  if (!canViewScopedEvent(actor, event, musicTroopIds)) return false;

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = isMemberInMusic(target, musicTroopIds);
  if (actorInMusic !== targetInMusic) return false;

  if (actorInMusic && targetInMusic) {
    return !!actor.troopId && target.troopId === actor.troopId;
  }

  if (isFullGroup(actor)) return true;

  if (isTroopScoped(actor)) {
    // Strictly only members of the actor's own troop!
    return !!actor.troopId && target.troopId === actor.troopId;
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

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = isMemberInMusic(target, musicTroopIds);
  if (actorInMusic !== targetInMusic) return false;

  if (actorInMusic && targetInMusic) {
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && actor.troopId === target.troopId;
  }

  if (isAdmin(actor)) {
    if (target.role === 'OWNER') return false;
    return true;
  }
  if (actor.role === 'GROUP_LEADER' && target.role !== 'OWNER' && target.role !== 'ADMIN') return true;
  if (actor.role === 'TROOP_LEADER' && !!actor.troopId && target.troopId === actor.troopId && !FULL_GROUP_ROLES.has(target.role)) {
    return true;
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

  const actorInMusic = isMemberInMusic(actor, musicTroopIds);
  const targetInMusic = !!targetTroopId && musicTroopIds.has(targetTroopId);
  if (targetInMusic && !actorInMusic) return false;
  if (!targetInMusic && actorInMusic) return targetType === 'MEMBER' && targetMemberId === actor.id;

  if (isFullGroup(actor)) return true;
  if (targetType === 'MEMBER') {
    if (targetMemberId && actor.id === targetMemberId) return true;
    return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && !!actor.troopId && actor.troopId === targetTroopId;
  }
  return (actor.role === 'TROOP_LEADER' || actor.role === 'VICE_LEADER') && !!actor.troopId && actor.troopId === targetTroopId;
}

export type ScopedAnnouncement = Pick<Announcement, 'scope' | 'troopId' | 'patrolId'>;
