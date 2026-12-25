import { expect, test, type Page } from '@playwright/test';
import { autoplay, giveName, guest } from './players';

const playing = (page: Page) => page.locator('#table canvas');

test('two people play a duel, a third watches, and they play again', async ({ browser }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  const [ann, ben, cat] = (await Promise.all(
    [
      { width: 390, height: 844 },
      { width: 360, height: 640 },
      { width: 412, height: 915 },
    ].map((size) => guest(browser, errors, size)),
  )) as [Page, Page, Page];

  await ann.goto('/');
  await ann.getByRole('button', { name: 'Duel a friend' }).tap();
  await giveName(ann, 'Ann');
  const code = /Room (\w{4})/.exec(await ann.locator('.code').innerText())?.[1] ?? '';
  await ben.goto(`/?room=${code}`);
  await giveName(ben, 'Ben');
  await cat.goto(`/?room=${code}`);
  await giveName(cat, 'Cat');
  await expect(cat.getByText('The table is full.')).toBeVisible();

  // Nobody has to press start.
  for (const page of [ann, ben]) await page.getByRole('button', { name: 'I’m ready' }).tap();
  for (const page of [ann, ben]) await expect(page.locator('.faceoff')).toBeVisible();
  for (const page of [ann, ben, cat]) {
    await expect(playing(page)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.foe')).toHaveCount(1);
    await expect(page.locator('.faceoff')).toHaveCount(0);
    await expect(page.locator('.role-sheet')).toHaveCount(0);
  }

  // The opponent is whole on the table and does not cover the deck.
  for (const page of [ann, ben]) {
    const boxes = await page.evaluate(() =>
      ['#table', '.foe', '#deckb'].map((s) => {
        const box = document.querySelector(s)?.getBoundingClientRect();
        return { top: box?.top ?? 0, bottom: box?.bottom ?? 0 };
      }),
    );
    const [table, foe, deck] = boxes as [(typeof boxes)[0], (typeof boxes)[0], (typeof boxes)[0]];
    expect(foe.top).toBeGreaterThanOrEqual(table.top);
    expect(foe.bottom).toBeLessThanOrEqual(deck.top + 8);
  }

  for (const page of [ann, ben]) await page.evaluate(autoplay);
  // A long duel on a slow machine takes more than a minute and a half.
  for (const page of [ann, ben, cat])
    await expect(page.locator('.results')).toBeVisible({ timeout: 200_000 });
  await expect(ann.locator('.score')).toHaveText(/^(1 : 0|0 : 1)$/);

  await ann.getByRole('button', { name: 'Rematch' }).tap();
  await expect(ann.getByText('The duel starts when you are both ready')).toBeVisible();
  await ben.getByRole('button', { name: 'Rematch' }).tap();
  // A reload keeps the seat.
  for (const page of [ann, ben]) {
    await expect(playing(page)).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.locator('#hand')).toBeVisible();
    // Three tables drawn in software at once: the picture can take longer than the page.
    await expect(playing(page)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.faceoff')).toHaveCount(0);
  }

  // Leaving gives the duel away, and whoever watched takes the seat.
  await ben.getByRole('button', { name: 'Game menu' }).tap();
  await ben.getByRole('button', { name: 'Leave the game' }).tap();
  await ben.locator('.sheet').getByRole('button', { name: 'Leave', exact: true }).tap();
  await expect(ann.getByRole('heading', { name: 'You win the duel' })).toBeVisible();
  await ann.getByRole('button', { name: 'Back to the room' }).tap();
  await expect(ann.locator('.seats')).toContainText('Cat');
  expect(errors).toEqual([]);
});

test('a practice lobby can switch to a duel and back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).tap();
  await page.getByRole('button', { name: 'Duel', exact: true }).tap();
  await expect(page.locator('.seats li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Full table' }).tap();
  // Four players and the place to add one more.
  await expect(page.locator('.seats li')).toHaveCount(5);
  await page.getByRole('button', { name: 'Duel', exact: true }).tap();
  await page.getByRole('button', { name: 'Start the duel' }).tap();
  await expect(playing(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.foe')).toHaveCount(1);
});

test('a duel can use an expansion and one of our own modes made for 2', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).tap();
  const pick = async (mode: string) => {
    await page.getByRole('button', { name: /^Mode:/ }).tap();
    await page.getByRole('button', { name: mode, exact: true }).tap();
    await page.getByRole('button', { name: 'Play this' }).tap();
  };
  await pick('Blood Feud');
  await expect(page.getByText('Mode: Blood Feud')).toBeVisible();
  await page.getByRole('button', { name: 'Duel', exact: true }).tap();
  await expect(page.getByText('Mode: Classic')).toBeVisible();
  await expect(page.locator('.seats li')).toHaveCount(2);

  await page.getByRole('button', { name: /^Mode:/ }).tap();
  await expect(page.getByRole('button', { name: 'Blood Feud', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close' }).tap();
  await pick('Last One Standing');
  await page.getByRole('button', { name: /^Expansions/ }).tap();
  await page.getByRole('checkbox', { name: 'Dodge City' }).tap();
  await page.getByRole('button', { name: 'Close' }).tap();
  await expect(page.locator('button', { hasText: 'Expansions' })).toContainText('Dodge City');
  await page.getByRole('button', { name: 'Start the duel' }).tap();
  await expect(playing(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.foe')).toHaveCount(1);
});
