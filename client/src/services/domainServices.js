import { apiRequest } from './apiClient';

export const authService = {
  me: () => apiRequest('/auth/me'),
  login: (payload) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' })
};

export const publicService = {
  getContent: () => apiRequest('/public/content'),
  getBookingPolicy: () => apiRequest('/public/booking-policy'),
  getFaqs: (lang = 'en') => apiRequest(`/public/faqs?lang=${encodeURIComponent(lang)}`)
};

export const slotService = {
  getAvailableSlots: (date) => apiRequest(`/slots/available?date=${encodeURIComponent(date)}`),
  getMonthSummary: (month) => apiRequest(`/slots/calendar?month=${encodeURIComponent(month)}`)
};

export const applicationService = {
  create: (payload) => apiRequest('/applications', { method: 'POST', body: JSON.stringify(payload) }),
  listMine: () => apiRequest('/applications/my'),
  getById: (id) => apiRequest(`/applications/${id}`),
  resubmit: (id, payload) =>
    apiRequest(`/applications/${id}/resubmit`, { method: 'PATCH', body: JSON.stringify(payload) }),
  cancelByApplicant: (id, reason) =>
    apiRequest(`/applications/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getPaymentInfo: (id) => apiRequest(`/applications/${id}/payment`),
  uploadPaymentProof: (id, formData) =>
    apiRequest(`/applications/${id}/payment/proof`, { method: 'POST', body: formData }),
  downloadReceipt: (id) => apiRequest(`/applications/${id}/receipt`, { responseType: 'blob' }),
  getDocuments: (id) => apiRequest(`/applications/${id}/documents`),
  uploadDocumentSlot: (id, slotKey, formData) =>
    apiRequest(`/applications/${id}/documents/${slotKey}`, { method: 'POST', body: formData })
};

export const adminService = {
  getDashboardSummary: () => apiRequest('/admin/dashboard/summary'),
  listApplications: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    ).toString();
    return apiRequest(`/admin/applications${qs ? `?${qs}` : ''}`);
  },
  approveApplication: (id) => apiRequest(`/admin/applications/${id}/approve`, { method: 'POST' }),
  rejectApplication: (id, reason) =>
    apiRequest(`/admin/applications/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  requestCorrections: (id, reason) =>
    apiRequest(`/admin/applications/${id}/request-corrections`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  grantAdvanceException: (id, reason) =>
    apiRequest(`/admin/applications/${id}/advance-exception`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  mosqueReschedule: (id, payload) =>
    apiRequest(`/admin/applications/${id}/mosque-reschedule`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getPaymentQueue: () => apiRequest('/admin/payments/queue'),
  getDocumentQueue: () => apiRequest('/admin/documents'),
  verifyPayment: (paymentId) => apiRequest(`/admin/payments/${paymentId}/verify`, { method: 'POST' }),
  rejectPayment: (paymentId, reason) =>
    apiRequest(`/admin/payments/${paymentId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getPaymentProofBlob: (paymentId) =>
    apiRequest(`/admin/payments/${paymentId}/proof`, { responseType: 'blob' }),
  recordCashPayment: (paymentId, payload) =>
    apiRequest(`/admin/payments/${paymentId}/cash`, { method: 'POST', body: JSON.stringify(payload) }),
  verifyDocument: (docId) => apiRequest(`/admin/documents/${docId}/verify`, { method: 'POST' }),
  rejectDocument: (docId, reason) =>
    apiRequest(`/admin/documents/${docId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getDocumentFileBlob: (docId, side) =>
    apiRequest(`/documents/${docId}/file/${side}`, { responseType: 'blob' }),
  getCeremonies: (date) => apiRequest(`/admin/ceremonies?date=${encodeURIComponent(date)}`),
  updateCeremonyStatus: (appId, payload) =>
    apiRequest(`/admin/applications/${appId}/ceremony/status`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  markCertificateArrived: (appId) =>
    apiRequest(`/admin/applications/${appId}/certificate/arrived`, { method: 'POST' }),
  markCertificateCollected: (appId) =>
    apiRequest(`/admin/applications/${appId}/certificate/collected`, { method: 'POST' }),
  getSchedule: () => apiRequest('/admin/schedule'),
  updateSchedule: (payload) => apiRequest('/admin/schedule', { method: 'PUT', body: JSON.stringify(payload) }),
  addBlockedSlot: (payload) =>
    apiRequest('/admin/blocked-slots', { method: 'POST', body: JSON.stringify(payload) }),
  deleteBlockedSlot: (id) => apiRequest(`/admin/blocked-slots/${id}`, { method: 'DELETE' }),
  getSettings: () => apiRequest('/admin/settings'),
  updateSettings: (payload) => apiRequest('/admin/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  getReports: (from, to) =>
    apiRequest(`/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
  exportReport: (from, to, format) =>
    apiRequest(`/admin/reports/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=${format}`, {
      responseType: 'blob'
    }),
  getAuditLogs: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
  },
  getKnowledge: () => apiRequest('/admin/knowledge'),
  createKnowledge: (payload) => apiRequest('/admin/knowledge', { method: 'POST', body: JSON.stringify(payload) }),
  updateKnowledge: (id, payload) =>
    apiRequest(`/admin/knowledge/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getEscalations: () => apiRequest('/admin/escalations'),
  updateEscalation: (id, payload) =>
    apiRequest(`/admin/escalations/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
};

export const chatbotService = {
  ask: (payload) => apiRequest('/chatbot/ask', { method: 'POST', body: JSON.stringify(payload) }),
  escalate: (payload) => apiRequest('/chatbot/escalate', { method: 'POST', body: JSON.stringify(payload) })
};

export const notificationService = {
  listMine: () => apiRequest('/notifications/mine'),
  markRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => apiRequest('/notifications/read-all', { method: 'PATCH' })
};
