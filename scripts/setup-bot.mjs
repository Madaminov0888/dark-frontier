#!/usr/bin/env node
/**
 * Connects the Telegram bot to a deployed Worker. Run it on the owner's own computer:
 *
 *   node scripts/setup-bot.mjs staging https://dark-frontier-staging.example.workers.dev
 *
 * Add --window on a Mac to get a normal window with a hidden text box instead of the terminal.
 *
 * It asks for the bot's token without showing it, checks that it belongs to our bot, stores the
 * secrets in Cloudflare and tells Telegram where to send messages. Nothing is written to a file.
 * Running it again is safe. People then only have to open the game once more.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const inWindow = process.argv.includes('--window');

/** Shows a Mac window in front of everything else. The words travel as arguments, never as code. */
function macWindow(script, ...words) {
  const run = ['on run argv', 'tell me to activate', script, 'end run'];
  const lines = run.flatMap((line) => ['-e', line]);
  return spawnSync('osascript', [...lines, ...words], { encoding: 'utf8' });
}

function tell(message) {
  console.log(`\n${message}`);
  if (inWindow)
    macWindow(
      'display dialog (item 1 of argv) with title "Dark Frontier" buttons {"OK"} default button 1',
      message,
    );
}

function stop(message) {
  tell(message);
  process.exit(1);
}

/** Reads a line without showing it. */
function askSecret(question) {
  if (inWindow) {
    const answer = macWindow(
      'return text returned of (display dialog (item 1 of argv) with title "Dark Frontier" default answer "" with hidden answer)',
      question,
    );
    if (answer.status !== 0) stop('Stopped. Nothing was changed.');
    return answer.stdout.trim();
  }
  const { stdin, stdout } = process;
  if (!stdin.isTTY) stop('Run this in a terminal, so the token can be typed without showing it.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let text = '';
    const onData = (chunk) => {
      for (const key of chunk) {
        if (key === '\u0003') stop('Stopped. Nothing was changed.');
        if (key === '\r' || key === '\n') {
          stdin.setRawMode(false);
          stdin.off('data', onData);
          stdin.pause();
          stdout.write('\n');
          resolve(text.trim());
          return;
        }
        text = key === '\u007f' ? text.slice(0, -1) : text + key;
      }
    };
    stdin.on('data', onData);
  });
}

const [environment, address] = process.argv.slice(2).filter((word) => !word.startsWith('--'));
if (!['staging', 'production'].includes(environment) || !address?.startsWith('https://'))
  stop('Usage: node scripts/setup-bot.mjs staging https://your-worker-address');
const base = new URL('/', address).href;

const settings = readFileSync(`${root}apps/worker/wrangler.jsonc`, 'utf8');
const username = /"BOT_USERNAME": "(\w+)"/.exec(settings)?.[1];

const token = await askSecret(`Paste the token of @${username} here. It stays hidden: `);
if (!/^\d+:[\w-]{30,}$/.test(token)) stop('That does not look like a bot token.');

/** Error texts never include the address, because the token is part of it. */
async function telegram(method, body = {}) {
  let answer;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    answer = await response.json();
  } catch {
    stop(`Telegram could not be reached for ${method}. Check the internet and run this again.`);
  }
  if (!answer.ok) stop(`Telegram refused ${method}: ${answer.description}`);
  return answer.result;
}

const me = await telegram('getMe');
if (me.username.toLowerCase() !== username.toLowerCase())
  stop(`This token belongs to @${me.username}, not to @${username}.`);
console.log(`The token works for @${me.username}.`);

const webhookSecret = randomBytes(32).toString('base64url');
const secrets = {
  TELEGRAM_BOT_TOKEN: token,
  TELEGRAM_WEBHOOK_SECRET: webhookSecret,
  SESSION_SIGNING_SECRET: randomBytes(32).toString('base64url'),
  APP_BASE_URL: base,
};
const stored = spawnSync(
  'pnpm',
  ['--filter', '@dark-frontier/worker', 'exec', 'wrangler', 'secret', 'bulk', '--env', environment],
  { cwd: root, input: JSON.stringify(secrets), stdio: ['pipe', 'inherit', 'inherit'] },
);
if (stored.status !== 0) stop('Cloudflare did not store the secrets. Telegram was not changed.');

await telegram('setWebhook', {
  url: `${base}api/telegram`,
  secret_token: webhookSecret,
  allowed_updates: ['message'],
});
const open = { command: 'frontier', description: 'Open a table for this chat' };
await telegram('setMyCommands', { commands: [{ command: 'start', description: 'Play' }, open] });
await telegram('setMyCommands', { commands: [open], scope: { type: 'all_group_chats' } });
await telegram('setChatMenuButton', {
  menu_button: { type: 'web_app', text: 'Play', web_app: { url: base } },
});
tell(`The bot is connected. One step is left, by hand:
in @BotFather, open @${username}, then the Mini App settings, and set the Main Mini App to
${base}
Links from groups open the game only after that.`);
