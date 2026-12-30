import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  buildSeedMemberships,
  IMPORTED_MEMBERS_SEED,
  IMPORTED_PATROLS_SEED,
  IMPORTED_TROOP_LEADERS,
} from '../../server/importedRoster.ts';
import type {
  Activity,
  Announcement,
  AttendanceRecord,
  AuditLog,
  BootstrapPayload,
  Meeting,
  MemberAssignment,
  Patrol,
  PublicMember,
  Role,
  ScoutStage,
  SyncAttendanceItem,
  SyncAttendanceResultItem,
  TransferRecord,
  Troop,
  TroopCategory,
} from '../shared/types.ts';
import { buildCanonicalTroops } from './canonicalSeed.ts';
import { auth, db, handleFirestoreError, OperationType, OWNER_EMAIL } from './firebase.ts';

function makeId(prefix: string): string {
  const raw = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${raw}`;
}

function clamp(val: string | undefined | null, maxLen: number): string {
  if (!val) return '';
  return String(val).slice(0, maxLen);
}

function optStr(val: string | undefined | null, maxLen: number): string | null {
  if (val === undefined || val === null || val === '') return null;
  return String(val).slice(0, maxLen);
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeDoc<T>(id: string, raw: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...raw, id };
  if ('createdAt' in raw) out.createdAt = tsToIso(raw.createdAt);
  if ('updatedAt' in raw) out.updatedAt = tsToIso(raw.updatedAt);
  return out as T;
}

export function isCloudSessionActive(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
}

async function writeAuditLog(
  actor: Pick<PublicMember, 'id' | 'fullName' | 'role'>,
  action: string,
  targetType: string,
  targetId: string | null,
  details: string
): Promise<void> {
  const id = makeId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorId: clamp(actor.id, 128),
      actorName: clamp(actor.fullName, 120),
      actorRole: clamp(actor.role, 40),
      action: clamp(action, 160),
      targetType: clamp(targetType, 40),
      targetId: targetId ? clamp(targetId, 128) : null,
      details: clamp(details, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

async function getCurrentCloudActor(): Promise<PublicMember> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('يرجى تسجيل الدخول بحساب Google الموثّق للمتابعة.');
  }
  if (user.email === OWNER_EMAIL) {
    const ownerMemberId = 'mem-owner';
    try {
      const snap = await getDoc(doc(db, 'members', ownerMemberId));
      if (snap.exists()) {
        return normalizeDoc<PublicMember>(snap.id, snap.data());
      }
    } catch {
      // fallback below
    }
    return {
      id: ownerMemberId,
      membershipNumber: 'OWNER-01',
      fullName: user.displayName || 'مالك الفوج الأول – المضرية',
      role: 'OWNER',
      troopId: null,
      patrolId: null,
      stage: 'QADA',
      phone: '',
      birthDate: '',
      joinDate: new Date().toISOString().slice(0, 10),
      guardianName: '',
      guardianPhone: '',
      notes: '',
      photoUrl: user.photoURL || null,
      mustChangePassword: false,
      active: true,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
  const linkSnap = await getDoc(doc(db, 'userLinks', user.uid));
  if (!linkSnap.exists()) {
    throw new Error('حساب Google هذا غير مربوط بحساب عضو بعد. تواصل مع مالك الفوج.');
  }
  const linkData = linkSnap.data() as { memberId: string; status: string };
  if (linkData.status !== 'ACTIVE') {
    throw new Error('هذا الحساب مفصول من الفوج أو غير نشط.');
  }
  const memSnap = await getDoc(doc(db, 'members', linkData.memberId));
  if (!memSnap.exists()) {
    throw new Error('سجل العضو غير موجود.');
  }
  return normalizeDoc<PublicMember>(memSnap.id, memSnap.data());
}

/**
 * One-time idempotent cloud database seed when the verified Owner logs in
 * for the first time on an empty Firestore database.
 */
async function seedInitialCloudDatabaseIfNeeded(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.email !== OWNER_EMAIL) return;

  const settingsRef = doc(db, 'settings', 'group');
  let settingsSnap;
  try {
    settingsSnap = await getDoc(settingsRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/group');
  }

  if (settingsSnap.exists() && settingsSnap.data()?.initialized === true) {
    // Ensure owner userLink exists even on recovery
    const linkRef = doc(db, 'userLinks', user.uid);
    const linkSnap = await getDoc(linkRef).catch(() => null);
    if (!linkSnap || !linkSnap.exists()) {
      await setDoc(linkRef, {
        uid: user.uid,
        email: OWNER_EMAIL,
        memberId: 'mem-owner',
        role: 'OWNER',
        troopId: null,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return;
  }

  const nowStr = new Date().toISOString();

  // Batch 1: Troops (must commit BEFORE patrols because patrol create rules check exists(troop))
  const troops = buildCanonicalTroops(nowStr);
  const troopBatch = writeBatch(db);
  for (const t of troops) {
    const leaders = IMPORTED_TROOP_LEADERS[t.id];
    troopBatch.set(doc(db, 'troops', t.id), {
      id: t.id,
      name: clamp(t.name, 100),
      stage: t.stage,
      category: t.category,
      isIndependent: Boolean(t.isIndependent),
      leaderId: leaders?.leaderId || null,
      viceLeaderId: leaders?.viceLeaderId || null,
      assistantLeaderId: leaders?.assistantLeaderId || null,
      trainerId: leaders?.trainerId || null,
      description: clamp(t.description, 600),
      photoUrl: t.photoUrl ? clamp(t.photoUrl, 500) : null,
      meetingDay: clamp(t.meetingDay, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await troopBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'troops');
  }

  // Batch 2: Patrols + 83 real members + Owner member + userLink + settings/group sentinel + auditLog
  const mainBatch = writeBatch(db);

  for (const p of IMPORTED_PATROLS_SEED) {
    mainBatch.set(doc(db, 'patrols', p.id), {
      id: p.id,
      troopId: p.troopId,
      name: clamp(p.name, 100),
      motto: clamp(p.motto, 200),
      leaderId: p.leaderId || null,
      viceLeaderId: p.viceLeaderId || null,
      secretaryId: p.secretaryId || null,
      treasurerId: p.treasurerId || null,
      photoUrl: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  for (const seed of IMPORTED_MEMBERS_SEED) {
    const id = `imp-${seed.num}`;
    mainBatch.set(doc(db, 'members', id), {
      id,
      membershipNumber: clamp(seed.num, 32),
      fullName: clamp(seed.fullName, 100),
      role: seed.role,
      troopId: seed.troopId || null,
      patrolId: seed.patrolId || null,
      stage: seed.stage,
      phone: clamp(seed.phone, 40),
      birthDate: '',
      joinDate: clamp(seed.joinDate || nowStr.slice(0, 10), 24),
      guardianName: '',
      guardianPhone: '',
      notes: '',
      scoutRank: clamp(seed.scoutRank, 80),
      jobTitle: clamp(seed.jobTitle, 100),
      inMusicTeam: Boolean(seed.inMusicTeam),
      musicRole: seed.musicRole || null,
      musicInstrument: clamp(seed.musicInstrument, 80),
      musicLevel: clamp(seed.musicLevel, 40),
      memberships: buildSeedMemberships(seed).slice(0, 15),
      photoUrl: null,
      email: null,
      linkedUid: null,
      mustChangePassword: false,
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const ownerMemberId = 'mem-owner';
  mainBatch.set(doc(db, 'members', ownerMemberId), {
    id: ownerMemberId,
    membershipNumber: 'OWNER-01',
    fullName: clamp(user.displayName || 'مالك الفوج الأول – المضرية', 100),
    role: 'OWNER',
    troopId: null,
    patrolId: null,
    stage: 'QADA',
    phone: '',
    birthDate: '',
    joinDate: nowStr.slice(0, 10),
    guardianName: '',
    guardianPhone: '',
    notes: 'حساب مالك الفوج الأول – المضرية الدائم (مربوط بحساب Google الموثّق).',
    scoutRank: 'قائد فوج',
    jobTitle: 'مالك الفوج',
    inMusicTeam: false,
    musicRole: null,
    musicInstrument: '',
    musicLevel: '',
    memberships: [],
    photoUrl: user.photoURL ? clamp(user.photoURL, 500) : null,
    email: OWNER_EMAIL,
    linkedUid: user.uid,
    mustChangePassword: false,
    active: true,
    status: 'ACTIVE',
    dismissedReason: '',
    dismissedAt: null,
    dismissedBy: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  mainBatch.set(doc(db, 'userLinks', user.uid), {
    uid: user.uid,
    email: OWNER_EMAIL,
    memberId: ownerMemberId,
    role: 'OWNER',
    troopId: null,
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  mainBatch.set(settingsRef, {
    initialized: true,
    ownerUid: user.uid,
    ownerEmail: OWNER_EMAIL,
    groupLogoUrl: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const initLogId = makeId('log');
  mainBatch.set(doc(db, 'auditLogs', initLogId), {
    id: initLogId,
    actorId: ownerMemberId,
    actorName: clamp(user.displayName || 'مالك الفوج', 120),
    actorRole: 'OWNER',
    action: 'تأسيس قاعدة البيانات السحابية الدائمة',
    targetType: 'SYSTEM',
    targetId: ownerMemberId,
    details: `تم استيراد ${IMPORTED_MEMBERS_SEED.length} عضواً و${IMPORTED_PATROLS_SEED.length} طلائع و${troops.length} فرق إلى قاعدة البيانات السحابية الدائمة.`,
    createdAt: serverTimestamp(),
  });

  try {
    await mainBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'members/patrols/settings');
  }
}

export async function cloudBootstrap(): Promise<BootstrapPayload> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('يرجى تسجيل الدخول بحساب Google الموثّق للمتابعة.');
  }

  await seedInitialCloudDatabaseIfNeeded();

  const actor = await getCurrentCloudActor();
  const isStaff =
    actor.role === 'OWNER' ||
    actor.role === 'ADMIN' ||
    actor.role === 'GROUP_LEADER' ||
    actor.role === 'TROOP_LEADER' ||
    actor.role === 'VICE_LEADER' ||
    actor.role === 'ASSISTANT_LEADER' ||
    actor.role === 'TRAINER';

  let groupLogoUrl: string | null = null;
  try {
    const sSnap = await getDoc(doc(db, 'settings', 'group'));
    if (sSnap.exists()) {
      groupLogoUrl = (sSnap.data()?.groupLogoUrl as string | null) || null;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/group');
  }

  const [troopsSnap, patrolsSnap, meetingsSnap, activitiesSnap, annsSnap] = await Promise.all([
    getDocs(query(collection(db, 'troops'), limit(100))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'troops')),
    getDocs(query(collection(db, 'patrols'), limit(200))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'patrols')),
    getDocs(query(collection(db, 'meetings'), limit(200))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'meetings')),
    getDocs(query(collection(db, 'activities'), limit(200))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'activities')),
    getDocs(query(collection(db, 'announcements'), limit(100))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'announcements')),
  ]);

  let members: PublicMember[] = [];
  let dismissedMembers: PublicMember[] = [];
  let attendance: AttendanceRecord[] = [];
  let transfers: TransferRecord[] = [];

  if (isStaff) {
    const [memSnap, attSnap, trSnap] = await Promise.all([
      getDocs(query(collection(db, 'members'), limit(500))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'members')),
      getDocs(query(collection(db, 'attendance'), limit(1000))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'attendance')),
      getDocs(query(collection(db, 'transfers'), limit(300))).catch((e) => handleFirestoreError(e, OperationType.LIST, 'transfers')),
    ]);
    const allMembers = memSnap.docs.map((d) => normalizeDoc<PublicMember>(d.id, d.data()));
    members = allMembers.filter((m) => m.active && m.status !== 'DISMISSED');
    dismissedMembers = allMembers.filter((m) => !m.active || m.status === 'DISMISSED');
    attendance = attSnap.docs.map((d) => normalizeDoc<AttendanceRecord>(d.id, d.data()));
    transfers = trSnap.docs
      .map((d) => normalizeDoc<TransferRecord>(d.id, d.data()))
      .sort((a, b) => (b.effectiveDate || '').localeCompare(a.effectiveDate || ''));
  } else {
    const memSnap = await getDocs(
      query(collection(db, 'members'), where('linkedUid', '==', user.uid), limit(5))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'members'));
    members = memSnap.docs.map((d) => normalizeDoc<PublicMember>(d.id, d.data()));
  }

  const troops = troopsSnap.docs.map((d) => normalizeDoc<Troop>(d.id, d.data()));
  const patrols = patrolsSnap.docs.map((d) => normalizeDoc<Patrol>(d.id, d.data()));
  const meetings = meetingsSnap.docs
    .map((d) => normalizeDoc<Meeting>(d.id, d.data()))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const activities = activitiesSnap.docs
    .map((d) => normalizeDoc<Activity>(d.id, d.data()))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const announcements = annsSnap.docs
    .map((d) => normalizeDoc<Announcement>(d.id, d.data()))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return {
    user: actor,
    members,
    dismissedMembers,
    troops,
    patrols,
    meetings,
    activities,
    announcements,
    meetingAttendance: attendance.filter((a) => a.kind === 'MEETING'),
    activityAttendance: attendance.filter((a) => a.kind === 'ACTIVITY'),
    transfers,
    groupLogoUrl,
    syncedAt: new Date().toISOString(),
  };
}

export async function cloudCreateMember(payload: {
  membershipNumber: string;
  fullName: string;
  role: Role;
  troopId: string | null;
  patrolId: string | null;
  stage: ScoutStage;
  phone?: string;
  birthDate?: string;
  joinDate?: string;
  guardianName?: string;
  guardianPhone?: string;
  notes?: string;
}): Promise<{ member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('mem');
  const now = new Date().toISOString();
  const memberships: MemberAssignment[] = payload.troopId
    ? [{ troopId: payload.troopId, patrolId: payload.patrolId || null, role: payload.role }]
    : [];
  const docData = {
    id,
    membershipNumber: clamp(payload.membershipNumber.trim(), 32),
    fullName: clamp(payload.fullName.trim(), 100),
    role: payload.role,
    troopId: payload.troopId || null,
    patrolId: payload.patrolId || null,
    stage: payload.stage,
    phone: clamp(payload.phone, 40),
    birthDate: clamp(payload.birthDate, 24),
    joinDate: clamp(payload.joinDate || now.slice(0, 10), 24),
    guardianName: clamp(payload.guardianName, 100),
    guardianPhone: clamp(payload.guardianPhone, 40),
    notes: clamp(payload.notes, 1000),
    scoutRank: '',
    jobTitle: '',
    inMusicTeam: payload.stage === 'MUSIC' || payload.troopId === 'troop-music',
    musicRole: null,
    musicInstrument: '',
    musicLevel: '',
    memberships,
    photoUrl: null,
    email: null,
    linkedUid: null,
    mustChangePassword: false,
    active: true,
    status: 'ACTIVE' as const,
    dismissedReason: '',
    dismissedAt: null,
    dismissedBy: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'members', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `members/${id}`);
  }
  await writeAuditLog(actor, 'إضافة عضو جديد', 'MEMBER', id, `تم تسجيل ${docData.fullName} (${docData.membershipNumber}).`);
  return { member: { ...docData, createdAt: now, updatedAt: now } };
}

export async function cloudUpdateMember(id: string, payload: Partial<PublicMember>): Promise<{ member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (payload.fullName !== undefined) allowed.fullName = clamp(payload.fullName, 100);
  if (payload.role !== undefined) allowed.role = payload.role;
  if (payload.troopId !== undefined) allowed.troopId = optStr(payload.troopId, 128);
  if (payload.patrolId !== undefined) allowed.patrolId = optStr(payload.patrolId, 128);
  if (payload.stage !== undefined) allowed.stage = payload.stage;
  if (payload.phone !== undefined) allowed.phone = clamp(payload.phone, 40);
  if (payload.birthDate !== undefined) allowed.birthDate = clamp(payload.birthDate, 24);
  if (payload.joinDate !== undefined) allowed.joinDate = clamp(payload.joinDate, 24);
  if (payload.guardianName !== undefined) allowed.guardianName = clamp(payload.guardianName, 100);
  if (payload.guardianPhone !== undefined) allowed.guardianPhone = clamp(payload.guardianPhone, 40);
  if (payload.notes !== undefined) allowed.notes = clamp(payload.notes, 1000);
  if (payload.scoutRank !== undefined) allowed.scoutRank = clamp(payload.scoutRank, 80);
  if (payload.jobTitle !== undefined) allowed.jobTitle = clamp(payload.jobTitle, 100);
  if (payload.inMusicTeam !== undefined) allowed.inMusicTeam = Boolean(payload.inMusicTeam);
  if (payload.musicRole !== undefined) allowed.musicRole = optStr(payload.musicRole, 40);
  if (payload.musicInstrument !== undefined) allowed.musicInstrument = clamp(payload.musicInstrument, 80);
  if (payload.musicLevel !== undefined) allowed.musicLevel = clamp(payload.musicLevel, 40);
  if (payload.memberships !== undefined) allowed.memberships = payload.memberships.slice(0, 15);
  if (payload.photoUrl !== undefined) allowed.photoUrl = optStr(payload.photoUrl, 500);

  const ref = doc(db, 'members', id);
  try {
    await updateDoc(ref, allowed);
    const snap = await getDoc(ref);
    await writeAuditLog(actor, 'تحديث بيانات عضو', 'MEMBER', id, `تم تحديث بيانات العضو.`);
    return { member: normalizeDoc<PublicMember>(snap.id, snap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
  }
}

export async function cloudDismissMember(id: string, reason: string): Promise<{ ok: boolean; member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const ref = doc(db, 'members', id);
  try {
    await updateDoc(ref, {
      active: false,
      status: 'DISMISSED',
      dismissedReason: clamp(reason, 500),
      dismissedAt: new Date().toISOString().slice(0, 40),
      dismissedBy: clamp(actor.id, 128),
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    await writeAuditLog(actor, 'فصل عضو من الفوج', 'MEMBER', id, `تم فصل العضو. السبب: ${reason}`);
    return { ok: true, member: normalizeDoc<PublicMember>(snap.id, snap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
  }
}

export async function cloudReinstateMember(id: string): Promise<{ ok: boolean; member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const ref = doc(db, 'members', id);
  try {
    await updateDoc(ref, {
      active: true,
      status: 'ACTIVE',
      dismissedReason: '',
      dismissedAt: null,
      dismissedBy: null,
      updatedAt: serverTimestamp(),
    });
    const snap = await getDoc(ref);
    await writeAuditLog(actor, 'إعادة تفعيل عضو', 'MEMBER', id, 'تم إعادة تفعيل العضو.');
    return { ok: true, member: normalizeDoc<PublicMember>(snap.id, snap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
  }
}

export async function cloudDeleteMember(id: string): Promise<{ ok: boolean }> {
  const actor = await getCurrentCloudActor();
  try {
    await deleteDoc(doc(db, 'members', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `members/${id}`);
  }
  await writeAuditLog(actor, 'حذف عضو نهائياً', 'MEMBER', id, 'تم حذف العضو نهائياً.');
  return { ok: true };
}

export async function cloudCreateTroop(payload: {
  name: string;
  stage: ScoutStage;
  category?: TroopCategory;
  leaderId?: string | null;
  viceLeaderId?: string | null;
  assistantLeaderId?: string | null;
  trainerId?: string | null;
  description?: string;
  meetingDay?: string;
}): Promise<{ troop: Troop }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('troop');
  const category = payload.category || (payload.stage === 'MUSIC' ? 'MUSIC' : 'SCOUT');
  const now = new Date().toISOString();
  const data = {
    id,
    name: clamp(payload.name, 100),
    stage: payload.stage,
    category,
    isIndependent: category === 'MUSIC',
    leaderId: optStr(payload.leaderId, 128),
    viceLeaderId: optStr(payload.viceLeaderId, 128),
    assistantLeaderId: optStr(payload.assistantLeaderId, 128),
    trainerId: optStr(payload.trainerId, 128),
    description: clamp(payload.description, 600),
    photoUrl: null,
    meetingDay: clamp(payload.meetingDay, 80),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'troops', id), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `troops/${id}`);
  }
  await writeAuditLog(actor, 'إنشاء فرقة', 'TROOP', id, `تم إنشاء ${data.name}.`);
  return { troop: { ...data, createdAt: now, updatedAt: now } };
}

export async function cloudUpdateTroop(id: string, payload: Partial<Troop>): Promise<{ troop: Troop }> {
  const actor = await getCurrentCloudActor();
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (payload.name !== undefined) allowed.name = clamp(payload.name, 100);
  if (payload.stage !== undefined) allowed.stage = payload.stage;
  if (payload.category !== undefined) {
    allowed.category = payload.category;
    allowed.isIndependent = payload.category === 'MUSIC';
  }
  if (payload.leaderId !== undefined) allowed.leaderId = optStr(payload.leaderId, 128);
  if (payload.viceLeaderId !== undefined) allowed.viceLeaderId = optStr(payload.viceLeaderId, 128);
  if (payload.assistantLeaderId !== undefined) allowed.assistantLeaderId = optStr(payload.assistantLeaderId, 128);
  if (payload.trainerId !== undefined) allowed.trainerId = optStr(payload.trainerId, 128);
  if (payload.description !== undefined) allowed.description = clamp(payload.description, 600);
  if (payload.photoUrl !== undefined) allowed.photoUrl = optStr(payload.photoUrl, 500);
  if (payload.meetingDay !== undefined) allowed.meetingDay = clamp(payload.meetingDay, 80);

  const ref = doc(db, 'troops', id);
  try {
    await updateDoc(ref, allowed);
    const snap = await getDoc(ref);
    await writeAuditLog(actor, 'تحديث فرقة', 'TROOP', id, 'تم تحديث بيانات الفرقة.');
    return { troop: normalizeDoc<Troop>(snap.id, snap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `troops/${id}`);
  }
}

export async function cloudDeleteTroop(id: string): Promise<{ ok: boolean }> {
  const actor = await getCurrentCloudActor();
  try {
    const patrolsSnap = await getDocs(query(collection(db, 'patrols'), where('troopId', '==', id), limit(200)));
    const batch = writeBatch(db);
    patrolsSnap.docs.forEach((p) => batch.delete(p.ref));
    batch.delete(doc(db, 'troops', id));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `troops/${id}`);
  }
  await writeAuditLog(actor, 'حذف فرقة', 'TROOP', id, 'تم حذف الفرقة وطلائعها المرتبطة.');
  return { ok: true };
}

export async function cloudCreatePatrol(payload: { troopId: string; name: string; motto?: string }): Promise<{ patrol: Patrol }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('patrol');
  const now = new Date().toISOString();
  const data = {
    id,
    troopId: clamp(payload.troopId, 128),
    name: clamp(payload.name, 100),
    motto: clamp(payload.motto, 200),
    leaderId: null,
    viceLeaderId: null,
    secretaryId: null,
    treasurerId: null,
    photoUrl: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'patrols', id), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `patrols/${id}`);
  }
  await writeAuditLog(actor, 'إنشاء طليعة', 'PATROL', id, `تم إنشاء ${data.name}.`);
  return { patrol: { ...data, createdAt: now, updatedAt: now } };
}

export async function cloudUpdatePatrol(id: string, payload: Partial<Patrol>): Promise<{ patrol: Patrol }> {
  const actor = await getCurrentCloudActor();
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (payload.troopId !== undefined) allowed.troopId = clamp(payload.troopId, 128);
  if (payload.name !== undefined) allowed.name = clamp(payload.name, 100);
  if (payload.motto !== undefined) allowed.motto = clamp(payload.motto, 200);
  if (payload.leaderId !== undefined) allowed.leaderId = optStr(payload.leaderId, 128);
  if (payload.viceLeaderId !== undefined) allowed.viceLeaderId = optStr(payload.viceLeaderId, 128);
  if (payload.secretaryId !== undefined) allowed.secretaryId = optStr(payload.secretaryId, 128);
  if (payload.treasurerId !== undefined) allowed.treasurerId = optStr(payload.treasurerId, 128);
  if (payload.photoUrl !== undefined) allowed.photoUrl = optStr(payload.photoUrl, 500);

  const ref = doc(db, 'patrols', id);
  try {
    await updateDoc(ref, allowed);
    const snap = await getDoc(ref);
    await writeAuditLog(actor, 'تحديث طليعة', 'PATROL', id, 'تم تحديث بيانات الطليعة.');
    return { patrol: normalizeDoc<Patrol>(snap.id, snap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `patrols/${id}`);
  }
}

export async function cloudDeletePatrol(id: string): Promise<{ ok: boolean }> {
  const actor = await getCurrentCloudActor();
  try {
    await deleteDoc(doc(db, 'patrols', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `patrols/${id}`);
  }
  await writeAuditLog(actor, 'حذف طليعة', 'PATROL', id, 'تم حذف الطليعة.');
  return { ok: true };
}

export async function cloudManageMemberAssignment(payload: {
  memberId: string;
  action: 'ADD' | 'MOVE' | 'REMOVE' | 'UPDATE_ROLE';
  targetTroopId: string;
  targetPatrolId?: string | null;
  sourceTroopId?: string | null;
  role?: Role;
}): Promise<{ member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const ref = doc(db, 'members', payload.memberId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('العضو غير موجود.');
    const m = normalizeDoc<PublicMember>(snap.id, snap.data());
    const current: MemberAssignment[] = Array.isArray(m.memberships) && m.memberships.length > 0
      ? [...m.memberships]
      : m.troopId
        ? [{ troopId: m.troopId, patrolId: m.patrolId || null, role: m.role }]
        : [];

    let next = [...current];
    if (payload.action === 'REMOVE') {
      next = next.filter((a) => a.troopId !== payload.targetTroopId);
    } else if (payload.action === 'MOVE') {
      if (payload.sourceTroopId && payload.sourceTroopId !== payload.targetTroopId) {
        next = next.filter((a) => a.troopId !== payload.sourceTroopId);
      }
      const existingIdx = next.findIndex((a) => a.troopId === payload.targetTroopId);
      const entry: MemberAssignment = {
        troopId: payload.targetTroopId,
        patrolId: payload.targetPatrolId || null,
        role: payload.role || 'MEMBER',
      };
      if (existingIdx >= 0) next[existingIdx] = { ...next[existingIdx], ...entry };
      else next.push(entry);
    } else if (payload.action === 'ADD') {
      const existingIdx = next.findIndex((a) => a.troopId === payload.targetTroopId);
      const entry: MemberAssignment = {
        troopId: payload.targetTroopId,
        patrolId: payload.targetPatrolId || null,
        role: payload.role || 'MEMBER',
      };
      if (existingIdx >= 0) next[existingIdx] = { ...next[existingIdx], ...entry };
      else next.push(entry);
    } else if (payload.action === 'UPDATE_ROLE') {
      const existingIdx = next.findIndex((a) => a.troopId === payload.targetTroopId);
      if (existingIdx >= 0) {
        next[existingIdx] = {
          ...next[existingIdx],
          role: payload.role || next[existingIdx].role,
          patrolId: payload.targetPatrolId !== undefined ? payload.targetPatrolId : next[existingIdx].patrolId,
        };
      } else {
        next.push({
          troopId: payload.targetTroopId,
          patrolId: payload.targetPatrolId || null,
          role: payload.role || 'MEMBER',
        });
      }
    }

    const first = next[0] || null;
    const isMusicMember = next.some((a) => a.troopId === 'troop-music');
    await updateDoc(ref, {
      memberships: next.slice(0, 15),
      troopId: first ? first.troopId : null,
      patrolId: first ? first.patrolId : null,
      inMusicTeam: isMusicMember,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(ref);
    await writeAuditLog(actor, 'تحديث عضوية فرقة/طليعة', 'MEMBER', payload.memberId, `إجراء ${payload.action} للعضو ${m.fullName}.`);
    return { member: normalizeDoc<PublicMember>(updatedSnap.id, updatedSnap.data()!) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${payload.memberId}`);
  }
}

