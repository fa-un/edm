import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageState, isCaptchaWaitTerminalState } from '../mymeet_page_state.mjs';
import { isConnectionRefused, isMissingPathError } from '../mymeet_file_errors.mjs';
import { onboardingAction, onboardingDialogAction } from '../mymeet_onboarding.mjs';
import { acquireProfileOperationLock, assertProfileStopped } from '../mymeet_profile.mjs';
import { extractAccountMenuEmail } from '../mymeet_identity.mjs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const base = {
  origin: 'https://app.mymeet.ai',
  path: '/en/sign-up',
  body: '',
  passwordCount: 0,
  captcha: 'none',
};

test('recognizes signup OTP and rejected OTP separately', () => {
  assert.equal(classifyPageState({ ...base, body: 'We sent verification code on your email' }), 'email_otp');
  assert.equal(classifyPageState({ ...base, body: 'Verification code is invalid' }), 'otp_rejected');
});

test('recognizes password rejection and initial password form', () => {
  assert.equal(classifyPageState({ ...base, body: 'Passwords do not match' }), 'password_rejected');
  assert.equal(classifyPageState({ ...base, passwordCount: 2 }), 'initial_password');
});

test('only visible captcha challenges block signup', () => {
  assert.equal(classifyPageState({ ...base, captcha: 'visible' }), 'captcha_challenge');
  assert.equal(classifyPageState({ ...base, captcha: 'preloaded' }), 'waiting');
  assert.equal(classifyPageState({ ...base, captcha: 'none' }), 'waiting');
});

test('CAPTCHA resume exits on every resulting terminal page, including unverified identity', () => {
  for (const state of ['email_otp', 'initial_password', 'onboarding', 'account_ready', 'account_identity_unverified', 'site_error', 'page_closed']) {
    assert.equal(isCaptchaWaitTerminalState(state), true);
  }
  assert.equal(isCaptchaWaitTerminalState('captcha_challenge'), false);
  assert.equal(isCaptchaWaitTerminalState('waiting'), false);
});

test('captcha inspection failure is terminal instead of being treated as clear', () => {
  assert.equal(classifyPageState({ ...base, captcha: 'error' }), 'captcha_detection_failed');
});

test('recognizes only known onboarding routes', () => {
  const routes = [
    '/en/onboarding/referral-source',
    '/en/onboarding/occupation',
    '/en/onboarding/use-case',
    '/en/onboarding/use-service',
    '/en/onboarding/b2b',
    '/en/onboarding/choose-plan',
  ];
  for (const path of routes) {
    assert.equal(classifyPageState({ ...base, path }), 'onboarding');
  }
  assert.equal(classifyPageState({ ...base, path: '/en/onboarding/unknown' }), 'onboarding_unknown_step');
});

test('automates only explicitly supported recurring onboarding answers', () => {
  assert.deepEqual(onboardingAction('/en/onboarding/use-case'), { kind: 'answer', answer: 'Transcript' });
  assert.deepEqual(onboardingAction('/en/onboarding/use-service'), { kind: 'answer', answer: 'For myself' });
  assert.deepEqual(onboardingAction('/en/onboarding/referral-source'), { kind: 'answer', answer: "I don't remember" });
  assert.deepEqual(onboardingAction('/en/onboarding/occupation'), { kind: 'answer', answer: 'Education & studies' });
  assert.deepEqual(onboardingAction('/en/onboarding/unknown'), { kind: 'unsupported' });
});

test('dismisses only the known MyMeet feature announcement dialog', () => {
  assert.deepEqual(onboardingDialogAction('New feature Add audio or video by link Import files from YouTube and cloud drives! You can now submit audio and video for processing directly from a YouTube, Google Drive, or Yandex Disk link.'), { kind: 'dismiss', button: 'Great!' });
  assert.deepEqual(onboardingDialogAction('Integration with the calendar The bot will join the meeting by itself! With a connected calendar the bot will automatically join your meetings. Connect with one click'), { kind: 'dismiss', button: 'Close' });
  assert.deepEqual(onboardingDialogAction('Terms of Service and consent to processing'), { kind: 'keep' });
  assert.deepEqual(onboardingDialogAction('New feature Add audio or video by link'), { kind: 'keep' });
  assert.deepEqual(onboardingDialogAction('Integration with the calendar Connect with one click'), { kind: 'keep' });
});

