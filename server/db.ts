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
  Role,
  ScoutStage,
  TransferRecord,
  Troop,
} from '../src/shared/types.ts';
import { hashPassword } from './auth.ts';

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

export interface DatabaseSchema {
  version: number;
  ownerClaimed: boolean;
  groupLogoUrl?: string | null;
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

function offsetDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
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
  owner: { membershipNumber: string; fullName: string; password: string; phone?: string },
  includeSampleData: boolean,
  sampleMembersPassword?: string
): Promise<StoredMember> {
  const db = getDb();
  const now = nowIso();
  const ownerHash = await hashPassword(owner.password);

  const ownerMember: StoredMember = {
    id: 'mem-owner',
    membershipNumber: owner.membershipNumber.trim(),
    fullName: owner.fullName.trim(),
    passwordHash: ownerHash,
    role: 'OWNER',
    troopId: null,
    patrolId: null,
    stage: 'QADA',
    phone: owner.phone?.trim() || '',
    birthDate: '1988-05-14',
    joinDate: '2014-09-01',
    guardianName: '',
    guardianPhone: '',
    notes: 'مالك الفوج الأول – المضرية بكامل الصلاحيات على الفرق الـ 9 والفريق الموسيقي المستقل.',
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

  db.version = 2;
  db.members = [ownerMember];
  // Always create the 9 exact Scout Troops + the separate Music Team!
  db.troops = buildCanonicalTroops(now);
  db.patrols = [];
  db.meetings = [];
  db.activities = [];
  db.announcements = [];
  db.meetingAttendance = [];
  db.activityAttendance = [];
  db.transfers = [];
  db.sessions = [];
  db.ownerClaimed = true;

  if (includeSampleData && sampleMembersPassword && sampleMembersPassword.length >= 6) {
    const sampleHash = await hashPassword(sampleMembersPassword);
    const makeMember = (
      id: string,
      num: string,
      fullName: string,
      role: Role,
      stage: ScoutStage,
      troopId: string | null,
      patrolId: string | null,
      phone: string,
      joinDate: string,
      guardianName = '',
      guardianPhone = ''
    ): StoredMember => ({
      id,
      membershipNumber: num,
      fullName,
      passwordHash: sampleHash,
      role,
      troopId,
      patrolId,
      stage,
      phone,
      birthDate:
        stage === 'ASHBAL' || stage === 'ZAHRAT'
          ? '2015-04-12'
          : stage === 'FITYAN' || stage === 'FATAYAT'
            ? '2012-07-20'
            : stage === 'MUTAQADIM' || stage === 'MURSHIDAT'
              ? '2009-02-18'
              : '1997-08-03',
      joinDate,
      guardianName,
      guardianPhone,
      notes: '',
      photoUrl: null,
      mustChangePassword: true,
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    });

    // Attach sample leader IDs to canonical troops
    const byId = (id: string) => db.troops.find((t) => t.id === id)!;
    byId('troop-fityan').leaderId = 'mem-2001';
    byId('troop-fityan').viceLeaderId = 'mem-2002';
    byId('troop-fityan').assistantLeaderId = 'mem-2003';
    byId('troop-fityan').trainerId = 'mem-2004';
    byId('troop-ashbal').leaderId = 'mem-2010';
    byId('troop-zahrat').leaderId = 'mem-2015';
    byId('troop-fatayat').leaderId = 'mem-2016';
    byId('troop-mutaqadim').leaderId = 'mem-2020';
    byId('troop-murshidat').leaderId = 'mem-2021';
    byId('troop-jawala').leaderId = 'mem-2022';
    byId('troop-dalilat').leaderId = 'mem-2023';
    byId('troop-ruwad').leaderId = 'mem-2024';
    byId('troop-music').leaderId = 'mem-5001';

    // Patrols across troops
    db.patrols = [
      {
        id: 'patrol-saqr',
        troopId: 'troop-fityan',
        name: 'طليعة الصقر',
        motto: 'علوٌّ وهمّة في كل مهمة',
        leaderId: 'mem-3001',
        viceLeaderId: 'mem-3002',
        secretaryId: 'mem-3003',
        treasurerId: 'mem-3004',
        photoUrl: '/src/assets/images/scout_activity_hike_1798407878475.jpg',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'patrol-nisr',
        troopId: 'troop-fityan',
        name: 'طليعة النسر',
        motto: 'دقة وبصيرة وعملٌ مستمر',
        leaderId: 'mem-3011',
        viceLeaderId: null,
        secretaryId: null,
        treasurerId: null,
        photoUrl: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'patrol-fajr',
        troopId: 'troop-ashbal',
        name: 'سداسي الفجر',
        motto: 'نبدأ بالخير كل يوم',
        leaderId: 'mem-3021',
        viceLeaderId: null,
        secretaryId: null,
        treasurerId: null,
        photoUrl: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'patrol-arz',
        troopId: 'troop-mutaqadim',
        name: 'طليعة الأرز',
        motto: 'ثباتٌ وعطاء',
        leaderId: 'mem-3031',
        viceLeaderId: null,
        secretaryId: null,
        treasurerId: null,
        photoUrl: null,
        createdAt: now,
        updatedAt: now,
      },
    ];

    const sampleMembers: StoredMember[] = [
      makeMember('mem-1001', '1001', 'عمر خالد الحسن', 'ADMIN', 'QADA', null, null, '0944110001', '2016-01-10'),
      makeMember('mem-1002', '1002', 'طارق محمود النجار', 'GROUP_LEADER', 'QADA', null, null, '0944110002', '2015-03-22'),
      // Fityan leaders + patrol
      makeMember('mem-2001', '2001', 'بلال سعيد الصالح', 'TROOP_LEADER', 'FITYAN', 'troop-fityan', null, '0944220001', '2018-09-01'),
      makeMember('mem-2002', '2002', 'يوسف سامر الخطيب', 'VICE_LEADER', 'FITYAN', 'troop-fityan', null, '0944220002', '2019-10-15'),
      makeMember('mem-2003', '2003', 'حمزة عدنان رشيد', 'ASSISTANT_LEADER', 'FITYAN', 'troop-fityan', null, '0944220003', '2020-02-01'),
      makeMember('mem-2004', '2004', 'مازن عبدالله درويش', 'TRAINER', 'FITYAN', 'troop-fityan', null, '0944220004', '2019-06-12'),
      makeMember('mem-3001', '3001', 'كريم بلال الأحمد', 'PATROL_LEADER', 'FITYAN', 'troop-fityan', 'patrol-saqr', '0955330001', '2022-09-05', 'بلال الأحمد', '0944330001'),
      makeMember('mem-3002', '3002', 'أنس فراس العلي', 'VICE_PATROL_LEADER', 'FITYAN', 'troop-fityan', 'patrol-saqr', '0955330002', '2022-10-10', 'فراس العلي', '0944330002'),
      makeMember('mem-3003', '3003', 'رامي وائل مراد', 'SECRETARY', 'FITYAN', 'troop-fityan', 'patrol-saqr', '0955330003', '2023-01-12', 'وائل مراد', '0944330003'),
      makeMember('mem-3004', '3004', 'زيد مازن الشهابي', 'TREASURER', 'FITYAN', 'troop-fityan', 'patrol-saqr', '0955330004', '2023-02-20', 'مازن الشهابي', '0944330004'),
      makeMember('mem-4001', '4001', 'ليث عامر المصري', 'MEMBER', 'FITYAN', 'troop-fityan', 'patrol-saqr', '', '2024-03-01', 'عامر المصري', '0944440001'),
      makeMember('mem-3011', '3011', 'سلمان حسن البكري', 'PATROL_LEADER', 'FITYAN', 'troop-fityan', 'patrol-nisr', '0955330011', '2022-08-22', 'حسن البكري', '0944330011'),
      // Leaders of the other 8 scout troops
      makeMember('mem-2010', '2010', 'أحمد فوزي العبدالله', 'TROOP_LEADER', 'ASHBAL', 'troop-ashbal', null, '0944220010', '2019-09-01'),
      makeMember('mem-3021', '3021', 'يزن محمد الدبس', 'PATROL_LEADER', 'ASHBAL', 'troop-ashbal', 'patrol-fajr', '', '2024-02-01', 'محمد الدبس', '0944330021'),
      makeMember('mem-2015', '2015', 'سارة خالد المنجد', 'TROOP_LEADER', 'ZAHRAT', 'troop-zahrat', null, '0944220015', '2020-09-01'),
      makeMember('mem-2016', '2016', 'نور الهدى العلي', 'TROOP_LEADER', 'FATAYAT', 'troop-fatayat', null, '0944220016', '2019-11-01'),
      makeMember('mem-2020', '2020', 'مصطفى وليد حمود', 'TROOP_LEADER', 'MUTAQADIM', 'troop-mutaqadim', null, '0944220020', '2017-10-01'),
      makeMember('mem-3031', '3031', 'تيم رامي العيسى', 'PATROL_LEADER', 'MUTAQADIM', 'troop-mutaqadim', 'patrol-arz', '0955330031', '2021-11-15', 'رامي العيسى', '0944330031'),
      makeMember('mem-2021', '2021', 'لمى حسام الحموي', 'TROOP_LEADER', 'MURSHIDAT', 'troop-murshidat', null, '0944220021', '2018-04-01'),
      makeMember('mem-2022', '2022', 'وسام زياد الطويل', 'TROOP_LEADER', 'JAWALA', 'troop-jawala', null, '0944220022', '2017-01-12'),
      makeMember('mem-2023', '2023', 'دانا عماد البني', 'TROOP_LEADER', 'DALILAT', 'troop-dalilat', null, '0944220023', '2018-09-15'),
      makeMember('mem-2024', '2024', 'سامي عبدالقادر الحمصي', 'TROOP_LEADER', 'RUWAD', 'troop-ruwad', null, '0944220024', '2012-03-01'),
      // Completely independent Music Team members (isolated from the 9 scout troops!)
      makeMember('mem-5001', '5001', 'راشد مروان العطار', 'TROOP_LEADER', 'MUSIC', 'troop-music', null, '0944550001', '2021-01-15'),
      makeMember('mem-5002', '5002', 'باسل غسان حلاق', 'MEMBER', 'MUSIC', 'troop-music', null, '0944550002', '2022-05-20'),
    ];
    db.members.push(...sampleMembers);

    db.meetings = [
      {
        id: 'meet-1',
        title: 'الاجتماع العام للفرق الكشفية التسع',
        scope: 'GROUP',
        troopId: null,
        patrolId: null,
        date: offsetDate(0),
        startTime: '16:00',
        endTime: '18:00',
        location: 'مقر الفوج الأول – المضرية',
        agenda: 'مراجعة خطة الفصل وتوزيع المهام على قادة الفرق التسع.',
        notes: 'الالتزام بالزي الكشفي الكامل.',
        createdBy: ownerMember.id,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'meet-2',
        title: 'لقاء فرقة الفتيان – مهارات العقد والربطات',
        scope: 'TROOP',
        troopId: 'troop-fityan',
        patrolId: null,
        date: offsetDate(-7),
        startTime: '16:00',
        endTime: '17:30',
        location: 'ساحة التدريب الخارجية',
        agenda: 'تطبيق عملي لعقدة التقصير والوتد.',
        notes: '',
        createdBy: 'mem-2001',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'meet-music-1',
        title: 'بروفة الفريق الموسيقي (مستقل)',
        scope: 'TROOP',
        troopId: 'troop-music',
        patrolId: null,
        date: offsetDate(2),
        startTime: '17:00',
        endTime: '19:00',
        location: 'قاعة التدريب الموسيقي',
        agenda: 'التدريب على المقطوعات الخاصة بالعرض القادم.',
        notes: 'خاص بأعضاء الفريق الموسيقي فقط.',
        createdBy: 'mem-5001',
        createdAt: now,
        updatedAt: now,
      },
    ];

    db.activities = [
      {
        id: 'act-1',
        title: 'مسير وتطبيق بوصلة – تلال المضرية',
        category: 'HIKE',
        scope: 'GROUP',
        troopId: null,
        patrolId: null,
        date: offsetDate(-3),
        location: 'مسار الصنوبر – المضرية',
        description: 'رحلة ميدانية صباحية للتدريب على قراءة الخريطة والبوصلة.',
        photoUrl: '/src/assets/images/scout_activity_hike_1798407878475.jpg',
        createdBy: ownerMember.id,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'act-2',
        title: 'مخيم فرقة الفتيان نهاية الأسبوع',
        category: 'CAMP',
        scope: 'TROOP',
        troopId: 'troop-fityan',
        patrolId: null,
        date: offsetDate(14),
        location: 'موقع المخيم الكشفي',
        description: 'مخيم لمدة يومين يشمل نصب الخيام والطهي الخلوي.',
        photoUrl: '/src/assets/images/troop_banner_camp_1798407878025.jpg',
        createdBy: 'mem-2001',
        createdAt: now,
        updatedAt: now,
      },
    ];

    db.announcements = [
      {
        id: 'ann-1',
        title: 'تحديث صلاحيات التسجيل والفرق التسع',
        body: 'صلاحية إضافة الأعضاء وتسجيل الحضور محصورة بالقادة فقط، مع فصل كامل بين الفرق الكشفية التسع والفريق الموسيقي المستقل.',
        scope: 'GROUP',
        troopId: null,
        patrolId: null,
        priority: 'IMPORTANT',
        authorId: ownerMember.id,
        createdAt: now,
        updatedAt: now,
      },
    ];

    db.meetingAttendance = [
      {
        id: 'm-att-mem-3001',
        kind: 'MEETING',
        eventId: 'meet-2',
        memberId: 'mem-3001',
        status: 'PRESENT',
        excuseReason: '',
        recordedBy: 'mem-2001',
        recordedVia: 'QR',
        clientUpdatedAt: now,
        updatedAt: now,
      },
      {
        id: 'm-att-mem-3002',
        kind: 'MEETING',
        eventId: 'meet-2',
        memberId: 'mem-3002',
        status: 'PRESENT',
        excuseReason: '',
        recordedBy: 'mem-2001',
        recordedVia: 'MANUAL',
        clientUpdatedAt: now,
        updatedAt: now,
      },
      {
        id: 'm-att-mem-3004',
        kind: 'MEETING',
        eventId: 'meet-2',
        memberId: 'mem-3004',
        status: 'EXCUSED',
        excuseReason: 'ظرف عائلي طارئ',
        recordedBy: 'mem-2001',
        recordedVia: 'MANUAL',
        clientUpdatedAt: now,
        updatedAt: now,
      },
    ];

    db.transfers = [
      {
        id: 'tr-1',
        memberId: 'mem-3001',
        fromStage: 'ASHBAL',
        toStage: 'FITYAN',
        fromTroopId: 'troop-ashbal',
        toTroopId: 'troop-fityan',
        fromPatrolId: 'patrol-fajr',
        toPatrolId: 'patrol-saqr',
        reason: 'اجتياز متطلبات مرحلة الأشبال وإتمام السن القانوني.',
        effectiveDate: '2024-09-15',
        recordedBy: ownerMember.id,
        createdAt: now,
      },
    ];
  }

  addAuditLog(
    ownerMember,
    'تأسيس النظام وحساب مالك الفوج',
    'SYSTEM',
    ownerMember.id,
    includeSampleData
      ? 'تم تفعيل النظام مع الفرق الـ 9 والفريق الموسيقي المستقل وبيانات تجريبية.'
      : 'تم تفعيل النظام مع الفرق الـ 9 والفريق الموسيقي المستقل.'
  );

  await saveDb();
  return ownerMember;
}