export async function cloudCreateMeeting(payload: {
  title: string;
  scope: 'GROUP' | 'TROOP' | 'PATROL';
  troopId?: string | null;
  patrolId?: string | null;
  targetMemberIds?: string[];
  date: string;
  startTime: string;
  endTime?: string;
  location?: string;
  agenda?: string;
  notes?: string;
}): Promise<{ meeting: Meeting }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('mt');
  const now = new Date().toISOString();
  const data = {
    id,
    title: clamp(payload.title, 160),
    scope: payload.scope,
    troopId: optStr(payload.troopId, 128),
    patrolId: optStr(payload.patrolId, 128),
    date: clamp(payload.date, 24),
    startTime: clamp(payload.startTime, 16),
    endTime: clamp(payload.endTime, 16),
    location: clamp(payload.location, 200),
    agenda: clamp(payload.agenda, 1500),
    notes: clamp(payload.notes, 1000),
    targetMemberIds: Array.isArray(payload.targetMemberIds) ? payload.targetMemberIds.slice(0, 50) : [],
    createdBy: clamp(actor.id, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'meetings', id), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `meetings/${id}`);
  }
  await writeAuditLog(actor, 'جدولة اجتماع', 'MEETING', id, `تم إنشاء اجتماع: ${data.title}`);
  return { meeting: { ...data, createdAt: now, updatedAt: now } };
}

