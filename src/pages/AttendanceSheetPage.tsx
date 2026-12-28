import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CloudOff,
  QrCode,
  Search,
  UserCheck,
  UserMinus,
  UserX,
} from 'lucide-react';
import type {
  AttendanceStatus,
  BootstrapPayload,
  RecordedVia,
} from '../shared/types.ts';
import { getPermissions, isMemberInPatrol, isMemberInTroop, ROLE_LABELS } from '../shared/types.ts';
import { EntityImage } from '../components/EntityImage.tsx';
import { QRScannerPanel } from '../components/QRScannerPanel.tsx';

interface AttendanceSheetPageProps {
  kind: 'MEETING' | 'ACTIVITY';
  data: BootstrapPayload;
  selectedEventId: string | null;
  isOnline: boolean;
  onSelectEventId: (id: string) => void;
  onBack: () => void;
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

export function AttendanceSheetPage({
  kind,
  data,
  selectedEventId,
  isOnline,
  onSelectEventId,
  onBack,
  onRecord,
  onToast,
}: AttendanceSheetPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const events = kind === 'MEETING' ? data.meetings : data.activities;
  const activeEvent =
    events.find((e) => e.id === selectedEventId) || events[0] || null;

  const [query, setQuery] = useState('');
  const [showQR, setShowQR] = useState(false);
  const [excuseDrafts, setExcuseDrafts] = useState<Record<string, string>>({});

  const troopMap = useMemo(() => new Map(data.troops.map((t) => [t.id, t])), [data.troops]);
  const patrolMap = useMemo(() => new Map(data.patrols.map((p) => [p.id, p])), [data.patrols]);

  const recordsForEvent = useMemo(() => {
    if (!activeEvent) return new Map();
    const list = kind === 'MEETING' ? data.meetingAttendance : data.activityAttendance;
    const map = new Map<string, (typeof list)[number]>();
    for (const r of list) {
      if (r.eventId === activeEvent.id) map.set(r.memberId, r);
    }
    return map;
  }, [activeEvent, data.meetingAttendance, data.activityAttendance, kind]);

  // Filter eligible members strictly matching event scope + actor scope
  const roster = useMemo(() => {
    if (!activeEvent) return [];
    const q = query.trim().toLowerCase();
    return data.members.filter((m) => {
      if (activeEvent.scope === 'TROOP' && activeEvent.troopId) {
        if (!isMemberInTroop(m, activeEvent.troopId)) return false;
      }
      if (activeEvent.scope === 'PATROL' && activeEvent.patrolId) {
        if (!isMemberInPatrol(m, activeEvent.patrolId)) return false;
      }
      if (q) {
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.membershipNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeEvent, data.members, query]);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    for (const m of roster) {
      const r = recordsForEvent.get(m.id);
      if (r?.status === 'PRESENT') present += 1;
      else if (r?.status === 'ABSENT') absent += 1;
      else if (r?.status === 'EXCUSED') excused += 1;
    }
    return { present, absent, excused, pending: roster.length - (present + absent + excused) };
  }, [roster, recordsForEvent]);

  const handleSetStatus = async (
    memberId: string,
    status: AttendanceStatus,
    recordedVia: RecordedVia = 'MANUAL',
    reasonOverride?: string
  ) => {
    if (!activeEvent) return;
    const existing = recordsForEvent.get(memberId);
    const reason =
      status === 'EXCUSED'
        ? reasonOverride !== undefined
          ? reasonOverride
          : excuseDrafts[memberId] ?? existing?.excuseReason ?? ''
        : '';
    await onRecord({
      kind,
      eventId: activeEvent.id,
      memberId,
      status,
      excuseReason: reason,
      recordedVia,
    });
  };

  const handleMarkAllPresent = async () => {
    if (!activeEvent) return;
    for (const m of roster) {
      if (!recordsForEvent.has(m.id)) {
        await handleSetStatus(m.id, 'PRESENT', 'MANUAL');
      }
    }
    onToast(
      isOnline
        ? 'تم تسجيل جميع غير المسجلين كـ «حاضر».'
        : 'تم حفظ الحضور محلياً في الجهاز، وسيتم المزامنة فور عودة الإنترنت.'
    );
  };

  const handleQRScan = async (membershipNumber: string) => {
    if (!activeEvent) return;
    const target = data.members.find((m) => m.membershipNumber === membershipNumber);
    if (!target) {
      onToast(`لم يُعثر على عضو برقم العضوية (${membershipNumber}) ضمن نطاقك.`, 'error');
      return;
    }
    if (activeEvent.scope === 'TROOP' && activeEvent.troopId && !isMemberInTroop(target, activeEvent.troopId)) {
      onToast(`${target.fullName} لا ينتمي إلى فرقة هذا الاجتماع.`, 'error');
      return;
    }
    if (activeEvent.scope === 'PATROL' && activeEvent.patrolId && !isMemberInPatrol(target, activeEvent.patrolId)) {
      onToast(`${target.fullName} لا ينتمي إلى طليعة هذا الاجتماع.`, 'error');
      return;
    }
    await handleSetStatus(target.id, 'PRESENT', 'QR');
    onToast(`تم تسجيل حضور ${target.fullName} عبر QR ${isOnline ? '' : '(محفوظ محلياً)'}`);
  };

  if (!perms.canRecordAttendance) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center text-sm text-[#515A55]">
        تسجيل الحضور متاح لمالك الفوج والقادة فقط.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#515A55] hover:text-[#143D2B] cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>{kind === 'MEETING' ? 'العودة للاجتماعات' : 'العودة للنشاطات'}</span>
        </button>

        {!isOnline && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
            <CloudOff className="w-4 h-4" />
            <span>وضع بدون اتصال — يُحفظ كل تعديل فوراً على جهازك</span>
          </div>
        )}
      </div>

      {/* Event Selector Header */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label className="block text-xs font-semibold text-[#707974] mb-1">
              {kind === 'MEETING' ? 'اختر الاجتماع لتسجيل حضوره' : 'اختر النشاط لتسجيل حضوره'}
            </label>
            {events.length === 0 ? (
              <p className="text-sm text-[#707974]">لا توجد {kind === 'MEETING' ? 'اجتماعات' : 'نشاطات'} حالياً.</p>
            ) : (
              <select
                value={activeEvent?.id || ''}
                onChange={(e) => onSelectEventId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-sm font-bold text-[#161B18] focus:bg-white focus:border-[#143D2B] focus:outline-none"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.date})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowQR((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg border text-xs font-semibold cursor-pointer ${
                showQR
                  ? 'bg-[#143D2B] text-white border-[#143D2B]'
                  : 'bg-white text-[#143D2B] border-[#143D2B] hover:bg-[#E8EFEA]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>{showQR ? 'إخفاء الماسح' : 'مسح QR'}</span>
            </button>
            <button
              type="button"
              disabled={roster.length === 0}
              onClick={handleMarkAllPresent}
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>تحضير البقية حاضر</span>
            </button>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="pt-3 border-t border-[#EFEDE7] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold font-mono-num">
          <span className="text-[#161B18]">الإجمالي: {roster.length}</span>
          <span className="text-[#15803D]">حاضر: {counts.present}</span>
          <span className="text-[#B45309]">معتذر: {counts.excused}</span>
          <span className="text-[#B91C1C]">غائب: {counts.absent}</span>
          <span className="text-[#707974]">غير مسجل: {counts.pending}</span>
        </div>
      </section>

      {showQR && activeEvent && (
        <QRScannerPanel
          title={`مسح QR لتسجيل الحضور في: ${activeEvent.title}`}
          onDecodedMembershipNumber={handleQRScan}
        />
      )}

      {/* Roster Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#707974] absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث داخل القائمة بالاسم أو رقم العضوية..."
          className="w-full min-h-[44px] pr-10 pl-4 rounded-xl border border-[#D4D0C6] bg-white text-sm focus:border-[#143D2B] focus:outline-none"
        />
      </div>

      {/* Attendance List */}
      <div className="bg-white border border-[#E2DFD7] rounded-2xl divide-y divide-[#EFEDE7] overflow-hidden">
        {roster.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#707974]">
            لا يوجد أعضاء ضمن نطاق هذا {kind === 'MEETING' ? 'الاجتماع' : 'النشاط'}.
          </p>
        ) : (
          roster.map((m) => {
            const rec = recordsForEvent.get(m.id);
            const status = rec?.status as AttendanceStatus | undefined;
            const currentExcuse = excuseDrafts[m.id] ?? rec?.excuseReason ?? '';
            const tName = m.troopId ? troopMap.get(m.troopId)?.name : null;
            const pName = m.patrolId ? patrolMap.get(m.patrolId)?.name : null;

            return (
              <div key={m.id} className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <EntityImage
                      src={m.photoUrl}
                      alt={m.fullName}
                      fallbackLabel={m.fullName}
                      className="w-11 h-11 rounded-xl border border-[#E2DFD7]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#161B18] truncate">{m.fullName}</p>
                      <p className="text-xs text-[#707974] truncate">
                        <span className="font-mono-num">{m.membershipNumber}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{ROLE_LABELS[m.role]}</span>
                        {tName ? ` · ${tName}` : ''}
                        {pName ? ` · ${pName}` : ''}
                        {rec?.recordedVia === 'QR' ? ' · عبر QR' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Segmented 3-state attendance selector */}
                  <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetStatus(m.id, 'PRESENT', 'MANUAL')}
                      className={`min-h-[42px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        status === 'PRESENT'
                          ? 'bg-[#15803D] text-white'
                          : 'bg-[#F6F5F1] text-[#2A332E] hover:bg-[#DCFCE7]'
                      }`}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>حاضر</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetStatus(m.id, 'EXCUSED', 'MANUAL')}
                      className={`min-h-[42px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        status === 'EXCUSED'
                          ? 'bg-[#B45309] text-white'
                          : 'bg-[#F6F5F1] text-[#2A332E] hover:bg-[#FEF3C7]'
                      }`}
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>معتذر</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetStatus(m.id, 'ABSENT', 'MANUAL')}
                      className={`min-h-[42px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        status === 'ABSENT'
                          ? 'bg-[#B91C1C] text-white'
                          : 'bg-[#F6F5F1] text-[#2A332E] hover:bg-[#FEE2E2]'
                      }`}
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>غائب</span>
                    </button>
                  </div>
                </div>

                {status === 'EXCUSED' && (
                  <div className="flex flex-col sm:flex-row gap-2 sm:pr-14">
                    <input
                      type="text"
                      value={currentExcuse}
                      onChange={(e) =>
                        setExcuseDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      onBlur={() => handleSetStatus(m.id, 'EXCUSED', rec?.recordedVia || 'MANUAL', currentExcuse)}
                      placeholder="سبب الاعتذار (مثال: ظرف عائلي، امتحان مدرسي، مرض...)"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#F59E0B]/50 bg-[#FFFBEB] text-xs focus:bg-white focus:border-[#B45309] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void handleSetStatus(m.id, 'EXCUSED', rec?.recordedVia || 'MANUAL', currentExcuse);
                        onToast('تم حفظ سبب الاعتذار.');
                      }}
                      className="px-3.5 min-h-[40px] rounded-lg bg-[#B45309] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      حفظ السبب
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
