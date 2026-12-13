import { jsonRequest, request } from '../lib/api';
import type { Started } from '../lib/guest';
import type { Page } from '../lib/teacher';
import type { AttemptSummary, CatalogQuiz, Dashboard, OwnRank, Profile, Progress, HistoryFilters, PersonalRecord, RankMetric, RankPeriod, Ranks } from './model';

export type Call = <T>(path: string, options?: RequestInit) => Promise<T>;
export const studentPath = '/students/me';
export type Resumed = { attemptId: string; attemptToken: string; code: string; showLeaderboard: boolean };

export function search(values: Record<string, string | number>) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== '') params.set(name, String(value));
  }
  const result = params.toString();
  return result ? '?' + result : '';
}

export const v2 = {
  catalog: (filters: Record<string, string | number>, signal: AbortSignal) =>
    request<Page<CatalogQuiz>>('/discover/quizzes' + search(filters), { signal }),
  detail: (id: string, signal: AbortSignal) => request<CatalogQuiz>('/discover/quizzes/' + encodeURIComponent(id), { signal }),
  categories: (signal: AbortSignal) => request<string[]>('/discover/categories', { signal }),
  profile: (call: Call, signal: AbortSignal) => call<Profile>(studentPath + '/profile', { signal }),
  updateProfile: (call: Call, input: Profile) => call<Profile>(studentPath + '/profile', jsonRequest('PATCH', input)),
  dashboard: (call: Call, signal: AbortSignal) => call<Dashboard>(studentPath + '/dashboard', { signal }),
  progress: (call: Call, days: number, signal: AbortSignal) => call<Progress>(studentPath + '/progress' + search({ days }), { signal }),
  history: (call: Call, filters: Record<string, string | number>, signal: AbortSignal) =>
    call<Page<AttemptSummary>>(studentPath + '/attempts' + search(filters), { signal }),
  historyFilters: (call: Call, signal: AbortSignal) => call<HistoryFilters>(studentPath + '/history-filters', { signal }),
  records: (call: Call, page: number, signal: AbortSignal) => call<Page<PersonalRecord>>(studentPath + '/records' + search({ page }), { signal }),
  bookmarks: (call: Call, page: number, signal: AbortSignal) =>
    call<Page<CatalogQuiz>>(studentPath + '/bookmarks' + search({ page }), { signal }),
  bookmark: (call: Call, id: string, save: boolean) =>
    call<void>(studentPath + '/bookmarks/' + encodeURIComponent(id), { method: save ? 'PUT' : 'DELETE' }),
  start: (call: Call, code: string, accessPassword: string) =>
    call<Started>(studentPath + '/play/' + encodeURIComponent(code) + '/start', jsonRequest('POST', accessPassword ? { accessPassword } : {})),
  resume: (call: Call, id: string) => call<Resumed>(studentPath + '/attempts/' + encodeURIComponent(id) + '/resume', { method: 'POST' }),
  ranks: (metric: RankMetric, period: RankPeriod, page: number, signal: AbortSignal) =>
    request<Ranks>('/leaderboards/global' + search({ metric, period, page }), { signal }),
  ownRank: (call: Call, metric: RankMetric, period: RankPeriod, signal: AbortSignal) =>
    call<OwnRank>('/leaderboards/global/me' + search({ metric, period }), { signal }),
};
