import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import type { PublicMember } from '../shared/types.ts';
import { ROLE_LABELS, STAGE_LABELS } from '../shared/types.ts';

interface MemberQRCodeProps {
  member: PublicMember;
  troopName?: string;
  patrolName?: string;
  size?: number;
}

export function buildMemberQRPayload(membershipNumber: string): string {
  return `MODARIYA1:${membershipNumber}`;
}

export function parseMemberQRPayload(raw: string): string {
  const cleaned = raw.trim();
  if (cleaned.startsWith('MODARIYA1:')) {
    return cleaned.slice('MODARIYA1:'.length).trim();
  }
  return cleaned;
}

export function MemberQRCode({ member, troopName, patrolName, size = 200 }: MemberQRCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = buildMemberQRPayload(member.membershipNumber);
    QRCode.toDataURL(payload, {
      width: size * 2,
      margin: 2,
      color: { dark: '#143D2B', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [member.membershipNumber, size]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-${member.membershipNumber}.png`;
    a.click();
  };

  return (
    <div className="flex flex-col items-center">
      <div className="p-3 bg-white border border-[#E2DFD7] rounded-xl">
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`رمز QR للعضو ${member.fullName}`}
            width={size}
            height={size}
            className="block rounded"
          />
        ) : (
          <div style={{ width: size, height: size }} className="bg-[#F6F5F1] rounded animate-pulse" />
        )}
      </div>
      <p className="mt-3 text-sm font-bold text-[#161B18]">{member.fullName}</p>
      <p className="text-xs text-[#515A55] font-mono-num mt-0.5">
        رقم العضوية: {member.membershipNumber}
      </p>
      <p className="text-xs text-[#707974] mt-0.5">
        {ROLE_LABELS[member.role]} · {STAGE_LABELS[member.stage]}
        {troopName ? ` · ${troopName}` : ''}
        {patrolName ? ` · ${patrolName}` : ''}
      </p>
      <div className="mt-4 flex items-center gap-2 no-print">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2DFD7] bg-white text-[#143D2B] hover:bg-[#EFEDE7] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>حفظ الصورة</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#143D2B] text-white hover:bg-[#1B4F38] cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>طباعة البطاقة</span>
        </button>
      </div>
    </div>
  );
}
