import { expect, test, type Browser, type Page } from '@playwright/test';

/** Plays by itself, the way a hasty person would: shoots whenever it can and takes every hit. */
function autoplay(): void {
  const click = (selector: string) => {
    const node = document.querySelector<HTMLButtonElement>(`${selector}:not(:disabled)`);
    node?.click();
    return node !== null;
  };
  let tried = 0;
  let turn = '';
  setInterval(() => {
    if (document.querySelector('.results')) return;
    if (document.querySelector('.sheet')) {
      if (!click('.sheet .list .btn')) click('.sheet [aria-label="Close"]');
      return;
    }
    if (document.querySelector('.spread')) {
      if (!click('#act .btn.main')) click('.spread button');
      return;
    }
    if (document.querySelector('#deckb.beat')) {
      click('#deckb');
      return;
    }
    // The turn clock is part of the line, so it is left out here.
    const status = (document.querySelector('#status')?.textContent ?? '').replace(/\d+ s$/, '');
    if (status !== turn) tried = 0;
    turn = status;
    if (/play|discard/.test(status) && status.startsWith('Your turn')) {
      if (document.querySelector('.card.sel')) {
        if (document.querySelector('#act em')?.textContent.startsWith('Tap a player')) {
          if (click('.foe.aim')) return;
        } else if (click('#act .btn.main')) return;
        click('.card.sel');
        return;
      }
      const cards = document.querySelectorAll<HTMLButtonElement>('#hand .card');
      const next = cards[tried++];
      if (next) {
        next.click();
        return;
      }
      tried = 0;
    }
    click('#act .btn.main');
  }, 60);
}

async function guest(browser: Browser, errors: string[], size: { width: number; height: number }) {
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return page;
}

async function giveName(page: Page, name: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Continue' }).tap();
}

test('four phones join one room and finish a whole game', async ({ browser }) => {
  test.setTimeout(180_000);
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
  // Four tables start at once here, drawn without a graphics card, so the first picture takes a while.
  for (const page of pages)
    await expect(page.locator('#table canvas')).toBeVisible({ timeout: 30_000 });

  // The Sheriff is public. Every other role is hidden from the rest of the table.
  for (const page of pages) await expect(page.locator('.foe .badge, .role svg')).not.toHaveCount(0);
  await expect(host.locator('.foe')).toHaveCount(3);

  for (const page of pages) await page.evaluate(autoplay);

  // A reload comes straight back to the same seat.
  await byCode.waitForTimeout(3_000);
  await byCode.reload();
  await expect(byCode.locator('#hand, .results')).toBeVisible();
  await byCode.evaluate(autoplay);

  for (const page of pages)
    await expect(page.locator('.results')).toBeVisible({ timeout: 150_000 });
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
  // No face-up hand card and no way to look at a role.
  await expect(late.locator('#hand button')).toHaveCount(0);
  await expect(late.getByRole('button', { name: 'Your role' })).toHaveCount(0);
  await expect(second.locator('.news')).toHaveText(/Cat came to watch/);
  await expect(second.getByRole('button', { name: '1 watching' })).toBeVisible();
  expect(errors).toEqual([]);
});
