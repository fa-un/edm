const onboardingPaths = new Set([
  '/en/onboarding/referral-source',
  '/en/onboarding/occupation',
  '/en/onboarding/use-case',
  '/en/onboarding/use-service',
  '/en/onboarding/b2b',
  '/en/onboarding/choose-plan',
]);
const dashboardPaths = new Set(['/en', '/en/dashboard', '/en/my-meetings']);
const captchaWaitTerminalStates = new Set([
  'email_otp',
  'initial_password',
  'onboarding',
  'account_ready',
  'account_identity_unverified',
  'site_error',
  'page_closed',
  'captcha_detection_failed',
]);

export function isCaptchaWaitTerminalState(state) {
  return captchaWaitTerminalStates.has(state);
}

export function classifyPageState({ origin, path, body = '', passwordCount = 0, captcha = 'none', expectedEmail = '', identityEmail = '' }) {
  if (origin !== 'https://app.mymeet.ai') return 'unexpected_origin';
  if (/We sent verification code on your email/i.test(body)) return 'email_otp';
  if (/(?:verification|authorization|authorisation) code (?:is )?(?:invalid|incorrect|expired)|invalid (?:otp|code)|wrong code/i.test(body)) {
    return 'otp_rejected';
  }
  if (/passwords? do not match|password (is )?incorrect|password is too weak/i.test(body)) return 'password_rejected';
  if (passwordCount === 2) return 'initial_password';
  if (captcha === 'error') return 'captcha_detection_failed';
  if (captcha === 'visible') return 'captcha_challenge';
  if (/verify you are human|robot check|i'm not a robot/i.test(body)) return 'captcha_prompt';
  if (onboardingPaths.has(path)) return 'onboarding';
  if (/^\/(?:[^/]+\/)?onboarding(?:\/|$)/i.test(path)) return 'onboarding_unknown_step';
  if (dashboardPaths.has(path) && /my meetings/i.test(body) && /upload recording/i.test(body)) {
    return expectedEmail && identityEmail.toLowerCase() === expectedEmail.toLowerCase()
      ? 'account_ready'
      : 'account_identity_unverified';
  }
  if (/temporarily unavailable|something went wrong|error occurred/i.test(body)) return 'site_error';
  return 'waiting';
}