export async function cloudDeleteMeeting(id: string): Promise<{ ok: boolean }> {
  const actor = await getCurrentCloudActor();
  try {
    await deleteDoc(doc(db, 'meetings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `meetings/${id}`);
  }
  await writeAuditLog(actor, 'حذف اجتماع', 'MEETING', id, 'تم حذف الاجتماع.');
  return { ok: true };
}

export async function cloudCreateActivity(payload: {
  title: string;
  category: Activity['category'];
  scope: 'GROUP' | 'TROOP' | 'PATROL';
  troopId?: string | null;
  patrolId?: string | null;
  targetMemberIds?: string[];
  date: string;
  location?: string;
  description?: string;
}): Promise<{ activity: Activity }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('act');
  const now = new Date().toISOString();
  const data = {
    id,
    title: clamp(payload.title, 160),
    category: payload.category,
    scope: payload.scope,
    troopId: optStr(payload.troopId, 128),
    patrolId: optStr(payload.patrolId, 128),
    date: clamp(payload.date, 24),
    location: clamp(payload.location, 200),
    description: clamp(payload.description, 1500),
    photoUrl: null,
    targetMemberIds: Array.isArray(payload.targetMemberIds) ? payload.targetMemberIds.slice(0, 50) : [],
    createdBy: clamp(actor.id, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'activities', id), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `activities/${id}`);
  }
  await writeAuditLog(actor, 'إضافة نشاط', 'ACTIVITY', id, `تم إضافة نشاط: ${data.title}`);
  return { activity: { ...data, createdAt: now, updatedAt: now } };
}

