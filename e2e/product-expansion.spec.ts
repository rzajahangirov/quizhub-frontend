import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const choices = ['Baku', 'Ganja', 'Sheki', 'Lankaran'].map((text, index) => ({ text, correct: index === 0 }));
const password = () => 'QuizHub-browser-' + randomUUID();

async function signIn(page: Page, role: 'teacher' | 'student') {
  const email = 'v2-' + randomUUID() + '@example.test';
  const pass = password();
  await page.goto(role === 'student' ? '/student/register' : '/register');
  await page.getByLabel('Ad', { exact: true }).fill(role === 'student' ? 'QuizHub Learner' : 'QuizHub Instructor');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(pass);
  const signup = page.waitForResponse(r => /\/api\/v1\/auth\/register(?:\/student)?$/.test(r.url()) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Qeydiyyatdan keç' }).click();
  expect((await signup).status()).toBe(201);
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(pass);
  const response = page.waitForResponse(r => r.url().endsWith('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  const login = await response;
  expect(login.status()).toBe(200);
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
  return (await login.json()).data.accessToken as string;
}

async function api<T>(page: Page, token: string, method: string, path: string, data?: unknown) {
  const response = await page.request.fetch('/api/v1' + path, { method, data, headers: { authorization: 'Bearer ' + token } });
  expect(response.ok(), method + ' ' + path + ' returned ' + response.status()).toBeTruthy();
  return response.status() === 204 ? undefined as T : (await response.json()).data as T;
}

async function makeQuiz(page: Page, token: string, title: string, items: object[], settings?: object) {
  const quiz = await api<{ id: string }>(page, token, 'POST', '/quizzes', { title, category: 'Browser test' });
  const path = '/quizzes/' + quiz.id;
  let revision = 0;
  if (settings) {
    revision = (await api<{ revision: number }>(page, token, 'PATCH', path + '/draft', { ...settings, revision })).revision;
  }
  for (const item of items) {
    revision = (await api<{ revision: number }>(page, token, 'POST', path + '/draft/questions', { ...item, revision })).revision;
  }
  const published = await api<{ code: string; versionId: string }>(page, token, 'POST', path + '/publish', { revision });
  return { ...published, id: quiz.id, title };
}

async function verifyAiAuthoring(page: Page, teacherToken: string) {
  const quiz = await api<{ id: string }>(page, teacherToken, 'POST', '/quizzes', { title: 'AI browser fixture', category: 'Browser test' });
  let relayConfigured = false;
  await page.route('**/api/v1/ai/capabilities', async route => {
    await route.fulfill(relayConfigured
      ? { json: { data: { configured: true, purposes: ['TOPIC', 'DOCUMENT'] } } }
      : { status: 503, json: { code: 'STAGING_RELAY_NOT_CONFIGURED' } });
  });
  const id = randomUUID();
  let submissions = 0;
  await page.route('**/api/v1/ai/jobs', async route => {
    submissions++;
    expect(route.request().postDataJSON()).toMatchObject({ topic: 'Algebra', count: 2, types: ['NUMERIC'] });
    await route.fulfill({ status: 201, json: { data: { id, status: 'PENDING', suggestions: [], errorCode: null } } });
  });
  let polls = 0;
  const suggestions = [
    { type: 'NUMERIC', text: 'What is 6 times 7?', points: 1, target: 42, tolerance: 0 },
    { type: 'NUMERIC', text: 'What is 6 times 6?', points: 1, target: 36, tolerance: 0 },
  ];
  await page.route('**/api/v1/ai/jobs/' + id, async route => {
    await route.fulfill(++polls === 1
      ? { status: 504, json: { code: 'STAGING_UPSTREAM_TIMEOUT' } }
      : { json: { data: { id, status: 'SUCCEEDED', suggestions, errorCode: null } } });
  });
  await page.goto('/teacher/quizzes/' + quiz.id + '/edit');
  await page.locator('summary').filter({ hasText: 'AI ilə sual hazırla' }).click();
  await expect(page.getByText('Saytın API bağlantısı konfiqurasiya edilməyib.')).toBeVisible();
  await expect(page.getByText('AI provayderi konfiqurasiya edilməyib.')).toHaveCount(0);
  relayConfigured = true;
  await page.getByRole('button', { name: 'Yenidən yoxla' }).click();
  await page.getByLabel('Mövzu').fill('Algebra');
  await page.getByLabel('Sual sayı').fill('2');
  await page.getByRole('combobox', { name: 'Tip', exact: true }).selectOption('NUMERIC');
  await page.getByRole('button', { name: 'Təklif al' }).click();
  await expect(page.getByText('QuizHub API vaxtında cavab vermədi.', { exact: false })).toBeVisible();
  await expect(page.getByText(suggestions[0].text, { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(submissions).toBe(1);
  await page.getByRole('button', { name: 'Qaralamaya əlavə et' }).first().click();
  await expect(page.getByRole('button', { name: 'Əlavə olundu' })).toBeDisabled();
  await page.getByRole('button', { name: 'Qaralamaya əlavə et' }).click();
  await expect(page.getByRole('heading', { name: 'Suallar (2)' })).toBeVisible();
}

async function verifyAiAdvice(page: Page) {
  await page.route('**/api/v1/ai/capabilities', route => route.fulfill({
    json: { data: { configured: true, purposes: ['ANALYTICS_ADVICE'] } },
  }));
  const id = randomUUID();
  await page.route(url => url.pathname === '/api/v1/ai/advice/analytics', async route => {
    expect(new URL(route.request().url()).searchParams.get('async')).toBe('true');
    await route.fulfill({ status: 202, json: { data: { id, status: 'RUNNING', advice: null, errorCode: null } } });
  });
  const advice = 'Növbəti dərsdə oxşar tapşırıqdan istifadə edin.';
  await page.route('**/api/v1/ai/advice/jobs/' + id, route => route.fulfill({
    json: { data: { id, status: 'SUCCEEDED', advice, errorCode: null } },
  }));
  await page.locator('summary').filter({ hasText: 'Süni intellektlə analitika tövsiyəsi' }).click();
  await page.getByRole('button', { name: 'Tövsiyə hazırla' }).click();
  await expect(page.getByText(advice, { exact: true })).toBeVisible();
  await page.unroute('**/api/v1/ai/capabilities');
}

test('mobile student completes a typed ranked quiz, with opt-in, privacy and exported reports', async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const teacherToken = await signIn(page, 'teacher');
  const title = 'Ranked Browser ' + randomUUID().slice(0, 8);
  const quiz = await makeQuiz(page, teacherToken, title, [
    { type: 'NUMERIC', text: 'Enter the value 42', points: 4, target: 42, tolerance: 0 },
    ...[1, 2, 3, 4].map(index => ({ text: 'Choose Baku ' + index, options: choices })),
  ], { visibility: 'PUBLIC', rankedEnabled: true, reviewPolicy: 'NEVER', passingPercent: 75 });
  const studentContext = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  try {
    const learner = await studentContext.newPage();
    const studentToken = await signIn(learner, 'student');
    const alias = 'Ranked-' + randomUUID().slice(0, 8);
    await api(learner, studentToken, 'PATCH', '/students/me/profile', { alias, leaderboardOptIn: true, dailyGoalType: 'QUIZZES', dailyGoalValue: 1 });
    await learner.goto('/discover/' + quiz.id);
    await expect(learner.getByRole('heading', { name: title })).toBeVisible();
    await learner.getByRole('link', { name: 'Viktorinaya qoşul' }).click();
    await learner.getByRole('button', { name: 'Viktorinaya başla' }).click();
    await expect(learner.getByRole('heading', { name: 'Enter the value 42' })).toBeVisible();
    const attemptPath = new URL(learner.url()).pathname;
    await learner.getByRole('spinbutton').fill('42');
    await learner.getByRole('button', { name: 'Cavabı saxla' }).click();
    await expect(learner.getByText('Cavab saxlanıldı.')).toBeVisible();
    await learner.reload();
    await expect(learner.getByRole('heading', { name: 'Choose Baku 1' })).toBeVisible();
    for (let index = 1; index <= 4; index++) {
      await expect(learner.getByRole('heading', { name: 'Choose Baku ' + index })).toBeVisible();
      await learner.getByRole('radio', { name: 'Baku' }).check();
      const next = learner.getByRole('button', { name: index < 4 ? 'Növbəti sual' : 'Nəticəni göstər' });
      await expect(next).toBeEnabled();
      await next.click();
    }
    await expect(learner.getByRole('heading', { name: 'Nəticəniz' })).toBeVisible();
    await expect(learner.getByText('8 / 8')).toBeVisible();
    await expect(learner.getByRole('heading', { name: 'Cavabların icmalı' })).toHaveCount(0);
    const foreign = await page.request.get('/api/v1/attempts/' + attemptPath.split('/').at(-1), { headers: { authorization: 'Bearer ' + teacherToken } });
    expect(foreign.status()).toBe(403);
    expect((await learner.request.get('/api/v1/admin/overview', { headers: { authorization: 'Bearer ' + studentToken } })).status()).toBe(403);
    await learner.goto('/leaderboard');
    await expect(learner.getByRole('rowheader', { name: alias })).toBeVisible();
    expect(await learner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await api(learner, studentToken, 'PATCH', '/students/me/profile', { alias, leaderboardOptIn: false, dailyGoalType: 'QUIZZES', dailyGoalValue: 1 });
    await learner.reload();
    await expect(learner.getByRole('rowheader', { name: alias })).toHaveCount(0);
    // The tester states the backend's AI setup; a configured provider is billed, so no generation call is made then.
    const expectAi = process.env.QUIZHUB_E2E_EXPECT_AI ?? 'unavailable';
    expect(['unavailable', 'configured']).toContain(expectAi);
    const provider = await api<{ configured: boolean; purposes: string[] }>(page, teacherToken, 'GET', '/ai/capabilities');
    if (expectAi === 'configured') {
      expect(provider.configured).toBe(true);
      expect(provider.purposes).toEqual(expect.arrayContaining(['TOPIC', 'DOCUMENT', 'ANALYTICS_ADVICE', 'GRADING_ADVICE']));
    } else {
      expect(provider.configured).toBe(false);
      const unavailable = await page.request.post('/api/v1/ai/jobs', {
        headers: { authorization: 'Bearer ' + teacherToken },
        data: { topic: 'Algebra', count: 1, language: 'EN', difficulty: 'EASY', types: ['NUMERIC'] },
      });
      expect(unavailable.status()).toBe(503);
      expect((await unavailable.json()).code).toBe('AI_NOT_CONFIGURED');
      const advice = await page.request.post('/api/v1/ai/advice/analytics', {
        headers: { authorization: 'Bearer ' + teacherToken }, data: { quizId: quiz.id, versionId: quiz.versionId },
      });
      expect(advice.status()).toBe(503);
      expect((await advice.json()).code).toBe('AI_NOT_CONFIGURED');
    }

    const activity = await makeQuiz(page, teacherToken, 'Practice browser ' + randomUUID().slice(0, 8), [
      { text: 'Which city is the capital?', explanation: 'Baku is the capital.', options: choices },
    ], { mode: 'PRACTICE', visibility: 'PUBLIC', practiceFeedback: true });
    await learner.goto('/play/' + activity.code);
    await learner.getByRole('button', { name: 'Viktorinaya başla' }).click();
    await learner.getByRole('radio', { name: 'Baku' }).check();
    await expect(learner.getByText('Düzgün cavab. Baku is the capital.')).toBeVisible();
    await expect(learner.getByRole('radio', { name: 'Ganja' })).toBeDisabled();
    await learner.reload();
    await expect(learner.getByText('Düzgün cavab. Baku is the capital.')).toBeVisible();

    const csvQuiz = await api<{ id: string }>(page, teacherToken, 'POST', '/quizzes', { title: 'CSV browser test', category: 'Import' });
    await page.goto('/teacher/quizzes/' + csvQuiz.id + '/edit');
    await page.locator('summary').filter({ hasText: /^CSV idxalı$/ }).click();
    const csv = Buffer.from('type,text,points,explanation,option1,option2,option3,option4,correct\nSINGLE_CHOICE,Imported browser item,1,,A,B,C,D,1\n');
    await page.getByLabel('Sual faylı').setInputFiles({ name: 'questions.csv', mimeType: 'text/csv', buffer: csv });
    await page.getByRole('button', { name: 'Faylı yoxla' }).click();
    const importer = page.getByRole('heading', { name: 'CSV idxalı' }).locator('..');
    await importer.getByRole('button', { name: 'Qaralamaya əlavə et' }).click();
    await expect(importer.getByRole('button', { name: 'Qaralamaya əlavə et' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Imported browser item$/ })).toBeVisible();

    await page.goto('/teacher/quizzes/' + quiz.id + '/results');
    await page.getByText('Geniş statistika və filtrlənmiş ixrac', { exact: true }).click();
    for (const [extension, signature] of [['xlsx', 'PK'], ['pdf', '%PDF']]) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: extension.toUpperCase() + ' yüklə' }).click(),
      ]);
      expect(download.suggestedFilename()).toMatch(new RegExp('\\.' + extension + '$'));
      expect((await readFile(await download.path())).subarray(0, signature.length).toString()).toBe(signature);
    }
    await test.step('AI analytics advice is read from the submitted background job', () => verifyAiAdvice(page));
    await test.step('AI authoring recovers from relay errors and saves both suggestions', () => verifyAiAuthoring(page, teacherToken));
  } finally {
    await studentContext.close();
  }
});

test('student assignment flows through pending essay, owner grading and the gradebook', async ({ page, browser, baseURL }) => {
  const teacherToken = await signIn(page, 'teacher');
  const quiz = await makeQuiz(page, teacherToken, 'Essay browser ' + randomUUID().slice(0, 6), [
    { type: 'ESSAY', text: 'Explain the experiment', points: 10, rubric: 'Connect the result to the evidence.' },
  ], { visibility: 'CLASSROOM', reviewPolicy: 'IMMEDIATE' });
  const room = await api<{ id: string; inviteCode: string }>(page, teacherToken, 'POST', '/classrooms',
    { name: 'Research group', joinPolicy: 'APPROVAL' });
  const context = await browser.newContext({ baseURL });
  try {
    const student = await context.newPage();
    await signIn(student, 'student');
    await student.goto('/student/classrooms');
    await student.getByLabel('Dəvət kodu').fill(room.inviteCode);
    await student.getByRole('button', { name: 'Sinfə qoşul' }).click();
    await expect(student.getByText('Müəllimin təsdiqi gözlənilir.')).toBeVisible();
    await expect(student.locator('code')).toHaveCount(0);
    await page.goto('/teacher/classrooms/' + room.id);
    await page.getByRole('button', { name: 'Təsdiqlə' }).click();
    const assignment = await api<{ id: string }>(page, teacherToken, 'POST', '/classrooms/' + room.id + '/assignments',
      { title: 'Evidence assignment', quizVersionId: quiz.versionId, attemptsAllowed: 1, gradePolicy: 'BEST' });
    await api(page, teacherToken, 'POST', '/assignments/' + assignment.id + '/publish');
    await student.reload();
    await student.getByRole('link', { name: 'Evidence assignment' }).click();
    await student.getByRole('button', { name: 'Cəhdə başla' }).click();
    const autosave = student.waitForResponse(response => /\/api\/v1\/attempts\/[^/]+\/answers\//.test(response.url())
      && response.request().method() === 'PUT');
    await student.getByRole('textbox', { name: 'Cavab' }).fill('The evidence supports the result.');
    expect((await autosave).status()).toBe(200);
    await expect(student.getByText('Cavab saxlanıldı.')).toBeVisible();
    await student.getByRole('button', { name: 'Nəticəni göstər' }).click();
    await expect(student.getByText('Müəllimin qiymətləndirməsi gözlənilir.')).toBeVisible();
    const resultUrl = student.url();

    await page.goto('/teacher/grading');
    await expect(page.getByText('The evidence supports the result.')).toBeVisible();
    await page.getByRole('spinbutton').fill('7.5');
    await page.getByRole('textbox', { name: 'Rəy' }).fill('Strong evidence');
    await page.getByRole('button', { name: 'Qiyməti saxla' }).click();
    await expect(page.getByText('Bu statusda cavab yoxdur.')).toBeVisible();
    await page.goto('/teacher/classrooms/' + room.id);
    const grade = page.getByRole('button', { name: /Evidence assignment · qiymət təfərrüatı/ });
    await expect(grade).toHaveText('75%');
    await grade.click();
    await expect(page.getByText(/Jurnala daxil edilib/)).toBeVisible();
    for (const [format, magic] of [['xlsx', 'PK'], ['pdf', '%PDF']]) {
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: format.toUpperCase() + ' yüklə' }).click();
      const download = await downloadPromise;
      expect((await readFile(await download.path())).subarray(0, magic.length).toString()).toBe(magic);
    }
    await student.goto(resultUrl);
    await expect(student.getByRole('heading', { name: 'Nəticəniz' })).toBeVisible();
    await expect(student.getByText('75%', { exact: true })).toBeVisible();
    await expect(student.getByText('Strong evidence')).toBeVisible();
    await student.goto('/notifications');
    await student.getByRole('link', { name: 'Cəhdinizin qiyməti hazırdır.' }).click();
    await expect(student.getByRole('heading', { name: 'Cəhdin nəticəsi' })).toBeVisible();
    await student.goto('/student/history');
    // A label that wraps a <select> also contains the option texts, so match the combobox by accessible name.
    await student.getByRole('combobox', { name: 'Sinif', exact: true }).selectOption(room.id);
    await student.getByRole('combobox', { name: 'Tapşırıq', exact: true }).selectOption(assignment.id);
    const filtered = student.getByRole('listitem').filter({ hasText: quiz.title });
    await expect(filtered).toHaveCount(1);
    await expect(filtered.getByText('75%', { exact: true })).toBeVisible();
    await expect(filtered.getByRole('link', { name: 'Nəticə və cavablar' })).toBeVisible();
    const liveQuiz = await makeQuiz(page, teacherToken, 'Invitation browser', [{ text: 'Choose Baku', options: choices }]);
    const session = await api<{ id: string; pin: string }>(page, teacherToken, 'POST', '/live/sessions',
      { quizVersionId: liveQuiz.versionId, maxParticipants: 2, roundTimeSec: 60, reviewEnabled: true });
    await page.goto('/teacher/live/' + session.id);
    await page.getByLabel('Canlı oyuna dəvət ediləcək sinif').selectOption(room.id);
    await page.getByRole('button', { name: 'Dəvət göndər' }).click();
    await expect(page.getByText('1 yeni dəvət göndərildi.')).toBeVisible();
    await page.getByRole('button', { name: 'Dəvət göndər' }).click();
    await expect(page.getByText('Yeni dəvət göndərilmədi.')).toBeVisible();
    await student.goto('/notifications');
    await student.getByRole('link', { name: 'You are invited to a live quiz.' }).click();
    await expect(student).toHaveURL(new RegExp('/live/' + session.pin + '$'));
  } finally {
    await context.close();
  }
});

