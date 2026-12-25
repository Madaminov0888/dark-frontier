import { expect, test } from '@playwright/test';

test('practice starts a game with its PixiJS table and no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dark Frontier' })).toBeVisible();
  await page.getByRole('button', { name: 'Practice' }).tap();
  // The number of players and the time are set in the lobby.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'More players' }).tap();
  await expect(page.locator('.seats li')).toHaveCount(7);
  await page.getByRole('button', { name: '30 s' }).tap();
  await page.getByRole('button', { name: 'Start game' }).tap();
  await expect(page.locator('#table canvas')).toBeVisible();
  await expect(page.locator('.foe')).toHaveCount(6);
  // The clock is still full, because the role comes first.
  await expect(page.getByRole('timer')).toHaveAccessibleName('30 seconds left');
  await page.getByRole('button', { name: 'Got it' }).tap();
  await expect(page.getByRole('timer')).toHaveAccessibleName(/^(30|2\d) seconds left$/);

  // Tapping a card selects it, and tapping the table puts it back.
  const card = page.locator('#hand .card').last();
  // Taps on the hand wait while somebody picks from a General Store, so tap again after that.
  await expect(async () => {
    await card.tap({ position: { x: 60, y: 110 } });
    await expect(card).toHaveAttribute('aria-pressed', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await page.locator('#table').tap({ position: { x: 200, y: 150 } });
  await expect(card).toHaveAttribute('aria-pressed', 'false');

  // The info book opens from a card in the hand.
  await page
    .getByRole('button', { name: /^More about/ })
    .last()
    .tap();
  await expect(page.getByRole('dialog', { name: 'Info book' })).toContainText('Good to know');
  expect(errors).toEqual([]);
});

test('the Worker serves the API beside the app', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ status: 'ok', environment: 'local' });

  const deepLink = await request.get('/room/example', { headers: { accept: 'text/html' } });
  expect(await deepLink.text()).toContain('<div id="root">');
});
