import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  Activity,
  Announcement,
  AttendanceRecord,
  AuditLog,
  Meeting,
  Patrol,
  PublicMember,
  TransferRecord,
  Troop,
} from '../src/shared/types.ts';
import { hashPassword } from './auth.ts';
import {
  buildSeedMemberships,
  IMPORTED_MEMBERS_SEED,
  IMPORTED_PATROLS_SEED,
  IMPORTED_TROOP_LEADERS,
} from './importedRoster.ts';

export interface StoredMember extends PublicMember {
  passwordHash: string;
  failedAttempts: number;
  lockedUntil: string | null;
}

export interface StoredSession {
  tokenHash: string;
  memberId: string;
  createdAt: string;
  expiresAt: string;
}

export interface StoredPushSubscription {
  id: string;
  memberId: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  version: number;
  ownerClaimed: boolean;
  groupLogoUrl?: string | null;
  vapidKeys?: {
    publicKey: string;
    privateKey: string;
  };
  members: StoredMember[];
  troops: Troop[];
  patrols: Patrol[];
  meetings: Meeting[];
  activities: Activity[];
  announcements: Announcement[];
  meetingAttendance: AttendanceRecord[];
  activityAttendance: AttendanceRecord[];
  transfers: TransferRecord[];
  sessions: StoredSession[];
  pushSubscriptions: StoredPushSubscription[];
  auditLogs: AuditLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'modariya_scout.json');

