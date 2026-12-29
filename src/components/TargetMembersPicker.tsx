import { useMemo, useState } from 'react';
import { Bell, Search, X } from 'lucide-react';
import type { PublicMember, ScopeType } from '../shared/types.ts';
import { isMemberInPatrol, isMemberInTroop, ROLE_LABELS } from '../shared/types.ts';

interface TargetMembersPickerProps {
  members: PublicMember[];
  scope: ScopeType;
  troopId?: string | null;
  patrolId?: string | null;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

export function TargetMembersPicker({
  members,
  scope,
  troopId,
  patrolId,
  selectedIds,
  onChange,
}: TargetMembersPickerProps) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const scopedMembers = useMemo(() => {
    const active = members.filter((m) => m.status === 'ACTIVE');
    if (showAll || scope === 'GROUP') return active;
    if (scope === 'PATROL' && patrolId) {
      return active.filter((m) => isMemberInPatrol(m, patrolId));
    }
    if (troopId) {
      return active.filter((m) => isMemberInTroop(m, troopId));
    }
    return active;
  }, [members, scope, troopId, patrolId, showAll]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedMembers;
    return scopedMembers.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.membershipNumber.toLowerCase().includes(q)
    );
  }, [scopedMembers, query]);

  const toggle = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#161B18]">
          <Bell className="w-3.5 h-3.5 text-[#143D2B]" />
          <span>تخصيص لأعضاء محددين (اختياري)</span>
        </label>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C] hover:underline cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>مسح ({selectedIds.length})</span>
          </button>
        )}
      </div>

      <p className="text-[11px] text-[#707974] leading-relaxed">
        {selectedIds.length === 0
          ? 'عند تركه فارغاً سيصل الإشعار لجميع أفراد النطاق المختار.'
          : `سيظهر ويرسل الإشعار الفوري إلى ${selectedIds.length} عضو محدد فقط (بالإضافة للقيادة المخولة).`}
      </p>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#707974] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالاسم أو رقم العضوية..."
            className="w-full min-h-[36px] pr-8 pl-2.5 rounded-lg border border-[#D4D0C6] bg-white text-xs"
          />
        </div>
        {scope !== 'GROUP' && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-2.5 min-h-[36px] rounded-lg border border-[#D4D0C6] bg-white text-[11px] font-semibold text-[#515A55] hover:bg-[#EFEDE7] whitespace-nowrap cursor-pointer"
          >
            {showAll ? 'نطاق فقط' : 'كل الأعضاء'}
          </button>
        )}
      </div>

      <div className="max-h-36 overflow-y-auto divide-y divide-[#EFEDE7] rounded-lg border border-[#E2DFD7] bg-white">
        {filtered.length === 0 ? (
          <div className="p-3 text-center text-[11px] text-[#707974]">
            لا يوجد أعضاء مطابقون.
          </div>
        ) : (
          filtered.map((m) => {
            const checked = selectedSet.has(m.id);
            return (
              <label
                key={m.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors ${
                  checked ? 'bg-[#E8EFEA]/60' : 'hover:bg-[#FAF9F6]'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(m.id)}
                    className="accent-[#143D2B] w-4 h-4 shrink-0"
                  />
                  <span className="font-medium text-[#161B18] truncate">{m.fullName}</span>
                </span>
                <span className="text-[10px] text-[#707974] shrink-0">
                  {ROLE_LABELS[m.role]}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
