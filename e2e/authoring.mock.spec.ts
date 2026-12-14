import { expect, test } from '@playwright/test';

test('teacher creates a bank, authors a numeric question and edits its tolerance', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-poçt').fill('teacher@quizhub.test');
  await page.getByLabel('Parol').fill('fixture-only-passphrase');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page).toHaveURL(/\/teacher$/);
  await page.getByRole('link', { name: 'Sual bankı' }).click();
  await page.getByLabel('Bank adı').fill('Riyaziyyat bankı');
  await page.getByRole('button', { name: 'Bank yarat' }).click();
  await page.getByRole('link', { name: 'Riyaziyyat bankı' }).click();
  await page.getByRole('button', { name: 'Yeni sual' }).click();
  await page.getByLabel('Sual tipi').selectOption('NUMERIC');
  await page.getByLabel('Sual', { exact: true }).fill('Diametri 10 olan çevrənin uzunluğu nədir?');
  await page.getByLabel('Düzgün dəyər').fill('31.4159');
  await page.getByLabel('Xəta payı').fill('0.03');
  await page.getByLabel('Xal', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Sualı saxla' }).click();
  await expect(page.getByText('Ədədi cavab · 4 xal')).toBeVisible();
  await page.getByRole('button', { name: 'Redaktə et' }).click();
  await expect(page.getByLabel('Xəta payı')).toHaveValue('0.03');
  await page.getByLabel('Xəta payı').fill('0.01');
  await page.getByRole('button', { name: 'Sualı saxla' }).click();
  await page.getByRole('button', { name: 'Redaktə et' }).click();
  await expect(page.getByLabel('Xəta payı')).toHaveValue('0.01');
});
