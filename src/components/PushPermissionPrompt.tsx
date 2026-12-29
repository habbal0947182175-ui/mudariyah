import { useState } from 'react';
import { Bell, BellRing, Loader2, X } from 'lucide-react';
import { subscribeToWebPush } from '../lib/pushClient.ts';

interface PushPermissionPromptProps {
  onDone: (enabled: boolean, message?: string) => void;
  onDismiss: () => void;
}

export function PushPermissionPrompt({ onDone, onDismiss }: PushPermissionPromptProps) {
  const [enabling, setEnabling] = useState(false);

  const handleEnable = async () => {
    setEnabling(true);
    try {
      const res = await subscribeToWebPush(true);
      onDone(res.ok, res.message);
    } catch (err) {
      onDone(false, err instanceof Error ? err.message : 'تعذر تفعيل الإشعارات حالياً.');
    } finally {
      setEnabling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#E2DFD7] p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#143D2B]/10 text-[#143D2B] flex items-center justify-center shrink-0">
            <BellRing className="w-6 h-6" />
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="إغلاق"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#EFEDE7] text-[#515A55] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-extrabold text-[#161B18]">
            تفعيل الإشعارات الفورية
          </h2>
          <p className="text-xs sm:text-sm text-[#515A55] leading-relaxed">
            احصل على تنبيه فوري على شاشة القفل وشريط الإشعارات عند جدولة أي اجتماع أو نشاط جديد مخصص لك أو لطليعتك أو فرقتك — حتى عندما يكون التطبيق مغلقاً.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <button
            type="button"
            disabled={enabling}
            onClick={() => void handleEnable()}
            className="flex-1 min-h-[44px] rounded-xl bg-[#143D2B] text-white text-sm font-bold hover:bg-[#1B4F38] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {enabling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
            <span>{enabling ? 'جارٍ التفعيل...' : 'تفعيل الإشعارات الآن'}</span>
          </button>
          <button
            type="button"
            disabled={enabling}
            onClick={onDismiss}
            className="min-h-[44px] px-4 rounded-xl border border-[#D4D0C6] text-[#3A433E] text-sm font-semibold hover:bg-[#F1EFEA] cursor-pointer"
          >
            لاحقاً
          </button>
        </div>
      </div>
    </div>
  );
}
