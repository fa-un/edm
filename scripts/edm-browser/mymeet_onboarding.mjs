const taskIntentAnswers = new Map([
  ['/en/onboarding/use-case', 'Transcript'],
  ['/en/onboarding/use-service', 'For myself'],
]);

const userProfileSteps = new Set([
  '/en/onboarding/referral-source',
  '/en/onboarding/occupation',
]);

export function onboardingAction(route) {
  if (taskIntentAnswers.has(route)) return { kind: 'answer', answer: taskIntentAnswers.get(route) };
  if (userProfileSteps.has(route)) return { kind: 'user' };
  return { kind: 'unsupported' };
}
