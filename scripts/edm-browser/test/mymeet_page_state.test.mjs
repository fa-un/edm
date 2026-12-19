import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPageState } from '../mymeet_page_state.mjs';
import { isConnectionRefused, isMissingPathError } from '../mymeet_file_errors.mjs';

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

test('reports account ready only on the app/dashboard surface', () => {
  assert.equal(classifyPageState({ ...base, path: '/en', body: 'My meetings Upload recording' }), 'account_ready');
  assert.equal(classifyPageState({ ...base, path: '/en/sign-up', body: 'My meetings Upload recording' }), 'waiting');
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
