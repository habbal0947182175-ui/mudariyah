import {
  ArrowLeft,
  Calendar,
  CheckSquare,
  Compass,
  Megaphone,
  QrCode,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { BootstrapPayload } from '../shared/types.ts';
import {
  getMemberAssignments,
  getPermissions,
  PRIORITY_LABELS,
  ROLE_LABELS,
  SCOPE_LABELS,
} from '../shared/types.ts';
import { PWAInstallButton } from '../components/PWAInstallModal.tsx';

export type AppRoute =
  | 'dashboard'
  | 'profile'
  | 'members'
  | 'member-detail'
  | 'troops'
  | 'patrols'
  | 'patrol-roles'
  | 'manage-structure'
  | 'meetings'
  | 'activities'
  | 'meeting-attendance'
  | 'activity-attendance'
  | 'qr'
  | 'stats'
  | 'transfers'
  | 'audit';

interface DashboardPageProps {
  data: BootstrapPayload;
  pendingCount: number;
  lastSyncedAt: string | null;
  onNavigate: (route: AppRoute, targetId?: string) => void;
}

export function DashboardPage({
  data,
  pendingCount,
  lastSyncedAt,
  onNavigate,
}: DashboardPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const troopMap = new Map(data.troops.map((t) => [t.id, t]));
  const patrolMap = new Map(data.patrols.map((p) => [p.id, p]));

  const presentMeetings = data.meetingAttendance.filter((a) => a.status === 'PRESENT').length;
  const totalMeetRecords = data.meetingAttendance.length;
  const meetingRate = totalMeetRecords > 0 ? Math.round((presentMeetings / totalMeetRecords) * 100) : 0;

  const upcomingMeetings = [...data.meetings]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  const recentAnnouncements = data.announcements.slice(0, 3);
  const upcomingActivities = [...data.activities]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 2);

  const userTroop = data.user.troopId ? troopMap.get(data.user.troopId)?.name : null;
  const userPatrol = data.user.patrolId ? patrolMap.get(data.user.patrolId)?.name : null;

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E2DFD7] bg-[#143D2B] text-white min-h-[210px] flex items-end">
        <img
          src="/src/assets/images/troop_banner_camp_1798407878025.jpg"
          alt="ساحة اجتماعات الفوج الأول"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[#0C271B]/95 via-[#0C271B]/72 to-[#0C271B]/45" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[#E8C87C] mb-1.5">
              {ROLE_LABELS[data.user.role]} · {perms.scopeLabel}
              {getMemberAssignments(data.user).length > 1
                ? ` · ${getMemberAssignments(data.user)
                    .map((a) => {
                      const t = troopMap.get(a.troopId)?.name || '';
                      const p = a.patrolId ? patrolMap.get(a.patrolId)?.name : '';
                      return p ? `${ROLE_LABELS[a.role]} (${p})` : `${ROLE_LABELS[a.role]} (${t})`;
                    })
                    .join(' · ')}`
                : `${userTroop ? ` · ${userTroop}` : ''}${userPatrol ? ` · ${userPatrol}` : ''}`}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-snug">
              أهلاً بك، {data.user.fullName}
            </h1>
            <p className="text-xs sm:text-sm text-white/80 mt-1.5">
              {lastSyncedAt
                ? `آخر تحديث محفوظ على جهازك: ${new Date(lastSyncedAt).toLocaleString('ar-SY', { dateStyle: 'short', timeStyle: 'short' })}`
                : 'البيانات محفوظة محلياً وجاهزة للعمل دون اتصال'}
              {pendingCount > 0 ? ` · ${pendingCount} سجل حضور بانتظار المزامنة` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {perms.canRecordAttendance && (
              <button
                type="button"
                onClick={() =>
                  upcomingMeetings[0]
                    ? onNavigate('meeting-attendance', upcomingMeetings[0].id)
                    : onNavigate('meetings')
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4A44B] text-[#11261C] text-xs sm:text-sm font-bold hover:bg-[#DFB35F] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckSquare className="w-4 h-4" />
                <span>تسجيل حضور اجتماع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('qr')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/15 border border-white/25 text-white text-xs sm:text-sm font-semibold hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4" />
              <span>بطاقة ومسح QR</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('members')}
          className="text-right p-5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#143D2B]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#707974] mb-3">
            <span className="text-xs font-medium">الأعضاء ضمن نطاقك</span>
            <Users className="w-4 h-4 text-[#143D2B]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#161B18]">{data.members.length}</p>
          <p className="text-xs text-[#707974] mt-1">مسجلين ومتاحين دون اتصال</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('troops')}
          className="text-right p-5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#143D2B]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#707974] mb-3">
            <span className="text-xs font-medium">الفرق والطلائع</span>
            <Compass className="w-4 h-4 text-[#143D2B]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#161B18]">
            {data.troops.length} / {data.patrols.length}
          </p>
          <p className="text-xs text-[#707974] mt-1">فرقة · طليعة</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('meetings')}
          className="text-right p-5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#143D2B]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#707974] mb-3">
            <span className="text-xs font-medium">الاجتماعات والنشاطات</span>
            <Calendar className="w-4 h-4 text-[#143D2B]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#161B18]">
            {data.meetings.length + data.activities.length}
          </p>
          <p className="text-xs text-[#707974] mt-1">
            {data.meetings.length} اجتماع · {data.activities.length} نشاط
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('stats')}
          className="text-right p-5 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#143D2B]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#707974] mb-3">
            <span className="text-xs font-medium">نسبة حضور الاجتماعات</span>
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[#161B18]">{meetingRate}%</p>
          <p className="text-xs text-[#707974] mt-1">
            {presentMeetings} حضور من أصل {totalMeetRecords}
          </p>
        </button>
      </section>

      {/* Main 2-column content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Meetings & Quick Attendance */}
        <section className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E2DFD7]">
            <h2 className="font-display text-lg font-bold text-[#161B18]">الاجتماعات الأخيرة والقادمة</h2>
            <button
              type="button"
              onClick={() => onNavigate('meetings')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#143D2B] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>عرض الكل</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingMeetings.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#707974]">لا توجد اجتماعات مسجلة ضمن نطاقك حالياً.</p>
          ) : (
            <div className="divide-y divide-[#EFEDE7]">
              {upcomingMeetings.map((m) => {
                const count = data.meetingAttendance.filter((a) => a.eventId === m.id && a.status === 'PRESENT').length;
                const tName = m.troopId ? troopMap.get(m.troopId)?.name : null;
                const pName = m.patrolId ? patrolMap.get(m.patrolId)?.name : null;
                return (
                  <div
                    key={m.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#161B18] truncate">{m.title}</p>
                      <p className="text-xs text-[#707974] mt-1 font-mono-num">
                        {m.date} · {m.startTime}
                        <span className="font-sans">
                          {' '}· {SCOPE_LABELS[m.scope]}
                          {tName ? ` (${tName})` : ''}
                          {pName ? ` (${pName})` : ''}
                          {count > 0 ? ` · ${count} حاضر` : ''}
                        </span>
                      </p>
                    </div>
                    {perms.canRecordAttendance && (
                      <button
                        type="button"
                        onClick={() => onNavigate('meeting-attendance', m.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] text-xs font-semibold text-[#143D2B] hover:bg-[#143D2B] hover:text-white transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        <span>الحضور</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Announcements & Activities */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E2DFD7]">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#B8862D]" />
                <h2 className="font-display text-lg font-bold text-[#161B18]">الإعلانات</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="text-xs font-semibold text-[#143D2B] hover:underline cursor-pointer"
              >
                عرض الكل
              </button>
            </div>
            {recentAnnouncements.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#707974]">لا توجد إعلانات حالياً.</p>
            ) : (
              <div className="divide-y divide-[#EFEDE7]">
                {recentAnnouncements.map((ann) => (
                  <article key={ann.id} className="py-3.5">
                    <div className="flex items-center gap-2 text-xs mb-1">
                      <span
                        className={`font-semibold ${
                          ann.priority === 'URGENT'
                            ? 'text-[#B91C1C]'
                            : ann.priority === 'IMPORTANT'
                              ? 'text-[#B45309]'
                              : 'text-[#707974]'
                        }`}
                      >
                        {PRIORITY_LABELS[ann.priority]}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C4BA]">·</span>
                      <span className="text-[#707974]">{SCOPE_LABELS[ann.scope]}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#161B18]">{ann.title}</h3>
                    <p className="text-xs text-[#515A55] mt-1 line-clamp-2 leading-relaxed">{ann.body}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-6 flex flex-col gap-3">
            <h3 className="font-display text-base font-bold text-[#161B18]">
              تثبيت التطبيق على هاتفك أو حاسوبك
            </h3>
            <p className="text-xs text-[#515A55] leading-relaxed">
              ثبّت تطبيق «الفوج الأول» عبر Chrome أو Edge لفتحه مباشرة من الشاشة الرئيسية وتسجيل الحضور في الميدان بدون إنترنت.
            </p>
            <div className="pt-1">
              <PWAInstallButton />
            </div>
            {perms.canRecordAttendance && upcomingActivities[0] && (
              <button
                type="button"
                onClick={() => onNavigate('activity-attendance', upcomingActivities[0].id)}
                className="mt-2 pt-3 border-t border-[#EFEDE7] flex items-center justify-between text-xs font-semibold text-[#143D2B] hover:underline cursor-pointer"
              >
                <span className="truncate">تسجيل حضور نشاط: {upcomingActivities[0].title}</span>
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