test('extracts account identity only from a sign-out profile menu', () => {
  assert.equal(extractAccountMenuEmail([
    'wiyahu.ve@iqdoctor.mywire.org Wiyahu.ve\'s space Owner Free Usage analytics Sign Out',
  ]), 'wiyahu.ve@iqdoctor.mywire.org');
  assert.equal(extractAccountMenuEmail(['wiyahu.ve@iqdoctor.mywire.org Uploaded']), '');
  assert.equal(extractAccountMenuEmail([
    'user@example.org Wiyahu.ve\'s space Owner Free Sign Out other@example.org',
  ]), '');
});

test('reports account ready only on a known dashboard route with observed meeting controls', () => {
  const expectedEmail = 'user@iqdoctor.mywire.org';
  assert.equal(classifyPageState({ ...base, path: '/en', body: 'My meetings Add new meeting', expectedEmail, identityEmail: expectedEmail }), 'account_ready');
  assert.equal(classifyPageState({ ...base, path: '/en/dashboard', body: 'My meetings Add new meeting', expectedEmail, identityEmail: expectedEmail }), 'account_ready');
  assert.equal(classifyPageState({ ...base, path: '/en', body: 'My meetings Add new meeting', expectedEmail }), 'account_identity_unverified');
  assert.equal(classifyPageState({ ...base, path: '/en', body: 'My meetings Add new meeting', expectedEmail, identityEmail: 'other@example.org' }), 'account_identity_unverified');
  assert.equal(classifyPageState({ ...base, path: '/en/help', body: 'My meetings Add new meeting' }), 'waiting');
  assert.equal(classifyPageState({ ...base, path: '/en', body: 'Help: add new meeting' }), 'waiting');
  assert.equal(classifyPageState({ ...base, path: '/en/sign-up', body: 'My meetings Add new meeting' }), 'waiting');
  assert.equal(classifyPageState({ ...base, origin: 'https://evil.example' }), 'unexpected_origin');
});

test('recognizes explicit site errors without promoting ambiguous screens', () => {
  assert.equal(classifyPageState({ ...base, body: 'Something went wrong' }), 'site_error');
  assert.equal(classifyPageState({ ...base, body: 'Continue to finish setup' }), 'waiting');
});

test('only ENOENT is treated as an absent profile file', () => {
  assert.equal(isMissingPathError({ code: 'ENOENT' }), true);
  assert.equal(isMissingPathError({ code: 'EACCES' }), false);
  assert.equal(isMissingPathError({ code: 'EIO' }), false);
});

test('only connection refused is retryable while Chrome starts', () => {
  assert.equal(isConnectionRefused({ code: 'ECONNREFUSED' }), true);
  assert.equal(isConnectionRefused(new Error('connect ECONNREFUSED 127.0.0.1:1234')), true);
  assert.equal(isConnectionRefused({ code: 'EACCES', message: 'permission denied' }), false);
  assert.equal(isConnectionRefused(new Error('unexpected CDP response')), false);
});

test('profile cleanup refuses a live Chrome lock and accepts an unlocked profile', async () => {
  const profile = await mkdtemp(path.join(tmpdir(), 'mymeet-profile-test-'));
  try {
    await assertProfileStopped(profile);
    await writeFile(path.join(profile, 'SingletonLock'), 'test');
    await assert.rejects(assertProfileStopped(profile), { message: 'profile_in_use' });
  } finally {
    await rm(profile, { recursive: true, force: true });
  }
});

test('profile operation lock serializes runner and cleanup operations', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'mymeet-operation-test-'));
  const profile = path.join(root, 'account');
  try {
    const releaseFirst = acquireProfileOperationLock(profile);
    assert.throws(() => acquireProfileOperationLock(profile), { message: 'profile_operation_in_progress' });
    releaseFirst();
    const releaseSecond = acquireProfileOperationLock(profile);
    releaseSecond();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
