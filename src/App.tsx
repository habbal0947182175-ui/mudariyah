import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Compass,
  Flag,
  Home,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  Settings2,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { api, ApiError, formatErrorMessage, setMemoryToken } from './lib/api.ts';
import {
  clearCachedSnapshotOnLogout,
  enqueueAttendanceMutation,
  getLastSyncedAt,
  loadCachedSnapshot,
  saveCachedSnapshot,
} from './lib/offlineDb.ts';
import { useSyncEngine } from './lib/useSyncEngine.ts';
import type {
  AttendanceStatus,
  BootstrapPayload,
  PublicMember,
  RecordedVia,
} from './shared/types.ts';
import { getPermissions, ROLE_LABELS } from './shared/types.ts';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage, type AppRoute } from './pages/DashboardPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { MembersPage } from './pages/MembersPage.tsx';
import { MemberDetailPage } from './pages/MemberDetailPage.tsx';
import { TroopsPage } from './pages/TroopsPage.tsx';
import { PatrolsPage } from './pages/PatrolsPage.tsx';
import { PatrolRolesPage } from './pages/PatrolRolesPage.tsx';
import { ManageTroopsPatrolsPage } from './pages/ManageTroopsPatrolsPage.tsx';
import { MeetingsPage } from './pages/MeetingsPage.tsx';
import { ActivitiesPage } from './pages/ActivitiesPage.tsx';
import { AttendanceSheetPage } from './pages/AttendanceSheetPage.tsx';
import { QRPage } from './pages/QRPage.tsx';
import { StatsPage } from './pages/StatsPage.tsx';
import { TransfersPage } from './pages/TransfersPage.tsx';
import { AuditLogsPage } from './pages/AuditLogsPage.tsx';
import { SyncStatusBadge } from './components/SyncStatusBadge.tsx';
import { PWAInstallButton } from './components/PWAInstallModal.tsx';
import { ImageLightbox } from './components/ImageLightbox.tsx';
import { EntityImage } from './components/EntityImage.tsx';
import { BrandLogo } from './components/BrandLogo.tsx';
import { PushPermissionPrompt } from './components/PushPermissionPrompt.tsx';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signInAnonymouslySilently, signOutFirebase } from './lib/firebase.ts';
import { isCloudSessionActive } from './lib/firestoreStore.ts';
import {
  ensurePushSubscribedSilently,
  getNotificationPermission,
  getPushSupportState,
  unsubscribeFromWebPush,
} from './lib/pushClient.ts';

