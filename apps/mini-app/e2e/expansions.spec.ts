import { expect, test, type Page } from '@playwright/test';
import { autoplay, giveName, guest } from './players';

test('four phones finish a game with every expansion on', async ({ browser }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  const pages = await Promise.all(
    [
      { width: 390, height: 844 },
      { width: 360, height: 640 },
      { width: 412, height: 915 },
      { width: 375, height: 667 },
    ].map((size) => guest(browser, errors, size)),
  );
  const [host, ...others] = pages as [Page, ...Page[]];

  await host.goto('/');
  await host.getByRole('button', { name: 'Open a room' }).tap();
  await giveName(host, 'Ann');
  // In this mode hiding costs health, so the match cannot drag on.
  await host.getByRole('button', { name: /^Mode: Classic/ }).tap();
  await host.getByRole('button', { name: 'Last One Standing' }).tap();
  await host.getByRole('button', { name: 'Play this' }).tap();
  await host.locator('.setup', { hasText: 'Expansions' }).tap();
  const packs = host.getByRole('dialog').getByRole('checkbox');
  const count = await packs.count();
  expect(count).toBeGreaterThanOrEqual(8);
  for (let i = 0; i < count; i++) {
    await packs.nth(i).tap();
    await expect(packs.nth(i)).toBeChecked();
  }
  await host.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();

  const code = /Room (\w{4})/.exec(await host.locator('.code').innerText())?.[1] ?? '';
  for (const [i, page] of others.entries()) {
    await page.goto(`/?room=${code}`);
    await giveName(page, ['Ben', 'Cat', 'Dan'][i] ?? '');
  }
  for (const page of pages) await page.getByRole('button', { name: 'I’m ready' }).tap();
  await host.getByRole('button', { name: 'Start game' }).tap();
  for (const page of pages) {
    await expect(page.locator('#table canvas')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#train')).toBeVisible();
    await expect(page.locator('#market')).toBeVisible();
  }

  for (const page of pages) await page.evaluate(autoplay);
  for (const page of pages)
    await expect(page.locator('.results')).toBeVisible({ timeout: 240_000 });
  expect(errors).toEqual([]);
});
