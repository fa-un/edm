import { chmod, lstat, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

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
  try {
    const info = await lstat(profileDir);
    if (info.isSymbolicLink() || !info.isDirectory()) throw new Error('profile_path_not_directory');
    await rm(profileDir, { recursive: true, force: false });
    console.log('STATUS=session_profile_removed');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      console.log('STATUS=session_profile_not_found');
    } else {
      console.error('ERROR=session_profile_cleanup_failed');
      process.exit(1);
    }
  }
  process.exit(0);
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
await mkdir(profileDir, { recursive: true, mode: 0o700 });
await chmod(appSupport, 0o700).catch(() => {});
await chmod(profileDir, 0o700);

const context = await chromium.launchPersistentContext(profileDir, {
  channel: 'chrome',
  headless: false,
  locale: 'en-US',
  chromiumSandbox: true,
  args: ['--disable-save-password-bubble', '--start-maximized', '--force-device-scale-factor=1'],
  // Use the real maximized window: Playwright rejects deviceScaleFactor when
  // viewport is null, so the scale is forced with a Chrome flag instead. This
  // avoids a fixed viewport larger/smaller than the actual window clipping
  // the modal reCAPTCHA.
  viewport: null,
});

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
    };
  }).catch(() => ({ visibleChallenge: false }));
  return info.visibleChallenge ? 'captcha_challenge' : 'none';
}

async function revealCaptcha(page) {
  // The challenge is an iframe in a modal. Scroll it into view so a clipped
  // or off-screen widget cannot make the grid unsolvable.
  const frame = page.locator('iframe[src*="/bframe"], iframe[title*="challenge"]').first();
  if (await frame.count().catch(() => 0)) {
    await frame.first().scrollIntoViewIfNeeded().catch(() => {});
  }
}

