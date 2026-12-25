import { expect, test } from '@playwright/test';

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
