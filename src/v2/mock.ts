import { operationMock } from './operations-mock';
import type { Bank, BankQuestion, CatalogQuiz, Profile, Progress, RankRow, TypedQuestion } from './model';

const sampleTime = '2026-12-12T10:00:00Z';
const quizzes: CatalogQuiz[] = [
  { id: 'a8defb01-2eaf-4eeb-9ad5-462f26a1f880', code: 'DEMOAZ01', title: 'Azərbaycan coğrafiyası', category: 'Coğrafiya',
    description: 'Məşq üçün paytaxtlar və çaylar.', difficulty: 'EASY', language: 'AZ', mode: 'PRACTICE',
    questionCount: 1, timeLimitSec: null, rankedEnabled: false, publishedAt: sampleTime, tags: ['coğrafiya'],
    rating: null, ratingCount: 0, completedAttempts: 8 },
  { id: 'cc116300-54d2-4da8-967a-77049f6a3202', code: 'DEMOEN02', title: 'Logic and patterns', category: 'Riyaziyyat',
    description: 'A sample assessment for exploring the catalog.', difficulty: 'MEDIUM', language: 'EN', mode: 'ASSESSMENT',
    questionCount: 5, timeLimitSec: 180, rankedEnabled: true, publishedAt: sampleTime, tags: ['logic'],
    rating: 4.7, ratingCount: 12, completedAttempts: 32 },
];
const zero: Progress = { completed: 0, uniqueQuizzes: 0, answered: 0, correct: 0, accuracy: null, average: null,
  practice: 0, assessment: 0, seconds: 0, streak: 0, goalProgress: 0, passed: 0, passEligible: 0, categories: [], activity: [] };
const ranks: RankRow[] = [
  { rank: 1, alias: 'MaviUlduz', rankPoints: 280, quizzes: 3, answered: 25, correct: 23, accuracy: 92, average: 93.33 },
  { rank: 2, alias: 'Məntiqçi', rankPoints: 247, quizzes: 3, answered: 27, correct: 24, accuracy: 88.89, average: 82.33 },
];
type Account = { id: string; name: string; email: string; role: 'STUDENT' | 'TEACHER' | 'SUPER_ADMIN' };
type Attempt = { id: string; code: string; owner: string | null; token: string; selected: string | null; complete: boolean; abandoned: boolean };
type State = {
  account: Account | null; users: Record<string, Account>; profiles: Record<string, Profile>;
  bookmarks: Record<string, string[]>; attempts: Attempt[];
  banks?: (Bank & { owner: string; questions: BankQuestion[] })[];
  bankImports?: Record<string, { bankId: string; questions: TypedQuestion[] }>;
};
const key = 'quizhub.mock.v2';
const testEmail = 'student@quizhub.test';

function load(): State {
  const saved = sessionStorage.getItem(key);
  if (saved) return JSON.parse(saved) as State;
  return { account: null, users: { [testEmail]: { id: 'fixture-student', name: 'Sınaq tələbəsi', email: testEmail, role: 'STUDENT' }, 'teacher@quizhub.test': { id: 'fixture-teacher', name: 'Sınaq müəllimi', email: 'teacher@quizhub.test', role: 'TEACHER' } },
    profiles: {}, bookmarks: {}, attempts: [] };
}

function success<T>(data: T, status = 200) {
  return status === 204 ? new Response(null, { status }) : Response.json({ data, message: 'OK' }, { status });
}
const failure = (status: number, code: string) => Response.json({ code, message: code }, { status });
function page<T>(items: T[], url: URL) {
  const pageNumber = Math.max(0, Number(url.searchParams.get('page') ?? 0));
  const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('size') ?? 20)));
  const totalPages = Math.ceil(items.length / pageSize);
  return { content: items.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize),
    pageNumber, pageSize, totalPages, totalElements: items.length, last: pageNumber + 1 >= totalPages };
}

