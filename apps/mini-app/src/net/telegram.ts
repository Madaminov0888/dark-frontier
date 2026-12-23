/** The few parts of Telegram's Mini App interface the beta uses. */
interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { start_param?: string };
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
  openTelegramLink(url: string): void;
  isVersionAtLeast(version: string): boolean;
  /** Missing in versions before 8.0. Lets the person pick a chat for a prepared message. */
  shareMessage?(id: string): void;
}

const SCRIPT = 'https://telegram.org/js/telegram-web-app.js';
let app: TelegramWebApp | null = null;

/** Telegram adds launch data to the address. Outside Telegram nothing is loaded. */
export async function startTelegram(): Promise<void> {
  if (!location.hash.includes('tgWebAppData')) return;
  await new Promise<void>((resolve) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onload = script.onerror = () => {
      resolve();
    };
    document.head.append(script);
  });
  const { Telegram } = window as { Telegram?: { WebApp?: TelegramWebApp } };
  app = Telegram?.WebApp ?? null;
  app?.ready();
  app?.expand();
  // Otherwise dragging a card down could close the game.
  app?.disableVerticalSwipes?.();
}

export const telegram = (): TelegramWebApp | null => app;
