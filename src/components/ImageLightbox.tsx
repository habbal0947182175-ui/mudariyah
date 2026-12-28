import { useEffect } from 'react';
import { Download, X } from 'lucide-react';

interface ImageLightboxProps {
  src: string | null;
  title?: string;
  onClose: () => void;
}

export function ImageLightbox({ src, title, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title || 'معاينة الصورة'}
    >
      <div
        className="w-full max-w-4xl flex items-center justify-between gap-4 mb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold truncate">{title || 'معاينة الصورة'}</p>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={src}
            download
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>حفظ</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="max-h-[82vh] max-w-4xl flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
        <img
          src={src}
          alt={title || 'صورة مكبرة'}
          referrerPolicy="no-referrer"
          className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
        />
      </div>
    </div>
  );
}
