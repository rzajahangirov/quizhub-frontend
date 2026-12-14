import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('same-origin login keeps the refresh cookie private and rotates it after reload', async ({ page, context, baseURL }) => {
  const email = randomUUID() + '@example.test';
  const password = 'Browser-fixture-' + randomUUID();
  const signup = await page.request.post('/api/v1/auth/register', { data: { name: 'Release test', email, password } });
  expect(signup.status()).toBe(201);

  await page.goto('/login');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(password);
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page).toHaveURL(/\/teacher$/);
  const cookie = (await context.cookies()).find(item => item.name === 'quizhub_refresh');
  expect(cookie).toBeDefined();
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Strict');
  expect(cookie?.path).toBe('/api/v1/auth');
  expect(cookie?.secure).toBe(new URL(baseURL!).protocol === 'https:');
  expect(await page.evaluate(() => document.cookie.includes('quizhub_refresh'))).toBe(false);

  const badOrigin = await page.request.post('/api/v1/auth/refresh', { headers: { Origin: 'https://untrusted.example.test' } });
  expect(badOrigin.status()).toBe(403);
  const refreshed = page.waitForResponse(response => response.url().endsWith('/api/v1/auth/refresh'));
  await page.reload();
  expect((await refreshed).status()).toBe(200);
  await expect(page).toHaveURL(/\/teacher$/);
  const rotated = (await context.cookies()).find(item => item.name === 'quizhub_refresh');
  expect(rotated).toBeDefined();
  expect(rotated?.value === cookie?.value).toBe(false);

  const logout = page.waitForResponse(response => response.url().endsWith('/api/v1/auth/logout'));
  await page.getByRole('button', { name: 'Çıxış' }).click();
  expect((await logout).status()).toBe(204);
  expect((await context.cookies()).some(item => item.name === 'quizhub_refresh')).toBe(false);
});