const questionId = 'ea52eab6-b2e8-41ce-b7d3-99f73c050bcb';
const options = ['Bakı', 'Gəncə', 'Şuşa', 'Quba'].map((text, index) => ({ id: 'demo-option-' + index, text }));
const right = options[0].id;
function snapshot(attempt: Attempt) {
  const item = quizzes.find(quiz => quiz.code === attempt.code)!;
  return { attemptId: attempt.id, attemptToken: attempt.token, serverTime: new Date().toISOString(), expiresAt: null,
    quiz: { title: item.title, category: item.category, totalQuestions: 1, showLeaderboard: false },
    questions: [{ id: questionId, text: 'Azərbaycanın paytaxtı hansıdır?', position: 1, options, selectedOptionId: attempt.selected }],
    status: attempt.abandoned ? 'ABANDONED' : attempt.complete ? 'SUBMITTED' : 'IN_PROGRESS',
    answeredCount: attempt.selected ? 1 : 0, totalQuestions: 1 };
}
function result(attempt: Attempt) {
  const correct = attempt.selected === right;
  return { status: 'SUBMITTED', score: Number(correct), totalQuestions: 1, percent: correct ? 100 : 0,
    correctCount: Number(correct), incorrectCount: Number(!correct && Boolean(attempt.selected)),
    unansweredCount: Number(!attempt.selected), durationSec: 2,
    review: [{ questionId, text: 'Azərbaycanın paytaxtı hansıdır?', options, selectedOptionId: attempt.selected,
      correctOptionId: right, explanation: 'Bakı Azərbaycanın paytaxtıdır.', correct }] };
}
function attemptHistory(state: State) {
  return state.attempts.filter(item => item.owner && item.owner === state.account?.id).map(item => {
    const quiz = quizzes.find(quiz => quiz.code === item.code)!;
    return { id: item.id, quizId: quiz.id, title: quiz.title, category: quiz.category, mode: quiz.mode,
      status: snapshot(item).status, percent: item.complete ? result(item).percent : null, finishedAt: item.complete ? sampleTime : null };
  });
}

