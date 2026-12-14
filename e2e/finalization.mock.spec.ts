import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function teacher(page: Page) {
  await page.goto('/login');
  await page.getByLabel('E-poçt').fill('teacher@quizhub.test');
  await page.getByLabel('Parol').fill('fixture-only-passphrase');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page).toHaveURL(/\/teacher$/);
}

test('catalog combines duration and question type', async ({ page }) => {
  await page.goto('/discover');
  await page.getByLabel('Vaxt limiti').selectOption('UNTIMED');
  await page.getByLabel('Sual tipi').selectOption('SINGLE_CHOICE');
  await page.getByRole('button', { name: 'Axtar', exact: true }).click();
  await expect(page.getByText('Azərbaycan coğrafiyası', { exact: true })).toBeVisible();
  await expect(page.getByText('Logic and patterns', { exact: true })).toHaveCount(0);
});

test('teacher previews a CSV and copies the imported question to a chosen bank', async ({ page }) => {
  await teacher(page);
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
});

test('teacher compares version statistics and inspects selection counts', async ({ page }) => {
  await teacher(page);
  await page.goto('/teacher/quizzes/mock-teacher-quiz/results');
  await page.getByLabel('Müqayisə ediləcək versiya').selectOption('mock-previous');
  await expect(page.getByRole('row', { name: 'Orta faiz 60 40' })).toBeVisible();
  await page.getByText('Cavab variantlarının paylanması').click();
  await expect(page.getByText('5 təqdim edilib · 1 boş cavab')).toBeVisible();
  await expect(page.getByRole('list').getByText('3 / 5', { exact: true })).toBeVisible();
});
