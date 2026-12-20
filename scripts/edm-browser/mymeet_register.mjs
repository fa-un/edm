import { chmod, lstat, mkdir, readFile, rm, unlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { isConnectionRefused, isMissingPathError } from './mymeet_file_errors.mjs';
import { classifyPageState, isCaptchaWaitTerminalState } from './mymeet_page_state.mjs';
import { onboardingAction, onboardingDialogAction } from './mymeet_onboarding.mjs';
import { acquireProfileOperationLock, assertProfileStopped } from './mymeet_profile.mjs';
import { extractAccountMenuEmail } from './mymeet_identity.mjs';

const repositoryDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const newAlias = args.includes('--new-alias');
const forgetSession = args.includes('--forget-session');
const emailIndex = args.indexOf('--email');
let recipient = emailIndex >= 0 ? args[emailIndex + 1] : '';

if (forgetSession) {
  if (newAlias || !recipient || !/^[A-Z0-9._%+-]+@iqdoctor\.mywire\.org$/i.test(recipient)) {
    console.error('Usage: npm run mymeet:register -- --forget-session --email alias@iqdoctor.mywire.org');
    process.exit(2);
  }
  const accountProfileId = createHash('sha256').update(recipient.toLowerCase()).digest('hex').slice(0, 20);
  const profileDir = path.join(homedir(), 'Library', 'Application Support', 'edm-browser', 'mymeet', accountProfileId);
  let releaseOperationLock;
  try {
    releaseOperationLock = acquireProfileOperationLock(profileDir);
    process.once('exit', releaseOperationLock);
    const info = await lstat(profileDir);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('profile_path_not_directory');
    await assertProfileStopped(profileDir);
    await rm(profileDir, { recursive: true, force: false });
    console.log('STATUS=session_profile_removed');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      console.log('STATUS=session_profile_not_found');
    } else if (error instanceof Error && error.message === 'profile_operation_in_progress') {
      console.error('ERROR=profile_operation_in_progress');
      process.exitCode = 1;
    } else {
      console.error(`ERROR=${error instanceof Error && error.message === 'profile_in_use' ? 'profile_in_use' : 'session_profile_cleanup_failed'}`);
      process.exitCode = 1;
    }
  } finally {
    releaseOperationLock?.();
    if (releaseOperationLock) process.off('exit', releaseOperationLock);
  }
  process.exit(process.exitCode ?? 0);
}

if (newAlias === Boolean(recipient) || (emailIndex >= 0 && !recipient)) {
  console.error('Usage: source ~/.config/zsh/api-keys.zsh && npm run mymeet:register -- --new-alias');
  console.error('   or: npm run mymeet:register -- --email alias@iqdoctor.mywire.org');
  process.exit(2);
}

if (newAlias) {
  const helper = path.join(repositoryDirectory, 'scripts', 'mailcow_create_alias.py');
  const helperEnv = {
    PATH: process.env.PATH || '/usr/bin:/bin',
    HOME: process.env.HOME || homedir(),
    MAILCOW_API_KEY: process.env.MAILCOW_API_KEY,
  };
  const result = spawnSync('python3', [helper], { encoding: 'utf8', timeout: 30_000, env: helperEnv });
  if (result.status !== 0) {
    console.error('STATUS=alias_creation_failed');
    console.error((result.stderr || '').trim().split('\n').slice(-2).join('\n'));
    process.exit(result.status || 1);
  }
  recipient = result.stdout.match(/^Created and verified: (\S+)$/m)?.[1] || '';
  if (!recipient) {
    console.error('STATUS=alias_result_unverified');
    process.exit(1);
  }
  console.log(`ALIAS=${recipient}`);
}

if (!/^[A-Z0-9._%+-]+@iqdoctor\.mywire\.org$/i.test(recipient)) {
  console.error('ERROR=invalid_alias_domain');
  process.exit(2);
}

