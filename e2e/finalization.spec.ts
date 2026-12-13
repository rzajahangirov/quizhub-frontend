import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Real-API finalization scenarios. The backend allows five logins per IP per 15 minutes; this file uses exactly five.

const choices = ['Baku', 'Ganja', 'Sheki', 'Lankaran'].map((text, index) => ({ text, correct: index === 0 }));

async function signIn(page: Page, role: 'teacher' | 'student') {
  const email = 'final-' + randomUUID() + '@example.test';
  const pass = 'QuizHub-final-' + randomUUID();
  const signup = await page.request.post(role === 'student' ? '/api/v1/auth/register/student' : '/api/v1/auth/register',
    { data: { name: role === 'student' ? 'Final Learner' : 'Final Instructor', email, password: pass } });
  expect(signup.status()).toBe(201);
  return login(page, email, pass, role === 'student' ? /\/student$/ : /\/teacher$/);
}

async function login(page: Page, email: string, pass: string, home: RegExp) {
  await page.goto('/login');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(pass);
  const response = page.waitForResponse(r => r.url().endsWith('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  const result = await response;
  expect(result.status()).toBe(200);
  await expect(page).toHaveURL(home);
  return (await result.json()).data.accessToken as string;
}

async function api<T>(page: Page, token: string | null, method: string, path: string, data?: unknown) {
  const headers = token ? { authorization: 'Bearer ' + token } : undefined;
  const response = await page.request.fetch('/api/v1' + path, { method, data, headers });
  expect(response.ok(), method + ' ' + path + ' returned ' + response.status()).toBeTruthy();
  return response.status() === 204 ? undefined as T : (await response.json()).data as T;
}

async function makeQuiz(page: Page, token: string, title: string, items: object[], settings?: object) {
  const quiz = await api<{ id: string }>(page, token, 'POST', '/quizzes', { title, category: 'Finalization' });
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

/** Plays a classic quiz as a guest through the public API, choosing the option with the given text everywhere. */
async function guest(page: Page, code: string, pick: string) {
  const started = await api<{ attemptId: string; attemptToken: string; questions: { id: string; options: { id: string; text: string }[] }[] }>(
    page, null, 'POST', '/play/' + code + '/start', { playerName: 'Guest ' + pick });
  for (const question of started.questions) {
    const option = question.options.find(item => item.text === pick)!;
    await api(page, started.attemptToken, 'PUT', '/attempts/' + started.attemptId + '/answers/' + question.id, { optionId: option.id });
  }
  await api(page, started.attemptToken, 'POST', '/attempts/' + started.attemptId + '/submit');
}

// V2-004 and V2-021: the public catalog combines duration and question-type filters on published content, and the
// teacher compares two published versions and reads option counts over the questions actually presented.
test('catalog filters combine duration and type, and versions compare on real attempts', async ({ page, browser, baseURL }) => {
  const token = await signIn(page, 'teacher');
  const prefix = 'Final ' + randomUUID().slice(0, 8);
  const untimed = await makeQuiz(page, token, prefix + ' classic', [{ text: 'Choose Baku', options: choices }], { visibility: 'PUBLIC' });
  const medium = await makeQuiz(page, token, prefix + ' numeric', [{ type: 'NUMERIC', text: 'Two plus two', points: 1, target: 4, tolerance: 0 }],
    { visibility: 'PUBLIC', timeLimitSec: 600 });

  const visitor = await browser.newContext({ baseURL });
  try {
    const catalog = await visitor.newPage();
    await catalog.goto('/discover');
    await catalog.getByLabel('Axtar').fill(prefix);
    const filter = async (duration: string, type: string) => {
      await catalog.getByLabel('Vaxt limiti').selectOption(duration);
      await catalog.getByLabel('Sual tipi').selectOption(type);
      const response = catalog.waitForResponse(r => r.url().includes('/api/v1/discover/quizzes?') && r.request().method() === 'GET');
      await catalog.getByRole('button', { name: 'Axtar', exact: true }).click();
      expect((await response).status()).toBe(200);
    };
    await filter('UNTIMED', 'SINGLE_CHOICE');
    await expect(catalog.getByText(untimed.title, { exact: true })).toBeVisible();
    await expect(catalog.getByText(medium.title, { exact: true })).toHaveCount(0);
    await filter('MEDIUM', 'NUMERIC');
    await expect(catalog.getByText(medium.title, { exact: true })).toBeVisible();
    await expect(catalog.getByText(untimed.title, { exact: true })).toHaveCount(0);
    await filter('SHORT', 'NUMERIC');
    await expect(catalog.getByText(prefix, { exact: false })).toHaveCount(0);
  } finally {
    await visitor.close();
  }

  await guest(page, untimed.code, 'Baku');
  await guest(page, untimed.code, 'Ganja');
  const draft = await api<{ revision: number }>(page, token, 'POST', '/quizzes/' + untimed.id + '/draft');
  await api(page, token, 'POST', '/quizzes/' + untimed.id + '/publish', { revision: draft.revision });
  await guest(page, untimed.code, 'Baku');

  await page.goto('/teacher/quizzes/' + untimed.id + '/results');
  await page.getByLabel('Müqayisə ediləcək versiya').selectOption(untimed.versionId);
  await expect(page.getByRole('row', { name: /^Tamamlanmış cəhd 1 2$/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Orta faiz 100(\.0+)? 50(\.0+)?$/ })).toBeVisible();
  await page.getByText('Cavab variantlarının paylanması').click();
  await expect(page.getByText('1 təqdim edilib · 0 boş cavab')).toBeVisible();
  const baku = page.getByRole('listitem').filter({ hasText: 'Baku' });
  await expect(baku.getByText('1 / 1', { exact: true })).toBeVisible();
});

// V2-006 and V2-022: bank CSV preview and atomic import, then an explicit copy to another bank with new identities.
test('teacher imports CSV questions into a bank and copies them to another bank', async ({ page }) => {
  const token = await signIn(page, 'teacher');
  await page.goto('/teacher/question-bank');
  for (const name of ['Mənbə bankı', 'Hədəf bankı']) {
    await page.getByLabel('Bank adı').fill(name);
    await page.getByRole('button', { name: 'Bank yarat' }).click();
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Mənbə bankı' }).click();
  await page.getByText('Banka CSV idxalı').click();
  await page.getByLabel('Sual faylı').setInputFiles({ name: 'questions.csv', mimeType: 'text/csv',
    buffer: Buffer.from('type,text,points,explanation,option1,option2,option3,option4,correct\nSINGLE_CHOICE,Two plus two,2,,4,3,2,1,1\n') });
  await page.getByRole('button', { name: 'Faylı yoxla' }).click();
  await page.getByRole('button', { name: 'Banka əlavə et' }).click();
  await page.getByRole('checkbox', { name: 'Two plus two seç' }).check();
  await page.getByLabel('Hədəf bank').selectOption({ label: 'Hədəf bankı' });
  await page.getByRole('button', { name: 'Seçilənləri banka köçür (1)' }).click();
  await expect(page.getByRole('button', { name: 'Seçilənləri banka köçür (0)' })).toBeDisabled();
  await page.goto('/teacher/question-bank');
  await page.getByRole('link', { name: 'Hədəf bankı' }).click();
  await expect(page.getByRole('heading', { name: 'Two plus two' })).toBeVisible();

  const banks = await api<{ content: { id: string; name: string }[] }>(page, token, 'GET', '/question-banks');
  const ids = await Promise.all(['Mənbə bankı', 'Hədəf bankı'].map(async name => {
    const bank = banks.content.find(item => item.name === name)!;
    const items = await api<{ content: { id: string; question: { text: string } }[] }>(page, token, 'GET',
      '/question-banks/' + bank.id + '/questions');
    expect(items.content.map(item => item.question.text)).toEqual(['Two plus two']);
    return items.content[0].id;
  }));
  expect(ids[0]).not.toBe(ids[1]);
});

// V2-027: a learner report reaches the admin queue; hiding a public quiz removes it from the catalog and code join,
// notifies the owner, and reinstating restores it. Uses three logins and a synthetic admin on a disposable backend.
test('reported public quiz is resolved, hidden and reinstated by an admin', async ({ page, browser, baseURL }) => {
  const adminEmail = process.env.QUIZHUB_E2E_ADMIN_EMAIL;
  const adminPassword = process.env.QUIZHUB_E2E_ADMIN_PASSWORD;
  test.skip(!adminEmail || !adminPassword, 'Requires a synthetic admin account on the disposable backend');
  const token = await signIn(page, 'teacher');
  const quiz = await makeQuiz(page, token, '00 Moderated ' + randomUUID().slice(0, 8), [{ text: 'Choose Baku', options: choices }],
    { visibility: 'PUBLIC' });
  const catalogCount = async () => (await api<{ totalElements: number }>(page, null, 'GET',
    '/discover/quizzes?q=' + encodeURIComponent(quiz.title))).totalElements;
  expect(await catalogCount()).toBe(1);

  const learnerContext = await browser.newContext({ baseURL });
  const adminContext = await browser.newContext({ baseURL });
  try {
    const learner = await learnerContext.newPage();
    await signIn(learner, 'student');
    await learner.goto('/discover/' + quiz.id);
    await learner.getByLabel('Bildiriş səbəbi').selectOption('MISLEADING');
    const report = learner.waitForResponse(r => r.url().endsWith('/reports') && r.request().method() === 'POST');
    await learner.getByRole('button', { name: 'Məzmunu bildir' }).click();
    expect((await report).ok()).toBeTruthy();

    const admin = await adminContext.newPage();
    await login(admin, adminEmail!, adminPassword!, /\/admin$/);
    await admin.getByLabel('Bölmə').selectOption('reports');
    const reported = admin.locator('article').filter({ has: admin.getByRole('heading', { name: quiz.title + ' (MISLEADING)', exact: true }) });
    await reported.getByLabel('Səbəb').fill('Reviewed in browser test');
    await reported.getByRole('button', { name: 'Həll et' }).click();
    await expect(reported.getByText('RESOLVED')).toBeVisible();

    await admin.getByLabel('Bölmə').selectOption('quizzes');
    const listed = admin.locator('article').filter({ has: admin.getByRole('heading', { name: quiz.title, exact: true }) });
    await listed.getByLabel('Səbəb').fill('Misleading answer key');
    await listed.getByRole('button', { name: 'Gizlət' }).click();
    await expect(listed.getByText('HIDDEN', { exact: true })).toBeVisible();
    expect(await catalogCount()).toBe(0);
    expect((await page.request.get('/api/v1/play/' + quiz.code)).status()).toBe(404);
    const inbox = await api<{ page: { content: { type: string; resourceId: string }[] } }>(page, token, 'GET', '/notifications');
    expect(inbox.page.content.some(item => item.type === 'QUIZ_MODERATION_NOTICE' && item.resourceId === quiz.id)).toBeTruthy();

    await listed.getByLabel('Səbəb').fill('Answer key corrected');
    await listed.getByRole('button', { name: 'Bərpa et' }).click();
    await expect(listed.getByText('VISIBLE', { exact: true })).toBeVisible();
    expect(await catalogCount()).toBe(1);
  } finally {
    await learnerContext.close();
    await adminContext.close();
  }
});
