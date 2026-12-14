import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function login(page: Page, role: 'teacher' | 'student') {
  await page.goto('/login');
  await page.getByLabel('E-poçt').fill(role + '@quizhub.test');
  await page.getByLabel('Parol').fill('fixture-only-passphrase');
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
}

test('classroom approval isolates invite and shows published assignment to the enrolled student', async ({ page, context }) => {
  await login(page, 'teacher');
  await page.goto('/teacher/classrooms');
  await page.getByLabel('Sinif adı').fill('Dərnək');
  await page.getByLabel('Qoşulma').selectOption('APPROVAL');
  await page.getByRole('button', { name: 'Sinif yarat' }).click();
  await expect(page.getByRole('heading', { name: 'Dərnək' })).toBeVisible();
  const invite = await page.locator('code').textContent();
  expect(invite).toBeTruthy();
  const student = await context.newPage();
  await login(student, 'student');
  await student.goto('/student/classrooms');
  await student.getByLabel('Dəvət kodu').fill(invite!);
  await student.getByRole('button', { name: 'Sinfə qoşul' }).click();
  await expect(student.getByText('Müəllimin təsdiqi gözlənilir.')).toBeVisible();
  await expect(student.locator('code')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Təsdiqlə' }).click();
  await page.getByText('Tapşırıq yarat', { exact: true }).click();
  await page.getByLabel('Başlıq').fill('Həftəlik tapşırıq');
  await page.getByRole('combobox', { name: 'Viktorina', exact: true }).selectOption('mock-teacher-quiz');
  await page.getByRole('combobox', { name: 'Dərc olunmuş versiya', exact: true }).selectOption('mock-version');
  await page.getByRole('button', { name: 'Qaralama yarat' }).click();
  await page.getByRole('link', { name: 'Həftəlik tapşırıq' }).click();
  await page.getByRole('button', { name: 'Dərc et', exact: true }).click();
  await student.reload();
  await student.getByRole('link', { name: 'Həftəlik tapşırıq' }).click();
  await expect(student.getByText('Təhvil verilməyib')).toBeVisible();
});

test('host and guest see live state via polling and the guest reconnects', async ({ page, context }) => {
  await login(page, 'teacher');
  await page.goto('/teacher/live');
  await page.getByRole('combobox', { name: 'Viktorina', exact: true }).selectOption('mock-teacher-quiz');
  await page.getByRole('combobox', { name: 'Versiya', exact: true }).selectOption('mock-version');
  await page.getByRole('button', { name: 'Sessiya yarat' }).click();
  const link = page.getByRole('link', { name: /\/live\/[0-9]/ });
  await expect(link).toBeVisible();
  const guest = await context.newPage();
  await guest.goto((await link.getAttribute('href'))!);
  await guest.getByLabel('İştirakçı adı').fill('Sınaq iştirakçısı');
  await guest.getByRole('button', { name: 'Qoşul' }).click();
  await expect(guest.getByText(/Gözləmə otağı/)).toBeVisible();
  await page.getByRole('button', { name: 'Başla', exact: true }).click();
  await guest.getByRole('radio', { name: 'Bakı' }).click();
  await expect(guest.getByText('Cavab qəbul edildi.')).toBeVisible();
  await guest.reload();
  await expect(guest.getByText('Cavab qəbul edildi.')).toBeVisible();
  await expect(page.getByText('1 cavab qəbul edilib', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Turu bağla' }).click();
  await expect(page.getByRole('button', { name: 'Nəticəni göstər' })).toBeVisible();
  await page.getByRole('button', { name: 'Nəticəni göstər' }).click();
  await expect(guest.getByRole('heading', { name: 'Sıralama' })).toBeVisible();
});
