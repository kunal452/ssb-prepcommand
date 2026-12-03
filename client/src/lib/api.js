import { io } from 'socket.io-client';

const SETTINGS_KEY = 'ssb_command_ai_settings';

export function getAiSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : { provider: 'offline', apiKey: '', model: '' };
  } catch {
    return { provider: 'offline', apiKey: '', model: '' };
  }
}

export function saveAiSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

async function apiFetch(path, options = {}) {
  const ai = getAiSettings();
  const headers = {
    'Content-Type': 'application/json',
    ...(ai.provider && ai.provider !== 'offline' && ai.apiKey
      ? {
          'x-ai-provider': ai.provider,
          'x-ai-key': ai.apiKey,
          'x-ai-model': ai.model || ''
        }
      : {}),
    ...(options.headers || {})
  };

  const res = await fetch(`/api${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  getContent: () => apiFetch('/content'),
  getHealth: () => apiFetch('/health'),
  getPiq: () => apiFetch('/piq'),
  savePiq: (piq) => apiFetch('/piq', { method: 'PUT', body: JSON.stringify(piq) }),
  evaluatePsych: (payload) => apiFetch('/psych/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateOir: (payload) => apiFetch('/oir/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  gdAgentTurn: (payload) => apiFetch('/gd/agent-turn', { method: 'POST', body: JSON.stringify(payload) }),
  gdCoachTip: (payload) => apiFetch('/gd/coach-tip', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateGd: (payload) => apiFetch('/gd/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  interviewTurn: (payload) => apiFetch('/interview/turn', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateInterview: (payload) => apiFetch('/interview/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateGpe: (payload) => apiFetch('/gpe/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateLecturette: (payload) => apiFetch('/lecturette/evaluate', { method: 'POST', body: JSON.stringify(payload) }),
  getDashboard: () => apiFetch('/dashboard'),
  clearSessions: () => apiFetch('/sessions', { method: 'DELETE' })
};

export function createArenaSocket() {
  return io('/', {
    path: '/socket.io',
    transports: ['websocket', 'polling']
  });
}

export function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