export async function cloudCreateAnnouncement(payload: {
  title: string;
  body: string;
  scope: 'GROUP' | 'TROOP' | 'PATROL';
  troopId?: string | null;
  patrolId?: string | null;
  priority: Announcement['priority'];
}): Promise<{ announcement: Announcement }> {
  const actor = await getCurrentCloudActor();
  const id = makeId('ann');
  const now = new Date().toISOString();
  const data = {
    id,
    title: clamp(payload.title, 160),
    body: clamp(payload.body, 2000),
    scope: payload.scope,
    troopId: optStr(payload.troopId, 128),
    patrolId: optStr(payload.patrolId, 128),
    priority: payload.priority,
    authorId: clamp(actor.id, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'announcements', id), data);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
  await writeAuditLog(actor, 'نشر إعلان', 'ANNOUNCEMENT', id, `تم نشر إعلان: ${data.title}`);
  return { announcement: { ...data, createdAt: now, updatedAt: now } };
}

export async function cloudDeleteAnnouncement(id: string): Promise<{ ok: boolean }> {
  const actor = await getCurrentCloudActor();
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
  await writeAuditLog(actor, 'حذف إعلان', 'ANNOUNCEMENT', id, 'تم حذف الإعلان.');
  return { ok: true };
}

export async function cloudSyncAttendance(
  items: SyncAttendanceItem[]
): Promise<{ results: SyncAttendanceResultItem[]; syncedAt: string }> {
  const actor = await getCurrentCloudActor();
  const results: SyncAttendanceResultItem[] = [];
  const nowIso = new Date().toISOString();

  for (const item of items) {
    const id = `${item.kind === 'MEETING' ? 'ma' : 'aa'}-${item.eventId}-${item.memberId}`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 128);
    try {
      const ref = doc(db, 'attendance', id);
      const existing = await getDoc(ref);
      const payload = {
        id,
        kind: item.kind,
        eventId: clamp(item.eventId, 128),
        memberId: clamp(item.memberId, 128),
        status: item.status,
        excuseReason: clamp(item.excuseReason, 300),
        recordedBy: clamp(actor.id, 128),
        recordedVia: item.recordedVia,
        clientUpdatedAt: clamp(item.clientUpdatedAt || nowIso, 40),
        updatedAt: serverTimestamp(),
      };
      if (existing.exists()) {
        await updateDoc(ref, {
          status: payload.status,
          excuseReason: payload.excuseReason,
          recordedBy: payload.recordedBy,
          recordedVia: payload.recordedVia,
          clientUpdatedAt: payload.clientUpdatedAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, payload);
      }
      results.push({
        clientId: item.clientId,
        outcome: 'SYNCED',
        record: { ...payload, updatedAt: nowIso },
      });
    } catch (err) {
      results.push({
        clientId: item.clientId,
        outcome: 'REJECTED',
        message: err instanceof Error ? err.message : 'تعذر مزامنة السجل.',
      });
    }
  }
  return { results, syncedAt: nowIso };
}

