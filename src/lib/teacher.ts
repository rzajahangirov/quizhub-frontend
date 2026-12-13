import type { ExpansionSettings, TypedQuestion } from '../v2/model';

export type Status = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type VersionStatus = 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED';
export type Summary = {
  id: string; title: string; category: string; code: string | null; status: Status; updatedAt: string;
};
export type VersionSummary = { id: string; versionNumber: number; status: VersionStatus; title: string; revision: number; publishedAt: string | null };
export type Option = { id: string; position: number; text: string; correct: boolean };
export type Question = { id: string; text: string; explanation: string | null; position: number; options: Option[]; typed?: TypedQuestion | null };
export type Draft = VersionSummary & {
  description: string | null; category: string; timeLimitSec: number | null; shuffleQuestions: boolean;
  shuffleOptions: boolean; showLeaderboard: boolean; showAnswerReview: boolean; questions: Question[]; settings?: ExpansionSettings;
};
export type Quiz = { id: string; code: string | null; status: Status; archivedAt: string | null; draft: Draft | null; published: VersionSummary | null };
export type Page<T> = { content: T[]; pageNumber: number; pageSize: number; totalElements: number; totalPages: number; last: boolean };
export type AnswerInput = { text: string; correct: boolean };
export type QuestionInput = { text: string; explanation: string | null; options: AnswerInput[]; revision: number };
export type Published = { code: string; versionNumber: number; versionId: string; joinPath: string };

export const statusLabel: Record<Status | VersionStatus, string> = {
  DRAFT: 'Qaralama', PUBLISHED: 'Dərc olunub', ARCHIVED: 'Arxivdə', SUPERSEDED: 'Əvəz olunub',
};

export function quizPath(id: string): string {
  return '/quizzes/' + encodeURIComponent(id);
}

// Numeric parts: browsers lack Azerbaijani month abbreviations and would print placeholders such as "M12".
const dateFormat = new Intl.DateTimeFormat('az-AZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export function displayDate(value: string | null | undefined): string {
  return value ? dateFormat.format(new Date(value)) : '—';
}

export function reposition(ids: string[], index: number, direction: -1 | 1): string[] {
  const destination = index + direction;
  if (index < 0 || index >= ids.length || destination < 0 || destination >= ids.length) return [...ids];
  const ordered = [...ids];
  [ordered[index], ordered[destination]] = [ordered[destination], ordered[index]];
  return ordered;
}

export function makeOptions(texts: string[], correct: number): AnswerInput[] | null {
  const cleaned = texts.map(value => value.trim());
  if (cleaned.length !== 4 || correct < 0 || correct >= 4
      || cleaned.some(value => !value || value.length > 500)
      || new Set(cleaned.map(value => value.toLowerCase())).size !== 4) return null;
  return cleaned.map((text, index) => ({ text, correct: index === correct }));
}