let dbCache: DatabaseSchema | null = null;
let writeChain: Promise<void> = Promise.resolve();

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function toPublicMember(m: StoredMember): PublicMember {
  const { passwordHash: _p, failedAttempts: _f, lockedUntil: _l, ...pub } = m;
  return {
    ...pub,
    status: pub.status || (pub.active ? 'ACTIVE' : 'DISMISSED'),
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

// Canonical definition of the 9 exact Scout Troops + 1 completely independent Music Team
export function buildCanonicalTroops(now: string): Troop[] {
  return [
    {
      id: 'troop-ashbal',
      name: 'فرقة الأشبال',
      stage: 'ASHBAL',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'المرحلة التأسيسية للبنين لغرس قيم التعاون والانضباط والعمل الجماعي بأسلوب تربوي ممتع.',
      photoUrl: null,
      meetingDay: 'السبت 10:00 صباحاً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-zahrat',
      name: 'فرقة الزهرات',
      stage: 'ZAHRAT',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'المرحلة التأسيسية للفتيات لتنمية روح الصداقة والمبادرة والمهارات الحياتية.',
      photoUrl: null,
      meetingDay: 'السبت 10:00 صباحاً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-fityan',
      name: 'فرقة الفتيان',
      stage: 'FITYAN',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'فرقة الفتيان الكشفية، تركّز على المهارات الميدانية والعقد والاعتماد على النفس.',
      photoUrl: '/src/assets/images/troop_banner_camp_1798407878025.jpg',
      meetingDay: 'الجمعة 4:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-fatayat',
      name: 'فرقة الفتيات',
      stage: 'FATAYAT',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'فرقة الفتيات الكشفية لتعزيز القيادة والمسؤولية والأنشطة الكشفية والاجتماعية.',
      photoUrl: null,
      meetingDay: 'الجمعة 4:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-mutaqadim',
      name: 'فرقة المتقدم',
      stage: 'MUTAQADIM',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'مرحلة الكشاف المتقدم للمخيمات والرحلات الجبلية ومشاريع خدمة المجتمع.',
      photoUrl: null,
      meetingDay: 'الجمعة 6:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-murshidat',
      name: 'فرقة المرشدات',
      stage: 'MURSHIDAT',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'مرحلة المرشدات للتدريب الكشفي المتقدم وبرامج الريادة وخدمة المجتمع المحلي.',
      photoUrl: null,
      meetingDay: 'الجمعة 6:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-jawala',
      name: 'فرقة الجوالة',
      stage: 'JAWALA',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'مرحلة الجوالة للشباب، تركّز على التطوع والعمل القيادي والمشاريع التنموية.',
      photoUrl: null,
      meetingDay: 'الأربعاء 6:30 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-dalilat',
      name: 'فرقة الدليلات',
      stage: 'DALILAT',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'مرحلة الدليلات للشابات لتأهيل القيادات والمشاركة في خدمة البيئة والمجتمع.',
      photoUrl: null,
      meetingDay: 'الأربعاء 6:30 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-ruwad',
      name: 'فرقة الرواد',
      stage: 'RUWAD',
      category: 'SCOUT',
      isIndependent: false,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'فرقة الرواد لذوي الخبرة الكشفية والدعم الإشرافي والتراثي للفوج الأول – المضرية.',
      photoUrl: null,
      meetingDay: 'الخميس 7:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'troop-music',
      name: 'الفريق الموسيقي',
      stage: 'MUSIC',
      category: 'MUSIC',
      isIndependent: true,
      leaderId: null,
      viceLeaderId: null,
      assistantLeaderId: null,
      trainerId: null,
      description: 'فريق موسيقي مستقل تماماً عن الفرق الكشفية التسع، يُدار بشكل منفصل وله أعضاؤه واجتماعاته الخاصة.',
      photoUrl: null,
      meetingDay: 'الأحد 5:00 مساءً',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createInitialEmptyDb(): DatabaseSchema {
  return {
    version: 2,
    ownerClaimed: false,
    members: [],
    troops: [],
    patrols: [],
    meetings: [],
    activities: [],
    announcements: [],
    meetingAttendance: [],
    activityAttendance: [],
    transfers: [],
    sessions: [],
    pushSubscriptions: [],
    auditLogs: [],
  };
}

// Non-destructive migration for existing persisted DB files
function migrateDbIfNeeded(db: DatabaseSchema): boolean {
  let changed = false;
  const now = nowIso();

  for (const m of db.members) {
    if (!m.status) {
      m.status = m.active ? 'ACTIVE' : 'DISMISSED';
      changed = true;
    }
    if ((m.stage as string) === 'KASHAF') {
      m.stage = 'FITYAN';
      changed = true;
    }
    if (!Array.isArray(m.memberships) || m.memberships.length === 0) {
      const generated: NonNullable<StoredMember['memberships']> = [];
      if (m.troopId) {
        generated.push({
          troopId: m.troopId,
          patrolId: m.patrolId || null,
          role: m.role,
          title: m.jobTitle || undefined,
        });
      }
      if (m.inMusicTeam && m.troopId !== 'troop-music') {
        generated.push({
          troopId: 'troop-music',
          patrolId: null,
          role: m.musicRole || 'MEMBER',
          title: m.musicInstrument || 'عضو الفريق الموسيقي',
        });
      }
      if (generated.length > 0) {
        m.memberships = generated;
        changed = true;
      }
    }
  }

  for (const t of db.troops) {
    if (!t.category) {
      t.category = t.stage === 'MUSIC' ? 'MUSIC' : 'SCOUT';
      t.isIndependent = t.category === 'MUSIC';
      changed = true;
    }
    if ((t.stage as string) === 'KASHAF') {
      t.stage = 'FITYAN';
      if (t.name === 'فرقة الكشاف') t.name = 'فرقة الفتيان';
      changed = true;
    }
  }

  if (db.ownerClaimed) {
    const canonical = buildCanonicalTroops(now);
    for (const unit of canonical) {
      const exists = db.troops.some(
        (t) => t.id === unit.id || (t.stage === unit.stage && t.category === unit.category)
      );
      if (!exists) {
        db.troops.push(unit);
        changed = true;
      }
    }
  }

  if (!Array.isArray(db.pushSubscriptions)) {
    db.pushSubscriptions = [];
    changed = true;
  }

  if ((db.version || 1) < 2) {
    db.version = 2;
    changed = true;
  }

  return changed;
}

export function getDb(): DatabaseSchema {
  if (dbCache) return dbCache;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.members)) {
        const migrated = migrateDbIfNeeded(parsed);
        dbCache = parsed;
        if (migrated) persistDbSync(dbCache);
        return dbCache;
      }
    } catch (err) {
      console.error('Failed to read database file, starting fresh:', err);
    }
  }
  dbCache = createInitialEmptyDb();
  persistDbSync(dbCache);
  return dbCache;
}

export function getMusicTroopIds(db: DatabaseSchema = getDb()): Set<string> {
  return new Set(
    db.troops
      .filter((t) => t.category === 'MUSIC' || t.isIndependent || t.stage === 'MUSIC')
      .map((t) => t.id)
  );
}

function persistDbSync(db: DatabaseSchema): void {
  ensureDirs();
  const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export async function saveDb(): Promise<void> {
  const snapshot = getDb();
  writeChain = writeChain.then(async () => {
    try {
      ensureDirs();
      const tmpFile = `${DB_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmpFile, JSON.stringify(snapshot, null, 2), 'utf8');
      await fs.promises.rename(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Database persistence failed:', err);
      throw new Error('تعذر حفظ البيانات في الخادم');
    }
  });
  return writeChain;
}

export function addAuditLog(
  actor: Pick<PublicMember, 'id' | 'fullName' | 'role'>,
  action: string,
  targetType: string,
  targetId: string | null,
  details: string
): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    targetType,
    targetId,
    details,
    createdAt: nowIso(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs.length = 500;
  }
}

export async function seedInitialGroupData(
  owner: {
    membershipNumber: string;
    fullName: string;
    password: string;
    phone?: string;
    memberTempPassword: string;
    mustChangeMemberPassword?: boolean;
  }
): Promise<StoredMember> {
  const db = getDb();
  const now = nowIso();
  const ownerHash = await hashPassword(owner.password);
  const tempMemberHash = await hashPassword(owner.memberTempPassword);
  const ownerNumNormalized = owner.membershipNumber.trim().toLowerCase();
  const requirePwdChange = owner.mustChangeMemberPassword ?? false;

  const troops = buildCanonicalTroops(now);
  for (const t of troops) {
    const leaders = IMPORTED_TROOP_LEADERS[t.id];
    if (leaders) {
      if (leaders.leaderId) t.leaderId = leaders.leaderId;
      if (leaders.viceLeaderId) t.viceLeaderId = leaders.viceLeaderId;
      if (leaders.assistantLeaderId) t.assistantLeaderId = leaders.assistantLeaderId;
      if (leaders.trainerId) t.trainerId = leaders.trainerId;
    }
  }

  const patrols: Patrol[] = IMPORTED_PATROLS_SEED.map((p) => ({
    ...p,
    createdAt: now,
    updatedAt: now,
  }));

  let upgradedOwner: StoredMember | null = null;
  const members: StoredMember[] = IMPORTED_MEMBERS_SEED.map((seed) => {
    const isOwnerMatch = seed.num.toLowerCase() === ownerNumNormalized;
    const member: StoredMember = {
      id: `imp-${seed.num}`,
      membershipNumber: seed.num,
      fullName: isOwnerMatch && owner.fullName.trim() ? owner.fullName.trim() : seed.fullName,
      passwordHash: isOwnerMatch ? ownerHash : tempMemberHash,
      role: isOwnerMatch ? 'OWNER' : seed.role,
      troopId: seed.troopId,
      patrolId: seed.patrolId,
      stage: seed.stage,
      phone: isOwnerMatch && owner.phone?.trim() ? owner.phone.trim() : seed.phone,
      birthDate: '',
      joinDate: seed.joinDate || now.slice(0, 10),
      guardianName: '',
      guardianPhone: '',
      notes: isOwnerMatch
        ? 'مالك الفوج الأول – المضرية بكامل الصلاحيات على الفرق الـ 9 والفريق الموسيقي المستقل.'
        : '',
      scoutRank: seed.scoutRank,
      jobTitle: seed.jobTitle,
      inMusicTeam: seed.inMusicTeam,
      musicRole: seed.musicRole,
      musicInstrument: seed.musicInstrument,
      musicLevel: seed.musicLevel,
      memberships: buildSeedMemberships(seed),
      photoUrl: null,
      mustChangePassword: isOwnerMatch ? false : requirePwdChange,
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    if (isOwnerMatch) {
      upgradedOwner = member;
    }
    return member;
  });

  let ownerMember: StoredMember;
  if (upgradedOwner) {
    ownerMember = upgradedOwner;
  } else {
    ownerMember = {
      id: 'mem-owner',
      membershipNumber: owner.membershipNumber.trim(),
      fullName: owner.fullName.trim(),
      passwordHash: ownerHash,
      role: 'OWNER',
      troopId: null,
      patrolId: null,
      stage: 'QADA',
      phone: owner.phone?.trim() || '',
      birthDate: '',
      joinDate: now.slice(0, 10),
      guardianName: '',
      guardianPhone: '',
      notes: 'مالك الفوج الأول – المضرية بكامل الصلاحيات على الفرق الـ 9 والفريق الموسيقي المستقل.',
      scoutRank: 'قائد فوج',
      jobTitle: 'مالك الفوج',
      inMusicTeam: false,
      musicRole: null,
      musicInstrument: '',
      musicLevel: '',
      photoUrl: null,
      mustChangePassword: false,
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    members.unshift(ownerMember);
  }

  db.version = 2;
  db.members = members;
  db.troops = troops;
  db.patrols = patrols;
  db.meetings = [];
  db.activities = [];
  db.announcements = [];
  db.meetingAttendance = [];
  db.activityAttendance = [];
  db.transfers = [];
  db.sessions = [];
  db.auditLogs = [];
  db.ownerClaimed = true;

  const musicCount = members.filter((m) => m.inMusicTeam).length;
  addAuditLog(
    ownerMember,
    'تأسيس النظام واستيراد سجل الأعضاء',
    'SYSTEM',
    ownerMember.id,
    `تم تفعيل النظام واستيراد ${IMPORTED_MEMBERS_SEED.length} عضواً حقيقياً، و${patrols.length} طلائع، و${musicCount} عضواً في الفريق الموسيقي المستقل.`
  );

  await saveDb();
  return ownerMember;
}

export async function ensureDefaultSeeded(): Promise<void> {
  const db = getDb();
  const ownerPass = (process.env.DEFAULT_OWNER_PASSWORD || '12345678').trim();
  const memberPass = (process.env.DEFAULT_MEMBER_PASSWORD || '12345678').trim();

  if (!db.ownerClaimed || db.members.length === 0) {
    await seedInitialGroupData({
      membershipNumber: 'm-0000',
      fullName: 'مالك الفوج الأول – المضرية',
      password: ownerPass,
      phone: '',
      memberTempPassword: memberPass,
      mustChangeMemberPassword: false,
    });
    return;
  }

  // Always guarantee the permanent m-0000 Owner account exists (without resetting existing password)
  const existingOwner = db.members.find((m) => m.membershipNumber.toLowerCase() === 'm-0000');
  if (!existingOwner) {
    const now = nowIso();
    const ownerMember: StoredMember = {
      id: 'mem-owner',
      membershipNumber: 'm-0000',
      fullName: 'مالك الفوج الأول – المضرية',
      passwordHash: await hashPassword(ownerPass),
      role: 'OWNER',
      troopId: null,
      patrolId: null,
      stage: 'QADA',
      phone: '',
      birthDate: '',
      joinDate: now.slice(0, 10),
      guardianName: '',
      guardianPhone: '',
      notes: 'مالك الفوج الأول – المضرية بكامل الصلاحيات على الفرق الـ 9 والفريق الموسيقي المستقل.',
      scoutRank: 'قائد فوج',
      jobTitle: 'مالك الفوج',
      inMusicTeam: false,
      musicRole: null,
      musicInstrument: '',
      musicLevel: '',
      photoUrl: null,
      mustChangePassword: false,
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    };
    db.members.unshift(ownerMember);
    db.ownerClaimed = true;
    await saveDb();
  }
}