export async function mockRequest(path: string, init: RequestInit): Promise<Response> {
  const state = load();
  const checkpoint = () => sessionStorage.setItem(key, JSON.stringify(state));
  const url = new URL(path, 'http://mock.quizhub.test');
  const route = url.pathname;
  const method = init.method ?? 'GET';
  const data = typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
  const auth = new Headers(init.headers).get('Authorization')?.replace(/^Bearer /, '');
  const ownsSession = Boolean(state.account && auth === 'mock-' + state.account.id);

  if (route === '/auth/register/student' || route === '/auth/register') {
    const email = String(data.email).trim().toLowerCase();
    if (state.users[email]) return failure(409, 'DUPLICATE_EMAIL');
    const user: Account = { id: crypto.randomUUID(), email, name: String(data.name), role: route.endsWith('student') ? 'STUDENT' : 'TEACHER' };
    state.users[email] = user; checkpoint(); return success(user, 201);
  }
  if (route === '/auth/login' || route === '/auth/refresh') {
    if (route.endsWith('login')) state.account = state.users[String(data.email).trim().toLowerCase()] ?? null;
    if (!state.account) return failure(401, 'INVALID_CREDENTIALS');
    checkpoint(); return success({ user: state.account, accessToken: 'mock-' + state.account.id, expiresIn: 900 });
  }
  if (route === '/auth/logout') { state.account = null; checkpoint(); return success(null, 204); }

  const studentOnly = route.startsWith('/students/') || route.endsWith('/global/me');
  if (studentOnly && (!ownsSession || state.account?.role !== 'STUDENT')) return failure(ownsSession ? 403 : 401, 'ACCESS_DENIED');
  const history = attemptHistory(state);
  const completed = history.filter(item => item.status === 'SUBMITTED');
  const correct = completed.filter(item => item.percent === 100).length;
  const progress: Progress = completed.length ? { ...zero, completed: completed.length,
    uniqueQuizzes: new Set(completed.map(item => item.quizId)).size, answered: completed.length, correct,
    accuracy: 100 * correct / completed.length, average: 100 * correct / completed.length, practice: completed.length,
    seconds: completed.length * 2, streak: 1, goalProgress: completed.length,
    categories: [{ category: 'Coğrafiya', completed: completed.length, average: 100 * correct / completed.length }],
    activity: [{ day: sampleTime.slice(0, 10), completed: completed.length }] } : zero;
  const accountId = state.account?.id ?? '';
  const profile = state.profiles[accountId] ?? { alias: 'SınaqLəqəbi', leaderboardOptIn: false, dailyGoalType: 'QUIZZES', dailyGoalValue: 1 };

  if (route.startsWith('/question-banks')) {
    if (!ownsSession || state.account?.role !== 'TEACHER') return failure(403, 'ACCESS_DENIED');
    state.banks ??= [];
    const [id, part, questionId] = route.split('/').slice(2);
    const mine = state.banks.filter(bank => bank.owner === accountId);
    if (!id && method === 'GET') return success(page(mine.map(({ owner: _owner, questions: _questions, ...bank }) => bank), url));
    if (!id && method === 'POST') {
      const item = { id: crypto.randomUUID(), name: String(data.name), description: String(data.description), revision: 0, archived: false };
      state.banks.push({ ...item, owner: accountId, questions: [] });
      checkpoint(); return success(item, 201);
    }
    const item = mine.find(bank => bank.id === id);
    if (!item) return failure(404, 'NOT_FOUND');
    if (!part) {
      const { owner: _owner, questions: _questions, ...bank } = item;
      return success(bank);
    }
    if (part === 'import' && method === 'POST') {
      state.bankImports ??= {};
      if (questionId === 'preview' && init.body instanceof FormData) {
        const file = init.body.get('file');
        if (!(file instanceof File) || file.size > 2 * 1024 * 1024) return failure(422, 'INVALID_CSV');
        const lines = (await file.text()).trim().split(/\r?\n/).slice(1);
        const entries = lines.map(line => line.split(','));
        const valid = entries.length > 0 && entries.every(row => row.length === 9 && row[0] === 'SINGLE_CHOICE');
        const importId = crypto.randomUUID();
        if (valid) state.bankImports[importId] = { bankId: id, questions: entries.map(row => ({
          type: 'SINGLE_CHOICE', text: row[1], points: Number(row[2]), difficulty: 'MEDIUM', explanation: row[3],
          options: row.slice(4, 8).map((label, index) => ({ text: label, correct: index + 1 === Number(row[8]) })),
        })) };
        checkpoint();
        return success({ importId, valid, rows: entries.map((row, index) => ({ row: index + 2, text: row[1], errors: valid ? [] : ['CSV formatı uyğun deyil.'] })) });
      }
      const importId = String(data.importId);
      const preview = state.bankImports[importId];
      if (!preview || preview.bankId !== id) return failure(404, 'NOT_FOUND');
      item.questions.push(...preview.questions.map(question => ({ id: crypto.randomUUID(), revision: 0, question })));
      delete state.bankImports[importId]; checkpoint(); return success({ imported: preview.questions.length });
    }
    if (part === 'questions') {
      if (method === 'POST' && questionId === 'bulk-copy') {
        const target = mine.find(bank => bank.id === data.targetBankId && !bank.archived);
        const ids = Array.isArray(data.questionIds) ? data.questionIds : [];
        const found = item.questions.filter(row => ids.includes(row.id));
        if (!target || !ids.length || found.length !== ids.length) return failure(404, 'NOT_FOUND');
        target.questions.push(...found.map(row => ({ ...row, id: crypto.randomUUID(), revision: 0 })));
        checkpoint(); return success({ copied: found.length });
      }
      if (method === 'GET') return success(page(item.questions.filter(row =>
        (!url.searchParams.get('q') || row.question.text.toLowerCase().includes(url.searchParams.get('q')!.toLowerCase()))
        && (!url.searchParams.get('type') || row.question.type === url.searchParams.get('type'))), url));
      if (method === 'POST' && !questionId) {
        const row = { id: crypto.randomUUID(), revision: 0, question: data as TypedQuestion };
        item.questions.push(row); checkpoint(); return success(row, 201);
      }
      const row = item.questions.find(value => value.id === questionId);
      if (!row) return failure(404, 'NOT_FOUND');
      if (method === 'PUT') {
        if (row.revision !== data.revision) return failure(409, 'STALE_REVISION');
        row.question = data.question as TypedQuestion; row.revision++; checkpoint(); return success(row);
      }
      if (method === 'DELETE') {
        if (row.revision !== Number(url.searchParams.get('revision'))) return failure(409, 'STALE_REVISION');
        item.questions = item.questions.filter(value => value !== row);
        checkpoint(); return success(null, 204);
      }
    }
  }
  if (route === '/discover/categories') return success([...new Set(quizzes.map(item => item.category))]);
  if (route === '/discover/quizzes') {
    const search = url.searchParams.get('q')?.toLocaleLowerCase('az') ?? '';
    const duration = url.searchParams.get('duration');
    const type = url.searchParams.get('questionType');
    const chosen = quizzes.filter(item => (!search || [item.title, item.description ?? '', ...item.tags].join(' ').toLocaleLowerCase('az').includes(search))
      && ['category', 'difficulty', 'language', 'mode'].every(field =>
        !url.searchParams.get(field) || item[field as 'category'] === url.searchParams.get(field))
      && (!type || type === 'SINGLE_CHOICE' || (type === 'NUMERIC' && item.mode === 'ASSESSMENT'))
      && (!duration || duration === (item.timeLimitSec === null ? 'UNTIMED' : item.timeLimitSec <= 300 ? 'SHORT' : item.timeLimitSec <= 900 ? 'MEDIUM' : 'LONG'))
      && (!url.searchParams.get('tag') || item.tags.includes(url.searchParams.get('tag')!)));
    return success(page(chosen, url));
  }
  const detail = route.match(/^\/discover\/quizzes\/([^/]+)(?:\/(rating|reports))?$/);
  if (detail) {
    const item = quizzes.find(quiz => quiz.id === detail[1]);
    if (!item) return failure(404, 'NOT_FOUND');
    if (!detail[2] && method === 'GET') return success(item);
    if (!ownsSession || state.account?.role !== 'STUDENT') return failure(403, 'ACCESS_DENIED');
    if (detail[2] === 'reports') return success(null, 204);
    return completed.some(attempt => attempt.quizId === item.id) ? success({ rating: data.rating }) : failure(422, 'ATTEMPT_REQUIRED');
  }
  if (route === '/students/me/profile') {
    if (method === 'PATCH') { state.profiles[accountId] = data as Profile; checkpoint(); return success(data); }
    return success(profile);
  }
  if (route === '/students/me/dashboard') return success({ profile, progress, recent: completed, active: history.filter(item => item.status === 'IN_PROGRESS'), recommended: quizzes });
  if (route === '/students/me/progress') return success(progress);
  if (route === '/students/me/achievements') return success([{ code: 'FIRST_QUIZ', earnedAt: completed.length ? sampleTime : null }, { code: 'TEN_QUIZZES', earnedAt: null }]);
  if (route === '/students/me/records') {
    const best = new Map<string, typeof completed[number]>();
    for (const row of completed) if (!best.has(row.quizId) || (row.percent ?? 0) > (best.get(row.quizId)?.percent ?? 0)) best.set(row.quizId, row);
    return success(page([...best.values()].map(row => ({ ...row, attemptId: row.id, versionNumber: 1 })), url));
  }
  if (route === '/students/me/attempts') return success(page(history.filter(item =>
    !url.searchParams.has('classroomId') && !url.searchParams.has('assignmentId') &&
    (!url.searchParams.get('mode') || item.mode === url.searchParams.get('mode'))
    && (!url.searchParams.get('status') || item.status === url.searchParams.get('status'))), url));
  if (route === '/students/me/bookmarks') return success(page(quizzes.filter(quiz => state.bookmarks[accountId]?.includes(quiz.id)), url));
  if (route.startsWith('/students/me/bookmarks/')) {
    const id = route.split('/').at(-1)!;
    if (!quizzes.some(item => item.id === id)) return failure(404, 'NOT_FOUND');
    state.bookmarks[accountId] = [...new Set([...(state.bookmarks[accountId] ?? []).filter(item => item !== id), ...(method === 'PUT' ? [id] : [])])];
    checkpoint(); return success(null, 204);
  }
  if (route === '/leaderboards/global/me') return success({ row: null, reason: profile.leaderboardOptIn ? 'NO_CREDITS' : 'OPTED_OUT' });
  if (route === '/leaderboards/global') return success({ rows: ranks, metric: url.searchParams.get('metric'),
    period: url.searchParams.get('period'), asOf: sampleTime, periodStart: null, page: 0, size: 20, total: ranks.length });

  const join = route.match(/^(\/students\/me)?\/play\/([^/]+)(\/start)?$/);
  if (join) {
    const quiz = quizzes.find(item => item.code === join[2]);
    if (!quiz) return failure(404, 'NOT_FOUND');
    if (!join[3]) return success({ ...quiz, showLeaderboard: false });
    if (quiz.mode !== 'PRACTICE') return failure(503, 'MOCK_ASSESSMENT_NOT_CONFIGURED');
    const item: Attempt = { id: crypto.randomUUID(), code: quiz.code, owner: join[1] ? accountId : null,
      token: crypto.randomUUID().replaceAll('-', '') + 'demoProduct', selected: null, complete: false, abandoned: false };
    state.attempts.push(item); checkpoint(); return success(snapshot(item), 201);
  }
  const attemptRoute = route.match(/^(\/students\/me)?\/attempts\/([^/]+)(?:\/(.*))?$/);
  if (attemptRoute) {
    const item = state.attempts.find(attempt => attempt.id === attemptRoute[2]);
    if (!item || (attemptRoute[1] ? item.owner !== accountId : item.token !== auth)) return failure(404, 'NOT_FOUND');
    const action = attemptRoute[3];
    if (action === 'resume') return item.complete || item.abandoned ? failure(409, 'ATTEMPT_CLOSED')
      : success({ attemptId: item.id, attemptToken: item.token, code: item.code, showLeaderboard: false });
    if (action === 'result') return item.complete ? success(result(item)) : failure(409, 'IN_PROGRESS');
    if (action === 'submit') {
      if (!item.selected) return failure(422, 'ANSWERS_REQUIRED');
      item.complete = true; checkpoint(); return success(result(item));
    }
    if (action === 'presence' || action === 'events') return success(null, 204);
    if (action === 'abandon') { item.abandoned = true; checkpoint(); return success(null, 204); }
    if (action === 'answers/' + questionId && method === 'PUT') {
      if (item.complete || item.abandoned) return failure(409, 'ATTEMPT_CLOSED');
      const option = options.find(option => option.id === data.optionId);
      if (!option) return failure(422, 'INVALID_OPTION');
      item.selected = option.id; checkpoint(); return success({ saved: true, answeredCount: 1 });
    }
    if (!action) return success(snapshot(item));
  }
  return operationMock(url, method, data, ownsSession ? state.account : null, auth) ?? failure(503, 'MOCK_NOT_CONFIGURED');
}
