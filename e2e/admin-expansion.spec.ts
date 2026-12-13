import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(password);
  const response = page.waitForResponse(result => result.url().endsWith('/api/v1/auth/login'));
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  return response;
}

test('admin suspends and restores access while teacher and guest routes remain isolated', async ({ page, browser, baseURL }) => {
  const adminEmail = process.env.QUIZHUB_E2E_ADMIN_EMAIL;
  const adminPassword = process.env.QUIZHUB_E2E_ADMIN_PASSWORD;
  test.skip(!adminEmail || !adminPassword, 'Requires a synthetic admin account on the disposable backend');
  const email = randomUUID() + '@example.test';
  const password = 'Fixture-' + randomUUID();
  const name = '00 Suspension ' + randomUUID().slice(0, 8);
  const otherContext = await browser.newContext({ baseURL });
  try {
    const teacher = await otherContext.newPage();
    const signup = await teacher.request.post('/api/v1/auth/register', { data: { name, email, password } });
    expect(signup.status()).toBe(201);
    const original = await login(teacher, email, password);
    expect(original.status()).toBe(200);
    const authorization = 'Bearer ' + (await original.json()).data.accessToken;
    expect((await teacher.request.get('/api/v1/admin/users', { headers: { authorization } })).status()).toBe(403);
    await teacher.goto('/admin');
    await expect(teacher.getByText('Bu bölmə üçün icazəniz yoxdur.')).toBeVisible();
    await expect(teacher.getByLabel('Bölmə')).toHaveCount(0);
    expect((await login(page, adminEmail!, adminPassword!)).status()).toBe(200);
    await expect(page).toHaveURL(/\/admin$/);
    await page.getByLabel('Bölmə').selectOption('users');
    const user = page.locator('article').filter({ has: page.getByRole('heading', { name, exact: true }) });
    await user.getByLabel('Səbəb').fill('Synthetic suspension test');
    await user.getByRole('button', { name: 'Hesabı dayandır' }).click();
    await expect(user.getByText('TEACHER · SUSPENDED')).toBeVisible();
    expect((await teacher.request.get('/api/v1/quizzes', { headers: { authorization } })).status()).toBe(401);
    expect((await login(teacher, email, password)).status()).toBe(401);

    await user.getByLabel('Səbəb').fill('Synthetic restoration test');
    await user.getByRole('button', { name: 'Aktivləşdir' }).click();
    await expect(user.getByText('TEACHER · ACTIVE')).toBeVisible();
    expect((await teacher.request.get('/api/v1/quizzes', { headers: { authorization } })).status()).toBe(401);
    expect((await login(teacher, email, password)).status()).toBe(200);
    await expect(teacher).toHaveURL(/\/teacher$/);
  } finally {
    await otherContext.close();
  }
});
