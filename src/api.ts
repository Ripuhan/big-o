import type {
  ActivityDay,
  AuthUser,
  Curriculum,
  LectureState,
  ProblemState,
  ReviewQuality,
  SyncReport,
  UserState,
} from './types';

const TOKEN_STORAGE_KEY = 'bigo_device_token';

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body.error || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const api = {
  getMe: async () => {
    const res = await request<{ user: AuthUser | null; token?: string }>('/api/auth/me');
    if (res.token) setStoredToken(res.token);
    if (!res.user) setStoredToken(null);
    return res;
  },
  register: async (username: string, password: string) => {
    const res = await request<{ user: AuthUser; migratedLegacy?: boolean; token?: string }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      },
    );
    if (res.token) setStoredToken(res.token);
    return res;
  },
  login: async (username: string, password: string) => {
    const res = await request<{ user: AuthUser; token?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (res.token) setStoredToken(res.token);
    return res;
  },
  logout: async () => {
    setStoredToken(null);
    return request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },
  getCurriculum: () => request<Curriculum>('/api/curriculum'),
  getState: () => request<UserState>('/api/state'),
  updateSettings: (payload: {
    handles?: { leetcode?: string; codeforces?: string };
    theme?: 'dark' | 'light';
    dailyGoal?: number;
    lastSelectedLecture?: number;
  }) =>
    request<UserState>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateLecture: (order: number, payload: Partial<LectureState>) =>
    request<{ lecture: LectureState; activity: Record<string, ActivityDay> }>(`/api/lectures/${order}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateProblem: (id: string, payload: Partial<Pick<ProblemState, 'status' | 'bookmarked' | 'note' | 'source'>>) =>
    request<{ problem: ProblemState; activity: Record<string, ActivityDay> }>(
      `/api/problems/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  reviewProblem: (id: string, quality: ReviewQuality) =>
    request<{ problem: ProblemState; activity: Record<string, ActivityDay> }>(
      `/api/problems/${encodeURIComponent(id)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({ quality }),
      },
    ),
  syncProfiles: (handles?: { leetcode?: string; codeforces?: string }) =>
    request<{ report: SyncReport; state: UserState }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify(handles || {}),
    }),
  importLeetCode: (text: string) =>
    request<{ matchedCount: number; matched: string[]; state: UserState }>('/api/import/leetcode', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  importBackup: (state: UserState) =>
    request<UserState>('/api/import', {
      method: 'POST',
      body: JSON.stringify(state),
    }),
  exportBackup: async (filename: string) => {
    const token = getStoredToken();
    const res = await fetch('/api/export', {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
