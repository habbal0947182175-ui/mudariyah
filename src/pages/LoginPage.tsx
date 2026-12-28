import { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, UserCheck, WifiOff } from 'lucide-react';
import { api, setMemoryToken } from '../lib/api.ts';
import type { PublicMember } from '../shared/types.ts';
import { PWAInstallButton } from '../components/PWAInstallModal.tsx';
import { BrandLogo } from '../components/BrandLogo.tsx';

interface LoginPageProps {
  ownerClaimed: boolean;
  isOnline: boolean;
  hasCachedOfflineData: boolean;
  groupLogoUrl?: string | null;
  onAuthenticated: (user: PublicMember) => Promise<void>;
  onOpenOfflineSnapshot: () => void;
}

export function LoginPage({
  ownerClaimed,
  isOnline,
  hasCachedOfflineData,
  groupLogoUrl,
  onAuthenticated,
  onOpenOfflineSnapshot,
}: LoginPageProps) {
  // Login state
  const [membershipNumber, setMembershipNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run owner setup state
  const [ownerNum, setOwnerNum] = useState('0001');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [samplePassword, setSamplePassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('تسجيل الدخول يتطلب اتصالاً بالإنترنت أول مرة. إذا سبق وفتحت النظام، يمكنك الدخول إلى البيانات المحفوظة محلياً.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.login(membershipNumber.trim(), password);
      setMemoryToken(res.token);
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isOnline) {
      setError('تأسيس النظام يتطلب اتصالاً بالإنترنت.');
      return;
    }
    if (includeSampleData && samplePassword.length < 6) {
      setError('يرجى إدخال كلمة مرور مؤقتة للحسابات التجريبية (6 أحرف على الأقل) أو إلغاء تفعيل البيانات التجريبية.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.setupOwner({
        membershipNumber: ownerNum.trim(),
        fullName: ownerName.trim(),
        password: ownerPassword,
        phone: ownerPhone.trim(),
        includeSampleData,
        samplePassword: includeSampleData ? samplePassword : undefined,
      });
      setMemoryToken(res.token);
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إتمام التأسيس.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] flex flex-col lg:flex-row">
      {/* Right panel (start in RTL): Auth Form */}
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

          {!ownerClaimed ? (
            <>
              <p className="text-xs font-semibold text-[#B8862D] mb-2">الإعداد الأول للنظام المستقل</p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#161B18] leading-snug">
                تأسيس حساب مالك الفوج
              </h1>
              <p className="text-sm text-[#515A55] mt-2 leading-relaxed">
                أنشئ حساب مالك الفوج بكلمة مرور مشفّرة وآمنة لبدء إدارة الأعضاء والفرق والطلائع والحضور.
              </p>

              <form onSubmit={handleSetupOwner} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                      رقم عضوية المالك
                    </label>
                    <input
                      type="text"
                      required
                      value={ownerNum}
                      onChange={(e) => setOwnerNum(e.target.value)}
                      dir="ltr"
                      className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
                      placeholder="0001"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                      رقم الهاتف (اختياري)
                    </label>
                    <input
                      type="tel"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      dir="ltr"
                      className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
                      placeholder="09xxxxxxxx"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                    الاسم الكامل لمالك الفوج
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    placeholder="مثال: قائد محمد عبد الرحمن"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                    كلمة مرور المالك (6 أحرف على الأقل)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    placeholder="••••••••"
                  />
                </div>

                <div className="p-4 rounded-xl bg-[#F6F5F1] border border-[#E2DFD7] space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSampleData}
                      onChange={(e) => setIncludeSampleData(e.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#143D2B] rounded"
                    />
                    <span className="text-xs leading-relaxed text-[#2A332E]">
                      <strong className="block text-[#143D2B]">إضافة بيانات أولية لتجربة الفرق الـ 9 والفريق الموسيقي</strong>
                      تُنشأ الفرق الكشفية التسع (الأشبال، الزهرات، الفتيان، الفتيات، المتقدم، المرشدات، الجوالة، الدليلات، الرواد) + الفريق الموسيقي المستقل، مع حسابات للقادة والأعضاء (بأرقام 1001..5002).
                    </span>
                  </label>

                  {includeSampleData && (
                    <div>
                      <label className="block text-xs font-semibold text-[#2A332E] mb-1.5">
                        كلمة مرور مؤقتة لحسابات التجربة (تُشفّر على الخادم)
                      </label>
                      <input
                        type="password"
                        required={includeSampleData}
                        minLength={6}
                        value={samplePassword}
                        onChange={(e) => setSamplePassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-white text-sm focus:border-[#143D2B] focus:outline-none"
                        placeholder="مثال: 6 أحرف أو أكثر لاختبار الصلاحيات"
                      />
                    </div>
                  )}
                </div>

                {error && (
                  <p className="text-xs font-medium text-[#B91C1C] bg-[#FEE2E2]/70 border border-[#FCA5A5] rounded-lg px-3 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isOnline}
                  className="w-full min-h-[46px] rounded-lg bg-[#143D2B] text-white text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                  <span>{submitting ? 'جارٍ التأسيس...' : 'إنشاء حساب المالك والدخول'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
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
                    placeholder="مثال: 0001"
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
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-lg bg-[#143D2B] text-white text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>{submitting ? 'جارٍ التحقق...' : 'دخول إلى النظام'}</span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#E2DFD7] flex items-start gap-2.5 text-xs text-[#515A55]">
                <ShieldCheck className="w-4 h-4 text-[#143D2B] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  في حال نسيت كلمة المرور، تواصل مع <strong>مالك الفوج</strong> أو <strong>المسؤول</strong> لإعادة تعيينها بشكل آمن.
                </p>
              </div>
            </>
          )}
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
