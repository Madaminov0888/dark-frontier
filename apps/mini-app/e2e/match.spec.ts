import { expect, test, type Page } from '@playwright/test';
import { autoplay, giveName, guest } from './players';

test('four phones join one room and finish a whole game', async ({ browser }) => {
  test.setTimeout(360_000);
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
  const code = /Room (\w{4})/.exec(await host.locator('.code').innerText())?.[1] ?? '';

  const [byCode, ...byLink] = others as [Page, ...Page[]];
  await byCode.goto('/');
  await byCode.getByRole('button', { name: 'Join with a code' }).tap();
  await byCode.getByLabel('Room code').fill(code.toLowerCase());
  await byCode.getByRole('button', { name: 'Join', exact: true }).tap();
  await giveName(byCode, 'Ben');
  for (const [i, page] of byLink.entries()) {
    await page.goto(`/?room=${code}`);
    await giveName(page, ['Cat', 'Dan'][i] ?? '');
  }

  await expect(host.locator('.seats li')).toHaveCount(6);
  for (const page of pages) await page.getByRole('button', { name: 'I’m ready' }).tap();
  await host.getByRole('button', { name: 'Start game' }).tap();
  // Four tables drawn in software at once can take longer than the usual five seconds.
  for (const page of pages)
    await expect(page.locator('#table canvas')).toBeVisible({ timeout: 20_000 });

  // The Sheriff is public. Every other role is hidden from the rest of the table.
  for (const page of pages) await expect(page.locator('.foe .badge, .role svg')).not.toHaveCount(0);
  await expect(host.locator('.foe')).toHaveCount(3);

  // Everybody starts with their own role, and no clock runs until the last of them has read it.
  const titles = await Promise.all(
    pages.map((page) => page.locator('.role-sheet h3').innerText({ timeout: 20_000 })),
  );
  expect(titles.toSorted()).toEqual(['Outlaw', 'Outlaw', 'Renegade', 'Sheriff']);
  for (const [i, page] of pages.entries())
    await expect(page.getByText('Only you can see this.')).toHaveCount(
      titles[i] === 'Sheriff' ? 0 : 1,
    );
  for (const page of pages) await page.getByRole('button', { name: 'Got it' }).tap();
  for (const page of pages) await expect(page.locator('.role-sheet')).toHaveCount(0);

  for (const page of pages) await page.evaluate(autoplay);

  // A reload comes straight back to the same seat.
  await byCode.waitForTimeout(3_000);
  await byCode.reload();
  await expect(byCode.locator('#hand, .results')).toBeVisible({ timeout: 20_000 });
  await byCode.evaluate(autoplay);

  for (const page of pages)
    await expect(page.locator('.results')).toBeVisible({ timeout: 270_000 });
  await expect(host.locator('.roster li')).toHaveCount(4);

  await host.getByRole('button', { name: 'Back to the room' }).tap();
  await expect(host.getByRole('button', { name: 'I’m ready' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the room carries on when the host leaves, and a latecomer watches', async ({ browser }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  const size = { width: 390, height: 844 };
  const pages = await Promise.all(['Ann', 'Ben', 'Cat'].map(() => guest(browser, errors, size)));
  const [first, second, late] = pages as [Page, Page, Page];

  await first.goto('/');
  await first.getByRole('button', { name: 'Open a room' }).tap();
  await giveName(first, 'Ann');
  const code = /Room (\w{4})/.exec(await first.locator('.code').innerText())?.[1] ?? '';
  await second.goto(`/?room=${code}`);
  await giveName(second, 'Ben');
  await expect(first.locator('.news')).toHaveText(/Ben joined the room/);

  // Only the host can add computer players.
  await expect(second.getByRole('button', { name: /Computer/ })).toHaveCount(0);
  await first.getByRole('button', { name: 'Leave room' }).tap();
  await first.locator('.sheet').getByRole('button', { name: 'Leave room' }).tap();
  await expect(second.locator('.news').getByText('are the host now')).toBeVisible();
  for (let i = 0; i < 3; i++) await second.getByRole('button', { name: /^\+ ?Computer/ }).tap();
  await second.getByRole('button', { name: 'I’m ready' }).tap();
  await second.getByRole('button', { name: 'Start game' }).tap();
  await expect(second.locator('#table canvas')).toBeVisible();

  await late.goto(`/?room=${code}`);
  await giveName(late, 'Cat');
  await expect(late.locator('#act')).toContainText('You are watching.');
  await expect(late.locator('.foe')).toHaveCount(3);
  await expect(late.locator('.role-sheet')).toHaveCount(0);
  // No face-up hand card and no way to look at a role.
  await expect(late.locator('#hand button')).toHaveCount(0);
  await expect(late.getByRole('button', { name: 'Your role' })).toHaveCount(0);
  await expect(second.locator('.news')).toHaveText(/Cat came to watch/);
  await expect(second.getByRole('button', { name: '1 watching' })).toBeVisible();
  expect(errors).toEqual([]);
});
