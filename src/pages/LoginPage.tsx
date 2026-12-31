import { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, WifiOff } from 'lucide-react';
import { api, formatErrorMessage, setMemoryToken } from '../lib/api.ts';
import { signInAnonymouslySilently, signInWithGoogle } from '../lib/firebase.ts';
import { cloudBootstrap } from '../lib/firestoreStore.ts';
import type { PublicMember } from '../shared/types.ts';
import { PWAInstallButton } from '../components/PWAInstallModal.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';

const LAST_MEMBERSHIP_KEY = 'modariya_last_membership';

interface LoginPageProps {
  isOnline: boolean;
  hasCachedOfflineData: boolean;
  groupLogoUrl?: string | null;
  onAuthenticated: (user: PublicMember) => Promise<void>;
  onOpenOfflineSnapshot: () => void;
}

export function LoginPage({
  isOnline,
  hasCachedOfflineData,
  groupLogoUrl,
  onAuthenticated,
  onOpenOfflineSnapshot,
}: LoginPageProps) {
  const [membershipNumber, setMembershipNumber] = useState(() => {
    try {
      return localStorage.getItem(LAST_MEMBERSHIP_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('تسجيل الدخول يتطلب اتصالاً بالإنترنت أول مرة. إذا سبق وفتحت النظام، يمكنك الدخول إلى البيانات المحفوظة محلياً.');
      return;
    }
    const cleanNum = membershipNumber.trim();
    setSubmitting(true);
    try {
      const res = await api.login(cleanNum, password);
      setMemoryToken(res.token);
      try {
        localStorage.setItem(LAST_MEMBERSHIP_KEY, res.user.membershipNumber);
      } catch {
        // ignore storage quota errors
      }
      // Best-effort silent Firebase Anonymous Auth (never blocks membership login or overrides Google session)
      void signInAnonymouslySilently();
      await onAuthenticated(res.user);
    } catch (err) {
      setError(formatErrorMessage(err, 'تعذر تسجيل الدخول.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    if (!isOnline) {
      setError('تسجيل الدخول بحساب Google يتطلب اتصالاً بالإنترنت.');
      return;
    }
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      const fresh = await cloudBootstrap();
      await onAuthenticated(fresh.user);
    } catch (err) {
      const msg = formatErrorMessage(err, 'تعذر تسجيل الدخول بحساب Google.');
      if (msg.includes('popup-closed-by-user')) {
        setError('تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.');
      } else {
        setError(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] flex flex-col lg:flex-row">
      {/* Right panel (start in RTL): Primary Login Form */}
      <div className="w-full lg:w-[46%] flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white border-b lg:border-b-0 lg:border-l border-[#E2DFD7]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo src={groupLogoUrl} className="w-12 h-12" />
            <div className="min-w-0">
              <p className="font-display font-bold text-base text-[#143D2B] truncate">
                الفوج الأول – المضرية
              </p>
              <p className="text-xs text-[#707974] truncate">منصة الإدارة الكشفية المستقلة</p>
            </div>
          </div>
          <PWAInstallButton compact />
        </div>

        <div className="my-10 w-full max-w-md mx-auto">
          {!isOnline && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-xs flex items-start gap-2.5">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="font-semibold">أنت الآن بدون اتصال بالإنترنت.</p>
                {hasCachedOfflineData ? (
                  <button
                    type="button"
                    onClick={onOpenOfflineSnapshot}
                    className="underline font-bold hover:text-[#78350F] cursor-pointer"
                  >
                    فتح البيانات المحفوظة محلياً وتسجيل الحضور
                  </button>
                ) : (
                  <p>يرجى الاتصال بالإنترنت عند أول استخدام لتحميل بيانات الفوج.</p>
                )}
              </div>
            </div>
          )}

          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#161B18] leading-snug">
            تسجيل الدخول
          </h1>
          <p className="text-sm text-[#515A55] mt-2 leading-relaxed">
            أدخل رقم العضوية وكلمة المرور للوصول إلى لوحة إدارة الفوج الأول – المضرية.
          </p>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label htmlFor="membership-input" className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                رقم العضوية
              </label>
              <input
                id="membership-input"
                type="text"
                required
                autoComplete="username"
                value={membershipNumber}
                onChange={(e) => setMembershipNumber(e.target.value)}
                dir="ltr"
                className="w-full min-h-[46px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none transition-colors"
                placeholder="مثال: m-0000"
              />
            </div>

            <div>
              <label htmlFor="password-input" className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[46px] pl-11 pr-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none transition-colors"
                  placeholder="أدخل كلمة المرور"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-1 top-1 min-h-[38px] min-w-[38px] flex items-center justify-center text-[#707974] hover:text-[#161B18] cursor-pointer"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2]/70 border border-[#FCA5A5] rounded-lg px-3 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || googleBusy}
              className="w-full min-h-[46px] rounded-lg bg-[#143D2B] text-white text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              <span>{submitting ? 'جارٍ التحقق...' : 'دخول إلى النظام'}</span>
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11px] text-[#707974]">
            <span className="h-px flex-1 bg-[#E2DFD7]" />
            <span>أو</span>
            <span className="h-px flex-1 bg-[#E2DFD7]" />
          </div>

          <button
            type="button"
            disabled={googleBusy || submitting || !isOnline}
            onClick={() => void handleGoogleSignIn()}
            className="w-full min-h-[44px] rounded-lg border border-[#D4D0C6] bg-white text-[#2A332E] text-xs font-bold hover:bg-[#F6F5F1] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {googleBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            <span>{googleBusy ? 'جارٍ تسجيل الدخول...' : 'الدخول بحساب Google (حفظ سحابي دائم)'}</span>
          </button>

          <div className="mt-6 pt-5 border-t border-[#E2DFD7] flex items-start gap-2.5 text-xs text-[#515A55]">
            <ShieldCheck className="w-4 h-4 text-[#143D2B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              تبقى جلستك مفتوحة تلقائياً حتى تضغط «تسجيل الخروج». يمكنك تغيير كلمة المرور في أي وقت من صفحة <strong>ملفي الشخصي</strong>.
            </p>
          </div>
        </div>

        <p className="text-xs text-[#707974]">
          نظام إدارة الفوج الأول – المضرية · تطبيق ويب تقدمي يعمل بدون إنترنت
        </p>
      </div>

      {/* Left panel (end in RTL): Editorial Scout Photography */}
      <div className="hidden lg:block relative lg:w-[54%] min-h-[540px] bg-[#143D2B] overflow-hidden">
        <img
          src="/src/assets/images/scout_login_hero_1798407876746.jpg"
          alt="مخيم كشفي للفوج الأول في المضرية"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B2419]/92 via-[#0B2419]/42 to-[#0B2419]/20" />
        <div className="relative z-10 h-full flex flex-col justify-end p-14 text-white">
          <p className="text-xs font-semibold text-[#D4A44B] mb-2">
            إدارة ميدانية ورقمية متكاملة
          </p>
          <h2 className="font-display text-4xl font-extrabold leading-tight max-w-xl">
            كل تفاصيل الفوج، حتى في قلب المخيم بدون إنترنت.
          </h2>
          <p className="mt-4 text-sm text-white/85 leading-relaxed max-w-lg">
            سجّل حضور الاجتماعات والنشاطات باللمس أو بمسح رمز QR، واحتفظ بكشوف الفرق والطلائع على جهازك مع مزامنة تلقائية فور عودة الاتصال.
          </p>
          <div className="mt-8 pt-6 border-t border-white/20 flex items-center gap-6 text-xs text-white/80">
            <span>صلاحيات متعددة الأدوار</span>
            <span aria-hidden="true">·</span>
            <span>مسح QR فوري</span>
            <span aria-hidden="true">·</span>
            <span>حفظ محلي ومزامنة تلقائية</span>
          </div>
        </div>
      </div>
    </div>
  );
}
