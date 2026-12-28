import { useState } from 'react';
import type { AttendanceStatus, BootstrapPayload, RecordedVia } from '../shared/types.ts';
import { getPermissions, isMemberInPatrol, isMemberInTroop } from '../shared/types.ts';
import { MemberQRCode } from '../components/MemberQRCode.tsx';
import { QRScannerPanel } from '../components/QRScannerPanel.tsx';

interface QRPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onRecord: (params: {
    kind: 'MEETING' | 'ACTIVITY';
    eventId: string;
    memberId: string;
    status: AttendanceStatus;
    excuseReason: string;
    recordedVia: RecordedVia;
  }) => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function QRPage({ data, isOnline, onRecord, onToast }: QRPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const [tab, setTab] = useState<'SCAN' | 'CARDS'>(perms.canRecordAttendance ? 'SCAN' : 'CARDS');
  const [eventKind, setEventKind] = useState<'MEETING' | 'ACTIVITY'>('MEETING');
  const events = eventKind === 'MEETING' ? data.meetings : data.activities;
  const [eventId, setEventId] = useState(events[0]?.id || '');
  const [selectedCardMemberId, setSelectedCardMemberId] = useState(data.user.id);
  const [recentScans, setRecentScans] = useState<Array<{ name: string; num: string; at: string }>>([]);

  const troopMap = new Map(data.troops.map((t) => [t.id, t]));
  const patrolMap = new Map(data.patrols.map((p) => [p.id, p]));
  const activeEvent = events.find((e) => e.id === eventId) || events[0] || null;
  const cardMember = data.members.find((m) => m.id === selectedCardMemberId) || data.user;

  const handleDecoded = async (membershipNumber: string) => {
    if (!activeEvent) {
      onToast('يرجى اختيار اجتماع أو نشاط أولاً.', 'error');
      return;
    }
    const target = data.members.find((m) => m.membershipNumber === membershipNumber);
    if (!target) {
      onToast(`لا يوجد عضو برقم (${membershipNumber}) ضمن صلاحياتك.`, 'error');
      return;
    }
    if (activeEvent.scope === 'TROOP' && activeEvent.troopId && !isMemberInTroop(target, activeEvent.troopId)) {
      onToast(`${target.fullName} من خارج فرقة هذا الحدث.`, 'error');
      return;
    }
    if (activeEvent.scope === 'PATROL' && activeEvent.patrolId && !isMemberInPatrol(target, activeEvent.patrolId)) {
      onToast(`${target.fullName} من خارج طليعة هذا الحدث.`, 'error');
      return;
    }

    await onRecord({
      kind: eventKind,
      eventId: activeEvent.id,
      memberId: target.id,
      status: 'PRESENT',
      excuseReason: '',
      recordedVia: 'QR',
    });

    setRecentScans((prev) => [
      { name: target.fullName, num: target.membershipNumber, at: new Date().toLocaleTimeString('ar-SY') },
      ...prev.slice(0, 9),
    ]);
    onToast(`تم تسجيل حضور ${target.fullName} عبر QR ${isOnline ? '' : '(محفوظ محلياً)'}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#161B18]">رموز QR والحضور السريع</h1>
        <p className="text-xs text-[#707974] mt-1">
          امسح بطاقة أي عضو لتسجيل حضوره فوراً في اجتماع أو نشاط (يعمل بدون إنترنت)، أو اطبع بطاقات QR للأعضاء.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFEDE7] border border-[#E2DFD7]">
        {perms.canRecordAttendance && (
          <button
            type="button"
            onClick={() => setTab('SCAN')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              tab === 'SCAN' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
            }`}
          >
            مسح QR لتسجيل الحضور
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('CARDS')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            tab === 'CARDS' ? 'bg-white text-[#143D2B] shadow-xs' : 'text-[#515A55]'
          }`}
        >
          بطاقات QR للأعضاء
        </button>
      </div>

      {tab === 'SCAN' && perms.canRecordAttendance ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#707974] mb-1">نوع الحدث</label>
                <select
                  value={eventKind}
                  onChange={(e) => {
                    const nextKind = e.target.value as 'MEETING' | 'ACTIVITY';
                    setEventKind(nextKind);
                    const list = nextKind === 'MEETING' ? data.meetings : data.activities;
                    setEventId(list[0]?.id || '');
                  }}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-semibold"
                >
                  <option value="MEETING">اجتماع</option>
                  <option value="ACTIVITY">نشاط</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#707974] mb-1">الاجتماع أو النشاط المحدد</label>
                <select
                  value={activeEvent?.id || ''}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-semibold"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.date})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <QRScannerPanel onDecodedMembershipNumber={handleDecoded} />
          </div>

          <aside className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-[#161B18] pb-3 border-b border-[#E2DFD7]">
              آخر عمليات المسح
            </h2>
            {recentScans.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#707974]">
                لم يتم مسح أي رمز خلال هذه الجلسة بعد.
              </p>
            ) : (
              <div className="divide-y divide-[#EFEDE7]">
                {recentScans.map((s, i) => (
                  <div key={`${s.num}-${i}`} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#161B18]">{s.name}</p>
                      <p className="text-[#707974] font-mono-num">{s.num}</p>
                    </div>
                    <span className="text-[#15803D] font-semibold font-mono-num">{s.at}</span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-2xl p-5 max-h-[520px] overflow-y-auto">
            <h2 className="font-display text-sm font-bold text-[#161B18] mb-3">اختر عضواً لعرض بطاقته</h2>
            <div className="divide-y divide-[#EFEDE7]">
              {data.members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedCardMemberId(m.id)}
                  className={`w-full py-2.5 px-2 rounded-lg text-right flex items-center justify-between text-xs cursor-pointer ${
                    m.id === cardMember.id ? 'bg-[#E8EFEA] text-[#143D2B] font-bold' : 'hover:bg-[#FAF9F6]'
                  }`}
                >
                  <span>{m.fullName}</span>
                  <span className="font-mono-num text-[#707974]">{m.membershipNumber}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-8">
            <MemberQRCode
              member={cardMember}
              troopName={cardMember.troopId ? troopMap.get(cardMember.troopId)?.name : undefined}
              patrolName={cardMember.patrolId ? patrolMap.get(cardMember.patrolId)?.name : undefined}
              size={220}
            />
          </div>
        </div>
      )}
    </div>
  );
}
