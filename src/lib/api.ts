import type {
  Activity,
  Announcement,
  AuditLog,
  BootstrapPayload,
  Meeting,
  Patrol,
  PublicMember,
  Role,
  ScoutStage,
  SyncAttendanceItem,
  SyncAttendanceResultItem,
  TransferRecord,
  Troop,
  TroopCategory,
} from '../shared/types.ts';

import {
  cloudBootstrap,
  cloudCreateActivity,
  cloudCreateAnnouncement,
  cloudCreateMeeting,
  cloudCreateMember,
  cloudCreatePatrol,
  cloudCreateTransfer,
  cloudCreateTroop,
  cloudDeleteAnnouncement,
  cloudDeleteMeeting,
  cloudDeleteMember,
  cloudDeletePatrol,
  cloudDeleteTroop,
  cloudDismissMember,
  cloudGetAuditLogs,
  cloudManageMemberAssignment,
  cloudReinstateMember,
  cloudSyncAttendance,
  cloudUpdateGroupLogo,
  cloudUpdateMember,
  cloudUpdatePatrol,
  cloudUpdateTroop,
  isCloudSessionActive,
} from './firestoreStore.ts';

let inMemoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  inMemoryToken = token;
}

export function getMemoryToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function formatErrorMessage(err: unknown, fallback = 'تعذر إتمام الطلب، يرجى المحاولة لاحقاً.'): string {
  if (!err) return fallback;
  const raw = err instanceof Error ? err.message : String(err);
  if (!raw) return fallback;
  // Unpack structured FirestoreErrorInfo JSON emitted by handleFirestoreError
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      if (parsed.error) {
        const ctx = [parsed.operationType, parsed.path].filter(Boolean).join(' · ');
        return ctx ? `خطأ في قاعدة البيانات (${ctx}): ${parsed.error}` : `خطأ في قاعدة البيانات: ${parsed.error}`;
      }
    } catch {
      // fall through
    }
  }
  return raw;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'modariya-web',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (netErr) {
    const detail = netErr instanceof Error ? netErr.message : String(netErr);
    throw new ApiError(`تعذر الاتصال بالخادم: ${detail}`, 0);
  }

  let data: unknown = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `تعذر إتمام الطلب (رمز HTTP ${res.status}).`;
    throw new ApiError(msg, res.status);
  }

  return data as T;
}

