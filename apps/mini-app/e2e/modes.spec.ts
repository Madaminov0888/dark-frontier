import { expect, test } from '@playwright/test';

test('the host picks a mode, and the match is played by its rules', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open a room' }).tap();
  await page.getByLabel('Your name').fill('Ann');
  await page.getByRole('button', { name: 'Continue' }).tap();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^\+ ?Computer/ }).tap();

  await page.getByRole('button', { name: /^Mode: Classic/ }).tap();
  await page.getByRole('button', { name: 'Blood Feud' }).tap();
  await page.getByRole('button', { name: 'Play this' }).tap();
  await expect(page.getByRole('button', { name: /^Mode: Blood Feud/ })).toBeVisible();

  await page.getByRole('button', { name: 'I’m ready' }).tap();
  await page.getByRole('button', { name: 'Start game' }).tap();
  await expect(page.locator('#table canvas')).toBeVisible();
  // Everybody's gang is in the open.
  await expect(page.locator('.foe.sash-red, .foe.sash-blue')).toHaveCount(3);
  await page.getByRole('button', { name: 'Game menu' }).tap();
  await page.getByRole('button', { name: 'How Blood Feud works' }).tap();
  await expect(page.locator('.sheet')).toContainText('draws 2 cards');
  expect(errors).toEqual([]);
});
