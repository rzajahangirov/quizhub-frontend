import { parseQuizCode } from './api';
import type { PlayerFields, PracticeFeedback, TypedAnswer, TypedQuestion } from '../v2/model';

export type Preview = {
  title: string;
  description: string | null;
  category: string;
  questionCount: number;
  timeLimitSec: number | null;
  showLeaderboard: boolean;
  passwordRequired?: boolean;
  integrityEnabled?: boolean;
};

export type Choice = { id: string; text: string };
export type PlayerQuestion = PlayerFields & { id: string; text: string; position: number; options: Choice[]; selectedOptionId: string | null };
export type QuizSnapshot = { title: string; category: string; totalQuestions: number; showLeaderboard: boolean; integrityEnabled?: boolean; flagsEnabled?: boolean };
export type Started = { attemptId: string; attemptToken: string; quiz: QuizSnapshot };
export type Progress = {
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT' | 'ABANDONED';
  serverTime: string;
  expiresAt: string | null;
  quiz: QuizSnapshot;
  answeredCount: number;
  totalQuestions: number;
  questions: PlayerQuestion[];
};
export type Saved = { saved: boolean; answeredCount: number; feedback?: PracticeFeedback | null };
export type Review = {
  questionId: string;
  text: string;
  options: Choice[];
  selectedOptionId: string | null;
  correctOptionId: string | null;
  explanation: string | null;
  correct: boolean;
  answer?: TypedAnswer | null;
  key?: TypedQuestion | null;
  earnedPoints?: number;
  maxPoints?: number;
  feedback?: string | null;
};
export type Result = {
  status: 'SUBMITTED' | 'TIMED_OUT';
  score: number;
  totalQuestions: number;
  percent: number | null;
  gradingStatus?: 'PENDING' | 'FINALIZED';
  earnedPoints?: number | null;
  maxPoints?: number;
  partialCount?: number;
  passed?: boolean | null;
  pendingManualCount?: number;
  reviewReleaseAt?: string | null;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  durationSec: number | null;
  review: Review[] | null;
};
export type LeaderboardEntry = { rank: number; playerName: string; score: number; totalQuestions: number; earnedPoints?: number | null; maxPoints?: number | null };
export type GuestSession = { token: string; code: string; leaderboardEnabled: boolean; assignmentId?: string };

const prefix = 'quizhub.attempt.';
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const sessions = new Map<string, GuestSession>();

export function readGuest(id: string): GuestSession | null {
  if (!uuid.test(id)) return null;
  const active = sessions.get(id);
  if (active) return active;
  try {
    const value = JSON.parse(sessionStorage.getItem(prefix + id) ?? 'null') as Partial<GuestSession> | null;
    if (!value || typeof value.token !== 'string' || !/^[\w-]{43}$/.test(value.token)) return null;
    if (typeof value.code !== 'string' || typeof value.leaderboardEnabled !== 'boolean') return null;
    const code = parseQuizCode(value.code);
    return code ? { token: value.token, code, leaderboardEnabled: value.leaderboardEnabled,
      assignmentId: typeof value.assignmentId === 'string' && uuid.test(value.assignmentId) ? value.assignmentId : undefined } : null;
  } catch {
    return null;
  }
}

export function writeGuest(id: string, session: GuestSession) {
  sessions.set(id, session);
  try {
    sessionStorage.setItem(prefix + id, JSON.stringify(session));
  } catch {
    // The current SPA session still works if the browser blocks session storage.
  }
}

export function forgetGuest(id: string) {
  sessions.delete(id);
  try {
    sessionStorage.removeItem(prefix + id);
  } catch {
    // Storage access can be blocked by the browser.
  }
}

export function parsePlayerName(input: string): string | null {
  const name = input.trim();
  return name.length >= 2 && name.length <= 100 ? name : null;
}

export function hasAnswer(question: { selectedOptionId: string | null; answer?: TypedAnswer | null }) {
  return question.selectedOptionId !== null || Boolean(question.answer);
}

export function firstUnanswered(questions: { selectedOptionId: string | null; answer?: TypedAnswer | null }[]) {
  const index = questions.findIndex(question => !hasAnswer(question));
  return index < 0 ? Math.max(0, questions.length - 1) : index;
}

export function secondsRemaining(deadline: string | null, serverTime: string, elapsedMs: number) {
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((Date.parse(deadline) - Date.parse(serverTime) - elapsedMs) / 1000));
}

export function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return String(minutes).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
