import type {
  ActivityDay,
  Curriculum,
  LectureState,
  ProblemState,
  ReviewQuality,
  SyncReport,
  UserState,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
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
};
