import { expect, type Browser, type Page } from '@playwright/test';

/** Plays by itself, the way a hasty person would: shoots whenever it can and takes every hit. */
export function autoplay(): void {
  const click = (selector: string) => {
    const node = document.querySelector<HTMLButtonElement>(`${selector}:not(:disabled)`);
    node?.click();
    return node !== null;
  };
  let tried = 0;
  let paid = 0;
  let turn = '';
  const timer = setInterval(() => {
    // One match only, so that a rematch is not played to its end while a test looks at it.
    if (document.querySelector('.results')) {
      clearInterval(timer);
      return;
    }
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
    // Something asks for cards of one's own first. Whoever has none that fit steps back.
    if (document.querySelector('#act .btn.main:disabled')) {
      const spare = document.querySelectorAll<HTMLButtonElement>('#hand .card:not(.sel)');
      if (spare.length > 0 && paid++ < 12) spare[Math.floor(Math.random() * spare.length)]?.click();
      else if (click('#act .btn:not(.main)')) paid = 0;
      return;
    }
    paid = 0;
    // The turn clock is part of the line, so it is left out here.
    const status = (document.querySelector('#status')?.textContent ?? '').replace(/\d+ s$/, '');
    if (status !== turn) tried = 0;
    turn = status;
    if (/play|discard/.test(status) && status.startsWith('Your turn')) {
      if (tried === 0 && !document.querySelector('.card.sel') && Math.random() < 0.3)
        if (click('#train.open')) return;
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

export async function guest(
  browser: Browser,
  errors: string[],
  size: { width: number; height: number },
) {
  // Several tables on one machine without a graphics card are too slow to draw every bit of dust.
  const context = await browser.newContext({
    viewport: size,
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return page;
}

export async function giveName(page: Page, name: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Continue' }).tap();
}

/** Closes the role sheet. On a slow machine its 20 seconds can be over first, and it closes by itself. */
export async function readRole(page: Page) {
  const button = page.getByRole('button', { name: 'Got it' });
  // Longer than the sheet stays open, so a tap that is still waiting then has lost its button.
  await button.tap({ timeout: 40_000 }).catch(() => undefined);
  await expect(page.locator('.role-sheet')).toHaveCount(0);
}
