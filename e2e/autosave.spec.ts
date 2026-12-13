import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

// V2-010 against the real API: text answers autosave once typing pauses, the last edit wins, navigation waits for
// the save, and the saved text survives a reload. Uses one login (the teacher, through the API).

async function api<T>(request: APIRequestContext, token: string, method: string, path: string, data?: unknown) {
  const response = await request.fetch('/api/v1' + path, { method, data, headers: { authorization: 'Bearer ' + token } });
  expect(response.ok(), method + ' ' + path + ' returned ' + response.status()).toBeTruthy();
  return (await response.json()).data as T;
}

test('typed answers autosave after a pause, keep the last edit and hold navigation until saved', async ({ page }) => {
  const email = 'autosave-' + randomUUID() + '@example.test';
  const password = 'QuizHub-autosave-' + randomUUID();
  expect((await page.request.post('/api/v1/auth/register', { data: { name: 'Autosave Instructor', email, password } })).status()).toBe(201);
  const login = await page.request.post('/api/v1/auth/login', { data: { email, password } });
  expect(login.status()).toBe(200);
  const token = (await login.json()).data.accessToken as string;
  const quiz = await api<{ id: string }>(page.request, token, 'POST', '/quizzes', { title: 'Autosave ' + randomUUID().slice(0, 6), category: 'Autosave' });
  let revision = 0;
  for (const text of ['Name the capital', 'Name the largest lake']) {
    revision = (await api<{ revision: number }>(page.request, token, 'POST', '/quizzes/' + quiz.id + '/draft/questions',
      { type: 'SHORT_ANSWER', text, points: 1, acceptedAnswers: ['Baku'], revision })).revision;
  }
  const published = await api<{ code: string }>(page.request, token, 'POST', '/quizzes/' + quiz.id + '/publish', { revision });

  const saves: string[] = [];
  page.on('request', request => {
    if (request.method() === 'PUT' && /\/api\/v1\/attempts\/[^/]+\/answers\//.test(request.url())) {
      saves.push(JSON.parse(request.postData() ?? '{}').text);
    }
  });
  await page.goto('/play/' + published.code);
  await page.getByLabel('İştirakçı adı').fill('Autosave Guest');
  await page.getByRole('button', { name: 'Viktorinaya başla' }).click();
  const answer = page.getByRole('textbox', { name: 'Cavab' });
  const next = page.getByRole('button', { name: 'Növbəti sual' });

  const firstSave = page.waitForResponse(r => /\/answers\//.test(r.url()) && r.request().method() === 'PUT');
  await answer.pressSequentially('Baku', { delay: 80 });
  await expect(next).toBeDisabled();
  expect((await firstSave).status()).toBe(200);
  await expect(page.getByText('Cavab saxlanıldı.')).toBeVisible();
  await expect(next).toBeEnabled();
  expect(saves).toEqual(['Baku']);

  const secondSave = page.waitForResponse(r => /\/answers\//.test(r.url()) && r.request().method() === 'PUT');
  await answer.pressSequentially(' city', { delay: 80 });
  await expect(next).toBeDisabled();
  expect((await secondSave).status()).toBe(200);
  await expect(next).toBeEnabled();
  expect(saves).toEqual(['Baku', 'Baku city']);

  // A reload resumes at the first unanswered question; the saved text is still on the first one.
  await page.reload();
  await expect(page.getByText('1 / 2 cavab saxlanılıb')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Name the largest lake' })).toBeVisible();
  await page.getByRole('button', { name: 'Əvvəlki sual' }).click();
  await expect(page.getByRole('heading', { name: 'Name the capital' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Cavab' })).toHaveValue('Baku city');
  expect(saves).toEqual(['Baku', 'Baku city']);
});