export const api = {
  getSetupStatus: () =>
    apiRequest<{ ownerClaimed: boolean; groupLogoUrl?: string | null }>('/api/auth/setup-status'),
  login: (membershipNumber: string, password: string) =>
    apiRequest<{ token: string; user: PublicMember }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ membershipNumber, password }),
    }),
  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => apiRequest<{ user: PublicMember }>('/api/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ ok: boolean; user: PublicMember }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  bootstrap: () =>
    isCloudSessionActive()
      ? cloudBootstrap()
      : apiRequest<BootstrapPayload>('/api/bootstrap'),
  uploadPhoto: (payload: {
    targetType: 'MEMBER' | 'TROOP' | 'PATROL' | 'ACTIVITY';
    targetId: string;
    dataUrl: string;
  }) => {
    if (isCloudSessionActive()) {
      return Promise.reject(
        new Error('رفع الصور المباشر متاح عبر الجلسة المحلية أو باستخدام روابط HTTPS آمنة في وضع السحابة.')
      );
    }
    return apiRequest<{ photoUrl: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  uploadGroupLogo: (dataUrl: string) => {
    if (isCloudSessionActive()) {
      return Promise.reject(
        new Error('في الوضع السحابي يُعتمد الشعار الرسمي المثبّت في التطبيق تلقائياً.')
      );
    }
    return apiRequest<{ groupLogoUrl: string }>('/api/group/logo', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
  },
  resetGroupLogo: async () => {
    if (isCloudSessionActive()) {
      await cloudUpdateGroupLogo(null);
      return { ok: true, groupLogoUrl: null };
    }
    return apiRequest<{ ok: boolean; groupLogoUrl: null }>('/api/group/logo', {
      method: 'DELETE',
    });
  },
  createMember: (payload: {
    membershipNumber: string;
    fullName: string;
    password: string;
    role: Role;
    troopId: string | null;
    patrolId: string | null;
    stage: ScoutStage;
    phone?: string;
    birthDate?: string;
    joinDate?: string;
    guardianName?: string;
    guardianPhone?: string;
    notes?: string;
  }) =>
    isCloudSessionActive()
      ? cloudCreateMember(payload)
      : apiRequest<{ member: PublicMember }>('/api/members', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updateMember: (id: string, payload: Partial<PublicMember>) =>
    isCloudSessionActive()
      ? cloudUpdateMember(id, payload)
      : apiRequest<{ member: PublicMember }>(`/api/members/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
  dismissMember: (id: string, reason: string) =>
    isCloudSessionActive()
      ? cloudDismissMember(id, reason)
      : apiRequest<{ ok: boolean; member: PublicMember }>(`/api/members/${encodeURIComponent(id)}/dismiss`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),
  reinstateMember: (id: string) =>
    isCloudSessionActive()
      ? cloudReinstateMember(id)
      : apiRequest<{ ok: boolean; member: PublicMember }>(`/api/members/${encodeURIComponent(id)}/reinstate`, {
          method: 'POST',
        }),
  resetMemberPassword: (id: string, newPassword: string) => {
    if (isCloudSessionActive()) {
      return Promise.reject(
        new Error('في وضع السحابة تتم إدارة الحساب وكلمة المرور بأمان مباشرة عبر Google.')
      );
    }
    return apiRequest<{ ok: boolean }>(`/api/members/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },
  deleteMember: (id: string) =>
    isCloudSessionActive()
      ? cloudDeleteMember(id)
      : apiRequest<{ ok: boolean }>(`/api/members/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  createTroop: (payload: {
    name: string;
    stage: ScoutStage;
    category?: TroopCategory;
    leaderId?: string | null;
    viceLeaderId?: string | null;
    assistantLeaderId?: string | null;
    trainerId?: string | null;
    description?: string;
    meetingDay?: string;
  }) =>
    isCloudSessionActive()
      ? cloudCreateTroop(payload)
      : apiRequest<{ troop: Troop }>('/api/troops', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updateTroop: (id: string, payload: Partial<Troop>) =>
    isCloudSessionActive()
      ? cloudUpdateTroop(id, payload)
      : apiRequest<{ troop: Troop }>(`/api/troops/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
  createPatrol: (payload: { troopId: string; name: string; motto?: string }) =>
    isCloudSessionActive()
      ? cloudCreatePatrol(payload)
      : apiRequest<{ patrol: Patrol }>('/api/patrols', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updatePatrol: (id: string, payload: Partial<Patrol>) =>
    isCloudSessionActive()
      ? cloudUpdatePatrol(id, payload)
      : apiRequest<{ patrol: Patrol }>(`/api/patrols/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
  deleteTroop: (id: string) =>
    isCloudSessionActive()
      ? cloudDeleteTroop(id)
      : apiRequest<{ ok: boolean }>(`/api/troops/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  deletePatrol: (id: string) =>
    isCloudSessionActive()
      ? cloudDeletePatrol(id)
      : apiRequest<{ ok: boolean }>(`/api/patrols/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  manageMemberAssignment: (payload: {
    memberId: string;
    action: 'ADD' | 'MOVE' | 'REMOVE' | 'UPDATE_ROLE';
    targetTroopId: string;
    targetPatrolId?: string | null;
    sourceTroopId?: string | null;
    role?: Role;
  }) =>
    isCloudSessionActive()
      ? cloudManageMemberAssignment(payload)
      : apiRequest<{ member: PublicMember }>('/api/manage/assign-member', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  createMeeting: (payload: {
    title: string;
    scope: 'GROUP' | 'TROOP' | 'PATROL';
    troopId?: string | null;
    patrolId?: string | null;
    targetMemberIds?: string[];
    date: string;
    startTime: string;
    endTime?: string;
    location?: string;
    agenda?: string;
    notes?: string;
  }) =>
    isCloudSessionActive()
      ? cloudCreateMeeting(payload)
      : apiRequest<{ meeting: Meeting }>('/api/meetings', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  deleteMeeting: (id: string) =>
    isCloudSessionActive()
      ? cloudDeleteMeeting(id)
      : apiRequest<{ ok: boolean }>(`/api/meetings/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  createActivity: (payload: {
    title: string;
    category: Activity['category'];
    scope: 'GROUP' | 'TROOP' | 'PATROL';
    troopId?: string | null;
    patrolId?: string | null;
    targetMemberIds?: string[];
    date: string;
    location?: string;
    description?: string;
  }) =>
    isCloudSessionActive()
      ? cloudCreateActivity(payload)
      : apiRequest<{ activity: Activity }>('/api/activities', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  createAnnouncement: (payload: {
    title: string;
    body: string;
    scope: 'GROUP' | 'TROOP' | 'PATROL';
    troopId?: string | null;
    patrolId?: string | null;
    priority: Announcement['priority'];
  }) =>
    isCloudSessionActive()
      ? cloudCreateAnnouncement(payload)
      : apiRequest<{ announcement: Announcement }>('/api/announcements', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  deleteAnnouncement: (id: string) =>
    isCloudSessionActive()
      ? cloudDeleteAnnouncement(id)
      : apiRequest<{ ok: boolean }>(`/api/announcements/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  syncAttendance: (items: SyncAttendanceItem[]) =>
    isCloudSessionActive()
      ? cloudSyncAttendance(items)
      : apiRequest<{ results: SyncAttendanceResultItem[]; syncedAt: string }>('/api/sync/attendance', {
          method: 'POST',
          body: JSON.stringify({ items }),
        }),
  createTransfer: (payload: {
    memberId: string;
    toStage: ScoutStage;
    toTroopId: string | null;
    toPatrolId: string | null;
    reason: string;
    effectiveDate: string;
  }) =>
    isCloudSessionActive()
      ? cloudCreateTransfer(payload)
      : apiRequest<{ transfer: TransferRecord; member: PublicMember }>('/api/transfers', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  getAuditLogs: () =>
    isCloudSessionActive()
      ? cloudGetAuditLogs()
      : apiRequest<{ logs: AuditLog[] }>('/api/audit-logs'),
  getPushPublicKey: () =>
    apiRequest<{ publicKey: string; subscribedCount: number }>('/api/push/public-key'),
  subscribePush: (payload: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    apiRequest<{ ok: boolean; subscribedCount: number }>('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  unsubscribePush: (endpoint: string) =>
    apiRequest<{ ok: boolean }>('/api/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    }),
  sendTestPush: () =>
    apiRequest<{ ok: boolean; sent: number; failed: number; total: number; pruned: number }>(
      '/api/push/test',
      { method: 'POST' }
    ),
};
