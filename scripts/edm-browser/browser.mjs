import { access, chmod, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { chromium } from 'playwright';

const targets = {
  its: {
    label: '1С:ИТС — ERP 2.6',
    url: 'https://its.1c.ru/db/erp26doc#bookmark:Glossary:Glossary',
  },
  fresh: {
    label: '1С:Фреш — учебный портал',
    url: 'https://edu.1cfresh.com/',
  },
};

const [command, selectedTarget] = process.argv.slice(2);

if (!['login', 'open'].includes(command) || !['its', 'fresh', 'both'].includes(selectedTarget)) {
  console.error(
    'Usage: node browser.mjs <login|open> <its|fresh|both>\n' +
      'Examples: node browser.mjs login its; node browser.mjs open both',
  );
  process.exit(2);
}

const targetNames = selectedTarget === 'both' ? ['its', 'fresh'] : [selectedTarget];
const applicationSupportDirectory = path.join(homedir(), 'Library', 'Application Support');
const authDirectory = path.join(applicationSupportDirectory, 'edm-browser', 'auth');
const legacyAuthDirectory = path.join(applicationSupportDirectory, 'edm-playwright', 'auth');

await mkdir(authDirectory, { recursive: true, mode: 0o700 });
await chmod(authDirectory, 0o700);

const authFiles = Object.fromEntries(
  targetNames.map((name) => [name, path.join(authDirectory, `${name}.json`)]),
);
const openAuthFiles = {};

if (command === 'open') {
  for (const name of targetNames) {
    const candidates = [authFiles[name], path.join(legacyAuthDirectory, `${name}.json`)];
    for (const file of candidates) {
      try {
        await access(file);
        openAuthFiles[name] = file;
        break;
      } catch {}
    }

    if (!openAuthFiles[name]) {
      console.error(`Нет сохранённой сессии для ${targets[name].label}. Сначала выполните login:${name}.`);
      process.exit(1);
    }
  }
}

const readline = createInterface({ input: stdin, output: stdout });
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const contexts = [];

try {
  for (const name of targetNames) {
    const context =
      command === 'open'
        ? await browser.newContext({ storageState: openAuthFiles[name] })
        : await browser.newContext();
    contexts.push(context);

    const page = await context.newPage();
    await page.goto(targets[name].url, { waitUntil: 'domcontentloaded' });

    if (command === 'login' && name === 'its') {
      const signInLink = page.getByRole('link', { name: 'Вход', exact: true }).first();
      if (await signInLink.isVisible().catch(() => false)) {
        await signInLink.click();
        await page.waitForURL((url) => url.pathname.startsWith('/user/auth'), { timeout: 10_000 }).catch(() => {});
      }

      const portalSignIn = page.getByRole('button', { name: 'Войти через Портал 1С:ИТС', exact: true }).first();
      if (await portalSignIn.isVisible().catch(() => false)) {
        await portalSignIn.click();
        await page.waitForURL((url) => url.hostname === 'login.1c.ru', { timeout: 15_000 }).catch(() => {});
      }
    }

    console.log(`Открыто: ${targets[name].label} (${page.url()})`);

    if (command === 'login') {
      await readline.question(
        `Войдите в ${targets[name].label} в окне браузера. После успешного входа нажмите Enter здесь, чтобы сохранить отдельную сессию: `,
      );
      await context.storageState({ path: authFiles[name], indexedDB: true });
      await chmod(authFiles[name], 0o600);
      console.log(`Сессия сохранена локально: ${authFiles[name]}`);
      await page.goto(targets[name].url, { waitUntil: 'domcontentloaded' });
      console.log(`Возврат к материалу: ${page.url()}`);
    }
  }

  await readline.question('Работайте в открытых окнах. Нажмите Enter здесь, чтобы закрыть их: ');
} finally {
  readline.close();
  await Promise.all(contexts.map((context) => context.close()));
  await browser.close();
}
