import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { api } from '../lib/api.ts';
import { ROLE_LABELS } from '../shared/types.ts';

interface AuditLogsPageProps {
  isOnline: boolean;
}

export function AuditLogsPage({ isOnline }: AuditLogsPageProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: api.getAuditLogs,
    enabled: isOnline,
  });

  if (!isOnline) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-2xl p-10 text-center text-sm text-[#92400E]">
        سجل التدقيق الإداري متاح عند الاتصال بالإنترنت فقط.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-[#161B18]">سجل التدقيق الإداري</h1>
        <p className="text-xs text-[#707974] mt-1">
          تتبع موثّق لجميع العمليات الإدارية الحساسة (إضافة الأعضاء، تعديل الصلاحيات، إعادة تعيين كلمات المرور، والانتقالات).
        </p>
      </div>

      <div className="bg-white border border-[#E2DFD7] rounded-2xl overflow-hidden">
        {isLoading ? (
          <p className="p-10 text-center text-sm text-[#707974]">جارٍ تحميل سجل التدقيق...</p>
        ) : error ? (
          <div className="p-10 text-center text-sm text-[#B91C1C] flex flex-col items-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            <span>{error instanceof Error ? error.message : 'تعذر تحميل سجل التدقيق.'}</span>
          </div>
        ) : !data?.logs.length ? (
          <p className="p-10 text-center text-sm text-[#707974]">لا توجد عمليات مسجلة بعد.</p>
        ) : (
          <div className="divide-y divide-[#EFEDE7]">
            {data.logs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#161B18]">{log.action}</p>
                  <p className="text-xs text-[#515A55] mt-0.5">{log.details}</p>
                  <p className="text-xs text-[#707974] mt-1">
                    بواسطة: {log.actorName} ({ROLE_LABELS[log.actorRole]})
                  </p>
                </div>
                <span className="text-xs font-mono-num text-[#707974] shrink-0">
                  {new Date(log.createdAt).toLocaleString('ar-SY', { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
