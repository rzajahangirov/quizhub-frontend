import type { Page } from '../lib/teacher';

export type Mode = 'ASSESSMENT' | 'PRACTICE';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export const difficulties: Record<Difficulty, string> = { EASY: 'Asan', MEDIUM: 'Orta', HARD: 'Çətin' };
export type Visibility = 'UNLISTED' | 'PUBLIC' | 'CLASSROOM';
export type ReviewPolicy = 'IMMEDIATE' | 'AFTER_CLOSE' | 'NEVER';

export type CatalogQuiz = {
  id: string; code: string; title: string; category: string; description: string | null;
  difficulty: Difficulty; language: string; mode: Mode; questionCount: number;
  timeLimitSec: number | null; rankedEnabled: boolean; publishedAt: string;
  tags: string[]; rating: number | null; ratingCount: number; completedAttempts: number;
};

export type Profile = {
  alias: string; leaderboardOptIn: boolean; dailyGoalType: 'QUIZZES' | 'QUESTIONS'; dailyGoalValue: number;
};

export type AttemptSummary = {
  id: string; quizId: string; title: string; category: string; mode: Mode;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT' | 'ABANDONED';
  percent: number | null; finishedAt: string | null;
};

export type HistoryFilters = { classrooms: { id: string; title: string }[]; assignments: { id: string; classroomId: string; title: string }[] };
export type PersonalRecord = { quizId: string; attemptId: string; title: string; versionNumber: number; percent: number; finishedAt: string };

export type Progress = {
  completed: number; uniqueQuizzes: number; answered: number; correct: number;
  accuracy: number | null; average: number | null; practice: number; assessment: number;
  seconds: number; streak: number; goalProgress: number; passed: number; passEligible: number;
  categories: { category: string; completed: number; average: number }[];
  activity: { day: string; completed: number }[];
};

export type Dashboard = {
  profile: Profile; progress: Progress; recent: AttemptSummary[];
  active: AttemptSummary[]; recommended: CatalogQuiz[];
};

export const rankMetrics = {
  RANK_POINTS: 'Reytinq xalı', MOST_QUIZZES: 'Viktorina sayı', MOST_ANSWERED: 'Cavab sayı',
  MOST_CORRECT: 'Düzgün cavab sayı', BEST_ACCURACY: 'Dəqiqlik', BEST_AVERAGE: 'Orta nəticə',
} as const;
export const rankPeriods = {
  ALL_TIME: 'Bütün dövr', LAST_7_DAYS: 'Son 7 gün', LAST_30_DAYS: 'Son 30 gün', THIS_MONTH: 'Bu ay',
} as const;
export type RankMetric = keyof typeof rankMetrics;
export type RankPeriod = keyof typeof rankPeriods;
export type RankRow = { rank: number; alias: string; rankPoints: number; quizzes: number; answered: number; correct: number; accuracy: number; average: number };
export type Ranks = { metric: RankMetric; period: RankPeriod; asOf: string; periodStart: string | null; total: number; rows: RankRow[]; page: number; size: number };
export type OwnRank = { row: RankRow | null; reason: 'OPTED_OUT' | 'NO_CREDITS' | 'INSUFFICIENT_SAMPLE' | null };

export const questionTypes = {
  SINGLE_CHOICE: 'Tək seçim', MULTIPLE_CHOICE: 'Çox seçim', TRUE_FALSE: 'Doğru / yanlış',
  SHORT_ANSWER: 'Qısa cavab', NUMERIC: 'Ədədi cavab', MATCHING: 'Uyğunlaşdırma', ESSAY: 'Esse',
} as const;
export type QuestionType = keyof typeof questionTypes;
type QuestionBase = { text: string; points: number; difficulty: Difficulty; explanation: string | null; mediaId?: string };
export type TypedQuestion = QuestionBase & (
  | { type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE'; options: { text: string; correct: boolean }[] }
  | { type: 'SHORT_ANSWER'; acceptedAnswers: string[]; caseSensitive: boolean }
  | { type: 'NUMERIC'; target: number; tolerance: number; unit?: string }
  | { type: 'MATCHING'; pairs: { left: string; right: string }[] }
  | { type: 'ESSAY'; rubric: string; exemplar?: string }
);

export type TypedAnswer =
  | { type: 'SINGLE_CHOICE' | 'TRUE_FALSE'; optionId: string }
  | { type: 'MULTIPLE_CHOICE'; optionIds: string[] }
  | { type: 'SHORT_ANSWER' | 'ESSAY'; text: string }
  | { type: 'NUMERIC'; value: number }
  | { type: 'MATCHING'; pairs: Record<string, string> };
export type PracticeFeedback = { correct: boolean; explanation: string | null };
export type PlayerFields = {
  type?: QuestionType; points?: number; unit?: string; answer?: TypedAnswer | null; flagged?: boolean; mediaId?: string | null;
  feedback?: PracticeFeedback | null;
  left?: { id: string; text: string }[]; right?: { id: string; text: string }[];
};

export type ExpansionSettings = {
  visibility: Visibility; mode: Mode; difficulty: Difficulty; language: string; rankedEnabled: boolean;
  availableFrom: string | null; availableUntil: string | null; reviewPolicy: ReviewPolicy; closePolicy: 'SOFT' | 'HARD';
  passingPercent: number | null; attemptLimit: number | null; poolSize: number | null;
  integrityEnabled: boolean; ratingsEnabled: boolean; practiceFeedback?: boolean; tags: string[]; passwordRequired?: boolean;
};
export const defaultSettings: ExpansionSettings = {
  visibility: 'UNLISTED', mode: 'ASSESSMENT', difficulty: 'MEDIUM', language: 'AZ', rankedEnabled: false,
  availableFrom: null, availableUntil: null, reviewPolicy: 'IMMEDIATE', closePolicy: 'SOFT',
  passingPercent: null, attemptLimit: null, poolSize: null, integrityEnabled: false, ratingsEnabled: false, tags: [],
};

export type Bank = { id: string; name: string; description: string; revision: number; archived: boolean };
export type BankQuestion = { id: string; revision: number; question: TypedQuestion };
export type Classroom = { id: string; name: string; description: string; status: 'ACTIVE' | 'ARCHIVED'; joinPolicy: 'OPEN' | 'APPROVAL'; inviteCode: string | null; membership: Membership | null };
type Membership = 'PENDING' | 'ACTIVE' | 'REMOVED' | 'LEFT';
export type ClassroomMember = { id: string; alias: string; status: Membership };
export type Assignment = { id: string; classroomId: string; quizVersionId: string; title: string; instructions: string; status: 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED'; openAt: string | null; dueAt: string | null; lateUntil: string | null; attemptsAllowed: number; gradePolicy: 'BEST' | 'LATEST' };
export type Grade = { assignmentId: string; state: 'MISSING' | 'IN_PROGRESS' | 'PENDING' | 'FINAL' | 'EXCUSED'; percent: number | null; attempts: number; late: boolean };
export type GradeDetail = { grade: Grade; policy: Assignment['gradePolicy']; submissions: {
  id: string; status: string; gradingStatus: string; percent: number | null; earnedPoints: number | null;
  maxPoints: number | null; finishedAt: string | null; selected: boolean;
}[] };
export type Gradebook = { assignments: Pick<Assignment, 'id' | 'title'>[]; students: Page<{ id: string; alias: string; grades: Grade[] }> };
export type Notification = { id: string; type: string; resourceId: string | null; joinCode?: string | null; message: string; createdAt: string; readAt: string | null };
