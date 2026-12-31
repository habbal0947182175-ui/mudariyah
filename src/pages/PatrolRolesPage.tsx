import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { BootstrapPayload, Patrol } from '../shared/types.ts';
import { getPermissions, isMemberInTroop } from '../shared/types.ts';

interface PatrolRolesPageProps {
  data: BootstrapPayload;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export function PatrolRolesPage({
  data,
  isOnline,
  onRefresh,
  onToast,
}: PatrolRolesPageProps) {
  const perms = getPermissions(data.user.role, data.user.stage);
  const troopMap = new Map(data.troops.map((t) => [t.id, t]));
  const [savingId, setSavingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<
      string,
      { leaderId: string; viceLeaderId: string; secretaryId: string; treasurerId: string }
    >
  >({});

  const getDraft = (p: Patrol) =>
    drafts[p.id] || {
      leaderId: p.leaderId || '',
      viceLeaderId: p.viceLeaderId || '',
      secretaryId: p.secretaryId || '',
      treasurerId: p.treasurerId || '',
    };

  const setField = (
    p: Patrol,
    field: 'leaderId' | 'viceLeaderId' | 'secretaryId' | 'treasurerId',
    value: string
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [p.id]: { ...getDraft(p), [field]: value },
    }));
  };

  const handleSave = async (p: Patrol) => {
    if (!isOnline) {
      onToast('تعديل وتعيين قيادات الطليعة يتطلب اتصالاً بالإنترنت.', 'error');
      return;
    }
    const draft = getDraft(p);
    setSavingId(p.id);
    try {
      await api.updatePatrol(p.id, {
        leaderId: draft.leaderId || null,
        viceLeaderId: draft.viceLeaderId || null,
        secretaryId: draft.secretaryId || null,
        treasurerId: draft.treasurerId || null,
      });
      await onRefresh();
      onToast(`تم الحفظ بنجاح – تم تحديث تعيينات ${p.name}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر حفظ التعيينات.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  if (!perms.canManagePatrolRoles) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center text-sm text-[#515A55]">
        تعيين عريف الطليعة ونائبه وأمين السر والمحاسب متاح لقيادة الفوج وقادة الفرق فقط.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#161B18]">
          تعيين قيادات الطلائع
        </h1>
        <p className="text-xs text-[#707974] mt-1">
          تحديد عريف الطليعة، نائب العريف، أمين السر، والمحاسب لكل طليعة (تُحدّث صلاحياتهم تلقائياً على الخادم).
        </p>
      </div>

      <div className="space-y-5">
        {data.patrols.map((p) => {
          const candidates = data.members.filter((m) => isMemberInTroop(m, p.troopId));
          const draft = getDraft(p);
          const tName = troopMap.get(p.troopId)?.name || '';
          const fields: Array<{
            key: 'leaderId' | 'viceLeaderId' | 'secretaryId' | 'treasurerId';
            label: string;
          }> = [
            { key: 'leaderId', label: 'عريف الطليعة' },
            { key: 'viceLeaderId', label: 'نائب العريف' },
            { key: 'secretaryId', label: 'أمين السر' },
            { key: 'treasurerId', label: 'المحاسب' },
          ];

          return (
            <section
              key={p.id}
              className="bg-white border border-[#E2DFD7] rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E2DFD7]">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#161B18]">{p.name}</h2>
                  <p className="text-xs text-[#707974]">
                    {tName} · {candidates.length} عضو مؤهل في الفرقة
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingId === p.id || !isOnline}
                  onClick={() => handleSave(p)}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1B4F38] disabled:opacity-50 cursor-pointer"
                >
                  {savingId === p.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>حفظ التعيينات</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {fields.map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-[#2A332E] mb-1">
                      {f.label}
                    </label>
                    <select
                      value={draft[f.key]}
                      onChange={(e) => setField(p, f.key, e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-lg border border-[#D4D0C6] bg-[#FAF9F6] text-xs font-medium focus:bg-white focus:border-[#143D2B] focus:outline-none"
                    >
                      <option value="">— غير معيّن —</option>
                      {candidates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName} ({m.membershipNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
