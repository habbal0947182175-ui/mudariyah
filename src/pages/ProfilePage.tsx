import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Cloud, KeyRound, Loader2, LogOut, RotateCcw, Send, Shield, Upload } from 'lucide-react';
import { api } from '../lib/api.ts';
import { isCloudSessionActive } from '../lib/firestoreStore.ts';
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  getPushSupportState,
  subscribeToWebPush,
  unsubscribeFromWebPush,
} from '../lib/pushClient.ts';
import type { BootstrapPayload } from '../shared/types.ts';
import { getMemberAssignments, getPermissions, ROLE_LABELS, STAGE_LABELS } from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { PhotoUploadButton } from '../components/PhotoUploadButton.tsx';
import { MemberQRCode } from '../components/MemberQRCode.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';

interface ProfilePageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onZoomImage: (src: string, title: string) => void;
  onLogout: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function ProfilePage({
  data,
  isOnline,
  onRefresh,
  onZoomImage,
  onLogout,
  onToast,
}: ProfilePageProps) {
  const user = data.user;
  const perms = getPermissions(user.role, user.stage);
  const troop = data.troops.find((t) => t.id === user.troopId);
  const patrol = data.patrols.find((p) => p.id === user.patrolId);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [savingLogo, setSavingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Web Push Notification settings state
  const pushSupport = getPushSupportState();
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const sub = await getCurrentPushSubscription();
      if (active) {
        setPushSubscribed(!!sub && getNotificationPermission() === 'granted');
        setNotifPermission(getNotificationPermission());
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleTogglePush = async () => {
    if (!isOnline) {
      onToast('إدارة الإشعارات الفورية تتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setPushBusy(true);
    try {
      if (pushSubscribed) {
        await unsubscribeFromWebPush();
        setPushSubscribed(false);
        onToast('تم إيقاف الإشعارات الفورية على هذا الجهاز.');
      } else {
        const res = await subscribeToWebPush(true);
        setNotifPermission(res.permission);
        setPushSubscribed(res.ok);
        onToast(res.message, res.ok ? 'success' : 'error');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تحديث إعداد الإشعارات.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (!isOnline) {
      onToast('إرسال إشعار تجريبي يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    setTestingPush(true);
    try {
      if (isCloudSessionActive()) {
        const perm =
          typeof Notification !== 'undefined' && Notification.permission === 'default'
            ? await Notification.requestPermission()
            : getNotificationPermission();
        setNotifPermission(perm);
        if (perm !== 'granted') {
          onToast('يرجى السماح بالإشعارات أولاً لتجربتها.', 'error');
          return;
        }
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.ready : null;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification('إشعار تجريبي — الفوج الأول المضرية', {
            body: `مرحباً ${user.fullName}! إشعارات النظام تعمل على جهازك.`,
            icon: '/pwa-192x192.png?v=4',
            badge: '/pwa-192x192.png?v=4',
            dir: 'rtl',
            lang: 'ar',
          });
          setPushSubscribed(true);
          onToast('تم إرسال الإشعار التجريبي على هذا الجهاز بنجاح.');
          return;
        }
        throw new Error('المتصفح لا يدعم إشعارات Service Worker.');
      }
      if (!pushSubscribed) {
        const subRes = await subscribeToWebPush(true);
        setNotifPermission(subRes.permission);
        setPushSubscribed(subRes.ok);
        if (!subRes.ok) {
          onToast(subRes.message, 'error');
          return;
        }
      }
      const res = await api.sendTestPush();
      if (res.sent > 0) {
        onToast(`تم إرسال الإشعار التجريبي بنجاح إلى ${res.sent} جهاز.`);
      } else {
        onToast('تعذر تسليم الإشعار التجريبي. يرجى إعادة تفعيل الإشعارات.', 'error');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إرسال الإشعار التجريبي.', 'error');
    } finally {
      setTestingPush(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isOnline) {
      onToast('تحديث شعار الفوج يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onToast('يرجى اختيار صورة بصيغة PNG أو JPG أو WEBP.', 'error');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      onToast('حجم ملف الشعار يجب ألا يتجاوز 3 ميجابايت.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setSavingLogo(true);
      try {
        await api.uploadGroupLogo(dataUrl);
        await onRefresh();
        onToast('تم تحديث شعار الفوج الرسمي في التطبيق بنجاح.');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'تعذر تحديث الشعار.', 'error');
      } finally {
        setSavingLogo(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogoReset = async () => {
    if (!isOnline) return;
    setSavingLogo(true);
    try {
      await api.resetGroupLogo();
      await onRefresh();
      onToast('تمت استعادة الشعار الافتراضي.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر إعادة الضبط.', 'error');
    } finally {
      setSavingLogo(false);
    }
  };

  const myMeetingStats = data.meetingAttendance.filter((a) => a.memberId === user.id);
  const myMeetingPresent = myMeetingStats.filter((a) => a.status === 'PRESENT').length;
  const myActStats = data.activityAttendance.filter((a) => a.memberId === user.id);
  const myActPresent = myActStats.filter((a) => a.status === 'PRESENT').length;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      onToast('تغيير كلمة المرور عملية حساسة وتتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast('كلمتا المرور الجديدتان غير متطابقتين.', 'error');
      return;
    }
    setSavingPwd(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onRefresh();
      onToast('تم الحفظ بنجاح – تم تغيير كلمة المرور.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تغيير كلمة المرور.', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">ملفي الشخصي</h1>
          <p className="text-xs text-[#707974] mt-1">
            بطاقة العضوية، رمز QR الشخصي، وإدارة كلمة المرور.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#FCA5A5] bg-white text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2]/50 cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج</span>
        </button>
      </div>

      {user.mustChangePassword && (
        <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs text-[#92400E] font-medium">
          تنبيه أمني: يُنصح بتغيير كلمة المرور المؤقتة الخاصة بك الآن لضمان أمان حسابك.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-[#E2DFD7]">
              <EntityImage
                src={user.photoUrl}
                alt={user.fullName}
                fallbackLabel={user.fullName}
                className="w-24 h-24 rounded-2xl border border-[#E2DFD7]"
                onZoom={user.photoUrl ? () => onZoomImage(user.photoUrl!, user.fullName) : undefined}
              />
              <div className="space-y-1.5 min-w-0 flex-1">
                <h2 className="font-display text-xl font-bold text-[#161B18]">{user.fullName}</h2>
                <p className="text-xs text-[#515A55]">
                  {ROLE_LABELS[user.role]} · {STAGE_LABELS[user.stage]}
                </p>
                <p className="text-xs text-[#707974] font-mono-num">
                  رقم العضوية: {user.membershipNumber}
                </p>
                <div className="pt-2">
                  <PhotoUploadButton
                    targetType="MEMBER"
                    targetId={user.id}
                    isOnline={isOnline}
                    label="تحديث الصورة الشخصية"
                    onUploaded={async () => {
                      await onRefresh();
                      onToast('تم تحديث صورتك الشخصية بنجاح.');
                    }}
                    onError={(msg) => onToast(msg, 'error')}
                  />
                </div>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#707974]">الأدوار والعضويات في الفوج</dt>
                <dd className="mt-1 space-y-1">
                  {getMemberAssignments(user).length === 0 ? (
                    <span className="font-semibold text-[#161B18]">
                      {troop?.name || 'قيادة الفوج'}
                      {patrol ? ` · ${patrol.name}` : ''}
                    </span>
                  ) : (
                    getMemberAssignments(user).map((a, idx) => {
                      const tName = data.troops.find((t) => t.id === a.troopId)?.name || a.troopId;
                      const pName = a.patrolId ? data.patrols.find((p) => p.id === a.patrolId)?.name : null;
                      return (
                        <div key={`${a.troopId}-${a.patrolId || 'none'}-${a.role}-${idx}`} className="font-semibold text-[#161B18]">
                          <span>{ROLE_LABELS[a.role]}</span>
                          <span className="text-[#707974] font-normal"> · </span>
                          <span className="text-[#143D2B]">{tName}</span>
                          {pName ? <span className="text-[#515A55] font-normal"> · {pName}</span> : null}
                        </div>
                      );
                    })
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#707974]">نطاق الصلاحية</dt>
                <dd className="font-semibold text-[#143D2B] mt-0.5 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{perms.scopeLabel}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#707974]">تاريخ الانتساب</dt>
                <dd className="font-mono-num font-semibold text-[#161B18] mt-0.5">{user.joinDate}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#707974]">حضور الاجتماعات</dt>
                <dd className="font-mono-num font-semibold text-[#161B18] mt-0.5">
                  {myMeetingPresent} / {myMeetingStats.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#707974]">حضور النشاطات</dt>
                <dd className="font-mono-num font-semibold text-[#161B18] mt-0.5">
                  {myActPresent} / {myActStats.length}
                </dd>
              </div>
            </dl>
          </section>

          {isCloudSessionActive() ? (
            <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-[#143D2B]">
                <Cloud className="w-4 h-4" />
                <h3 className="font-display text-base font-bold text-[#161B18]">
                  حساب سحابي دائم ومحمي
                </h3>
              </div>
              <p className="text-xs text-[#515A55] leading-relaxed">
                أنت مسجّل الدخول عبر حساب Google الموثّق. جميع الأعضاء والفرق والطلائع والبيانات محفوظة بشكل دائم في قاعدة البيانات السحابية ولا تُفقد عند إعادة تشغيل الخادم أو تحديث التطبيق.
              </p>
            </section>
          ) : (
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <div className="flex items-center gap-2 pb-4 border-b border-[#E2DFD7]">
              <KeyRound className="w-4 h-4 text-[#143D2B]" />
              <h3 className="font-display text-base font-bold text-[#161B18]">تغيير كلمة المرور</h3>
            </div>
            <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                  كلمة المرور الحالية
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                    كلمة المرور الجديدة
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                    تأكيد كلمة المرور الجديدة
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPwd || !isOnline}
                className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
              >
                {savingPwd && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>حفظ كلمة المرور الجديدة</span>
              </button>
              {!isOnline && (
                <p className="text-xs text-[#92400E]">تغيير كلمة المرور متاح عند الاتصال بالإنترنت فقط.</p>
              )}
            </form>
          </section>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6">
            <h3 className="font-display text-base font-bold text-[#161B18] mb-5 text-center">
              بطاقة رمز QR الخاصة بك
            </h3>
            <MemberQRCode member={user} troopName={troop?.name} patrolName={patrol?.name} />
          </section>

          {/* Push Notifications Settings & Test Button */}
          <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#161B18] flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#143D2B]" />
                  <span>الإشعارات الفورية (Push)</span>
                </h3>
                <p className="text-xs text-[#707974] mt-1 leading-relaxed">
                  تصلك تنبيهات الاجتماعات والنشاطات والإعلانات على شاشة القفل وشريط الإشعارات حتى لو كان التطبيق مغلقاً.
                </p>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-md shrink-0 ${
                  pushSubscribed
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : notifPermission === 'denied'
                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                      : 'bg-[#F1EFEA] text-[#515A55]'
                }`}
              >
                {pushSubscribed
                  ? 'مفعّلة'
                  : notifPermission === 'denied'
                    ? 'مرفوضة'
                    : pushSupport === 'IOS_NEEDS_INSTALL'
                      ? 'ثبّت التطبيق'
                      : 'غير مفعّلة'}
              </span>
            </div>

            {pushSupport === 'IOS_NEEDS_INSTALL' && (
              <p className="text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-lg p-3 leading-relaxed">
                على أجهزة iPhone وiPad: اضغط زر المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من أيقونته لتفعيل إشعارات شاشة القفل.
              </p>
            )}

            {pushSupport === 'UNSUPPORTED' && (
              <p className="text-xs text-[#515A55] bg-[#F6F5F1] border border-[#E2DFD7] rounded-lg p-3">
                هذا المتصفح لا يدعم Web Push. جرّب Chrome أو Edge أو Safari (iOS 16.4+) بعد تثبيت التطبيق.
              </p>
            )}

            {notifPermission === 'denied' && (
              <p className="text-xs text-[#991B1B] bg-[#FEE2E2]/60 border border-[#FCA5A5] rounded-lg p-3 leading-relaxed">
                تم حظر الإشعارات في إعدادات المتصفح. افتح إعدادات الموقع (أيقونة القفل بجانب الرابط) وفعّل خيار «الإشعارات».
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={pushBusy || !isOnline || pushSupport !== 'SUPPORTED'}
                onClick={() => void handleTogglePush()}
                className={`inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg text-xs font-bold disabled:opacity-50 cursor-pointer ${
                  pushSubscribed
                    ? 'border border-[#D4D0C6] bg-white text-[#3A433E] hover:bg-[#F1EFEA]'
                    : 'bg-[#143D2B] text-white hover:bg-[#1B4F38]'
                }`}
              >
                {pushBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : pushSubscribed ? (
                  <BellOff className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
                <span>{pushSubscribed ? 'إيقاف الإشعارات' : 'تفعيل الإشعارات'}</span>
              </button>

              <button
                type="button"
                disabled={testingPush || !isOnline || pushSupport !== 'SUPPORTED'}
                onClick={() => void handleTestPush()}
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg border border-[#D4A44B] bg-[#FAF6EC] text-[#7A5612] text-xs font-bold hover:bg-[#F3EAD4] disabled:opacity-50 cursor-pointer"
              >
                {testingPush ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>إرسال إشعار تجريبي</span>
              </button>
            </div>
          </section>

          {perms.isOwner && (
            <section className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#161B18]">
                  الشعار الرسمي للفوج (للمالك فقط)
                </h3>
                <p className="text-xs text-[#707974] mt-1 leading-relaxed">
                  يمكنك رفع ملف الشعار الأصلي (PNG / JPG / WEBP) بدقة عالية ليظهر في صفحة الدخول والقائمة الجانبية وشاشة التحميل.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <BrandLogo src={data.groupLogoUrl} className="w-20 h-20" />
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={savingLogo || !isOnline}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
                  >
                    {savingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>رفع الشعار الأصلي</span>
                  </button>
                  {data.groupLogoUrl && (
                    <button
                      type="button"
                      disabled={savingLogo || !isOnline}
                      onClick={handleLogoReset}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg border border-[#E2DFD7] text-[#515A55] text-xs font-semibold hover:bg-[#EFEDE7] disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>افتراضي</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
