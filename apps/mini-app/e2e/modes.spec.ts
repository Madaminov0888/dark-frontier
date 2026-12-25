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
  await expect(page.locator('.role-sheet h3')).toHaveText(/^(Red|Blue) Sash$/);
  await page.getByRole('button', { name: 'Got it' }).tap();
  await page.getByRole('button', { name: 'Game menu' }).tap();
  await page.getByRole('button', { name: 'How Blood Feud works' }).tap();
  await expect(page.locator('.sheet')).toContainText('draws 2 cards');
  expect(errors).toEqual([]);
});

test('practice seats 8 players once an expansion allows it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).tap();
  await page.locator('.setup', { hasText: 'Expansions' }).tap();
  await page.getByRole('checkbox', { name: 'Dodge City' }).tap();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'More players' }).tap();
  await expect(page.locator('.seats li')).toHaveCount(8);
  await page.getByRole('button', { name: 'Start game' }).tap();
  await expect(page.locator('.foe')).toHaveCount(7);
  // The rules of the match wait behind the player's role.
  await expect(page.locator('.role-sheet')).toBeVisible();
});
