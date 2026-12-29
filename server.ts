import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  checkLoginRateLimit,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  parseCookies,
  resetLoginRateLimit,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from './server/auth.ts';
import {
  addAuditLog,
  getDb,
  getMusicTroopIds,
  saveDb,
  seedInitialGroupData,
  toPublicMember,
  UPLOADS_DIR,
  type StoredMember,
} from './server/db.ts';
import {
  createSubscriptionRecord,
  dispatchScopedPushNotification,
  ensureVapidKeys,
  isValidPushEndpoint,
  sendTestPushToMember,
} from './server/push.ts';
import {
  canDeleteMemberPermanently,
  canDismissMember,
  canEditMember,
  canManagePatrol,
  canManageScopedEvent,
  canManageTroop,
  canRecordAttendanceForMember,
  canUploadPhoto,
  canViewMember,
  canViewPatrol,
  canViewScopedEvent,
  canViewTroop,
  isAdmin,
  isFullGroup,
  isMemberInMusic,
  isOwner,
} from './server/rbac.ts';
import type {
  AttendanceRecord,
  PublicMember,
  Role,
  ScoutStage,
  SyncAttendanceResultItem,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface AuthedRequest extends Request {
  actor?: PublicMember;
  sessionTokenHash?: string;
  authViaCookie?: boolean;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 365}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
    return;
  }

  if (viaCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const customHeader = req.headers['x-requested-with'];
    if (customHeader !== 'modariya-web') {
      res.status(403).json({ error: 'طلب غير موثّق' });
      return;
    }
  }

  const tokenHash = hashSessionToken(token);
  const db = getDb();
  const nowMs = Date.now();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || new Date(session.expiresAt).getTime() <= nowMs) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول من جديد' });
    return;
  }

  const member = db.members.find((m) => m.id === session.memberId && m.active && m.status !== 'DISMISSED');
  if (!member) {
    res.status(401).json({ error: 'الحساب مفصول من الفوج أو غير نشط.' });
    return;
  }

  req.actor = toPublicMember(member);
  req.sessionTokenHash = tokenHash;
  req.authViaCookie = viaCookie;
  next();
}

function sanitizeImageUpload(dataUrl: string): { buffer: Buffer; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) return null;

  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (mime === 'image/jpeg' && isJpeg) return { buffer, ext: 'jpg' };
  if (mime === 'image/png' && isPng) return { buffer, ext: 'png' };
  if (mime === 'image/webp' && isWebp) return { buffer, ext: 'webp' };
  return null;
}

const roleEnum = z.enum([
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
]);

const stageEnum = z.enum([
  'ASHBAL',
  'ZAHRAT',
  'FITYAN',
  'FATAYAT',
  'MUTAQADIM',
  'MURSHIDAT',
  'JAWALA',
  'DALILAT',
  'RUWAD',
  'MUSIC',
  'QADA',
]);

const scopeEnum = z.enum(['GROUP', 'TROOP', 'PATROL']);
const attendanceStatusEnum = z.enum(['PRESENT', 'ABSENT', 'EXCUSED']);
const activityCategoryEnum = z.enum(['CAMP', 'HIKE', 'SERVICE', 'TRAINING', 'CEREMONY', 'OTHER']);
const priorityEnum = z.enum(['NORMAL', 'IMPORTANT', 'URGENT']);

const setupOwnerSchema = z.object({
  membershipNumber: z.string().trim().min(2).max(24),
  fullName: z.string().trim().min(3).max(80),
  password: z.string().min(6).max(128),
  phone: z.string().trim().max(30).optional().default(''),
  includeSampleData: z.boolean().optional().default(true),
  samplePassword: z.string().min(6).max(128),
});

const loginSchema = z.object({
  membershipNumber: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(6).max(128),
});

const assignmentSchema = z.object({
  troopId: z.string().min(1).max(80),
  patrolId: z.string().nullable().optional().default(null),
  role: roleEnum.default('MEMBER'),
  title: z.string().trim().max(80).optional(),
});

const createMemberSchema = z.object({
  membershipNumber: z.string().trim().min(2).max(24),
  fullName: z.string().trim().min(3).max(80),
  password: z.string().min(6).max(128),
  role: roleEnum.default('MEMBER'),
  troopId: z.string().nullable().optional().default(null),
  patrolId: z.string().nullable().optional().default(null),
  stage: stageEnum.default('FITYAN'),
  phone: z.string().trim().max(30).optional().default(''),
  birthDate: z.string().trim().max(20).optional().default(''),
  joinDate: z.string().trim().max(20).optional(),
  guardianName: z.string().trim().max(80).optional().default(''),
  guardianPhone: z.string().trim().max(30).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  memberships: z.array(assignmentSchema).max(15).optional(),
});

const updateMemberSchema = z.object({
  fullName: z.string().trim().min(3).max(80).optional(),
  role: roleEnum.optional(),
  troopId: z.string().nullable().optional(),
  patrolId: z.string().nullable().optional(),
  stage: stageEnum.optional(),
  phone: z.string().trim().max(30).optional(),
  birthDate: z.string().trim().max(20).optional(),
  joinDate: z.string().trim().max(20).optional(),
  guardianName: z.string().trim().max(80).optional(),
  guardianPhone: z.string().trim().max(30).optional(),
  notes: z.string().trim().max(500).optional(),
  memberships: z.array(assignmentSchema).max(15).optional(),
});

// ========================
// HEALTH & SETUP STATUS
// ========================
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

app.get('/api/auth/setup-status', (_req, res) => {
  const db = getDb();
  res.json({ ownerClaimed: db.ownerClaimed, groupLogoUrl: db.groupLogoUrl || null });
});

app.post('/api/auth/setup-owner', async (req, res) => {
  const db = getDb();
  if (db.ownerClaimed) {
    res.status(409).json({ error: 'تم تأسيس حساب مالك الفوج مسبقاً. يرجى تسجيل الدخول.' });
    return;
  }
  const parsed = setupOwnerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى التحقق من الحقول المدخلة (كلمتا المرور 6 أحرف على الأقل).' });
    return;
  }
  try {
    const owner = await seedInitialGroupData({
      membershipNumber: parsed.data.membershipNumber,
      fullName: parsed.data.fullName,
      password: parsed.data.password,
      phone: parsed.data.phone,
      memberTempPassword: parsed.data.samplePassword,
    });
    const { token, tokenHash, expiresAt } = generateSessionToken();
    db.sessions.push({ tokenHash, memberId: owner.id, createdAt: new Date().toISOString(), expiresAt });
    await saveDb();
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: toPublicMember(owner) });
  } catch (err) {
    console.error('Setup owner error:', err);
    res.status(500).json({ error: 'تعذر إتمام التأسيس حالياً، يرجى المحاولة مجدداً.' });
  }
});

// ========================
// AUTH ROUTES
// ========================
app.post('/api/auth/login', async (req, res) => {
  const db = getDb();
  if (!db.ownerClaimed) {
    res.status(409).json({ error: 'لم يتم تأسيس حساب مالك الفوج بعد.' });
    return;
  }

  const clientIp = req.ip || 'unknown';
  const rate = checkLoginRateLimit(clientIp);
  if (!rate.allowed) {
    res.status(429).json({
      error: `تم تجاوز عدد محاولات الدخول المسموحة. يرجى الانتظار ${Math.ceil(rate.retryAfterSec / 60)} دقيقة.`,
    });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى إدخال رقم العضوية وكلمة المرور.' });
    return;
  }

  const { membershipNumber, password } = parsed.data;
  let member = db.members.find((m) => m.membershipNumber === membershipNumber);
  if (!member) {
    const lower = membershipNumber.toLowerCase();
    const matches = db.members.filter((m) => m.membershipNumber.toLowerCase() === lower);
    if (matches.length === 1) member = matches[0];
  }
  if (!member) {
    res.status(401).json({ error: 'رقم العضوية أو كلمة المرور غير صحيحة.' });
    return;
  }
  if (!member.active || member.status === 'DISMISSED') {
    res.status(403).json({
      error: 'هذا الحساب مفصول من الفوج ولا يمكن تسجيل الدخول به. يرجى مراجعة مالك الفوج.',
    });
    return;
  }

  if (member.lockedUntil && new Date(member.lockedUntil).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(member.lockedUntil).getTime() - Date.now()) / 60000);
    res.status(423).json({
      error: `تم قفل الحساب مؤقتاً بسبب محاولات دخول خاطئة متكررة. يرجى المحاولة بعد ${mins} دقيقة.`,
    });
    return;
  }

  const valid = await verifyPassword(password, member.passwordHash);
  if (!valid) {
    member.failedAttempts += 1;
    if (member.failedAttempts >= 5) {
      member.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      member.failedAttempts = 0;
      await saveDb();
      res.status(423).json({
        error: 'تم قفل الحساب لمدة 15 دقيقة بسبب 5 محاولات دخول خاطئة متتالية.',
      });
      return;
    }
    const remaining = 5 - member.failedAttempts;
    await saveDb();
    res.status(401).json({
      error: `رقم العضوية أو كلمة المرور غير صحيحة (متبقٍ ${remaining} محاولات قبل القفل المؤقت).`,
    });
    return;
  }

  member.failedAttempts = 0;
  member.lockedUntil = null;
  resetLoginRateLimit(clientIp);

  const nowMs = Date.now();
  db.sessions = db.sessions.filter((s) => new Date(s.expiresAt).getTime() > nowMs);

  const { token, tokenHash, expiresAt } = generateSessionToken();
  db.sessions.push({
    tokenHash,
    memberId: member.id,
    createdAt: new Date().toISOString(),
    expiresAt,
  });

  await saveDb();
  setSessionCookie(req, res, token);
  res.json({ token, user: toPublicMember(member) });
});

