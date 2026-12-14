import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function signInTeacher(page: Page) {
  const email = 'browser-' + randomUUID() + '@example.com';
  const password = 'QuizHub-test-' + randomUUID().slice(0, 12);

  await page.goto('/register');
  await page.getByLabel('Ad', { exact: true }).fill('Browser Teacher');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(password);
  await page.getByRole('button', { name: 'Qeydiyyatdan keç' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(password);
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page.getByRole('heading', { name: 'Viktorinalarım' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Viktorinalarım' })).toBeVisible();
}

async function publishQuiz(page: Page, timed = false) {
  const title = timed ? 'Vaxt limitli viktorina' : 'Bakı viktorinası';
  await page.getByRole('button', { name: '+ Yeni viktorina' }).click();
  await page.getByLabel('Başlıq').fill(title);
  await page.getByLabel('Kateqoriya').fill('Coğrafiya');
  await page.getByRole('button', { name: 'Viktorina yarat' }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  if (timed) {
    await page.getByLabel('Vaxt limiti (saniyə)').fill('30');
    await page.getByLabel('Cavab icmalını göstər').uncheck();
  } else {
    await page.getByLabel('Lider cədvəlini göstər').check();
  }
  await page.getByRole('button', { name: 'Parametrləri saxla' }).click();
  await expect(page.getByRole('button', { name: '+ Sual əlavə et' })).toBeEnabled();

  await page.getByRole('button', { name: '+ Sual əlavə et' }).click();
  await page.getByLabel('Sual', { exact: true }).fill('Azərbaycanın paytaxtı haradır?');
  await page.getByLabel('İzah', { exact: true }).fill('Bakı Azərbaycanın paytaxtıdır.');
  for (const [letter, text] of [['A', 'Bakı'], ['B', 'Gəncə'], ['C', 'Şəki'], ['D', 'Lənkəran']]) {
    await page.getByLabel('Variant ' + letter).fill(text);
  }
  await page.getByRole('button', { name: 'Sualı saxla' }).click();
  if (!timed) {
    await page.getByRole('link', { name: 'Qaralamaya önbaxış' }).click();
    await expect(page.getByRole('heading', { name: 'Azərbaycanın paytaxtı haradır?' })).toBeVisible();
    await page.getByRole('radio', { name: 'Bakı' }).check();
    await expect(page.getByText('Bakı Azərbaycanın paytaxtıdır.')).toHaveCount(0);
    await page.getByRole('link', { name: '← Redaktor' }).click();
  }
  await page.getByRole('button', { name: 'Dərc et' }).click();
  await expect(page.getByRole('img', { name: 'Viktorinaya qoşulma QR kodu' })).toBeVisible();
  return page.getByLabel('Qoşulma linki').inputValue();
}

async function startPlaying(page: Page, link: string) {
  await page.goto(link);
  await page.getByLabel('İştirakçı adı').fill('Browser Guest');
  await page.getByRole('button', { name: 'Viktorinaya başla' }).click();
  await expect(page.getByRole('heading', { name: 'Azərbaycanın paytaxtı haradır?' })).toBeVisible();
}

test('teacher publishes a quiz and exports the resumed mobile guest attempt', async ({ page, browser, baseURL }, testInfo) => {
  await signInTeacher(page);
  const link = await publishQuiz(page);
  const editorUrl = page.url();
  const previewUrl = editorUrl.replace(/\/edit$/, '/preview');

  const guestContext = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  try {
    const guest = await guestContext.newPage();
    await guest.goto(previewUrl);
    await expect(guest).toHaveURL(/\/login$/);
    await guest.goto('/');
    const quizCode = new URL(link).pathname.split('/').at(-1) ?? '';
    await guest.getByLabel('Viktorina kodu').fill(quizCode);
    await guest.getByLabel('İştirakçı adı').fill('Browser Guest');
    await guest.getByRole('button', { name: 'Davam et' }).click();
    await expect(guest.getByLabel('İştirakçı adı')).toHaveValue('Browser Guest');
    await expect(guest.getByText('Adınız və xalınız açıq lider cədvəlində görünə bilər.')).toBeVisible();
    await guest.getByRole('button', { name: 'Viktorinaya başla' }).click();
    await expect(guest.getByRole('heading', { name: 'Azərbaycanın paytaxtı haradır?' })).toBeVisible();
    const privateUrl = guest.url();
    await expect(guest.getByText('Bakı Azərbaycanın paytaxtıdır.')).toHaveCount(0);
    const submit = guest.getByRole('button', { name: 'Nəticəni göstər' });
    await expect(submit).toBeDisabled();
    await guest.getByRole('radio', { name: 'Bakı' }).check();
    await expect(guest.getByText('Cavab saxlanıldı.')).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole('radio', { name: 'Bakı' })).toBeChecked();
    await guest.getByRole('button', { name: 'Tünd tema' }).click();
    await expect(guest.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await guest.screenshot({ path: testInfo.outputPath('guest-mobile.png'), fullPage: true });
    await submit.click();
    await expect(guest.getByRole('heading', { name: 'Nəticəniz' })).toBeVisible();
    await expect(guest.getByText('100%', { exact: true })).toBeVisible();
    await expect(guest.getByText('Bakı Azərbaycanın paytaxtıdır.')).toBeVisible();
    await expect(guest.getByRole('cell', { name: 'Browser Guest' })).toBeVisible();

    // Every page load rotates the refresh token. The guest page renders before that rotation finishes, and leaving
    // mid-rotation would replay the old token, which the backend treats as reuse and answers by revoking the session.
    const rotated = page.waitForResponse(response => response.url().endsWith('/api/v1/auth/refresh'));
    await page.goto(privateUrl);
    await expect(page.getByRole('heading', { name: 'Cəhd sessiyası tapılmadı' })).toBeVisible();
    expect((await rotated).status()).toBe(200);
    await page.goto(editorUrl);
    await page.getByRole('link', { name: 'Nəticələr' }).click();
    await expect(page.getByRole('cell', { name: 'Browser Guest' })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'CSV yüklə' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    expect(await readFile(await download.path(), 'utf8')).toContain('Browser Guest');
  } finally {
    await guestContext.close();
  }
});

test('server deadline finalizes unanswered questions and keeps answer review disabled', async ({ page, browser, baseURL }) => {
  await signInTeacher(page);
  const link = await publishQuiz(page, true);

  const guestContext = await browser.newContext({ baseURL });
  try {
    const guest = await guestContext.newPage();
    await startPlaying(guest, link);
    await expect(guest.getByRole('timer')).toBeVisible();
    await expect(guest.getByText('Vaxt bitdi. Saxlanılmış cavablar hesablandı.')).toBeVisible({ timeout: 37_000 });
    await expect(guest.getByText('0%', { exact: true })).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Cavabların icmalı' })).toHaveCount(0);
  } finally {
    await guestContext.close();
  }
});
