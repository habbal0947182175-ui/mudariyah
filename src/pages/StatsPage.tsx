import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { BootstrapPayload } from '../shared/types.ts';
import { isMemberInTroop, ROLE_LABELS } from '../shared/types.ts';

interface StatsPageProps {
  data: BootstrapPayload;
}

export function StatsPage({ data }: StatsPageProps) {
  const allAttendance = useMemo(
    () => [...data.meetingAttendance, ...data.activityAttendance],
    [data.meetingAttendance, data.activityAttendance]
  );

  const statusCounts = useMemo(() => {
    const present = allAttendance.filter((a) => a.status === 'PRESENT').length;
    const excused = allAttendance.filter((a) => a.status === 'EXCUSED').length;
    const absent = allAttendance.filter((a) => a.status === 'ABSENT').length;
    return { present, excused, absent, total: allAttendance.length };
  }, [allAttendance]);

  const meetPresent = data.meetingAttendance.filter((a) => a.status === 'PRESENT').length;
  const meetRate =
    data.meetingAttendance.length > 0
      ? Math.round((meetPresent / data.meetingAttendance.length) * 100)
      : 0;

  const actPresent = data.activityAttendance.filter((a) => a.status === 'PRESENT').length;
  const actRate =
    data.activityAttendance.length > 0
      ? Math.round((actPresent / data.activityAttendance.length) * 100)
      : 0;

  const pieData = [
    { name: 'حاضر', value: statusCounts.present, color: '#15803D' },
    { name: 'معتذر', value: statusCounts.excused, color: '#B45309' },
    { name: 'غائب', value: statusCounts.absent, color: '#B91C1C' },
  ].filter((d) => d.value > 0);

  const troopStats = useMemo(() => {
    return data.troops.map((t) => {
      const mIds = new Set(data.members.filter((m) => isMemberInTroop(m, t.id)).map((m) => m.id));
      const recs = allAttendance.filter((a) => mIds.has(a.memberId));
      const present = recs.filter((a) => a.status === 'PRESENT').length;
      const rate = recs.length > 0 ? Math.round((present / recs.length) * 100) : 0;
      return { name: t.name, نسبة: rate, حضور: present, إجمالي: recs.length };
    });
  }, [allAttendance, data.members, data.troops]);

  const memberRanking = useMemo(() => {
    return data.members
      .map((m) => {
        const recs = allAttendance.filter((a) => a.memberId === m.id);
        const present = recs.filter((a) => a.status === 'PRESENT').length;
        const excused = recs.filter((a) => a.status === 'EXCUSED').length;
        const absent = recs.filter((a) => a.status === 'ABSENT').length;
        const rate = recs.length > 0 ? Math.round((present / recs.length) * 100) : null;
        return { member: m, present, excused, absent, total: recs.length, rate };
      })
      .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  }, [allAttendance, data.members]);

  const handleExportCSV = () => {
    const header = ['رقم العضوية', 'الاسم الكامل', 'الدور', 'حاضر', 'معتذر', 'غائب', 'النسبة %'];
    const rows = memberRanking.map((r) => [
      r.member.membershipNumber,
      r.member.fullName,
      ROLE_LABELS[r.member.role],
      String(r.present),
      String(r.excused),
      String(r.absent),
      r.rate !== null ? String(r.rate) : '0',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير-الحضور-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#161B18]">
            الإحصائيات ونسب الحضور
          </h1>
          <p className="text-xs text-[#707974] mt-1">
            تحليل منفصل لحضور الاجتماعات والنشاطات ومقارنة الفرق والأعضاء.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCSV}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg border border-[#143D2B] text-[#143D2B] text-xs font-semibold hover:bg-[#E8EFEA] cursor-pointer shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>تصدير التقرير CSV</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-[#E2DFD7] rounded-xl">
          <p className="text-xs text-[#707974]">نسبة حضور الاجتماعات</p>
          <p className="font-mono-num text-3xl font-bold text-[#143D2B] mt-2">{meetRate}%</p>
          <p className="text-xs text-[#707974] mt-1 font-mono-num">
            {meetPresent} / {data.meetingAttendance.length}
          </p>
        </div>
        <div className="p-5 bg-white border border-[#E2DFD7] rounded-xl">
          <p className="text-xs text-[#707974]">نسبة حضور النشاطات</p>
          <p className="font-mono-num text-3xl font-bold text-[#15803D] mt-2">{actRate}%</p>
          <p className="text-xs text-[#707974] mt-1 font-mono-num">
            {actPresent} / {data.activityAttendance.length}
          </p>
        </div>
        <div className="p-5 bg-white border border-[#E2DFD7] rounded-xl">
          <p className="text-xs text-[#707974]">إجمالي الاعتذارات</p>
          <p className="font-mono-num text-3xl font-bold text-[#B45309] mt-2">{statusCounts.excused}</p>
          <p className="text-xs text-[#707974] mt-1">سجلات معتذرة موثّقة</p>
        </div>
        <div className="p-5 bg-white border border-[#E2DFD7] rounded-xl">
          <p className="text-xs text-[#707974]">إجمالي الغيابات</p>
          <p className="font-mono-num text-3xl font-bold text-[#B91C1C] mt-2">{statusCounts.absent}</p>
          <p className="text-xs text-[#707974] mt-1">سجلات غياب</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E2DFD7] rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-[#161B18] mb-4">
            نسبة الحضور حسب الفرقة (%)
          </h2>
          {troopStats.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#707974]">لا توجد بيانات كافية للعرض.</p>
          ) : (
            <div className="h-[260px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={troopStats} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFEDE7" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#515A55' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#707974' }} />
                  <Tooltip />
                  <Bar dataKey="نسبة" fill="#143D2B" radius={[8, 8, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E2DFD7] rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-[#161B18] mb-4">
            توزيع حالات الحضور
          </h2>
          {pieData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#707974]">لم تُسجل حالات حضور بعد.</p>
          ) : (
            <>
              <div className="h-[200px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex items-center justify-center gap-5 text-xs">
                {pieData.map((d) => (
                  <div key={d.name} className="inline-flex items-center gap-1.5 font-medium text-[#2A332E]">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: d.color }} />
                    <span>{d.name}</span>
                    <span className="font-mono-num text-[#707974]">({d.value})</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Member Ranking Table */}
      <section className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#E2DFD7]">
          <h2 className="font-display text-base font-bold text-[#161B18]">ملخص حضور الأعضاء</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#FAF9F6] text-xs text-[#707974] border-b border-[#E2DFD7]">
                <th className="py-3 px-4 text-right font-semibold">العضو</th>
                <th className="py-3 px-4 text-right font-semibold">رقم العضوية</th>
                <th className="py-3 px-4 text-right font-semibold">حاضر</th>
                <th className="py-3 px-4 text-right font-semibold">معتذر</th>
                <th className="py-3 px-4 text-right font-semibold">غائب</th>
                <th className="py-3 px-4 text-right font-semibold">النسبة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEDE7]">
              {memberRanking.map((row) => (
                <tr key={row.member.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-semibold text-[#161B18] whitespace-nowrap">
                    {row.member.fullName}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-xs text-[#515A55]">
                    {row.member.membershipNumber}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-[#15803D] font-semibold">{row.present}</td>
                  <td className="py-3 px-4 font-mono-num text-[#B45309] font-semibold">{row.excused}</td>
                  <td className="py-3 px-4 font-mono-num text-[#B91C1C] font-semibold">{row.absent}</td>
                  <td className="py-3 px-4 font-mono-num font-bold text-[#161B18]">
                    {row.rate !== null ? `${row.rate}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