export async function cloudCreateTransfer(payload: {
  memberId: string;
  toStage: ScoutStage;
  toTroopId: string | null;
  toPatrolId: string | null;
  reason: string;
  effectiveDate: string;
}): Promise<{ transfer: TransferRecord; member: PublicMember }> {
  const actor = await getCurrentCloudActor();
  const mRef = doc(db, 'members', payload.memberId);
  try {
    const mSnap = await getDoc(mRef);
    if (!mSnap.exists()) throw new Error('العضو غير موجود.');
    const m = normalizeDoc<PublicMember>(mSnap.id, mSnap.data());
    const id = makeId('tr');
    const now = new Date().toISOString();
    const trData = {
      id,
      memberId: payload.memberId,
      fromStage: m.stage as ScoutStage,
      toStage: payload.toStage as ScoutStage,
      fromTroopId: optStr(m.troopId, 128),
      toTroopId: optStr(payload.toTroopId, 128),
      fromPatrolId: optStr(m.patrolId, 128),
      toPatrolId: optStr(payload.toPatrolId, 128),
      reason: clamp(payload.reason, 400),
      effectiveDate: clamp(payload.effectiveDate, 24),
      recordedBy: clamp(actor.id, 128),
      createdAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'transfers', id), trData);
    batch.update(mRef, {
      stage: payload.toStage,
      troopId: optStr(payload.toTroopId, 128),
      patrolId: optStr(payload.toPatrolId, 128),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    const updatedSnap = await getDoc(mRef);
    await writeAuditLog(actor, 'نقل عضو', 'TRANSFER', id, `تم نقل ${m.fullName} إلى مرحلة ${payload.toStage}.`);
    return {
      transfer: { ...trData, createdAt: now },
      member: normalizeDoc<PublicMember>(updatedSnap.id, updatedSnap.data()!),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `transfers/${payload.memberId}`);
  }
}

export async function cloudGetAuditLogs(): Promise<{ logs: AuditLog[] }> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(200)));
    return {
      logs: snap.docs.map((d) => normalizeDoc<AuditLog>(d.id, d.data())),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

export async function cloudUpdateGroupLogo(url: string | null): Promise<void> {
  try {
    await updateDoc(doc(db, 'settings', 'group'), {
      groupLogoUrl: url ? clamp(url, 500) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/group');
  }
}
