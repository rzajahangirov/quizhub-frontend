import { expect, test } from '@playwright/test';

test('student signs up, discovers and completes a mock practice quiz on mobile', async ({ page }) => {
  await page.goto('/student/register');
  await expect(page.getByText('Sınaq rejimi', { exact: false })).toBeVisible();
  await page.getByLabel('Ad', { exact: true }).fill('Yeni tələbə');
  await page.getByLabel('E-poçt').fill('new-learner@quizhub.test');
  await page.getByLabel('Parol').fill('fixture-only-passphrase');
  await page.getByRole('button', { name: 'Qeydiyyatdan keç' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('E-poçt').fill('new-learner@quizhub.test');
  await page.getByLabel('Parol').fill('fixture-only-passphrase');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page.getByRole('heading', { name: 'Tələbə paneli' })).toBeVisible();
  await page.getByRole('link', { name: 'Kəşf et' }).click();
  await page.getByLabel('Axtar', { exact: true }).fill('Azərbaycan');
  await page.getByRole('button', { name: 'Axtar', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Logic and patterns' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Azərbaycan coğrafiyası' }).click();
  await page.getByRole('button', { name: 'Seçilmişlərə əlavə et' }).click();
  await expect(page.getByText('Viktorina seçilmişlərə əlavə edildi.')).toBeVisible();
  await page.getByRole('link', { name: 'Məşqə başla' }).click();
  await page.getByRole('button', { name: 'Viktorinaya başla' }).click();
  await page.getByRole('radio', { name: 'Bakı' }).check();
  await page.getByRole('button', { name: 'Nəticəni göstər' }).click();
  await expect(page.getByText('100%', { exact: true })).toBeVisible();
  await page.goto('/student/history');
  await expect(page.getByText('Azərbaycan coğrafiyası')).toBeVisible();
  await page.goto('/teacher');
  await expect(page.getByRole('alert')).toContainText('icazəniz yoxdur');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('global fixture renders server order and metric sample hint', async ({ page }) => {
  await page.goto('/leaderboard');
  const rows = page.getByRole('table').getByRole('row');
  await expect(rows.nth(1)).toContainText('MaviUlduz');
  await page.getByRole('radiogroup', { name: 'Metrik' }).getByRole('radio', { name: 'Dəqiqlik' }).click();
  await expect(page.getByText('Minimum 3 viktorina və 20 cavab.')).toBeVisible();
});
