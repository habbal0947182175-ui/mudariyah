import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, Search } from 'lucide-react';
import { parseMemberQRPayload } from './MemberQRCode.tsx';

interface QRScannerPanelProps {
  onDecodedMembershipNumber: (membershipNumber: string) => void;
  title?: string;
}

export function QRScannerPanel({
  onDecodedMembershipNumber,
  title = 'مسح رمز QR للعضو',
}: QRScannerPanelProps) {
  const scannerId = 'modariya-qr-reader';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const [active, setActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');

  const stopScanner = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        await inst.stop();
        await inst.clear();
      } catch {
        // ignore stop errors when already stopped
      }
    }
    setActive(false);
  };

  const startScanner = async () => {
    setCameraError('');
    try {
      const inst = new Html5Qrcode(scannerId);
      scannerRef.current = inst;
      await inst.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const num = parseMemberQRPayload(decodedText);
          const now = Date.now();
          if (num && (lastCodeRef.current.code !== num || now - lastCodeRef.current.at > 2500)) {
            lastCodeRef.current = { code: num, at: now };
            onDecodedMembershipNumber(num);
          }
        },
        () => {
          // ignore per-frame scan miss
        }
      );
      setActive(true);
    } catch {
      setCameraError(
        'تعذر تشغيل الكاميرا. تأكد من منح صلاحية الكاميرا للمتصفح، أو استخدم الإدخال اليدوي لرقم العضوية بالأسفل.'
      );
      setActive(false);
    }
  };

  useEffect(() => {
    return () => {
      void stopScanner();
    };
  }, []);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseMemberQRPayload(manualInput);
    if (!num) return;
    onDecodedMembershipNumber(num);
    setManualInput('');
  };

  return (
    <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-base font-bold text-[#161B18]">{title}</h3>
        {!active ? (
          <button
            type="button"
            onClick={startScanner}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>تشغيل الكاميرا للمسح</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopScanner}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold hover:bg-[#FEE2E2]/50 cursor-pointer"
          >
            <CameraOff className="w-4 h-4" />
            <span>إيقاف الكاميرا</span>
          </button>
        )}
      </div>

      <div
        id={scannerId}
        className={`w-full max-w-sm mx-auto rounded-xl overflow-hidden bg-[#111915] ${active ? 'min-h-[260px]' : 'h-0'}`}
      />

      {cameraError && (
        <p className="text-xs text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-lg p-3">
          {cameraError}
        </p>
      )}

      <form onSubmit={handleManualSubmit} className="pt-2 border-t border-[#EFEDE7] flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#707974] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            dir="ltr"
            placeholder="أو أدخل رقم العضوية / محتوى QR يدوياً (مثال: 3001)"
            className="w-full min-h-[42px] pr-9 pl-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-mono-num text-right focus:bg-white focus:border-[#143D2B] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="px-4 min-h-[42px] rounded-lg border border-[#143D2B] text-[#143D2B] text-xs font-semibold hover:bg-[#143D2B] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          تسجيل بالرقم
        </button>
      </form>
    </div>
  );
}
