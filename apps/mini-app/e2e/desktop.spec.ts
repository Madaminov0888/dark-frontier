import { expect, test } from '@playwright/test';
import { autoplay } from './players';

test.use({ viewport: { width: 1200, height: 720 }, isMobile: false, hasTouch: false });

test('a computer gets the wide table, and a resized window keeps the match', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).click();
  await page.getByRole('button', { name: 'More players' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  const canvas = page.locator('#table canvas');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  const fills = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await expect(canvas).toHaveCount(1);
    // Everybody at the table, one's own place and the buttons are on screen. Read in one go, because
    // a large table is slow to draw without a graphics card.
    const boxes = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#phone, .foe, #mine, #hand, #act'), (node) => {
        const { left, top, right, bottom } = node.getBoundingClientRect();
        return { left, top, right, bottom };
      }),
    );
    expect(boxes).toHaveLength(8);
    expect(boxes[0]).toEqual({ left: 0, top: 0, right: width, bottom: height });
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(-4);
      expect(box.top).toBeGreaterThanOrEqual(-4);
      expect(box.right).toBeLessThanOrEqual(width + 4);
      expect(box.bottom).toBeLessThanOrEqual(height + 4);
    }
  };
  await fills(1200, 720);
  await expect(page.locator('html')).toHaveClass(/wide/);
  await fills(900, 600);
  await fills(700, 900);
  await expect(page.locator('html')).not.toHaveClass(/wide/);
  await fills(1300, 700);

  await page.getByRole('button', { name: 'Game menu' }).click();
  await page.getByRole('button', { name: 'Info book' }).click();
  await expect(page.locator('.shelf img').first()).toBeInViewport({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('the train, the shop, the event and large cards keep clear of each other', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Practice' }).click();
  await page.locator('.setup', { hasText: 'Expansions' }).click();
  for (const pack of ['High Noon', 'Gold Rush', 'The Great Train Robbery'])
    await page.getByRole('dialog').getByRole('checkbox', { name: pack }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#table canvas')).toBeVisible();
  await expect(page.locator('#market')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  const crossings = () =>
    page.evaluate(() => {
      const parts = Array.from(
        document.querySelectorAll('#train, #market, .event, .foe > img, .foe > .pips, .turned'),
      )
        .flatMap((node) =>
          node.matches('.turned')
            ? Array.from(node.children, (card) => ({ name: 'card', node: card }))
            : [{ name: node.id || node.className || 'portrait', node }],
        )
        .filter(({ node }) => getComputedStyle(node).visibility !== 'hidden')
        .map(({ name, node }) => ({ name, box: node.getBoundingClientRect() }));
      return parts.flatMap((a, i) =>
        parts
          .slice(i + 1)
          .filter(
            (b) =>
              Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 4 &&
              Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 4,
          )
          .map((b) => `${a.name} and ${b.name}`),
      );
    });
  expect(await crossings()).toEqual([]);

  // Until somebody's card has been shown large.
  await page.evaluate(autoplay);
  await expect(page.locator('.turned:not(.check)')).toBeVisible({ timeout: 150_000 });
  expect(await crossings()).toEqual([]);
});