// The shell may have sourced multiple API credentials. Drop all common secret
// variables before starting Chrome or the IMAP child process.
for (const name of Object.keys(process.env)) {
  if (/(?:API[_-]?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i.test(name)) delete process.env[name];
}

const appSupport = path.join(homedir(), 'Library', 'Application Support', 'edm-browser');
const accountProfileId = createHash('sha256').update(recipient.toLowerCase()).digest('hex').slice(0, 20);
const profileDir = path.join(appSupport, 'mymeet', accountProfileId);
let releaseOperationLock;
try {
  releaseOperationLock = acquireProfileOperationLock(profileDir);
  process.once('exit', releaseOperationLock);
  await mkdir(profileDir, { recursive: true, mode: 0o700 });
  await chmod(appSupport, 0o700);
  await chmod(profileDir, 0o700);
} catch {
  releaseOperationLock?.();
  if (releaseOperationLock) process.off('exit', releaseOperationLock);
  console.error('STATUS=error ERROR=profile_operation_or_setup_failed');
  process.exit(1);
}

async function connectVisibleChrome() {
  const activePortFile = path.join(profileDir, 'DevToolsActivePort');
  const profileLock = path.join(profileDir, 'SingletonLock');
  let locked = true;
  try {
    await lstat(profileLock);
  } catch (error) {
    if (!isMissingPathError(error)) throw new Error('chrome_profile_lock_check_failed');
    locked = false;
  }

  if (locked) {
    let activePort;
    try {
      activePort = Number((await readFile(activePortFile, 'utf8')).split('\n')[0]);
    } catch (error) {
      if (!isMissingPathError(error)) throw new Error('chrome_devtools_port_read_failed');
      throw new Error('chrome_profile_open_without_playwright_endpoint');
    }
    if (!Number.isInteger(activePort) || activePort < 1 || activePort > 65535) {
      throw new Error('chrome_devtools_port_invalid');
    }
    return chromium.connectOverCDP(`http://127.0.0.1:${activePort}`);
  }

  // An old DevToolsActivePort file is not proof that Chrome is still running.
  try {
    await unlink(activePortFile);
  } catch (error) {
    if (!isMissingPathError(error)) throw new Error('stale_chrome_devtools_port_cleanup_failed');
  }
  const launched = spawnSync('/usr/bin/open', [
    '-g', '-n', '-a',
    '/Applications/Google Chrome.app',
    '--args',
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-save-password-bubble',
    '--disable-session-crashed-bubble',
    '--start-maximized',
    '--force-device-scale-factor=1',
    '--new-window',
    'https://app.mymeet.ai/en/sign-up',
  ], {
    encoding: 'utf8',
    timeout: 15_000,
    env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: homedir(), LANG: process.env.LANG || 'en_US.UTF-8' },
  });
  if (launched.error || launched.status !== 0) throw new Error('visible_chrome_launch_failed');

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    let activePortContents;
    try {
      activePortContents = await readFile(activePortFile, 'utf8');
    } catch (error) {
      if (!isMissingPathError(error)) throw new Error('chrome_devtools_port_read_failed');
      await new Promise((resolve) => setTimeout(resolve, 300));
      continue;
    }
    const activePort = Number(activePortContents.split('\n')[0]);
    if (!Number.isInteger(activePort) || activePort < 1 || activePort > 65535) {
      throw new Error('chrome_devtools_port_invalid');
    }
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${activePort}`);
    } catch (error) {
      if (!isConnectionRefused(error)) throw new Error('chrome_devtools_connect_failed');
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('visible_chrome_devtools_timeout');
}

let browser;
let context;
try {
  browser = await connectVisibleChrome();
  context = browser.contexts()[0];
  if (!context) throw new Error('chrome_default_context_missing');
} catch (error) {
  releaseOperationLock?.();
  if (releaseOperationLock) process.off('exit', releaseOperationLock);
  console.error(`STATUS=error ERROR=${error instanceof Error ? error.message : 'visible_chrome_start_failed'}`);
  process.exit(1);
}

const safeError = (code) => {
  console.error(`STATUS=error ERROR=${code}`);
  process.exitCode = 1;
};

async function captchaState(page) {
  // Only a rendered, viewport-sized challenge widget counts. A preloaded or
  // expired reCAPTCHA bframe (often a thin strip) must not block the sign-up
  // form or make the runner wait for a challenge the user cannot see.
  const info = await page.evaluate(() => {
    const frames = [...document.querySelectorAll('iframe')].map((f) => {
      const r = f.getBoundingClientRect();
      return {
        title: f.title || '',
        src: f.src || '',
        width: r.width,
        height: r.height,
        right: r.right,
        bottom: r.bottom,
      };
    });
    const recaptcha = frames.filter((f) => /recaptcha|challenge|bframe/i.test(`${f.title} ${f.src}`));
    const robust = recaptcha.some((f) => f.width >= 200 && f.height >= 200
      && f.right <= window.innerWidth + 1 && f.bottom <= window.innerHeight + 1);
    return {
      visibleChallenge: robust
        || recaptcha.some((f) => /size=(compact|embedded)/i.test(f.src))
        || /verify you are human|robot check|i'm not a robot/i.test(document.body.innerText),
      hasChallengeFrame: recaptcha.length > 0,
    };
  });
  if (info.visibleChallenge) return 'visible';
  return info.hasChallengeFrame ? 'preloaded' : 'none';
}

async function revealCaptcha(page) {
  // The challenge is an iframe in a modal. Scroll it into view so a clipped
  // or off-screen widget cannot make the grid unsolvable.
  const frame = page.locator('iframe[src*="/bframe"], iframe[title*="challenge"]').first();
  if (await frame.count()) await frame.scrollIntoViewIfNeeded();
}

async function captchaGeometry(page) {
  return page.evaluate(() => {
    const frames = [...document.querySelectorAll('iframe')]
      .map((f) => {
        const r = f.getBoundingClientRect();
        return {
          title: f.title || '',
          src: (() => {
            try {
              const parsed = new URL(f.src);
              return `${parsed.origin}${parsed.pathname}`;
            } catch {
              return '';
            }
          })(),
          width: Math.round(r.width),
          height: Math.round(r.height),
          x: Math.round(r.x),
          y: Math.round(r.y),
          right: Math.round(r.right),
          bottom: Math.round(r.bottom),
        };
      })
      .filter((f) => /recaptcha|challenge|bframe/i.test(`${f.title} ${f.src}`));
    const robust = frames.find((f) => f.width >= 200 && f.height >= 200
      && f.right <= window.innerWidth + 1 && f.bottom <= window.innerHeight + 1) || null;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
      visualScale: window.visualViewport?.scale ?? 1,
      robustFrame: robust,
      frames: frames.slice(0, 8),
    };
  });
}

async function pageState(page) {
  if (page.isClosed()) return 'page_closed';
  const dialogs = page.getByRole('dialog');
  for (let index = 0; index < await dialogs.count(); index += 1) {
    const dialog = dialogs.nth(index);
    const action = onboardingDialogAction(await dialog.innerText());
    if (action.kind !== 'dismiss') continue;
    const dismiss = dialog.getByRole('button', { name: action.button, exact: true });
    if (await dismiss.count() !== 1 || !(await dismiss.isEnabled())) {
      throw new Error('known_announcement_dismiss_not_unique');
    }
    await dismiss.click();
  }
  const url = new URL(page.url());
  const body = await page.locator('body').innerText();
  const passwordCount = await page.locator('input[type="password"]:visible').count();
  const readAccountMenuTexts = async () => page.getByText('Sign Out', { exact: true }).evaluateAll((elements) => elements.flatMap((element) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) return [];
    let ancestor = element;
    for (let depth = 0; ancestor && depth < 12; depth += 1, ancestor = ancestor.parentElement) {
      const text = ancestor.innerText ?? '';
      if (/\bsign out\b/i.test(text) && /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) return [text];
    }
    return [];
  }));
  let accountMenuTexts = await readAccountMenuTexts();
  let openedAccountMenuForCheck = false;
  const workspaceButtons = page.locator('button').filter({ hasText: /'s space$/i });
  if (accountMenuTexts.length === 0) {
    if (await workspaceButtons.count() === 1 && await workspaceButtons.isVisible()) {
      await workspaceButtons.click();
      openedAccountMenuForCheck = true;
      await page.getByText('Sign Out', { exact: true }).waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
      accountMenuTexts = await readAccountMenuTexts();
    }
  }
  const identityEmail = extractAccountMenuEmail(accountMenuTexts);
  if (openedAccountMenuForCheck) {
    await page.keyboard.press('Escape');
    await page.locator('#workspaces-dropdown').waitFor({ state: 'hidden', timeout: 3000 });
  }
  const state = classifyPageState({
    origin: url.origin,
    path: url.pathname,
    body,
    passwordCount,
    expectedEmail: recipient,
    identityEmail,
  });
  if (state !== 'waiting') return state;
  try {
    return classifyPageState({ origin: url.origin, path: url.pathname, body, passwordCount, expectedEmail: recipient, identityEmail, captcha: await captchaState(page) });
  } catch {
    return 'captcha_detection_failed';
  }
}

async function waitForState(page, allowed, timeoutMs = 15 * 60_000) {
  const deadline = Date.now() + timeoutMs;
  let lastState = '';
  while (Date.now() < deadline) {
    const state = await pageState(page);
    if (allowed.includes(state)) return state;
    if (state === 'page_closed') return 'page_closed';
    if (state === 'password_rejected') {
      console.log('STATUS=password_rejected');
      return 'password_rejected';
    }
    if (state === 'otp_rejected') {
      console.log('STATUS=otp_rejected');
      return 'otp_rejected';
    }
    if (state === 'captcha_detection_failed') return state;
    if (state === 'onboarding_unknown_step') return state;
    if (state === 'account_identity_unverified') return state;
    if (state === 'captcha_challenge') {
      // Leave the visible window open and poll until the user solves the
      // challenge or the page advances to the next step.
      console.log('STATUS=captcha_wait_user_visible_challenge_in_open_window');
      await revealCaptcha(page);
      const geometry = await captchaGeometry(page);
      console.log(`STATUS=captcha_geometry VIEWPORT=${geometry.innerWidth}x${geometry.innerHeight} DPR=${geometry.devicePixelRatio} SCALE=${geometry.visualScale} ROBUST=${JSON.stringify(geometry.robustFrame)} FRAMES=${JSON.stringify(geometry.frames)}`);
      const captchaDeadline = Date.now() + 10 * 60_000;
      while (Date.now() < captchaDeadline) {
        await page.waitForTimeout(2000);
        const resolved = await pageState(page);
        if (isCaptchaWaitTerminalState(resolved)) return resolved;
      }
      return 'captcha_challenge';
    }
    if (state !== lastState && state.startsWith('captcha_')) {
      console.log(`STATUS=waiting_for_user CAPTCHA=${state}`);
    }
    if (state === 'unexpected_origin' || state === 'site_error' || state === 'captcha_detection_failed'
      || state === 'onboarding' || state === 'onboarding_unknown_step') return state;
    lastState = state;
    await page.waitForTimeout(700);
  }
  return 'timeout';
}

function readOtp(recipientAddress) {
  const helper = path.join(repositoryDirectory, 'scripts', 'mymeet_otp_imap.py');
  const result = spawnSync('python3', [helper, '--recipient', recipientAddress, '--for-playwright'], {
    encoding: 'buffer',
    timeout: 25_000,
  });
  if (result.error || result.status !== 0) {
    const errorCode = result.stderr?.toString('utf8').match(/OTP_ERROR=([a-z_]+)/)?.[1] || 'otp_read_failed';
    result.stdout?.fill(0);
    result.stderr?.fill(0);
    throw new Error(errorCode);
  }
  const codeBuffer = result.stdout;
  const match = codeBuffer.toString('utf8').trim().match(/^\d{6}$/);
  codeBuffer.fill(0);
  result.stderr?.fill(0);
  if (!match) throw new Error('invalid_otp_response');
  return Buffer.from(match[0]);
}

async function readOtpWithRetry(recipientAddress, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      return readOtp(recipientAddress);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'fresh_matching_otp_not_found') throw error;
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  throw lastError ?? new Error('otp_not_found');
}

async function completeOnboarding(page) {
  // Six known onboarding routes plus one final account_ready check.
  const stepCount = 7;
  for (let step = 0; step < stepCount; step += 1) {
    const state = await pageState(page);
    if (state === 'account_ready') return state;
    if (state !== 'onboarding') throw new Error(`onboarding_${state}`);
    const route = new URL(page.url()).pathname;
    if (route === '/en/onboarding/b2b') {
      const skipOffer = page.getByRole('button', { name: 'Go to the app', exact: true });
      if (await skipOffer.count() !== 1 || !(await skipOffer.isEnabled())) throw new Error('onboarding_skip_offer_not_unique');
      await skipOffer.click();
    } else if (route === '/en/onboarding/choose-plan') {
      const freePlan = page.getByText('free forever', { exact: true }).locator('xpath=../../..');
      if (await freePlan.count() !== 1 || !/^Free\n\$0\nfree forever/m.test(await freePlan.innerText())) {
        throw new Error('onboarding_free_plan_not_unique');
      }
      const chooseFree = freePlan.getByRole('button', { name: 'Continue', exact: true });
      if (await chooseFree.count() !== 1 || !(await chooseFree.isEnabled())) throw new Error('onboarding_free_plan_continue_not_unique');
      await chooseFree.click();
    } else {
      const step = onboardingAction(route);
      if (step.kind === 'unsupported') {
        throw new Error('onboarding_unknown_step');
      }
      if (step.kind === 'user') {
        console.log(`STATUS=waiting_for_user_onboarding ALIAS=${recipient} STEP=${route.split('/').at(-1)}`);
        console.log('ACTION=answer_the_visible_profile_question_and_continue');
        try {
          await page.waitForURL((nextUrl) => nextUrl.pathname !== route, { timeout: 15 * 60_000 });
        } catch (error) {
          if (error instanceof Error && error.name === 'TimeoutError') throw new Error('onboarding_user_action_timeout');
          throw error;
        }
        continue;
      }
      const choice = page.getByText(step.answer, { exact: true });
      if (await choice.count() !== 1 || !(await choice.isVisible())) throw new Error('onboarding_answer_not_unique');
      await choice.click();
      if (route !== '/en/onboarding/use-service') {
        const next = page.getByRole('button', { name: 'Continue', exact: true });
        if (await next.count() !== 1 || !(await next.isEnabled())) throw new Error('onboarding_continue_not_unique');
        await next.click();
      }
    }
    try {
      await page.waitForURL((nextUrl) => nextUrl.pathname !== route, { timeout: 30_000 });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') throw new Error('onboarding_navigation_timeout');
      throw error;
    }
  }
  throw new Error('onboarding_step_limit_exceeded');
}

try {
  const page = context.pages()[0] || (await context.newPage());
  let state = 'waiting';
  if (page.url().startsWith('https://app.mymeet.ai/')) {
    state = await pageState(page);
  }
  const currentUrl = new URL(page.url());
  const isSignupPage = currentUrl.origin === 'https://app.mymeet.ai'
    && /\/(?:sign-up|sign-in)\/?$/i.test(currentUrl.pathname);
  if (state === 'captcha_detection_failed') throw new Error(state);
  if (state === 'onboarding_unknown_step') throw new Error('onboarding_unknown_step');
  if (state === 'account_identity_unverified') throw new Error(state);
  const resumedOnboarding = state === 'onboarding';
  if (state !== 'account_ready' && !resumedOnboarding && !isSignupPage) {
    await page.goto('https://app.mymeet.ai/en/sign-up', { waitUntil: 'domcontentloaded', timeout: 45_000 });
    state = await pageState(page);
  }
  const resumedAccount = state === 'account_ready';
  const waitingCaptcha = state === 'captcha_challenge' || state === 'captcha_prompt';
  if (!resumedAccount && !resumedOnboarding && !waitingCaptcha && state !== 'email_otp' && state !== 'initial_password') {
    const signupEmail = page.locator('input[name="email"]');
    if (!(await signupEmail.isVisible())) {
      throw new Error('signup_form_not_found');
    }
    await signupEmail.fill(recipient);

    const requiredTerms = page.locator('li').filter({ hasText: /I agree to the Terms of Service and consent to the processing/i }).first();
    if (!(await requiredTerms.isVisible())) {
      throw new Error('terms_control_not_found');
    }
    // The terms/privacy consent is a human gate. The runner never ticks the
    // box or submits the form: it waits for the user to do both in the visible
    // window, then resumes automatically at the OTP or password step.
    console.log(`STATUS=waiting_for_user_terms ALIAS=${recipient}`);
    console.log('ACTION=check_the_terms_box_and_click_Continue_with_email_in_the_visible_window');
    console.log('The runner reads the fresh OTP and submits it automatically after you continue.');

    state = await waitForState(page, ['email_otp', 'initial_password', 'onboarding', 'account_ready'], 15 * 60_000);
    if (state === 'timeout') {
      const current = await pageState(page);
      if (current === 'page_closed') throw new Error('signup_page_closed');
      if (current === 'captcha_challenge') throw new Error('captcha_challenge');
      throw new Error(`signup_${current}`);
    }
  }
  if (waitingCaptcha) {
    console.log(`STATUS=waiting_for_user_captcha ALIAS=${recipient}`);
    state = await waitForState(page, ['email_otp', 'initial_password', 'onboarding', 'account_ready'], 10 * 60_000);
  }
  if (state !== 'email_otp' && state !== 'initial_password' && state !== 'onboarding' && state !== 'account_ready') {
    throw new Error(`signup_${state}`);
  }

  let current = state === 'onboarding' ? 'onboarding' : await pageState(page);
  if (current === 'email_otp') {
    console.log('STATUS=waiting_for_fresh_otp ALIAS=' + recipient);
    const otp = await readOtpWithRetry(recipient, 120_000);
    console.log('STATUS=fresh_otp_found');
    try {
      const inputs = page.locator('input:visible');
      const fields = await inputs.evaluateAll((elements) => elements.map((element, index) => ({
        index,
        type: element.type,
        name: element.name,
        maxLength: element.maxLength,
        inputMode: element.inputMode,
      })).filter((item) => item.type !== 'password' && item.name !== 'email'));
      if (fields.length === 1) {
        await inputs.nth(fields[0].index).fill(otp.toString('ascii'));
      } else if (fields.length === 6 && fields.every((field) => field.maxLength === 1)) {
        for (let index = 0; index < 6; index += 1) {
          await inputs.nth(fields[index].index).fill(String.fromCharCode(otp[index]));
        }
      } else {
        throw new Error('otp_field_layout_unknown');
      }
    } finally {
      otp.fill(0);
    }
    console.log(`STATUS=submitting_fresh_otp ALIAS=${recipient}`);
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    if (await confirm.count() !== 1 || !(await confirm.isEnabled())) throw new Error('otp_confirm_button_not_unique');
    await confirm.click();
    current = await waitForState(page, ['initial_password', 'onboarding', 'account_ready'], 90_000);
    if (current !== 'initial_password' && current !== 'onboarding' && current !== 'account_ready') {
      const after = await pageState(page);
      if (current === 'otp_rejected' || after === 'otp_rejected') throw new Error('otp_rejected');
      if (current === 'timeout' && after === 'waiting') throw new Error('otp_not_accepted');
      throw new Error(`post_otp_${current}`);
    }
  }

  if (current === 'initial_password') {
    console.log(`STATUS=waiting_for_user_initial_password ALIAS=${recipient}`);
    console.log('ACTION=password_handoff_window_opened_for_user_entry');
    const handoff = spawnSync('python3', [path.join(repositoryDirectory, 'scripts', 'password_handoff.py')], {
      encoding: 'utf8',
      stdio: 'ignore',
    });
    if (handoff.error || handoff.status !== 0) throw new Error('password_handoff_failed');
    current = await waitForState(page, ['onboarding', 'account_ready'], 15 * 60_000);
    if (current !== 'onboarding' && current !== 'account_ready') throw new Error(`initial_password_${current}`);
  }

  if (current === 'onboarding') {
    console.log(`STATUS=onboarding_started ALIAS=${recipient}`);
    current = await completeOnboarding(page);
  }

  if (current !== 'account_ready') throw new Error(`signup_${current}`);
  console.log(`STATUS=account_ready ALIAS=${recipient}${resumedAccount ? ' RESUMED=existing_profile' : ''}`);
  console.log(`AUTH_PROFILE_ID=${accountProfileId}`);
} catch (error) {
  const code = error instanceof Error ? error.message.replace(/[^a-z0-9_-]/gi, '_') : 'unknown_error';
  safeError(code);
} finally {
  // Disconnect Playwright but leave the visible Chrome window and persistent
  // per-alias profile open for the user to inspect or for a safe resume.
  if (browser?.isConnected()) await browser.close().catch(() => {});
  releaseOperationLock?.();
  if (releaseOperationLock) process.off('exit', releaseOperationLock);
}
