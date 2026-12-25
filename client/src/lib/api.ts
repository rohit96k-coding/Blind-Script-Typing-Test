import { isStaticPagesWithoutBackend } from './urls.js';
import { buildStandaloneCsvDataUrl, handleStandaloneRequest } from './standaloneStore.js';

// Use relative /api path by default (works with Vite dev proxy and single-port Node server).
// Optionally set VITE_API_URL (e.g. https://your-backend.onrender.com) for split frontend hosting such as GitHub Pages.
// When hosted statically on GitHub Pages without VITE_API_URL, automatically uses the built-in browser store.
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('host_token');
}

export function setAuthToken(token: string) {
  localStorage.setItem('host_token', token);
}

export function clearAuthToken() {
  localStorage.removeItem('host_token');
}

async function request(endpoint: string, options: RequestInit = {}) {
  const token = getAuthToken();

  if (isStaticPagesWithoutBackend()) {
    return handleStandaloneRequest(endpoint, options, token);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data;
}

export const api = {
  // Network Info
  getNetworkInfo: () => request('/network-info'),
  setPublicUrl: (publicUrl: string) =>
    request('/network-info', { method: 'POST', body: JSON.stringify({ publicUrl }) }),

  // Auth
  login: (credentials: { email: string; password: string }) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  register: (payload: { email: string; password: string; name: string }) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/auth/me'),

  // Competitions (Host)
  getCompetitions: () => request('/competitions'),
  getCompetition: (id: string) => request(`/competitions/${id}`),
  createCompetition: (data: any) =>
    request('/competitions', { method: 'POST', body: JSON.stringify(data) }),
  updateCompetition: (id: string, data: any) =>
    request(`/competitions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCompetition: (id: string) =>
    request(`/competitions/${id}`, { method: 'DELETE' }),
  duplicateCompetition: (id: string) =>
    request(`/competitions/${id}/duplicate`, { method: 'POST' }),

  // Rounds
  editRound: (compId: string, roundId: string, data: any) =>
    request(`/competitions/${compId}/rounds/${roundId}`, { method: 'PUT', body: JSON.stringify(data) }),
  addRound: (compId: string, data: any) =>
    request(`/competitions/${compId}/rounds`, { method: 'POST', body: JSON.stringify(data) }),
  removeRound: (compId: string, roundId: string) =>
    request(`/competitions/${compId}/rounds/${roundId}`, { method: 'DELETE' }),

  // Participants (Host)
  disqualifyParticipant: (compId: string, participantId: string, reason: string) =>
    request(`/competitions/${compId}/disqualify`, {
      method: 'POST',
      body: JSON.stringify({ participantId, reason }),
    }),
  warnParticipant: (compId: string, participantId: string, message: string) =>
    request(`/competitions/${compId}/warn`, {
      method: 'POST',
      body: JSON.stringify({ participantId, message }),
    }),
  updateParticipantStatus: (compId: string, participantId: string, status: string) =>
    request(`/competitions/${compId}/participants/${participantId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  removeParticipant: (compId: string, participantId: string) =>
    request(`/competitions/${compId}/participants/${participantId}`, { method: 'DELETE' }),
  resetParticipantAttempt: (compId: string, participantId: string, roundId: string) =>
    request(`/competitions/${compId}/reset-attempt`, {
      method: 'POST',
      body: JSON.stringify({ participantId, roundId }),
    }),

  // Integrity
  reviewIntegrityEvent: (compId: string, eventId: string, note: string, severity?: string) =>
    request(`/competitions/${compId}/integrity/${eventId}/review`, {
      method: 'PUT',
      body: JSON.stringify({ note, severity }),
    }),

  // Leaderboard & Export
  getLeaderboard: (id: string) => request(`/competitions/${id}/leaderboard`),
  getExportUrl: (id: string) =>
    isStaticPagesWithoutBackend() ? buildStandaloneCsvDataUrl(id) : `${API_BASE}/competitions/${id}/export`,

  // Attempt Details, Replay & Evaluation
  getAttemptDetails: (attemptId: string) => request(`/competitions/attempt/${attemptId}/details`),
  setManualScore: (attemptId: string, manualScore: number, reason: string) =>
    request(`/competitions/attempt/${attemptId}/manual-score`, {
      method: 'POST',
      body: JSON.stringify({ manualScore, reason }),
    }),
  setEvaluationMethod: (compId: string, evaluationMethod: string) =>
    request(`/competitions/${compId}/evaluation-method`, {
      method: 'POST',
      body: JSON.stringify({ evaluationMethod }),
    }),

  // Saved Passages
  getPassages: (compId: string) => request(`/competitions/${compId}/passages`),
  savePassage: (compId: string, data: { title: string; content: string; contentType?: string; difficulty?: string }) =>
    request(`/competitions/${compId}/passages`, { method: 'POST', body: JSON.stringify(data) }),
  deletePassage: (compId: string, passageId: string) =>
    request(`/competitions/${compId}/passages/${passageId}`, { method: 'DELETE' }),

  // Participant
  checkRoom: (roomCode: string) => request(`/participant/room-check/${roomCode}`),
  joinRoom: (payload: { roomCode: string; displayName: string; participantNumber?: string; roomPassword?: string }) =>
    request('/participant/join', { method: 'POST', body: JSON.stringify(payload) }),
  getRoomInfo: (roomCode: string) => request(`/participant/room/${roomCode}`),
  getAttemptStatus: (participantId: string, roundId: string) =>
    request(`/participant/attempt-status/${participantId}/${roundId}`),
  submitAttempt: (payload: {
    participantId: string;
    roundId: string;
    typedText: string;
    timeTakenSeconds?: number;
    replayData?: string;
    backspaceCount?: number;
    deletedWords?: number;
  }) => request('/participant/submit', { method: 'POST', body: JSON.stringify(payload) }),
  autosaveDraft: (payload: { participantId: string; roundId: string; draftText: string }) =>
    request('/participant/draft', { method: 'POST', body: JSON.stringify(payload) }),
  reportIntegrity: (payload: {
    competitionId: string;
    participantId: string;
    roundId?: string;
    eventType: string;
    details?: string;
    severity?: string;
    duration?: number;
  }) => request('/participant/integrity', { method: 'POST', body: JSON.stringify(payload) }),
};