async function captchaGeometry(page) {
  return page.evaluate(() => {
    const frames = [...document.querySelectorAll('iframe')]
      .map((f) => {
        const r = f.getBoundingClientRect();
        return {
          title: f.title || '',
          src: (f.src || '').slice(0, 160),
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
  }).catch(() => null);
}

async function pageState(page) {
  if (page.isClosed()) return 'page_closed';
  const url = new URL(page.url());
  if (url.origin !== 'https://app.mymeet.ai') return 'unexpected_origin';
  const body = await page.locator('body').innerText().catch(() => '');
  if (/We sent verification code on your email/i.test(body)) return 'email_otp';
  if (/passwords? do not match|password (is )?incorrect|password is too weak/i.test(body)) return 'password_rejected';
  const passwordCount = await page.locator('input[type="password"]:visible').count().catch(() => 0);
  if (passwordCount === 2) return 'initial_password';
  if (await captchaState(page) === 'captcha_challenge') return 'captcha_challenge';
  if (/verify you are human|robot check/i.test(body)) return 'captcha_prompt';
  if (!/\/(?:sign-up|sign-in)\/?$/i.test(url.pathname) && /dashboard|my meetings|upload recording|start a meeting/i.test(body)) {
    return 'account_ready';
  }
  if (/temporarily unavailable|something went wrong|error occurred/i.test(body)) return 'site_error';
  return 'waiting';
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
    if (state === 'captcha_challenge') {
      // Leave the visible window open and poll until the user solves the
      // challenge or the page advances to the next step.
      console.log('STATUS=captcha_wait_user_visible_challenge_in_open_window');
      await revealCaptcha(page);
      const geometry = await captchaGeometry(page);
      if (geometry) {
        console.log(`STATUS=captcha_geometry VIEWPORT=${geometry.innerWidth}x${geometry.innerHeight} DPR=${geometry.devicePixelRatio} SCALE=${geometry.visualScale} ROBUST=${JSON.stringify(geometry.robustFrame)} FRAMES=${JSON.stringify(geometry.frames)}`);
      }
      const captchaDeadline = Date.now() + 10 * 60_000;
      while (Date.now() < captchaDeadline) {
        await page.waitForTimeout(2000);
        const resolved = await pageState(page);
        if (resolved === 'email_otp' || resolved === 'initial_password' || resolved === 'account_ready') return resolved;
        if (resolved === 'site_error' || resolved === 'page_closed') return resolved;
      }
      return 'captcha_challenge';
    }
    if (state !== lastState && state.startsWith('captcha_')) {
      console.log(`STATUS=waiting_for_user CAPTCHA=${state}`);
    }
    if (state === 'unexpected_origin' || state === 'site_error') return state;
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
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  throw lastError ?? new Error('otp_not_found');
}

try {
  const page = context.pages()[0] || (await context.newPage());
  let state = 'waiting';
  if (page.url().startsWith('https://app.mymeet.ai/')) {
    state = await pageState(page);
  }
  if (!['email_otp', 'initial_password', 'account_ready'].includes(state)) {
    await page.goto('https://app.mymeet.ai/en/sign-up', { waitUntil: 'domcontentloaded', timeout: 45_000 });
    state = await pageState(page);
  }
  const resumedAccount = state === 'account_ready';
  if (resumedAccount) console.log(`STATUS=account_ready ALIAS=${recipient} RESUMED=existing_profile`);
  if (!resumedAccount && state !== 'email_otp' && state !== 'initial_password') {
    const signupEmail = page.locator('input[name="email"]');
    if (!(await signupEmail.isVisible().catch(() => false))) {
      throw new Error('signup_form_not_found');
    }
    await signupEmail.fill(recipient);

    const requiredTerms = page.locator('li').filter({ hasText: /I agree to the Terms of Service and consent to the processing/i }).first();
    if (!(await requiredTerms.isVisible().catch(() => false))) {
      throw new Error('terms_control_not_found');
    }
    // The terms/privacy consent is a human gate. The runner never ticks the
    // box or submits the form: it waits for the user to do both in the visible
    // window, then resumes automatically at the OTP or password step.
    console.log(`STATUS=waiting_for_user_terms ALIAS=${recipient}`);
    console.log('ACTION=check_the_terms_box_and_click_Continue_with_email_in_the_visible_window');
    console.log('The runner reads the fresh OTP and submits it automatically after you continue.');

    state = await waitForState(page, ['email_otp', 'initial_password', 'account_ready'], 15 * 60_000);
    if (state === 'timeout') {
      const current = await pageState(page);
      if (current === 'page_closed') throw new Error('signup_page_closed');
      if (current === 'captcha_challenge') throw new Error('captcha_challenge');
      throw new Error(`signup_${current}`);
    }
  }
  if (state !== 'email_otp' && state !== 'initial_password' && state !== 'account_ready') {
    throw new Error(`signup_${state}`);
  }

  let current = await pageState(page);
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
    current = await waitForState(page, ['initial_password', 'account_ready'], 90_000);
    if (current !== 'initial_password' && current !== 'account_ready') {
      const after = await pageState(page);
      if (current === 'timeout' && after === 'waiting') throw new Error('otp_not_accepted');
      throw new Error(`post_otp_${current}`);
    }
  }

  if (current === 'initial_password') {
    const fields = page.locator('input[type="password"]:visible');
    if (await fields.count() !== 2) throw new Error('initial_password_form_unexpected');
    // The initial password is a human gate: the runner never generates,
    // fills, or submits it. The user enters a new password in both fields
    // and submits in the visible window.
    console.log(`STATUS=waiting_for_user_password ALIAS=${recipient}`);
    console.log('ACTION=enter_a_new_password_in_both_fields_and_submit_in_the_visible_window');
    current = await waitForState(page, ['account_ready'], 15 * 60_000);
    if (current === 'password_rejected') throw new Error('password_rejected');
    if (current !== 'account_ready') throw new Error(`post_password_${current}`);
  }

  console.log(`STATUS=account_ready ALIAS=${recipient}`);
  console.log(`AUTH_PROFILE_ID=${accountProfileId}`);
} catch (error) {
  const code = error instanceof Error ? error.message.replace(/[^a-z0-9_-]/gi, '_') : 'unknown_error';
  safeError(code);
} finally {
  await context.close();
}
