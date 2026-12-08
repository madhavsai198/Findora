import { apiRequest } from './httpClient';
export {
  API_BASE_URL,
  ApiRequestError,
  getStoredAuthToken,
  setStoredAuthToken,
  apiRequest,
} from './httpClient';
export {
  SOCKET_URL,
  getSocketClient,
  connectRealtimeSocket,
  disconnectRealtimeSocket,
} from './socketClient';
import type {
  AdminEventActivity,
  AdminOverviewStats,
  AdminReturnRecord,
  AdminReviewItem,
  AppNotification,
  CampusConfigPayload,
  CampusInfo,
  CandidateMatch,
  ItemReport,
  PlatformEvent,
  RecoverySession,
  RegisteredItem,
  SafeHandoffLocation,
  UserProfile,
  VerificationSession,
} from '../types/findora';

export interface ReportBrowseParams {
  q?: string;
  category?: string;
  scope?: string;
  eventId?: string;
  color?: string;
  brand?: string;
  location?: string;
  fromDate?: string;
  toDate?: string;
  status?: string;
}

function buildQuery(params?: Record<string, string | undefined>): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, v);
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const configApi = {
  getCampusConfig: () => apiRequest<CampusConfigPayload>('/config/campus', { timeoutMs: 12000 }),
  listEvents: (activeOnly = true) =>
    apiRequest<PlatformEvent[]>(`/events?active=${activeOnly ? 'true' : 'false'}`),
  listLocations: (handoffOnly = false) =>
    apiRequest<SafeHandoffLocation[]>(`/locations${handoffOnly ? '?handoffOnly=true' : ''}`),
};

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    apiRequest<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: payload,
    }),
  register: (payload: { name: string; email: string; password: string; campusZone?: string }) =>
    apiRequest<{ token: string; user: UserProfile }>('/auth/register', {
      method: 'POST',
      body: payload,
    }),
  logout: () => apiRequest<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' }),
  forgotPassword: (payload: { email: string }) =>
    apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: payload,
    }),
  me: () => apiRequest<UserProfile>('/auth/me'),
  updateProfile: (payload: { name: string; campusZone?: string; phoneMasked?: string }) =>
    apiRequest<UserProfile>('/auth/me', { method: 'PATCH', body: payload }),
};

