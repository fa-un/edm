import { access, realpath, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { inspectFreshBody, inspectItsGlossaryBody, inspectTargetIdentity } from './readiness-checks.mjs';
import { targets } from './targets.mjs';

const [selectedTarget] = process.argv.slice(2);
if (!['its', 'fresh', 'both'].includes(selectedTarget)) {
  console.error('Usage: node readiness.mjs <its|fresh|both>');
  process.exit(2);
}

const targetNames = selectedTarget === 'both' ? ['its', 'fresh'] : [selectedTarget];
const applicationSupportDirectory = path.join(homedir(), 'Library', 'Application Support');
const authDirectory = path.join(applicationSupportDirectory, 'edm-browser', 'auth');
const legacyAuthDirectory = path.join(applicationSupportDirectory, 'edm-playwright', 'auth');

async function findAuthFile(name) {
  for (const candidate of [
    path.join(authDirectory, `${name}.json`),
    path.join(legacyAuthDirectory, `${name}.json`),
  ]) {
    try {
      await access(candidate);
      const actualPath = await realpath(candidate);
      const relativeToHome = path.relative(path.resolve(homedir()), actualPath);
      if (relativeToHome === '..' || relativeToHome.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToHome)) {
        return { error: 'auth-file-outside-private-home' };
      }
      const permissions = (await stat(actualPath)).mode & 0o777;
      if ((permissions & 0o077) !== 0) {
        return { error: 'unsafe-auth-file-permissions' };
      }
      return { file: actualPath };
    } catch (error) {
      if (error.code !== 'ENOENT') return { error: 'auth-file-unavailable' };
    }
  }
  return { error: 'saved-session-not-found' };
}

async function checkTarget(name, browser) {
  const auth = await findAuthFile(name);
  if (auth.error) return { target: name, ready: false, reason: auth.error };

  let context;
  try {
    context = await browser.newContext({ storageState: auth.file });
    const page = await context.newPage();
    const documentStatuses = [];
    page.on('response', (response) => {
      try {
        const request = response.request();
        const responseUrl = new URL(response.url());
        if (
          request.resourceType() === 'document' &&
          responseUrl.hostname === targets[name].host
        ) {
          documentStatuses.push({ frame: request.frame(), status: response.status() });
        }
      } catch {
        // A malformed or non-HTTP response cannot establish site readiness.
      }
    });

    let response;
    try {
      response = await page.goto(targets[name].url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    } catch (error) {
      return { target: name, ready: false, reason: error.name === 'TimeoutError' ? 'navigation-timeout' : 'navigation-failed' };
    }

    if (name === 'its') {
      await page.waitForFunction(() => document.title.includes('Глоссарий'), undefined, { timeout: 10_000 }).catch(() => {});
    }

    const identity = inspectTargetIdentity(name, page.url(), await page.title());
    if (!identity.ok) return { target: name, ready: false, reason: identity.reason };

    if (name === 'its') {
      const frameLocator = page.locator('#w_metadata_doc_frame');
      try {
        await frameLocator.waitFor({ state: 'attached', timeout: 15_000 });
        await page.waitForTimeout(2_000);
      } catch {
        return { target: name, ready: false, reason: 'glossary-document-frame-missing' };
      }

      const element = await frameLocator.elementHandle();
      const frame = await element?.contentFrame();
      const frameStatus = documentStatuses.find((item) => item.frame === frame)?.status;
      let rowCount = 0;
      let headers = [];
      try {
        const rows = page.frameLocator('#w_metadata_doc_frame').locator('table tr');
        rowCount = await rows.count();
        headers = await rows.first().locator('th,td').allTextContents();
      } catch {
        // A restricted frame commonly has no table; report only the safe blocker below.
      }

      const body = inspectItsGlossaryBody({ frameStatus, rowCount, headers });
      return {
        target: name,
        ready: body.ok,
        reason: body.reason,
        frameStatus: Number.isInteger(frameStatus) ? frameStatus : null,
        glossaryRowCount: rowCount,
      };
    }

    const bodyVisible = await page.locator('body').evaluate((body) => body.innerText.trim().length > 0).catch(() => false);
    const loginFormVisible = await page.locator('input[type="password"], form[action*="login" i]').first().isVisible().catch(() => false);
    const body = inspectFreshBody({ responseStatus: response?.status(), bodyVisible, loginFormVisible });
    return { target: name, ready: body.ok, reason: body.reason, responseStatus: response?.status() ?? null };
  } catch {
    return { target: name, ready: false, reason: 'readiness-check-failed' };
  } finally {
    await context?.close().catch(() => {});
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
let failed = false;
try {
  for (const name of targetNames) {
    const result = await checkTarget(name, browser);
    console.log(JSON.stringify(result));
    if (!result.ready) failed = true;
  }
} finally {
  await browser.close();
}

if (failed) process.exitCode = 1;
