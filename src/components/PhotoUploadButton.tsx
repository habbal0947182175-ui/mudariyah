import { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { api } from '../lib/api.ts';

interface PhotoUploadButtonProps {
  targetType: 'MEMBER' | 'TROOP' | 'PATROL' | 'ACTIVITY';
  targetId: string;
  isOnline: boolean;
  label?: string;
  onUploaded: (photoUrl: string) => void;
  onError: (msg: string) => void;
  className?: string;
}

export function PhotoUploadButton({
  targetType,
  targetId,
  isOnline,
  label = 'رفع صورة',
  onUploaded,
  onError,
  className = '',
}: PhotoUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isOnline) {
      onError('رفع الصور يتطلب اتصالاً بالإنترنت.');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onError('يرجى اختيار صورة بصيغة JPG أو PNG أو WEBP.');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      onError('حجم الصورة يجب ألا يتجاوز 3 ميجابايت.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        onError('تعذر قراءة ملف الصورة.');
        return;
      }
      setUploading(true);
      try {
        const res = await api.uploadPhoto({ targetType, targetId, dataUrl });
        onUploaded(res.photoUrl);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading || !isOnline}
        onClick={() => inputRef.current?.click()}
        className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2DFD7] bg-white text-[#161B18] hover:bg-[#EFEDE7] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer ${className}`}
      >
        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        <span>{uploading ? 'جارٍ الرفع...' : label}</span>
      </button>
    </>
  );
}