test('live quiz with two guests preserves answers across reconnect and persists podium', async ({ page, browser, baseURL }) => {
  const teacher = await signIn(page, 'teacher');
  const quiz = await makeQuiz(page, teacher, 'Live browser ' + randomUUID().slice(0, 8), [{ text: 'Capital?', options: choices }]);
  const session = await api<{ id: string; pin: string }>(page, teacher, 'POST', '/live/sessions',
    { quizVersionId: quiz.versionId, maxParticipants: 2, roundTimeSec: 60, reviewEnabled: true });
  const first = await browser.newContext({ baseURL });
  const second = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 }, isMobile: true });
  try {
    const alice = await first.newPage();
    const bob = await second.newPage();
    await page.goto('/teacher/live/' + session.id);
    for (const [guest, name] of [[alice, 'Browser Alice'], [bob, 'Browser Bob']] as const) {
      await guest.goto('/live/' + session.pin);
      await guest.getByLabel('İştirakçı adı').fill(name);
      await guest.getByRole('button', { name: 'Qoşul' }).click();
      await expect(guest.getByRole('status')).toContainText('Gözləmə otağı');
    }
    await expect(page.getByRole('status')).toContainText('2 iştirakçı');
    await page.getByRole('button', { name: 'Başla', exact: true }).click();
    await alice.getByRole('radio', { name: 'Baku' }).click();
    await bob.getByRole('radio', { name: 'Ganja' }).click();
    await expect(page.getByText('2 cavab qəbul edilib')).toBeVisible();
    await alice.reload();
    await expect(alice.getByText('Cavab qəbul edildi.')).toBeVisible();
    await page.getByRole('button', { name: 'Turu bağla' }).click();
    await page.getByRole('button', { name: 'Nəticəni göstər' }).click();
    await page.getByRole('button', { name: 'Yekunlaşdır' }).click();
    await expect(alice.getByText('Yekun nəticə · 2 iştirakçı', { exact: true })).toBeVisible();
    await expect(alice.getByText('Browser Alice · 1 xal')).toBeVisible();
    await expect(bob.getByText('Browser Bob · 0 xal')).toBeVisible();
  } finally {
    await first.close();
    await second.close();
  }
});