app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.sessionTokenHash) {
    db.sessions = db.sessions.filter((s) => s.tokenHash !== req.sessionTokenHash);
    await saveDb();
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.actor });
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
    return;
  }
  const db = getDb();
  const member = db.members.find((m) => m.id === req.actor!.id);
  if (!member) {
    res.status(404).json({ error: 'الحساب غير موجود.' });
    return;
  }
  const ok = await verifyPassword(parsed.data.currentPassword, member.passwordHash);
  if (!ok) {
    res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }
  member.passwordHash = await hashPassword(parsed.data.newPassword);
  member.mustChangePassword = false;
  member.updatedAt = new Date().toISOString();
  addAuditLog(req.actor!, 'تغيير كلمة المرور الشخصية', 'MEMBER', member.id, `قام العضو ${member.fullName} بتغيير كلمة مروره.`);
  await saveDb();
  res.json({ ok: true, user: toPublicMember(member) });
});

// ========================
// BOOTSTRAP (OFFLINE CACHE SNAPSHOT)
// ========================
app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const troopMap = new Map(db.troops.map((t) => [t.id, t]));

  const members = db.members
    .filter((m) => m.active && m.status !== 'DISMISSED' && canViewMember(actor, toPublicMember(m), musicTroopIds))
    .map(toPublicMember);

  const dismissedMembers = (isOwner(actor) || isFullGroup(actor))
    ? db.members
        .filter((m) => !m.active || m.status === 'DISMISSED')
        .filter((m) => isOwner(actor) || !isMemberInMusic(toPublicMember(m), musicTroopIds))
        .map(toPublicMember)
    : [];

  const visibleMemberIds = new Set(members.map((m) => m.id));

  const troops = db.troops.filter((t) => canViewTroop(actor, t));
  const patrols = db.patrols.filter((p) => canViewPatrol(actor, troopMap.get(p.troopId), p.troopId, p.id));
  const meetings = db.meetings
    .filter((m) => canViewScopedEvent(actor, m, musicTroopIds))
    .sort((a, b) => b.date.localeCompare(a.date));
  const visibleMeetingIds = new Set(meetings.map((m) => m.id));

  const activities = db.activities
    .filter((a) => canViewScopedEvent(actor, a, musicTroopIds))
    .sort((a, b) => b.date.localeCompare(a.date));
  const visibleActivityIds = new Set(activities.map((a) => a.id));

  const announcements = db.announcements
    .filter((a) => canViewScopedEvent(actor, a, musicTroopIds))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const meetingAttendance = db.meetingAttendance.filter(
    (r) =>
      visibleMeetingIds.has(r.eventId) &&
      (isOwner(actor) || isFullGroup(actor) || visibleMemberIds.has(r.memberId))
  );
  const activityAttendance = db.activityAttendance.filter(
    (r) =>
      visibleActivityIds.has(r.eventId) &&
      (isOwner(actor) || isFullGroup(actor) || visibleMemberIds.has(r.memberId))
  );

  const transfers = db.transfers
    .filter((tr) => isOwner(actor) || isFullGroup(actor) || visibleMemberIds.has(tr.memberId))
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  res.json({
    user: actor,
    members,
    dismissedMembers,
    troops,
    patrols,
    meetings,
    activities,
    announcements,
    meetingAttendance,
    activityAttendance,
    transfers,
    groupLogoUrl: db.groupLogoUrl || null,
    syncedAt: new Date().toISOString(),
  });
});