interface ToastState {
  id: number;
  message: string;
  kind: 'success' | 'error';
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'لوحة التحكم',
  profile: 'ملفي الشخصي',
  members: 'الأعضاء',
  'member-detail': 'تفاصيل العضو',
  troops: 'الفرق والفريق الموسيقي',
  patrols: 'الطلائع',
  'patrol-roles': 'قيادات الطلائع',
  'manage-structure': 'إدارة الفرق والطلائع',
  meetings: 'الاجتماعات',
  activities: 'النشاطات والإعلانات',
  'meeting-attendance': 'حضور الاجتماعات',
  'activity-attendance': 'حضور النشاطات',
  qr: 'رموز QR والمسح',
  stats: 'الإحصائيات',
  transfers: 'سجل الانتقالات',
  audit: 'سجل التدقيق',
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [groupLogoUrl, setGroupLogoUrl] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<BootstrapPayload | null>(null);
  const [hasCachedOfflineData, setHasCachedOfflineData] = useState(false);
  const [isEnteredOffline, setIsEnteredOffline] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; title: string } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, kind: 'success' | 'error' = 'success') => {
    const id = Date.now();
    const displayMessage = kind === 'error' ? formatErrorMessage(message) : message;
    setToast({ id, message: displayMessage, kind });
    const durationMs = kind === 'error' ? 12000 : 4000;
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, durationMs);
  }, []);

  const handleAfterSync = useCallback((fresh: BootstrapPayload | null) => {
    if (fresh) {
      setSnapshot(fresh);
      setLastSyncedAt(fresh.syncedAt);
    }
  }, []);

  const sync = useSyncEngine(!!snapshot, handleAfterSync);
  const activeLogoUrl = snapshot?.groupLogoUrl || groupLogoUrl;

  useEffect(() => {
    const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconEl) {
      iconEl.href = activeLogoUrl || '/pwa-192x192.png?v=4';
    }
  }, [activeLogoUrl]);

  // Deep-link when tapping a native system push notification
  useEffect(() => {
    if (!snapshot) return;
    const params = new URLSearchParams(window.location.search);
    const open = params.get('open');
    if (open === 'meetings' || open === 'activities' || open === 'profile') {
      setRoute(open);
      params.delete('open');
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, [snapshot]);

  // Keep push subscription synced silently when signed into local server session
  useEffect(() => {
    if (snapshot && sync.isOnline && !isCloudSessionActive()) {
      void ensurePushSubscribedSilently();
    }
  }, [snapshot?.user.id, sync.isOnline]);

  const refreshBootstrap = useCallback(async () => {
    if (!navigator.onLine) return;
    const fresh = await api.bootstrap();
    await saveCachedSnapshot(fresh);
    setSnapshot(fresh);
    setLastSyncedAt(fresh.syncedAt);
    await sync.refreshPendingCount();
  }, [sync]);

  // Boot sequence: restore persistent Firebase Auth session or local cookie/IndexedDB cache
  useEffect(() => {
    let active = true;
    let bootResolved = false;

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (bootResolved) return;
      bootResolved = true;

      const [cached, synced] = await Promise.all([
        loadCachedSnapshot(),
        getLastSyncedAt(),
      ]);
      if (active && synced) setLastSyncedAt(synced);
      if (active && cached) setHasCachedOfflineData(true);

      if (!navigator.onLine) {
        if (active && cached) {
          setSnapshot(cached);
          setIsEnteredOffline(true);
        }
        if (active) setBooting(false);
        return;
      }

      if (fbUser && fbUser.emailVerified) {
        try {
          const fresh = await api.bootstrap();
          await saveCachedSnapshot(fresh);
          if (active) {
            setSnapshot(fresh);
            setGroupLogoUrl(fresh.groupLogoUrl || null);
            setLastSyncedAt(fresh.syncedAt);
          }
          if (active) setBooting(false);
          return;
        } catch (err) {
          console.error('Cloud bootstrap error:', err);
        }
      }

      try {
        const status = await api.getSetupStatus();
        if (active && status.groupLogoUrl !== undefined) {
          setGroupLogoUrl(status.groupLogoUrl || null);
        }

        try {
          const fresh = await api.bootstrap();
          await saveCachedSnapshot(fresh);
          void signInAnonymouslySilently();
          if (active) {
            setSnapshot(fresh);
            setGroupLogoUrl(fresh.groupLogoUrl || null);
            setLastSyncedAt(fresh.syncedAt);
          }
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            setMemoryToken(null);
            if (active && cached) {
              setSnapshot(null);
            }
          } else if (active && cached) {
            setSnapshot(cached);
            setIsEnteredOffline(true);
          }
        }
      } catch {
        if (active && cached) {
          setSnapshot(cached);
          setIsEnteredOffline(true);
        }
      } finally {
        if (active) setBooting(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleAuthenticated = useCallback(async (_user: PublicMember) => {
    setIsEnteredOffline(false);
    const fresh = await api.bootstrap();
    await saveCachedSnapshot(fresh);
    setSnapshot(fresh);
    setGroupLogoUrl(fresh.groupLogoUrl || null);
    setLastSyncedAt(fresh.syncedAt);
    setRoute('dashboard');
    showToast('تم تسجيل الدخول وتحديث بيانات الفوج على جهازك.');
    if (getPushSupportState() === 'SUPPORTED' && getNotificationPermission() === 'default') {
      setShowPushPrompt(true);
    } else if (getNotificationPermission() === 'granted') {
      void ensurePushSubscribedSilently();
    }
  }, [showToast]);

  const handleLogout = useCallback(async () => {
    if (sync.pendingCount > 0) {
      showToast(
        `يوجد ${sync.pendingCount} سجل حضور غير متزامن. يُرجى الاتصال والمزامنة قبل تسجيل الخروج لتجنب فقدان البيانات.`,
        'error'
      );
      return;
    }
    try {
      if (navigator.onLine) {
        if (!isCloudSessionActive()) {
          await unsubscribeFromWebPush().catch(() => {});
          await api.logout();
        } else {
          await signOutFirebase().catch(() => {});
        }
      } else if (auth.currentUser) {
        await signOutFirebase().catch(() => {});
      }
    } catch {
      // ignore logout network error
    }
    setMemoryToken(null);
    await clearCachedSnapshotOnLogout();
    setSnapshot(null);
    setShowPushPrompt(false);
    setIsEnteredOffline(false);
    setRoute('dashboard');
  }, [showToast, sync.pendingCount]);

  const handleRecordAttendance = useCallback(
    async (params: {
      kind: 'MEETING' | 'ACTIVITY';
      eventId: string;
      memberId: string;
      status: AttendanceStatus;
      excuseReason: string;
      recordedVia: RecordedVia;
    }) => {
      if (!snapshot) return;
      const { updatedSnapshot } = await enqueueAttendanceMutation({
        ...params,
        actorId: snapshot.user.id,
      });
      if (updatedSnapshot) {
        setSnapshot(updatedSnapshot);
      }
      await sync.refreshPendingCount();
      if (navigator.onLine) {
        void sync.flushQueue();
      }
    },
    [snapshot, sync]
  );

  const navigate = useCallback((next: AppRoute, targetId?: string) => {
    if (next === 'member-detail' && targetId) setSelectedMemberId(targetId);
    if (next === 'meeting-attendance' && targetId) setSelectedMeetingId(targetId);
    if (next === 'activity-attendance' && targetId) setSelectedActivityId(targetId);
    setRoute(next);
    setMobileDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F6F5F1] flex flex-col items-center justify-center gap-4 p-6">
        <BrandLogo src={snapshot?.groupLogoUrl || groupLogoUrl} className="w-20 h-20" />
        <div className="flex items-center gap-2 text-sm font-semibold text-[#143D2B]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>جارٍ تحميل نظام الفوج الأول – المضرية...</span>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <LoginPage
        isOnline={sync.isOnline}
        hasCachedOfflineData={hasCachedOfflineData}
        groupLogoUrl={groupLogoUrl}
        onAuthenticated={handleAuthenticated}
        onOpenOfflineSnapshot={async () => {
          const cached = await loadCachedSnapshot();
          if (cached) {
            setSnapshot(cached);
            setIsEnteredOffline(true);
          }
        }}
      />
    );
  }

  const perms = getPermissions(snapshot.user.role, snapshot.user.stage);

  const navItems: Array<{ route: AppRoute; label: string; icon: typeof Home; show: boolean }> = [
    { route: 'dashboard', label: 'لوحة التحكم', icon: Home, show: true },
    { route: 'members', label: 'الأعضاء', icon: Users, show: true },
    { route: 'troops', label: 'الفرق', icon: Flag, show: true },
    { route: 'patrols', label: 'الطلائع', icon: Compass, show: true },
    { route: 'patrol-roles', label: 'قيادات الطلائع', icon: ShieldCheck, show: perms.canManagePatrolRoles },
    { route: 'manage-structure', label: 'إدارة الفرق والطلائع', icon: Settings2, show: perms.isOwner || perms.isFullGroupManager },
    { route: 'meetings', label: 'الاجتماعات', icon: Calendar, show: true },
    { route: 'meeting-attendance', label: 'حضور الاجتماعات', icon: CheckSquare, show: perms.canRecordAttendance },
    { route: 'activities', label: 'النشاطات والإعلانات', icon: Megaphone, show: true },
    { route: 'activity-attendance', label: 'حضور النشاطات', icon: CheckSquare, show: perms.canRecordAttendance },
    { route: 'qr', label: 'رموز QR والمسح', icon: QrCode, show: true },
    { route: 'stats', label: 'الإحصائيات', icon: BarChart3, show: true },
    { route: 'transfers', label: 'سجل الانتقالات', icon: ArrowLeftRight, show: true },
    { route: 'audit', label: 'سجل التدقيق', icon: ShieldCheck, show: perms.canViewAuditLogs },
    { route: 'profile', label: 'ملفي الشخصي', icon: User, show: true },
  ];

  const visibleNav = navItems.filter((i) => i.show);

  const bottomTabs: Array<{ route: AppRoute; label: string; icon: typeof Home }> = [
    { route: 'dashboard', label: 'الرئيسية', icon: Home },
    { route: 'members', label: 'الأعضاء', icon: Users },
    { route: 'meetings', label: 'الاجتماعات', icon: Calendar },
    { route: perms.canRecordAttendance ? 'meeting-attendance' : 'activities', label: perms.canRecordAttendance ? 'الحضور' : 'النشاطات', icon: CheckSquare },
    { route: 'qr', label: 'QR', icon: QrCode },
  ];

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return (
          <DashboardPage
            data={snapshot}
            pendingCount={sync.pendingCount}
            lastSyncedAt={lastSyncedAt}
            onNavigate={navigate}
          />
        );
      case 'profile':
        return (
          <ProfilePage
            data={snapshot}
            isOnline={sync.isOnline}
            onRefresh={refreshBootstrap}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onLogout={handleLogout}
            onToast={showToast}
          />
        );
      case 'members':
        return (
          <MembersPage
            data={snapshot}
            isOnline={sync.isOnline}
            onSelectMember={(id) => navigate('member-detail', id)}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'member-detail':
        return (
          <MemberDetailPage
            data={snapshot}
            memberId={selectedMemberId || snapshot.user.id}
            isOnline={sync.isOnline}
            onBack={() => navigate('members')}
            onRefresh={refreshBootstrap}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onToast={showToast}
          />
        );
      case 'troops':
        return (
          <TroopsPage
            data={snapshot}
            isOnline={sync.isOnline}
            onSelectMember={(id) => navigate('member-detail', id)}
            onOpenManageStructure={() => navigate('manage-structure')}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'patrols':
        return (
          <PatrolsPage
            data={snapshot}
            isOnline={sync.isOnline}
            onSelectMember={(id) => navigate('member-detail', id)}
            onOpenRolesPage={() => navigate('patrol-roles')}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'patrol-roles':
        return (
          <PatrolRolesPage
            data={snapshot}
            isOnline={sync.isOnline}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'manage-structure':
        return (
          <ManageTroopsPatrolsPage
            data={snapshot}
            isOnline={sync.isOnline}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'meetings':
        return (
          <MeetingsPage
            data={snapshot}
            isOnline={sync.isOnline}
            onOpenAttendance={(id) => navigate('meeting-attendance', id)}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'activities':
        return (
          <ActivitiesPage
            data={snapshot}
            isOnline={sync.isOnline}
            onOpenActivityAttendance={(id) => navigate('activity-attendance', id)}
            onZoomImage={(src, title) => setLightbox({ src, title })}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'meeting-attendance':
        return (
          <AttendanceSheetPage
            kind="MEETING"
            data={snapshot}
            selectedEventId={selectedMeetingId}
            isOnline={sync.isOnline}
            onSelectEventId={setSelectedMeetingId}
            onBack={() => navigate('meetings')}
            onRecord={handleRecordAttendance}
            onToast={showToast}
          />
        );
      case 'activity-attendance':
        return (
          <AttendanceSheetPage
            kind="ACTIVITY"
            data={snapshot}
            selectedEventId={selectedActivityId}
            isOnline={sync.isOnline}
            onSelectEventId={setSelectedActivityId}
            onBack={() => navigate('activities')}
            onRecord={handleRecordAttendance}
            onToast={showToast}
          />
        );
      case 'qr':
        return (
          <QRPage
            data={snapshot}
            isOnline={sync.isOnline}
            onRecord={handleRecordAttendance}
            onToast={showToast}
          />
        );
      case 'stats':
        return <StatsPage data={snapshot} />;
      case 'transfers':
        return (
          <TransfersPage
            data={snapshot}
            isOnline={sync.isOnline}
            onRefresh={refreshBootstrap}
            onToast={showToast}
          />
        );
      case 'audit':
        return <AuditLogsPage isOnline={sync.isOnline} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#161B18] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 lg:right-0 bg-white border-l border-[#E2DFD7] z-30 no-print">
        <div className="h-16 px-5 border-b border-[#E2DFD7] flex items-center gap-3 shrink-0">
          <BrandLogo src={snapshot.groupLogoUrl || groupLogoUrl} className="w-10 h-10" />
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold text-[#143D2B] truncate">
              الفوج الأول – المضرية
            </p>
            <p className="text-[11px] text-[#707974] truncate">{perms.scopeLabel}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#143D2B] text-white font-semibold'
                    : 'text-[#3A433E] hover:bg-[#F1EFEA] hover:text-[#161B18]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2DFD7] space-y-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <EntityImage
              src={snapshot.user.photoUrl}
              alt={snapshot.user.fullName}
              fallbackLabel={snapshot.user.fullName}
              className="w-9 h-9 rounded-lg border border-[#E2DFD7]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#161B18] truncate">{snapshot.user.fullName}</p>
              <p className="text-[11px] text-[#707974] truncate">{ROLE_LABELS[snapshot.user.role]}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg text-[#707974] hover:text-[#B91C1C] hover:bg-[#FEE2E2]/50 cursor-pointer"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <PWAInstallButton compact className="w-full" />
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 lg:pr-[260px] flex flex-col min-w-0">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 h-[56px] lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#E2DFD7] px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-[#161B18] hover:bg-[#EFEDE7] cursor-pointer"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandLogo src={snapshot.groupLogoUrl || groupLogoUrl} className="w-8 h-8 lg:hidden" />
            <span className="font-display text-base lg:text-lg font-bold text-[#161B18] truncate">
              {ROUTE_TITLES[route]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <SyncStatusBadge
              state={sync.visualState}
              pendingCount={sync.pendingCount}
              isSyncing={sync.isSyncing}
              onSyncNow={() => void sync.flushQueue()}
            />
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
          </div>
        </header>

        {/* Sync Conflict / Offline Reopen Notice */}
        {(sync.syncMessages.length > 0 || (isEnteredOffline && !sync.isOnline)) && (
          <div className="px-4 lg:px-8 pt-4 space-y-2 no-print">
            {isEnteredOffline && !sync.isOnline && (
              <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs text-[#92400E] font-medium">
                تم فتح النسخة المحفوظة محلياً بدون إنترنت. أي تسجيل حضور جديد يُحفظ على جهازك وتتم مزامنته تلقائياً عند عودة الاتصال.
              </div>
            )}
            {sync.syncMessages.length > 0 && (
              <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 text-xs text-[#92400E] flex items-start justify-between gap-3">
                <ul className="space-y-1 list-disc list-inside">
                  {sync.syncMessages.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={sync.clearSyncMessages}
                  className="text-xs font-bold underline shrink-0 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-10">
          {renderPage()}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="التنقل السريع"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2DFD7] grid grid-cols-5 h-[58px] pb-safe no-print"
      >
        {bottomTabs.map((tab) => {
          const Icon = tab.icon;
          const active = route === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => navigate(tab.route)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                active ? 'text-[#143D2B]' : 'text-[#707974]'
              }`}
            >
              <Icon className="w-[20px] h-[20px]" />
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-start no-print"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-[280px] max-w-[85vw] h-full bg-white flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-4 border-b border-[#E2DFD7] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo src={snapshot.groupLogoUrl || groupLogoUrl} className="w-9 h-9" />
                <span className="font-display font-bold text-sm text-[#143D2B] truncate">
                  الفوج الأول – المضرية
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => navigate(item.route)}
                    className={`w-full flex items-center gap-3 px-3 min-h-[44px] rounded-lg text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#143D2B] text-white font-semibold' : 'text-[#3A433E] hover:bg-[#F1EFEA]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2DFD7] space-y-3">
              <PWAInstallButton compact className="w-full" />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox */}
      <ImageLightbox
        src={lightbox?.src || null}
        title={lightbox?.title}
        onClose={() => setLightbox(null)}
      />

      {/* Push Notification Permission Prompt (shown upon login when default) */}
      {showPushPrompt && (
        <PushPermissionPrompt
          onDismiss={() => setShowPushPrompt(false)}
          onDone={(enabled, msg) => {
            setShowPushPrompt(false);
            if (msg) showToast(msg, enabled ? 'success' : 'error');
          }}
        />
      )}

      {/* Toast / Error Alert Banner */}
      {toast && (
        <div
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}
          className={`fixed top-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-[80] px-4 py-3.5 rounded-xl text-xs font-semibold shadow-2xl border flex items-start gap-2.5 no-print ${
            toast.kind === 'error'
              ? 'bg-[#991B1B] text-white border-[#FCA5A5]/50'
              : 'bg-[#143D2B] text-white border-[#D4A44B]/40'
          }`}
        >
          {toast.kind === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FEE2E2]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#D4A44B]" />
          )}
          <span className="flex-1 leading-relaxed break-words select-text">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="إغلاق التنبيه"
            className="shrink-0 p-0.5 rounded hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
