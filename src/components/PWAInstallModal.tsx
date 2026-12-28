import { useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg transition-colors cursor-pointer ${
          compact
            ? 'px-3 py-2 text-xs font-medium border border-[#E2DFD7] bg-white text-[#143D2B] hover:bg-[#EFEDE7]'
            : 'px-4 py-2.5 text-sm font-semibold bg-[#143D2B] text-white hover:bg-[#1B4F38]'
        } ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'تثبيت' : isInstallable ? 'تثبيت التطبيق الآن' : 'دليل تثبيت التطبيق'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E2DFD7] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2DFD7]">
              <div>
                <h3 className="text-lg font-bold text-[#161B18]">تثبيت تطبيق الفوج الأول – المضرية</h3>
                <p className="text-xs text-[#515A55] mt-1">
                  يعمل كتطبيق مستقل ويدعم فتح الأسماء وتسجيل الحضور بدون إنترنت.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#515A55] hover:bg-[#EFEDE7] cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-[#2A332E]">
              <div className="p-4 rounded-xl bg-[#F6F5F1] border border-[#E2DFD7]">
                <div className="flex items-center gap-2 font-bold text-[#143D2B] mb-2">
                  <Smartphone className="w-4 h-4" />
                  <span>على هاتف Android (متصفح Chrome)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[#515A55]">
                  <li>افتح رابط التطبيق داخل متصفح Google Chrome.</li>
                  <li>اضغط على قائمة النقاط الثلاث (⋮) أعلى يسار المتصفح.</li>
                  <li>اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«الإضافة إلى الشاشة الرئيسية»</strong>.</li>
                  <li>أكد التثبيت ليظهر شعار الفوج الأول كتطبيق مستقل.</li>
                </ol>
              </div>

              <div className="p-4 rounded-xl bg-[#F6F5F1] border border-[#E2DFD7]">
                <div className="flex items-center gap-2 font-bold text-[#143D2B] mb-2">
                  <Monitor className="w-4 h-4" />
                  <span>على كمبيوتر Windows (Chrome أو Edge)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[#515A55]">
                  <li>افتح التطبيق من Google Chrome أو Microsoft Edge.</li>
                  <li>اضغط على أيقونة التثبيت داخل شريط العنوان أعلى المتصفح.</li>
                  <li>أو من القائمة اختر <strong>«التطبيقات» → «تثبيت هذا الموقع كتطبيق»</strong>.</li>
                </ol>
              </div>

              {isIOS && (
                <div className="p-4 rounded-xl bg-[#FDF9F0] border border-[#E9D7B2]">
                  <p className="font-bold text-[#7A5410] mb-1 text-xs">على جهاز iPhone / iPad (Safari)</p>
                  <p className="text-xs text-[#6B4F19] leading-relaxed">
                    اضغط على زر المشاركة (Share) أسفل الشاشة، ثم اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong>.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1B4F38] transition-colors cursor-pointer"
            >
              فهمت، إغلاق الدليل
            </button>
          </div>
        </div>
      )}
    </>
  );
}