// ========================
// SAFE FILE UPLOADS (IMAGES)
// ========================
app.post('/api/uploads', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    targetType: z.enum(['MEMBER', 'TROOP', 'PATROL', 'ACTIVITY']),
    targetId: z.string().min(1),
    dataUrl: z.string().min(20),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الصورة غير صالحة.' });
    return;
  }

  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const { targetType, targetId, dataUrl } = parsed.data;
  let targetTroopId: string | null = null;
  let targetMemberId: string | undefined;

  if (targetType === 'MEMBER') {
    const m = db.members.find((x) => x.id === targetId);
    if (!m) { res.status(404).json({ error: 'العضو غير موجود.' }); return; }
    targetTroopId = m.troopId;
    targetMemberId = m.id;
  } else if (targetType === 'TROOP') {
    const t = db.troops.find((x) => x.id === targetId);
    if (!t) { res.status(404).json({ error: 'الفرقة غير موجودة.' }); return; }
    targetTroopId = t.id;
  } else if (targetType === 'PATROL') {
    const p = db.patrols.find((x) => x.id === targetId);
    if (!p) { res.status(404).json({ error: 'الطليعة غير موجودة.' }); return; }
    targetTroopId = p.troopId;
  } else if (targetType === 'ACTIVITY') {
    const a = db.activities.find((x) => x.id === targetId);
    if (!a) { res.status(404).json({ error: 'النشاط غير موجود.' }); return; }
    targetTroopId = a.troopId;
  }

  if (!canUploadPhoto(actor, targetType, targetTroopId, targetMemberId, musicTroopIds)) {
    res.status(403).json({ error: 'ليس لديك صلاحية رفع صورة لهذا العنصر.' });
    return;
  }

  const sanitized = sanitizeImageUpload(dataUrl);
  if (!sanitized) {
    res.status(400).json({ error: 'صيغة الصورة غير مدعومة أو الحجم يتجاوز 3 ميجابايت (يدعم JPG وPNG وWEBP فقط).' });
    return;
  }

  const filename = `${crypto.randomUUID()}.${sanitized.ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'مسار غير مسموح.' });
    return;
  }

  try {
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.promises.writeFile(resolved, sanitized.buffer);
    const url = `/api/uploads/${filename}`;

    if (targetType === 'MEMBER') {
      const m = db.members.find((x) => x.id === targetId)!;
      m.photoUrl = url;
      m.updatedAt = new Date().toISOString();
    } else if (targetType === 'TROOP') {
      const t = db.troops.find((x) => x.id === targetId)!;
      t.photoUrl = url;
      t.updatedAt = new Date().toISOString();
    } else if (targetType === 'PATROL') {
      const p = db.patrols.find((x) => x.id === targetId)!;
      p.photoUrl = url;
      p.updatedAt = new Date().toISOString();
    } else if (targetType === 'ACTIVITY') {
      const a = db.activities.find((x) => x.id === targetId)!;
      a.photoUrl = url;
      a.updatedAt = new Date().toISOString();
    }

    addAuditLog(actor, 'رفع صورة', targetType, targetId, 'تم تحديث الصورة المرفوعة بنجاح.');
    await saveDb();
    res.status(201).json({ photoUrl: url });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'تعذر حفظ الصورة حالياً.' });
  }
});

// Owner-only official group emblem upload
app.post('/api/group/logo', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor)) {
    res.status(403).json({ error: 'تغيير شعار الفوج الرسمي متاح لمالك الفوج فقط.' });
    return;
  }
  const schema = z.object({ dataUrl: z.string().min(20) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الشعار غير صالحة.' });
    return;
  }
  const sanitized = sanitizeImageUpload(parsed.data.dataUrl);
  if (!sanitized) {
    res.status(400).json({ error: 'صيغة الشعار غير مدعومة أو الحجم يتجاوز 3 ميجابايت (JPG / PNG / WEBP).' });
    return;
  }
  const filename = `${crypto.randomUUID()}.${sanitized.ext}`;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'مسار غير مسموح.' });
    return;
  }
  try {
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    await fs.promises.writeFile(resolved, sanitized.buffer);
    const url = `/api/uploads/${filename}`;
    const db = getDb();
    db.groupLogoUrl = url;
    addAuditLog(actor, 'تحديث شعار الفوج', 'GROUP', 'modariya', 'تم رفع الشعار الرسمي للفوج الأول – المضرية.');
    await saveDb();
    res.status(201).json({ groupLogoUrl: url });
  } catch (err) {
    console.error('Group logo upload error:', err);
    res.status(500).json({ error: 'تعذر حفظ الشعار حالياً.' });
  }
});

app.delete('/api/group/logo', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor)) {
    res.status(403).json({ error: 'إعادة ضبط شعار الفوج متاحة لمالك الفوج فقط.' });
    return;
  }
  const db = getDb();
  db.groupLogoUrl = null;
  addAuditLog(actor, 'إعادة ضبط شعار الفوج', 'GROUP', 'modariya', 'تمت العودة إلى الشعار الافتراضي للفوج.');
  await saveDb();
  res.json({ ok: true, groupLogoUrl: null });
});

app.get('/api/uploads/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).end();
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  res.sendFile(resolved);
});

// ========================
// MEMBERS ROUTES (ADD / EDIT / DISMISS / REINSTATE / DELETE)
// ========================
app.post('/api/members', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor) && !isFullGroup(actor) && actor.role !== 'TROOP_LEADER') {
    res.status(403).json({ error: 'صلاحية إضافة وتسجيل أعضاء جدد محصورة بالقادة ومالك الفوج فقط.' });
    return;
  }
  const parsed = createMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى التحقق من جميع بيانات العضو المدخلة.' });
    return;
  }

  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const data = parsed.data;
  const targetIsMusic = data.stage === 'MUSIC' || (!!data.troopId && musicTroopIds.has(data.troopId));

  if (targetIsMusic && !isOwner(actor) && !(actor.role === 'TROOP_LEADER' && actor.troopId === data.troopId)) {
    res.status(403).json({ error: 'إضافة أعضاء إلى الفريق الموسيقي المستقل محصورة بالمالك أو قائد الفريق الموسيقي فقط.' });
    return;
  }
  if (!isAdmin(actor) && (data.role === 'OWNER' || data.role === 'ADMIN')) {
    res.status(403).json({ error: 'لا يمكن منح صلاحية مالك أو مسؤول إلا من قبل الإدارة العليا.' });
    return;
  }
  if (actor.role === 'TROOP_LEADER') {
    if (data.troopId !== actor.troopId) {
      res.status(403).json({ error: 'يمكن لقائد الفرقة إضافة أعضاء لفرقته فقط.' });
      return;
    }
    if (!['MEMBER', 'PATROL_LEADER', 'VICE_PATROL_LEADER', 'SECRETARY', 'TREASURER'].includes(data.role)) {
      res.status(403).json({ error: 'لا يمكنك تعيين هذا الدور القيادي.' });
      return;
    }
  }

  if (db.members.some((m) => m.membershipNumber === data.membershipNumber)) {
    res.status(409).json({ error: 'رقم العضوية مستخدم بالفعل.' });
    return;
  }

  const now = new Date().toISOString();
  const member: StoredMember = {
    id: `mem-${crypto.randomUUID().slice(0, 8)}`,
    membershipNumber: data.membershipNumber,
    fullName: data.fullName,
    passwordHash: await hashPassword(data.password),
    role: data.role as Role,
    troopId: data.troopId || null,
    patrolId: targetIsMusic ? null : data.patrolId || null,
    stage: data.stage as ScoutStage,
    phone: data.phone || '',
    birthDate: data.birthDate || '',
    joinDate: data.joinDate || now.slice(0, 10),
    guardianName: data.guardianName || '',
    guardianPhone: data.guardianPhone || '',
    notes: data.notes || '',
    memberships:
      data.memberships && data.memberships.length > 0
        ? data.memberships
        : data.troopId
          ? [{ troopId: data.troopId, patrolId: targetIsMusic ? null : data.patrolId || null, role: data.role as Role }]
          : [],
    inMusicTeam: targetIsMusic || (data.memberships || []).some((a) => musicTroopIds.has(a.troopId)),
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
  };

  db.members.push(member);
  addAuditLog(actor, 'إضافة عضو جديد', 'MEMBER', member.id, `تم تسجيل ${member.fullName} (${member.membershipNumber}).`);
  await saveDb();
  res.status(201).json({ member: toPublicMember(member) });
});

app.patch('/api/members/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const target = db.members.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'العضو غير موجود.' });
    return;
  }
  if (!canEditMember(actor, toPublicMember(target), musicTroopIds)) {
    res.status(403).json({ error: 'ليس لديك صلاحية تعديل بيانات هذا العضو.' });
    return;
  }

  const parsed = updateMemberSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات التعديل غير صالحة.' });
    return;
  }
  const d = parsed.data;

  if (d.role !== undefined && d.role !== target.role) {
    if (!isAdmin(actor)) {
      res.status(403).json({ error: 'تغيير الصلاحيات والأدوار محصور بالمالك أو المسؤول.' });
      return;
    }
    if (d.role === 'OWNER' && !isOwner(actor)) {
      res.status(403).json({ error: 'مالك الفوج فقط يستطيع نقل ملكية الفوج.' });
      return;
    }
    target.role = d.role;
  }

  if (isOwner(actor) || isFullGroup(actor)) {
    if (d.troopId !== undefined) {
      const nextIsMusic = !!d.troopId && musicTroopIds.has(d.troopId);
      if (nextIsMusic && !isOwner(actor)) {
        res.status(403).json({ error: 'نقل عضو إلى الفريق الموسيقي المستقل محصور بالمالك فقط.' });
        return;
      }
      target.troopId = d.troopId;
    }
    if (d.patrolId !== undefined) target.patrolId = d.patrolId;
    if (d.stage !== undefined) {
      if (d.stage === 'MUSIC' && !isOwner(actor)) {
        res.status(403).json({ error: 'تعيين مرحلة الفريق الموسيقي المستقل محصور بالمالك فقط.' });
        return;
      }
      target.stage = d.stage;
    }
    if (d.joinDate !== undefined) target.joinDate = d.joinDate;
  } else if (actor.role === 'TROOP_LEADER' && target.troopId === actor.troopId) {
    if (d.patrolId !== undefined) {
      const p = d.patrolId ? db.patrols.find((x) => x.id === d.patrolId) : null;
      if (d.patrolId && (!p || p.troopId !== actor.troopId)) {
        res.status(403).json({ error: 'لا يمكنك نقل العضو إلى طليعة خارج فرقتك.' });
        return;
      }
      target.patrolId = d.patrolId;
    }
  }

  if (d.memberships !== undefined) {
    if (!isOwner(actor) && !isAdmin(actor) && actor.role !== 'GROUP_LEADER') {
      res.status(403).json({ error: 'تعديل العضويات والأدوار المتعددة محصور بالمالك أو المسؤول فقط.' });
      return;
    }
    const validTroopIds = new Set(db.troops.map((t) => t.id));
    const validPatrolMap = new Map(db.patrols.map((p) => [p.id, p]));
    const sanitized = d.memberships.filter((a) => validTroopIds.has(a.troopId));
    for (const a of sanitized) {
      if (musicTroopIds.has(a.troopId) && !isOwner(actor)) {
        res.status(403).json({ error: 'تعديل عضوية الفريق الموسيقي المستقل محصور بالمالك فقط.' });
        return;
      }
      if (!isOwner(actor) && (a.role === 'OWNER' || a.role === 'ADMIN')) {
        res.status(403).json({ error: 'لا يمكنك منح صلاحية مالك أو مسؤول.' });
        return;
      }
      if (a.patrolId) {
        const patrol = validPatrolMap.get(a.patrolId);
        if (!patrol || patrol.troopId !== a.troopId) {
          a.patrolId = null;
        }
      }
    }
    target.memberships = sanitized;
    const musicEntry = sanitized.find((a) => musicTroopIds.has(a.troopId));
    if (isOwner(actor)) {
      target.inMusicTeam = !!musicEntry;
      target.musicRole = musicEntry ? musicEntry.role : null;
    }
  }

  if (d.fullName !== undefined) target.fullName = d.fullName;
  if (d.phone !== undefined) target.phone = d.phone;
  if (d.birthDate !== undefined) target.birthDate = d.birthDate;
  if (d.guardianName !== undefined) target.guardianName = d.guardianName;
  if (d.guardianPhone !== undefined) target.guardianPhone = d.guardianPhone;
  if (d.notes !== undefined) target.notes = d.notes;
  target.updatedAt = new Date().toISOString();

  addAuditLog(actor, 'تحديث بيانات عضو', 'MEMBER', target.id, `تم تحديث بيانات ${target.fullName}.`);
  await saveDb();
  res.json({ member: toPublicMember(target) });
});

// Dismiss member from group (فصل من الفوج مع الاحتفاظ بالسجل الكامل)
app.post('/api/members/:id/dismiss', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const target = db.members.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'العضو غير موجود.' });
    return;
  }
  if (!canDismissMember(actor, toPublicMember(target), musicTroopIds)) {
    res.status(403).json({ error: 'ليس لديك صلاحية فصل هذا العضو من الفوج.' });
    return;
  }
  const parsed = z.object({
    reason: z.string().trim().min(3).max(400),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى كتابة سبب الفصل (3 أحرف على الأقل).' });
    return;
  }

  const now = new Date().toISOString();
  target.active = false;
  target.status = 'DISMISSED';
  target.dismissedReason = parsed.data.reason;
  target.dismissedAt = now;
  target.dismissedBy = actor.id;
  target.updatedAt = now;
  // Clear leadership references on troops/patrols
  for (const t of db.troops) {
    if (t.leaderId === target.id) t.leaderId = null;
    if (t.viceLeaderId === target.id) t.viceLeaderId = null;
    if (t.assistantLeaderId === target.id) t.assistantLeaderId = null;
    if (t.trainerId === target.id) t.trainerId = null;
  }
  for (const p of db.patrols) {
    if (p.leaderId === target.id) p.leaderId = null;
    if (p.viceLeaderId === target.id) p.viceLeaderId = null;
    if (p.secretaryId === target.id) p.secretaryId = null;
    if (p.treasurerId === target.id) p.treasurerId = null;
  }
  db.sessions = db.sessions.filter((s) => s.memberId !== target.id);
  db.pushSubscriptions = (db.pushSubscriptions || []).filter((s) => s.memberId !== target.id);

  addAuditLog(actor, 'فصل عضو من الفوج', 'MEMBER', target.id, `تم فصل ${target.fullName} (${target.membershipNumber}). السبب: ${parsed.data.reason}`);
  await saveDb();
  res.json({ ok: true, member: toPublicMember(target) });
});

// Reinstate dismissed member (إعادة تفعيل)
app.post('/api/members/:id/reinstate', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor) && !isAdmin(actor)) {
    res.status(403).json({ error: 'إعادة تفعيل المفصولين متاحة للمالك أو المسؤول فقط.' });
    return;
  }
  const db = getDb();
  const target = db.members.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'العضو غير موجود.' });
    return;
  }
  const now = new Date().toISOString();
  target.active = true;
  target.status = 'ACTIVE';
  target.dismissedReason = '';
  target.dismissedAt = null;
  target.dismissedBy = null;
  target.updatedAt = now;
  addAuditLog(actor, 'إعادة تفعيل عضو', 'MEMBER', target.id, `تم إعادة ${target.fullName} (${target.membershipNumber}) إلى قوائم الفوج النشطة.`);
  await saveDb();
  res.json({ ok: true, member: toPublicMember(target) });
});

app.post('/api/members/:id/reset-password', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isAdmin(actor)) {
    res.status(403).json({ error: 'إعادة تعيين كلمات المرور متاحة للمالك أو المسؤول فقط.' });
    return;
  }
  const parsed = z.object({ newPassword: z.string().min(6).max(128) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
    return;
  }
  const db = getDb();
  const target = db.members.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'العضو غير موجود.' });
    return;
  }
  if (target.role === 'OWNER' && !isOwner(actor)) {
    res.status(403).json({ error: 'لا يمكن إعادة تعيين كلمة مرور مالك الفوج.' });
    return;
  }
  target.passwordHash = await hashPassword(parsed.data.newPassword);
  target.failedAttempts = 0;
  target.lockedUntil = null;
  target.mustChangePassword = true;
  target.updatedAt = new Date().toISOString();
  db.sessions = db.sessions.filter((s) => s.memberId !== target.id);
  addAuditLog(actor, 'إعادة تعيين كلمة مرور', 'MEMBER', target.id, `تم إعادة تعيين كلمة مرور ${target.fullName} وإلغاء جلساته السابقة.`);
  await saveDb();
  res.json({ ok: true });
});

// Permanent delete (حذف نهائي)
app.delete('/api/members/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const idx = db.members.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'العضو غير موجود.' });
    return;
  }
  const target = db.members[idx];
  if (!canDeleteMemberPermanently(actor, toPublicMember(target))) {
    res.status(403).json({ error: 'الحذف النهائي محصور بالمالك أو المسؤول فقط.' });
    return;
  }

  db.sessions = db.sessions.filter((s) => s.memberId !== target.id);
  db.pushSubscriptions = (db.pushSubscriptions || []).filter((s) => s.memberId !== target.id);
  for (const t of db.troops) {
    if (t.leaderId === target.id) t.leaderId = null;
    if (t.viceLeaderId === target.id) t.viceLeaderId = null;
    if (t.assistantLeaderId === target.id) t.assistantLeaderId = null;
    if (t.trainerId === target.id) t.trainerId = null;
  }
  for (const p of db.patrols) {
    if (p.leaderId === target.id) p.leaderId = null;
    if (p.viceLeaderId === target.id) p.viceLeaderId = null;
    if (p.secretaryId === target.id) p.secretaryId = null;
    if (p.treasurerId === target.id) p.treasurerId = null;
  }
  db.members.splice(idx, 1);

  addAuditLog(actor, 'حذف عضو نهائياً', 'MEMBER', target.id, `تم حذف ${target.fullName} (${target.membershipNumber}) نهائياً من النظام.`);
  await saveDb();
  res.json({ ok: true });
});

// ========================
// TROOPS ROUTES
// ========================
app.post('/api/troops', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor) && !isFullGroup(actor)) {
    res.status(403).json({ error: 'إضافة الفرق متاحة لمالك الفوج والإدارة العليا فقط.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    stage: stageEnum,
    category: z.enum(['SCOUT', 'MUSIC']).optional().default('SCOUT'),
    leaderId: z.string().nullable().optional().default(null),
    viceLeaderId: z.string().nullable().optional().default(null),
    assistantLeaderId: z.string().nullable().optional().default(null),
    trainerId: z.string().nullable().optional().default(null),
    description: z.string().trim().max(400).optional().default(''),
    meetingDay: z.string().trim().max(60).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى التحقق من بيانات الفرقة.' });
    return;
  }
  if (parsed.data.category === 'MUSIC' && !isOwner(actor)) {
    res.status(403).json({ error: 'إدارة الفريق الموسيقي المستقل محصورة بالمالك فقط.' });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const troop = {
    id: `troop-${crypto.randomUUID().slice(0, 8)}`,
    ...parsed.data,
    isIndependent: parsed.data.category === 'MUSIC',
    photoUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  db.troops.push(troop);
  addAuditLog(actor, 'إنشاء فرقة', 'TROOP', troop.id, `تم إنشاء ${troop.name}.`);
  await saveDb();
  res.status(201).json({ troop });
});

app.patch('/api/troops/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const troop = db.troops.find((t) => t.id === req.params.id);
  if (!troop) { res.status(404).json({ error: 'الفرقة غير موجودة.' }); return; }
  if (!canManageTroop(actor, troop)) {
    res.status(403).json({ error: 'ليس لديك صلاحية تعديل هذه الفرقة.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    stage: stageEnum.optional(),
    leaderId: z.string().nullable().optional(),
    viceLeaderId: z.string().nullable().optional(),
    assistantLeaderId: z.string().nullable().optional(),
    trainerId: z.string().nullable().optional(),
    description: z.string().trim().max(400).optional(),
    meetingDay: z.string().trim().max(60).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'بيانات الفرقة غير صالحة.' }); return; }
  Object.assign(troop, parsed.data, { updatedAt: new Date().toISOString() });
  addAuditLog(actor, 'تحديث فرقة', 'TROOP', troop.id, `تم تحديث بيانات ${troop.name}.`);
  await saveDb();
  res.json({ troop });
});

app.delete('/api/troops/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const troopIdx = db.troops.findIndex((t) => t.id === req.params.id);
  if (troopIdx === -1) {
    res.status(404).json({ error: 'الفرقة غير موجودة.' });
    return;
  }
  const troop = db.troops[troopIdx];
  const isMusic = troop.category === 'MUSIC' || !!troop.isIndependent || troop.stage === 'MUSIC';
  if (!isOwner(actor) && !isFullGroup(actor)) {
    res.status(403).json({ error: 'حذف الفرق متاح لمالك الفوج والإدارة العليا فقط.' });
    return;
  }
  if (isMusic && !isOwner(actor)) {
    res.status(403).json({ error: 'إدارة وحذف الفريق الموسيقي المستقل محصورة بالمالك فقط.' });
    return;
  }

  const removedPatrolIds = new Set(db.patrols.filter((p) => p.troopId === troop.id).map((p) => p.id));
  db.patrols = db.patrols.filter((p) => p.troopId !== troop.id);

  // Detach members safely (never delete member accounts)
  const now = new Date().toISOString();
  for (const m of db.members) {
    const existingList =
      Array.isArray(m.memberships) && m.memberships.length > 0
        ? m.memberships
        : m.troopId
          ? [{ troopId: m.troopId, patrolId: m.patrolId || null, role: m.role }]
          : [];
    const nextList = existingList.filter((a) => a.troopId !== troop.id);
    const hadChange =
      nextList.length !== existingList.length ||
      m.troopId === troop.id ||
      (m.patrolId && removedPatrolIds.has(m.patrolId));
    if (!hadChange) continue;

    m.memberships = nextList;
    if (m.troopId === troop.id) {
      const fallback = nextList[0];
      m.troopId = fallback ? fallback.troopId : null;
      m.patrolId = fallback ? fallback.patrolId : null;
    } else if (m.patrolId && removedPatrolIds.has(m.patrolId)) {
      m.patrolId = null;
    }
    if (isMusic) {
      m.inMusicTeam = false;
      m.musicRole = null;
    }
    m.updatedAt = now;
  }

  const removedMeetingIds = new Set(
    db.meetings.filter((mt) => mt.troopId === troop.id || (mt.patrolId && removedPatrolIds.has(mt.patrolId))).map((mt) => mt.id)
  );
  db.meetings = db.meetings.filter((mt) => !removedMeetingIds.has(mt.id));
  db.meetingAttendance = db.meetingAttendance.filter((r) => !removedMeetingIds.has(r.eventId));

  const removedActivityIds = new Set(
    db.activities.filter((ac) => ac.troopId === troop.id || (ac.patrolId && removedPatrolIds.has(ac.patrolId))).map((ac) => ac.id)
  );
  db.activities = db.activities.filter((ac) => !removedActivityIds.has(ac.id));
  db.activityAttendance = db.activityAttendance.filter((r) => !removedActivityIds.has(r.eventId));

  db.announcements = db.announcements.filter(
    (an) => an.troopId !== troop.id && !(an.patrolId && removedPatrolIds.has(an.patrolId))
  );

  db.troops.splice(troopIdx, 1);
  addAuditLog(
    actor,
    'حذف فرقة',
    'TROOP',
    troop.id,
    `تم حذف ${troop.name} (${removedPatrolIds.size} طلائع) وفك ارتباط الأعضاء مع الاحتفاظ بحساباتهم.`
  );
  await saveDb();
  res.json({ ok: true });
});

// ========================
// PATROLS & ROLE ASSIGNMENTS
// ========================
app.post('/api/patrols', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    troopId: z.string().min(1),
    name: z.string().trim().min(2).max(80),
    motto: z.string().trim().max(160).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'بيانات الطليعة غير صالحة.' }); return; }
  const db = getDb();
  const troop = db.troops.find((t) => t.id === parsed.data.troopId);
  if (!troop) { res.status(404).json({ error: 'الفرقة غير موجودة.' }); return; }
  if (!canManagePatrol(actor, troop, troop.id)) {
    res.status(403).json({ error: 'ليس لديك صلاحية إنشاء طليعة في هذه الفرقة.' });
    return;
  }
  const now = new Date().toISOString();
  const patrol = {
    id: `patrol-${crypto.randomUUID().slice(0, 8)}`,
    troopId: troop.id,
    name: parsed.data.name,
    motto: parsed.data.motto,
    leaderId: null,
    viceLeaderId: null,
    secretaryId: null,
    treasurerId: null,
    photoUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  db.patrols.push(patrol);
  addAuditLog(actor, 'إنشاء طليعة', 'PATROL', patrol.id, `تم إنشاء ${patrol.name} ضمن ${troop.name}.`);
  await saveDb();
  res.status(201).json({ patrol });
});

app.patch('/api/patrols/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const patrol = db.patrols.find((p) => p.id === req.params.id);
  if (!patrol) { res.status(404).json({ error: 'الطليعة غير موجودة.' }); return; }
  const troop = db.troops.find((t) => t.id === patrol.troopId);
  if (!canManagePatrol(actor, troop, patrol.troopId)) {
    res.status(403).json({ error: 'ليس لديك صلاحية تعديل هذه الطليعة أو تعيين مسؤوليها.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    motto: z.string().trim().max(160).optional(),
    leaderId: z.string().nullable().optional(),
    viceLeaderId: z.string().nullable().optional(),
    secretaryId: z.string().nullable().optional(),
    treasurerId: z.string().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'بيانات التعديل غير صالحة.' }); return; }

  const d = parsed.data;
  if (d.name !== undefined) patrol.name = d.name;
  if (d.motto !== undefined) patrol.motto = d.motto;

  const syncPatrolOfficer = (
    field: 'leaderId' | 'viceLeaderId' | 'secretaryId' | 'treasurerId',
    officerRole: Role
  ) => {
    const newId = d[field];
    if (newId === undefined) return;
    const prevId = patrol[field];
    if (prevId && prevId !== newId) {
      const prevMember = db.members.find((m) => m.id === prevId);
      if (prevMember && prevMember.role === officerRole) {
        prevMember.role = 'MEMBER';
        prevMember.updatedAt = new Date().toISOString();
      }
    }
    patrol[field] = newId;
    if (newId) {
      const nextMember = db.members.find((m) => m.id === newId && m.active);
      if (nextMember && nextMember.troopId === patrol.troopId) {
        nextMember.patrolId = patrol.id;
        if (!['OWNER', 'ADMIN', 'GROUP_LEADER', 'TROOP_LEADER', 'VICE_LEADER', 'ASSISTANT_LEADER', 'TRAINER'].includes(nextMember.role)) {
          nextMember.role = officerRole;
        }
        nextMember.updatedAt = new Date().toISOString();
      }
    }
  };

  syncPatrolOfficer('leaderId', 'PATROL_LEADER');
  syncPatrolOfficer('viceLeaderId', 'VICE_PATROL_LEADER');
  syncPatrolOfficer('secretaryId', 'SECRETARY');
  syncPatrolOfficer('treasurerId', 'TREASURER');

  patrol.updatedAt = new Date().toISOString();
  addAuditLog(actor, 'تحديث قيادة الطليعة', 'PATROL', patrol.id, `تم تحديث بيانات وتعيينات ${patrol.name}.`);
  await saveDb();
  res.json({ patrol });
});

app.delete('/api/patrols/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const idx = db.patrols.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'الطليعة غير موجودة.' });
    return;
  }
  const patrol = db.patrols[idx];
  const troop = db.troops.find((t) => t.id === patrol.troopId);
  if (!canManagePatrol(actor, troop, patrol.troopId)) {
    res.status(403).json({ error: 'ليس لديك صلاحية حذف هذه الطليعة.' });
    return;
  }

  const now = new Date().toISOString();
  for (const m of db.members) {
    let changed = false;
    if (m.patrolId === patrol.id) {
      m.patrolId = null;
      changed = true;
    }
    if (Array.isArray(m.memberships)) {
      for (const a of m.memberships) {
        if (a.patrolId === patrol.id) {
          a.patrolId = null;
          changed = true;
        }
      }
    }
    if (changed) m.updatedAt = now;
  }

  const removedMeetingIds = new Set(db.meetings.filter((mt) => mt.patrolId === patrol.id).map((mt) => mt.id));
  db.meetings = db.meetings.filter((mt) => !removedMeetingIds.has(mt.id));
  db.meetingAttendance = db.meetingAttendance.filter((r) => !removedMeetingIds.has(r.eventId));

  const removedActivityIds = new Set(db.activities.filter((ac) => ac.patrolId === patrol.id).map((ac) => ac.id));
  db.activities = db.activities.filter((ac) => !removedActivityIds.has(ac.id));
  db.activityAttendance = db.activityAttendance.filter((r) => !removedActivityIds.has(r.eventId));

  db.announcements = db.announcements.filter((an) => an.patrolId !== patrol.id);

  db.patrols.splice(idx, 1);
  addAuditLog(actor, 'حذف طليعة', 'PATROL', patrol.id, `تم حذف ${patrol.name} وفك ارتباط أعضائها مع بقائهم ضمن الفرقة.`);
  await saveDb();
  res.json({ ok: true });
});

// Centralized assign / move / remove / role-update endpoint for Troops & Patrols Management
app.post('/api/manage/assign-member', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor) && !isFullGroup(actor)) {
    res.status(403).json({ error: 'إدارة توزيع ونقل الأعضاء بين الفرق والطلائع محصورة بمالك الفوج والإدارة العليا فقط.' });
    return;
  }

  const schema = z.object({
    memberId: z.string().min(1).max(80),
    action: z.enum(['ADD', 'MOVE', 'REMOVE', 'UPDATE_ROLE']),
    targetTroopId: z.string().min(1).max(80),
    targetPatrolId: z.string().nullable().optional().default(null),
    sourceTroopId: z.string().nullable().optional().default(null),
    role: roleEnum.optional().default('MEMBER'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات التوزيع غير صالحة.' });
    return;
  }

  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const { memberId, action, targetTroopId, sourceTroopId } = parsed.data;
  let { targetPatrolId, role } = parsed.data;

  const member = db.members.find((m) => m.id === memberId && m.active && m.status !== 'DISMISSED');
  if (!member) {
    res.status(404).json({ error: 'العضو غير موجود أو غير نشط.' });
    return;
  }

  const targetTroop = db.troops.find((t) => t.id === targetTroopId);
  if (!targetTroop) {
    res.status(404).json({ error: 'الفرقة المستهدفة غير موجودة.' });
    return;
  }

  const effectiveSourceTroopId = action === 'MOVE' ? (sourceTroopId || member.troopId) : sourceTroopId;
  if (
    (musicTroopIds.has(targetTroopId) || (effectiveSourceTroopId && musicTroopIds.has(effectiveSourceTroopId))) &&
    !isOwner(actor)
  ) {
    res.status(403).json({ error: 'تعديل عضويات الفريق الموسيقي المستقل محصور بالمالك فقط.' });
    return;
  }

  if (!isOwner(actor) && member.role === 'OWNER') {
    res.status(403).json({ error: 'لا يمكن تعديل عضويات أو صلاحيات مالك الفوج.' });
    return;
  }

  if (!isOwner(actor) && (role === 'OWNER' || role === 'ADMIN')) {
    res.status(403).json({ error: 'لا يمكنك منح صلاحية مالك أو مسؤول.' });
    return;
  }

  if (targetPatrolId) {
    const patrol = db.patrols.find((p) => p.id === targetPatrolId);
    if (!patrol || patrol.troopId !== targetTroopId) {
      res.status(400).json({ error: 'الطليعة المختارة لا تتبع للفرقة المستهدفة.' });
      return;
    }
  }
  if (musicTroopIds.has(targetTroopId)) {
    targetPatrolId = null;
  }

  // Materialize memberships array from legacy fields so existing roles are preserved
  const list =
    Array.isArray(member.memberships) && member.memberships.length > 0
      ? member.memberships.map((a) => ({ ...a }))
      : member.troopId
        ? [{ troopId: member.troopId, patrolId: member.patrolId || null, role: member.role }]
        : [];

  if (member.inMusicTeam && !list.some((a) => musicTroopIds.has(a.troopId))) {
    const musicTroop = db.troops.find((t) => musicTroopIds.has(t.id));
    if (musicTroop) {
      list.push({
        troopId: musicTroop.id,
        patrolId: null,
        role: member.musicRole || 'MEMBER',
      });
    }
  }

  const clearMemberFromTroopLeadership = (troopId: string) => {
    const tr = db.troops.find((t) => t.id === troopId);
    if (tr) {
      if (tr.leaderId === member.id) tr.leaderId = null;
      if (tr.viceLeaderId === member.id) tr.viceLeaderId = null;
      if (tr.assistantLeaderId === member.id) tr.assistantLeaderId = null;
      if (tr.trainerId === member.id) tr.trainerId = null;
    }
    for (const p of db.patrols) {
      if (p.troopId !== troopId) continue;
      if (p.leaderId === member.id) p.leaderId = null;
      if (p.viceLeaderId === member.id) p.viceLeaderId = null;
      if (p.secretaryId === member.id) p.secretaryId = null;
      if (p.treasurerId === member.id) p.treasurerId = null;
    }
  };

  let auditAction = 'تحديث توزيع عضو';
  let auditDetails = '';

  if (action === 'ADD') {
    const existing = list.find((a) => a.troopId === targetTroopId);
    if (existing) {
      existing.patrolId = targetPatrolId;
      existing.role = role;
    } else {
      list.push({ troopId: targetTroopId, patrolId: targetPatrolId, role });
    }
    auditAction = 'إضافة عضو إلى فرقة/طليعة';
    auditDetails = `تم ضم ${member.fullName} إلى ${targetTroop.name}.`;
  } else if (action === 'UPDATE_ROLE') {
    const existing = list.find((a) => a.troopId === targetTroopId);
    if (existing) {
      existing.patrolId = targetPatrolId;
      existing.role = role;
    } else {
      list.push({ troopId: targetTroopId, patrolId: targetPatrolId, role });
    }
    auditAction = 'تعديل دور/طليعة عضو';
    auditDetails = `تم تحديث موقع/دور ${member.fullName} ضمن ${targetTroop.name}.`;
  } else if (action === 'MOVE') {
    const fromId = sourceTroopId || member.troopId;
    if (fromId && fromId !== targetTroopId) {
      const fromIdx = list.findIndex((a) => a.troopId === fromId);
      if (fromIdx !== -1) list.splice(fromIdx, 1);
      clearMemberFromTroopLeadership(fromId);
    }
    const existing = list.find((a) => a.troopId === targetTroopId);
    if (existing) {
      existing.patrolId = targetPatrolId;
      existing.role = role;
    } else {
      list.push({ troopId: targetTroopId, patrolId: targetPatrolId, role });
    }
    auditAction = 'نقل عضو بين الفرق/الطلائع';
    auditDetails = `تم نقل ${member.fullName} إلى ${targetTroop.name}.`;
  } else if (action === 'REMOVE') {
    const idx = list.findIndex((a) => a.troopId === targetTroopId);
    if (idx !== -1) list.splice(idx, 1);
    clearMemberFromTroopLeadership(targetTroopId);
    auditAction = 'إزالة عضو من فرقة';
    auditDetails = `تمت إزالة ${member.fullName} من ${targetTroop.name}.`;
  }

  // Sync primary legacy fields safely without stripping OWNER role
  member.memberships = list;
  const nonMusic = list.filter((a) => !musicTroopIds.has(a.troopId));
  const musicEntry = list.find((a) => musicTroopIds.has(a.troopId));

  if (action === 'REMOVE' && member.troopId === targetTroopId) {
    const nextPrimary = nonMusic[0] || list[0] || null;
    member.troopId = nextPrimary ? nextPrimary.troopId : null;
    member.patrolId = nextPrimary ? nextPrimary.patrolId : null;
    if (nextPrimary && !musicTroopIds.has(nextPrimary.troopId)) {
      const nextTroop = db.troops.find((t) => t.id === nextPrimary.troopId);
      if (nextTroop) member.stage = nextTroop.stage;
    }
  } else if (action === 'MOVE' && (member.troopId === sourceTroopId || !member.troopId)) {
    member.troopId = targetTroopId;
    member.patrolId = targetPatrolId;
    if (!musicTroopIds.has(targetTroopId)) {
      member.stage = targetTroop.stage;
    }
  } else if (member.troopId === targetTroopId && (action === 'ADD' || action === 'UPDATE_ROLE')) {
    member.patrolId = targetPatrolId;
    if (member.role !== 'OWNER' && member.role !== 'ADMIN') {
      member.role = role;
    }
  } else if (!member.troopId && list.length > 0) {
    const first = nonMusic[0] || list[0];
    member.troopId = first.troopId;
    member.patrolId = first.patrolId;
    const firstTroop = db.troops.find((t) => t.id === first.troopId);
    if (firstTroop) member.stage = firstTroop.stage;
  }

  if (isOwner(actor)) {
    member.inMusicTeam = !!musicEntry;
    member.musicRole = musicEntry ? musicEntry.role : null;
  }

  // Keep patrol officer fields synced when patrol changed within same troop
  for (const p of db.patrols) {
    if (p.troopId !== targetTroopId) continue;
    const stillInPatrol = list.some((a) => a.troopId === targetTroopId && a.patrolId === p.id);
    if (!stillInPatrol) {
      if (p.leaderId === member.id) p.leaderId = null;
      if (p.viceLeaderId === member.id) p.viceLeaderId = null;
      if (p.secretaryId === member.id) p.secretaryId = null;
      if (p.treasurerId === member.id) p.treasurerId = null;
    }
  }

  member.updatedAt = new Date().toISOString();
  addAuditLog(actor, auditAction, 'MEMBER', member.id, auditDetails);
  await saveDb();
  res.json({ member: toPublicMember(member) });
});

// ========================
// MEETINGS
// ========================
app.post('/api/meetings', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    scope: scopeEnum,
    troopId: z.string().nullable().optional().default(null),
    patrolId: z.string().nullable().optional().default(null),
    targetMemberIds: z.array(z.string().min(1).max(80)).max(200).optional(),
    date: z.string().trim().min(8).max(20),
    startTime: z.string().trim().min(3).max(10),
    endTime: z.string().trim().max(10).optional().default(''),
    location: z.string().trim().max(120).optional().default(''),
    agenda: z.string().trim().max(600).optional().default(''),
    notes: z.string().trim().max(400).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'يرجى التحقق من بيانات الاجتماع.' }); return; }

  const d = parsed.data;
  const effectiveTroopId = d.scope === 'GROUP' ? null : d.troopId || actor.troopId;
  if (!canManageScopedEvent(actor, d.scope, effectiveTroopId, d.patrolId, musicTroopIds)) {
    res.status(403).json({ error: 'إنشاء الاجتماعات محصور بالقادة ومالك الفوج ضمن نطاقهم فقط.' });
    return;
  }

  const validTargetIds =
    d.targetMemberIds && d.targetMemberIds.length > 0
      ? d.targetMemberIds.filter((id) => db.members.some((m) => m.id === id && m.active && m.status !== 'DISMISSED'))
      : undefined;

  const now = new Date().toISOString();
  const meeting = {
    id: `meet-${crypto.randomUUID().slice(0, 8)}`,
    title: d.title,
    scope: d.scope,
    troopId: effectiveTroopId,
    patrolId: d.scope === 'PATROL' ? d.patrolId || actor.patrolId : null,
    targetMemberIds: validTargetIds && validTargetIds.length > 0 ? validTargetIds : undefined,
    date: d.date,
    startTime: d.startTime,
    endTime: d.endTime,
    location: d.location,
    agenda: d.agenda,
    notes: d.notes,
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
  };
  db.meetings.unshift(meeting);
  addAuditLog(actor, 'إنشاء اجتماع', 'MEETING', meeting.id, `تم جدولة الاجتماع: ${meeting.title}.`);
  await saveDb();

  const scopeLabel = meeting.targetMemberIds?.length
    ? 'موجه لأعضاء محددين'
    : meeting.scope === 'PATROL'
      ? db.patrols.find((p) => p.id === meeting.patrolId)?.name || 'طليعة'
      : meeting.scope === 'TROOP'
        ? db.troops.find((t) => t.id === meeting.troopId)?.name || 'فرقة'
        : 'عام للفوج';

  void dispatchScopedPushNotification({
    scope: meeting.scope,
    troopId: meeting.troopId,
    patrolId: meeting.patrolId,
    targetMemberIds: meeting.targetMemberIds,
    payload: {
      title: `اجتماع جديد: ${meeting.title}`,
      body: `${meeting.date} الساعة ${meeting.startTime}${meeting.location ? ` · ${meeting.location}` : ''} (${scopeLabel})`,
      tag: `meeting-${meeting.id}`,
      url: '/?open=meetings',
      kind: 'MEETING',
      eventId: meeting.id,
    },
  });

  res.status(201).json({ meeting });
});

app.delete('/api/meetings/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const idx = db.meetings.findIndex((m) => m.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: 'الاجتماع غير موجود.' }); return; }
  const meeting = db.meetings[idx];
  if (!canManageScopedEvent(actor, meeting.scope, meeting.troopId, meeting.patrolId, musicTroopIds)) {
    res.status(403).json({ error: 'ليس لديك صلاحية حذف هذا الاجتماع.' });
    return;
  }
  db.meetings.splice(idx, 1);
  db.meetingAttendance = db.meetingAttendance.filter((a) => a.eventId !== meeting.id);
  addAuditLog(actor, 'حذف اجتماع', 'MEETING', meeting.id, `تم حذف الاجتماع: ${meeting.title}.`);
  await saveDb();
  res.json({ ok: true });
});

// ========================
// ACTIVITIES & ANNOUNCEMENTS
// ========================
app.post('/api/activities', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    category: activityCategoryEnum.default('OTHER'),
    scope: scopeEnum,
    troopId: z.string().nullable().optional().default(null),
    patrolId: z.string().nullable().optional().default(null),
    targetMemberIds: z.array(z.string().min(1).max(80)).max(200).optional(),
    date: z.string().trim().min(8).max(20),
    location: z.string().trim().max(120).optional().default(''),
    description: z.string().trim().max(800).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'يرجى التحقق من بيانات النشاط.' }); return; }
  const d = parsed.data;
  const effectiveTroopId = d.scope === 'GROUP' ? null : d.troopId || actor.troopId;
  if (!canManageScopedEvent(actor, d.scope, effectiveTroopId, d.patrolId, musicTroopIds)) {
    res.status(403).json({ error: 'إضافة النشاطات محصورة بالقادة ومالك الفوج ضمن نطاقهم فقط.' });
    return;
  }

  const validTargetIds =
    d.targetMemberIds && d.targetMemberIds.length > 0
      ? d.targetMemberIds.filter((id) => db.members.some((m) => m.id === id && m.active && m.status !== 'DISMISSED'))
      : undefined;

  const now = new Date().toISOString();
  const activity = {
    id: `act-${crypto.randomUUID().slice(0, 8)}`,
    title: d.title,
    category: d.category,
    scope: d.scope,
    troopId: effectiveTroopId,
    patrolId: d.scope === 'PATROL' ? d.patrolId || actor.patrolId : null,
    targetMemberIds: validTargetIds && validTargetIds.length > 0 ? validTargetIds : undefined,
    date: d.date,
    location: d.location,
    description: d.description,
    photoUrl: null,
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
  };
  db.activities.unshift(activity);
  addAuditLog(actor, 'إضافة نشاط', 'ACTIVITY', activity.id, `تم إضافة النشاط: ${activity.title}.`);
  await saveDb();

  const scopeLabel = activity.targetMemberIds?.length
    ? 'موجه لأعضاء محددين'
    : activity.scope === 'PATROL'
      ? db.patrols.find((p) => p.id === activity.patrolId)?.name || 'طليعة'
      : activity.scope === 'TROOP'
        ? db.troops.find((t) => t.id === activity.troopId)?.name || 'فرقة'
        : 'عام للفوج';

  void dispatchScopedPushNotification({
    scope: activity.scope,
    troopId: activity.troopId,
    patrolId: activity.patrolId,
    targetMemberIds: activity.targetMemberIds,
    payload: {
      title: `نشاط جديد: ${activity.title}`,
      body: `${activity.date}${activity.location ? ` · ${activity.location}` : ''} (${scopeLabel})`,
      tag: `activity-${activity.id}`,
      url: '/?open=activities',
      kind: 'ACTIVITY',
      eventId: activity.id,
    },
  });

  res.status(201).json({ activity });
});

app.post('/api/announcements', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(1500),
    scope: scopeEnum,
    troopId: z.string().nullable().optional().default(null),
    patrolId: z.string().nullable().optional().default(null),
    priority: priorityEnum.default('NORMAL'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'يرجى التحقق من محتوى الإعلان.' }); return; }
  const d = parsed.data;
  const effectiveTroopId = d.scope === 'GROUP' ? null : d.troopId || actor.troopId;
  if (!canManageScopedEvent(actor, d.scope, effectiveTroopId, d.patrolId, musicTroopIds)) {
    res.status(403).json({ error: 'نشر الإعلانات محصور بالقادة ومالك الفوج فقط.' });
    return;
  }
  const now = new Date().toISOString();
  const announcement = {
    id: `ann-${crypto.randomUUID().slice(0, 8)}`,
    title: d.title,
    body: d.body,
    scope: d.scope,
    troopId: effectiveTroopId,
    patrolId: d.scope === 'PATROL' ? d.patrolId || actor.patrolId : null,
    priority: d.priority,
    authorId: actor.id,
    createdAt: now,
    updatedAt: now,
  };
  db.announcements.unshift(announcement);
  addAuditLog(actor, 'نشر إعلان', 'ANNOUNCEMENT', announcement.id, `تم نشر الإعلان: ${announcement.title}.`);
  await saveDb();

  void dispatchScopedPushNotification({
    scope: announcement.scope,
    troopId: announcement.troopId,
    patrolId: announcement.patrolId,
    payload: {
      title: `إعلان: ${announcement.title}`,
      body: announcement.body.slice(0, 140),
      tag: `announcement-${announcement.id}`,
      url: '/?open=activities',
      kind: 'ANNOUNCEMENT',
      eventId: announcement.id,
    },
  });

  res.status(201).json({ announcement });
});

app.delete('/api/announcements/:id', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const idx = db.announcements.findIndex((a) => a.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: 'الإعلان غير موجود.' }); return; }
  const ann = db.announcements[idx];
  if (!canManageScopedEvent(actor, ann.scope, ann.troopId, ann.patrolId, musicTroopIds)) {
    res.status(403).json({ error: 'ليس لديك صلاحية حذف هذا الإعلان.' });
    return;
  }
  db.announcements.splice(idx, 1);
  await saveDb();
  res.json({ ok: true });
});

// ========================
// ATTENDANCE & OFFLINE BATCH SYNC (LEADERS & OWNER ONLY)
// ========================
const syncBatchSchema = z.object({
  items: z
    .array(
      z.object({
        clientId: z.string().min(1).max(120),
        kind: z.enum(['MEETING', 'ACTIVITY']),
        eventId: z.string().min(1).max(80),
        memberId: z.string().min(1).max(80),
        status: attendanceStatusEnum,
        excuseReason: z.string().trim().max(300).optional().default(''),
        recordedVia: z.enum(['MANUAL', 'QR']).optional().default('MANUAL'),
        clientUpdatedAt: z.string().min(10).max(40),
      })
    )
    .min(1)
    .max(500),
});

app.post('/api/sync/attendance', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const parsed = syncBatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'حزمة مزامنة الحضور غير صالحة.' });
    return;
  }

  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const results: SyncAttendanceResultItem[] = [];
  let mutated = false;
  const serverNow = new Date().toISOString();

  for (const item of parsed.data.items) {
    const collection = item.kind === 'MEETING' ? db.meetingAttendance : db.activityAttendance;
    const eventObj =
      item.kind === 'MEETING'
        ? db.meetings.find((m) => m.id === item.eventId)
        : db.activities.find((a) => a.id === item.eventId);

    if (!eventObj) {
      results.push({ clientId: item.clientId, outcome: 'REJECTED', message: 'الاجتماع أو النشاط غير موجود.' });
      continue;
    }

    const target = db.members.find((m) => m.id === item.memberId && m.active && m.status !== 'DISMISSED');
    if (!target) {
      results.push({ clientId: item.clientId, outcome: 'REJECTED', message: 'العضو غير موجود أو مفصول من الفوج.' });
      continue;
    }

    if (!canRecordAttendanceForMember(actor, toPublicMember(target), eventObj, musicTroopIds)) {
      results.push({
        clientId: item.clientId,
        outcome: 'REJECTED',
        message: 'تسجيل الحضور محصور بالقادة ومالك الفوج ضمن نطاق فرقتهم فقط.',
      });
      continue;
    }

    const existing = collection.find(
      (r) => r.eventId === item.eventId && r.memberId === item.memberId
    );
    const incomingTs = new Date(item.clientUpdatedAt).getTime();
    if (Number.isNaN(incomingTs)) {
      results.push({ clientId: item.clientId, outcome: 'REJECTED', message: 'توقيت السجل غير صالح.' });
      continue;
    }

    if (existing) {
      const existingTs = new Date(existing.clientUpdatedAt).getTime();
      if (existingTs > incomingTs) {
        results.push({
          clientId: item.clientId,
          outcome: 'CONFLICT_SERVER_WINS',
          message: 'يوجد تعديل أحدث مسجل على الخادم لنفس العضو.',
          record: existing,
        });
        continue;
      }
      existing.status = item.status;
      existing.excuseReason = item.status === 'EXCUSED' ? item.excuseReason : '';
      existing.recordedBy = actor.id;
      existing.recordedVia = item.recordedVia;
      existing.clientUpdatedAt = item.clientUpdatedAt;
      existing.updatedAt = serverNow;
      mutated = true;
      results.push({ clientId: item.clientId, outcome: 'SYNCED', record: existing });
    } else {
      const rec: AttendanceRecord = {
        id: `${item.kind === 'MEETING' ? 'm' : 'a'}-att-${crypto.randomUUID().slice(0, 8)}`,
        kind: item.kind,
        eventId: item.eventId,
        memberId: item.memberId,
        status: item.status,
        excuseReason: item.status === 'EXCUSED' ? item.excuseReason : '',
        recordedBy: actor.id,
        recordedVia: item.recordedVia,
        clientUpdatedAt: item.clientUpdatedAt,
        updatedAt: serverNow,
      };
      collection.push(rec);
      mutated = true;
      results.push({ clientId: item.clientId, outcome: 'SYNCED', record: rec });
    }
  }

  if (mutated) {
    await saveDb();
  }

  res.json({ results, syncedAt: serverNow });
});

// ========================
// TRANSFERS BETWEEN STAGES
// ========================
app.post('/api/transfers', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isOwner(actor) && !isFullGroup(actor) && actor.role !== 'TROOP_LEADER') {
    res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ انتقالات بين المراحل الكشفية.' });
    return;
  }
  const schema = z.object({
    memberId: z.string().min(1),
    toStage: stageEnum,
    toTroopId: z.string().nullable().optional().default(null),
    toPatrolId: z.string().nullable().optional().default(null),
    reason: z.string().trim().min(3).max(400),
    effectiveDate: z.string().trim().min(8).max(20),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'يرجى استكمال بيانات النقل.' }); return; }

  const db = getDb();
  const musicTroopIds = getMusicTroopIds(db);
  const member = db.members.find((m) => m.id === parsed.data.memberId && m.active && m.status !== 'DISMISSED');
  if (!member) { res.status(404).json({ error: 'العضو غير موجود أو مفصول.' }); return; }

  const targetIsMusic = parsed.data.toStage === 'MUSIC' || (!!parsed.data.toTroopId && musicTroopIds.has(parsed.data.toTroopId));
  if ((targetIsMusic || isMemberInMusic(toPublicMember(member), musicTroopIds)) && !isOwner(actor)) {
    res.status(403).json({ error: 'النقل من أو إلى الفريق الموسيقي المستقل محصور بالمالك فقط.' });
    return;
  }
  if (!isOwner(actor) && !isFullGroup(actor) && member.troopId !== actor.troopId) {
    res.status(403).json({ error: 'يمكن لقائد الفرقة نقل أعضاء فرقته فقط.' });
    return;
  }

  const now = new Date().toISOString();
  const transfer = {
    id: `tr-${crypto.randomUUID().slice(0, 8)}`,
    memberId: member.id,
    fromStage: member.stage,
    toStage: parsed.data.toStage,
    fromTroopId: member.troopId,
    toTroopId: parsed.data.toTroopId,
    fromPatrolId: member.patrolId,
    toPatrolId: parsed.data.toPatrolId,
    reason: parsed.data.reason,
    effectiveDate: parsed.data.effectiveDate,
    recordedBy: actor.id,
    createdAt: now,
  };

  member.stage = parsed.data.toStage;
  member.troopId = parsed.data.toTroopId;
  member.patrolId = parsed.data.toPatrolId;
  member.updatedAt = now;

  db.transfers.unshift(transfer);
  addAuditLog(actor, 'انتقال بين المراحل الكشفية', 'TRANSFER', transfer.id, `نقل ${member.fullName} من ${transfer.fromStage} إلى ${transfer.toStage}.`);
  await saveDb();
  res.status(201).json({ transfer, member: toPublicMember(member) });
});

// ========================
// WEB PUSH NOTIFICATIONS
// ========================
app.get('/api/push/public-key', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const db = getDb();
  try {
    const keys = await ensureVapidKeys(db);
    const subscribedCount = (db.pushSubscriptions || []).filter((s) => s.memberId === actor.id).length;
    res.json({ publicKey: keys.publicKey, subscribedCount });
  } catch (err) {
    console.error('VAPID key init error:', err);
    res.status(500).json({ error: 'تعذر تجهيز مفاتيح الإشعارات حالياً.' });
  }
});

app.post('/api/push/subscribe', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({
    endpoint: z.string().trim().min(10).max(2048),
    keys: z.object({
      p256dh: z.string().trim().min(16).max(300).regex(/^[A-Za-z0-9_-]+=*$/),
      auth: z.string().trim().min(8).max(120).regex(/^[A-Za-z0-9_-]+=*$/),
    }),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات اشتراك الإشعارات غير صالحة.' });
    return;
  }
  if (!isValidPushEndpoint(parsed.data.endpoint)) {
    res.status(400).json({ error: 'عنوان خدمة الإشعارات غير معتمد أو غير آمن.' });
    return;
  }

  const db = getDb();
  if (!Array.isArray(db.pushSubscriptions)) db.pushSubscriptions = [];
  const now = new Date().toISOString();
  const existing = db.pushSubscriptions.find((s) => s.endpoint === parsed.data.endpoint);
  if (existing) {
    existing.memberId = actor.id;
    existing.keys = parsed.data.keys;
    existing.userAgent = String(req.headers['user-agent'] || '').slice(0, 200);
    existing.updatedAt = now;
  } else {
    db.pushSubscriptions.push(
      createSubscriptionRecord({
        memberId: actor.id,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: String(req.headers['user-agent'] || ''),
      })
    );
  }
  await saveDb();
  const subscribedCount = db.pushSubscriptions.filter((s) => s.memberId === actor.id).length;
  res.status(201).json({ ok: true, subscribedCount });
});

app.post('/api/push/unsubscribe', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  const schema = z.object({ endpoint: z.string().trim().min(10).max(2048) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'عنوان الاشتراك غير صالح.' });
    return;
  }
  const db = getDb();
  const before = (db.pushSubscriptions || []).length;
  db.pushSubscriptions = (db.pushSubscriptions || []).filter(
    (s) => !(s.memberId === actor.id && s.endpoint === parsed.data.endpoint)
  );
  if (db.pushSubscriptions.length !== before) {
    await saveDb();
  }
  res.json({ ok: true });
});

app.post('/api/push/test', requireAuth, async (req: AuthedRequest, res) => {
  const actor = req.actor!;
  try {
    const result = await sendTestPushToMember(actor.id, actor.fullName);
    if (result.total === 0) {
      res.status(400).json({
        error: 'لم يتم تفعيل الإشعارات على هذا الجهاز بعد. اضغط «تفعيل الإشعارات» أولاً.',
      });
      return;
    }
    res.json({ ok: result.sent > 0, ...result });
  } catch (err) {
    console.error('Test push error:', err);
    res.status(500).json({ error: 'تعذر إرسال الإشعار التجريبي حالياً.' });
  }
});

// ========================
// AUDIT LOGS (OWNER / ADMIN ONLY)
// ========================
app.get('/api/audit-logs', requireAuth, (req: AuthedRequest, res) => {
  const actor = req.actor!;
  if (!isAdmin(actor)) {
    res.status(403).json({ error: 'سجل التدقيق متاح للمالك أو المسؤول فقط.' });
    return;
  }
  const db = getDb();
  res.json({ logs: db.auditLogs.slice(0, 150) });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'المسار غير موجود.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'حدث خطأ غير متوقع في الخادم.' });
});

async function startServer() {
  void ensureVapidKeys().catch((err) => console.error('VAPID init warning:', err));
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client which still attempts a WebSocket connection to :24678
    // even when hmr/ws are disabled. Provide a safe no-op shim that preserves CSS injection
    // (updateStyle/removeStyle) and import.meta.hot stubs with zero failed WebSocket errors.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Modariya First Scout Group server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