export const itemsApi = {
  registerItem: (formData: FormData, onProgress?: (percent: number) => void) =>
    apiRequest<{ belonging: RegisteredItem; aiStatus: string }>('/belongings', {
      method: 'POST',
      body: formData,
      isFormData: true,
      timeoutMs: 25000,
      onProgress,
    }),
  listRegistered: () => apiRequest<RegisteredItem[]>('/belongings'),
  getRegisteredById: (id: string) => apiRequest<RegisteredItem>(`/belongings/${id}`),
  updateBelonging: (id: string, payload: Record<string, unknown>) =>
    apiRequest<RegisteredItem>(`/belongings/${id}`, { method: 'PATCH', body: payload }),
  deleteBelonging: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/belongings/${id}`, { method: 'DELETE' }),
};

export const reportsApi = {
  createLostReport: (formData: FormData, onProgress?: (percent: number) => void) =>
    apiRequest<{
      report: ItemReport;
      aiStatus: string;
      matchedCount?: number;
      degradedMode?: boolean;
      aiError?: string | null;
      analysis?: { summary?: string };
    }>('/lost-reports', {
      method: 'POST',
      body: formData,
      isFormData: true,
      timeoutMs: 25000,
      onProgress,
    }),
  listLostReports: (params?: ReportBrowseParams) =>
    apiRequest<ItemReport[]>(`/lost-reports${buildQuery(params as Record<string, string | undefined>)}`),
  browseLostReports: (params?: ReportBrowseParams) =>
    apiRequest<ItemReport[]>(
      `/lost-reports/browse${buildQuery(params as Record<string, string | undefined>)}`
    ),
  getLostReportById: (id: string) => apiRequest<ItemReport>(`/lost-reports/${id}`),
  updateLostReport: (id: string, payload: Record<string, unknown>) =>
    apiRequest<ItemReport>(`/lost-reports/${id}`, { method: 'PATCH', body: payload }),
  cancelLostReport: (id: string) =>
    apiRequest<ItemReport>(`/lost-reports/${id}/cancel`, { method: 'PATCH' }),
  deleteLostReport: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/lost-reports/${id}`, { method: 'DELETE' }),
  retryLostAi: (id: string) =>
    apiRequest<{ report: ItemReport; aiStatus: string; matchedCount?: number }>(
      `/lost-reports/${id}/retry-ai`,
      { method: 'POST', timeoutMs: 25000 }
    ),

  createFoundReport: (formData: FormData, onProgress?: (percent: number) => void) =>
    apiRequest<{
      report: ItemReport;
      aiStatus: string;
      matchedCount?: number;
      degradedMode?: boolean;
      aiError?: string | null;
      analysis?: { summary?: string };
    }>('/found-reports', {
      method: 'POST',
      body: formData,
      isFormData: true,
      timeoutMs: 25000,
      onProgress,
    }),
  listFoundReports: (params?: ReportBrowseParams) =>
    apiRequest<ItemReport[]>(
      `/found-reports${buildQuery(params as Record<string, string | undefined>)}`
    ),
  browseFoundReports: (params?: ReportBrowseParams) =>
    apiRequest<ItemReport[]>(
      `/found-reports/browse${buildQuery(params as Record<string, string | undefined>)}`
    ),
  getFoundReportById: (id: string) => apiRequest<ItemReport>(`/found-reports/${id}`),
  updateFoundReport: (id: string, payload: Record<string, unknown>) =>
    apiRequest<ItemReport>(`/found-reports/${id}`, { method: 'PATCH', body: payload }),
  withdrawFoundReport: (id: string) =>
    apiRequest<ItemReport>(`/found-reports/${id}/withdraw`, { method: 'PATCH' }),
  deleteFoundReport: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/found-reports/${id}`, { method: 'DELETE' }),
  retryFoundAi: (id: string) =>
    apiRequest<{ report: ItemReport; aiStatus: string; matchedCount?: number }>(
      `/found-reports/${id}/retry-ai`,
      { method: 'POST', timeoutMs: 25000 }
    ),

  listReports: async (params?: { type?: 'LOST' | 'FOUND' | 'ALL'; mineOnly?: boolean }) => {
    const type = params?.type || 'ALL';
    if (type === 'LOST') return apiRequest<ItemReport[]>('/lost-reports');
    if (type === 'FOUND') return apiRequest<ItemReport[]>('/found-reports');
    const [lost, found] = await Promise.all([
      apiRequest<ItemReport[]>('/lost-reports'),
      apiRequest<ItemReport[]>('/found-reports'),
    ]);
    return [...lost, ...found].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },
  getReportById: async (id: string, preferredType?: 'lost' | 'found') => {
    if (preferredType === 'lost') return apiRequest<ItemReport>(`/lost-reports/${id}`);
    if (preferredType === 'found') return apiRequest<ItemReport>(`/found-reports/${id}`);
    try {
      return await apiRequest<ItemReport>(`/lost-reports/${id}`);
    } catch {
      return apiRequest<ItemReport>(`/found-reports/${id}`);
    }
  },
};

export const investigationsApi = {
  listMatches: () => apiRequest<CandidateMatch[]>('/matches'),
  getMatch: (matchId: string) => apiRequest<CandidateMatch>(`/matches/${matchId}`),
  getMatchStatus: (matchId: string) =>
    apiRequest<{ matchId: string; status: string; verificationVerdict: string; recoveryUnlocked: boolean }>(
      `/matches/${matchId}/status`
    ),
  dismissMatch: (matchId: string) =>
    apiRequest<{ matchId: string; status: string }>(`/matches/${matchId}/dismiss`, { method: 'POST' }),
};

export const verificationsApi = {
  initiate: (matchId: string) =>
    apiRequest<VerificationSession>('/verifications/initiate', {
      method: 'POST',
      body: { matchId },
    }),
  submitAnswers: (
    verificationId: string,
    answers: { challengeId: string; answer: string }[],
    secondaryProofNote?: string
  ) =>
    apiRequest<VerificationSession>(`/verifications/${verificationId}/submit`, {
      method: 'POST',
      body: { answers, secondaryProofNote },
    }),
  getStatus: (verificationId: string) =>
    apiRequest<VerificationSession>(`/verifications/${verificationId}`),
};

export const recoveryApi = {
  listSessions: () => apiRequest<RecoverySession[]>('/recovery'),
  setupSession: (
    matchId: string,
    payload: {
      handoffMethod: 'CAMPUS_SECURITY_DESK' | 'PUBLIC_MEETUP' | 'HELPDESK_PICKUP';
      preferredLocation: string;
      scheduledStart: string;
    }
  ) =>
    apiRequest<RecoverySession>(`/recovery/${matchId}/setup`, {
      method: 'POST',
      body: payload,
    }),
  sendMessage: (sessionId: string, body: string) =>
    apiRequest<RecoverySession>(`/recovery/${sessionId}/messages`, {
      method: 'POST',
      body: { body },
    }),
  confirmHandoff: (sessionId: string, handoffCode: string) =>
    apiRequest<RecoverySession>(`/recovery/${sessionId}/confirm-handoff`, {
      method: 'POST',
      body: { handoffCode },
    }),
};

export const notificationsApi = {
  list: () => apiRequest<AppNotification[]>('/notifications'),
  markRead: (id: string) =>
    apiRequest<{ id: string; read: boolean }>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => apiRequest<{ updated: number }>('/notifications/read-all', { method: 'PATCH' }),
};

export const adminApi = {
  getOverview: () => apiRequest<AdminOverviewStats>('/admin/overview'),
  listUsers: (params?: { q?: string; role?: string }) =>
    apiRequest<UserProfile[]>(`/admin/users${buildQuery(params)}`),
  updateUserRole: (id: string, payload: { role?: 'USER' | 'ADMIN'; status?: 'ACTIVE' | 'SUSPENDED' }) =>
    apiRequest<UserProfile>(`/admin/users/${id}/role`, { method: 'PATCH', body: payload }),
  getReports: (
    type: 'ALL' | 'LOST' | 'FOUND' = 'ALL',
    params?: { status?: string; scope?: string; eventId?: string }
  ) =>
    apiRequest<ItemReport[]>(
      `/admin/reports${buildQuery({ type, ...params })}`
    ),
  updateReportStatus: (type: 'lost' | 'found', id: string, status: string, notes?: string) =>
    apiRequest<ItemReport>(`/admin/reports/${type}/${id}/status`, {
      method: 'PATCH',
      body: { status, notes },
    }),
  listReturns: (status?: string) =>
    apiRequest<AdminReturnRecord[]>(`/admin/returns${buildQuery({ status })}`),
  getReviewQueue: () => apiRequest<AdminReviewItem[]>('/admin/reviews'),
  resolveReview: (reviewId: string, decision: 'APPROVE' | 'REJECT' | 'ESCALATE', notes?: string) =>
    apiRequest<AdminReviewItem>(`/admin/reviews/${reviewId}/resolve`, {
      method: 'POST',
      body: { decision, notes },
    }),
  listMatches: () => apiRequest<CandidateMatch[]>('/admin/matches'),
  reviewMatch: (matchId: string, decision: 'APPROVE' | 'REJECT' | 'ESCALATE', notes?: string) =>
    apiRequest<CandidateMatch>(`/admin/matches/${matchId}/review`, {
      method: 'POST',
      body: { decision, notes },
    }),
  getAuditLogs: () =>
    apiRequest<
      {
        _id: string;
        action: string;
        resourceType: string;
        actorRole: string;
        outcome: string;
        createdAt: string;
      }[]
    >('/admin/audit-logs'),
  listEvents: () => apiRequest<PlatformEvent[]>('/admin/events'),
  getEventActivity: (id: string) => apiRequest<AdminEventActivity>(`/admin/events/${id}/activity`),
  createEvent: (payload: {
    name: string;
    code: string;
    description?: string;
    venue: string;
    startTime: string;
    endTime: string;
    active?: boolean;
  }) => apiRequest<PlatformEvent>('/admin/events', { method: 'POST', body: payload }),
  updateEvent: (
    id: string,
    payload: Partial<{
      name: string;
      code: string;
      description: string;
      venue: string;
      startTime: string;
      endTime: string;
      active: boolean;
    }>
  ) => apiRequest<PlatformEvent>(`/admin/events/${id}`, { method: 'PATCH', body: payload }),
  toggleEventStatus: (id: string, active: boolean) =>
    apiRequest<PlatformEvent>(`/admin/events/${id}/status`, {
      method: 'PATCH',
      body: { active },
    }),
  listLocations: () => apiRequest<SafeHandoffLocation[]>('/admin/locations'),
  createLocation: (payload: {
    name: string;
    zoneCode: string;
    building?: string;
    instructions?: string;
    isSafeHandoffDesk?: boolean;
    active?: boolean;
    eventId?: string | null;
  }) => apiRequest<SafeHandoffLocation>('/admin/locations', { method: 'POST', body: payload }),
  updateLocation: (
    id: string,
    payload: Partial<{
      name: string;
      zoneCode: string;
      building: string;
      instructions: string;
      isSafeHandoffDesk: boolean;
      active: boolean;
      eventId: string | null;
    }>
  ) => apiRequest<SafeHandoffLocation>(`/admin/locations/${id}`, { method: 'PATCH', body: payload }),
  deleteLocation: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/admin/locations/${id}`, { method: 'DELETE' }),
  listCampuses: () => apiRequest<CampusInfo[]>('/admin/campuses'),
  createCampus: (payload: { code: string; name: string; fullName: string; domain?: string }) =>
    apiRequest<CampusInfo>('/admin/campuses', { method: 'POST', body: payload }),
};

export const healthApi = {
  ping: () =>
    apiRequest<{ status: string; database?: string; aiService?: string }>('/health', {
      timeoutMs: 12000,
    }),
};
