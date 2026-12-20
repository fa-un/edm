const taskIntentAnswers = new Map([
  ['/en/onboarding/use-case', 'Transcript'],
  ['/en/onboarding/use-service', 'For myself'],
  // Previously selected explicitly by the account owner for this recurring workflow.
  ['/en/onboarding/referral-source', "I don't remember"],
  // The account owner teaches a university course; this is a directly supported profile category.
  ['/en/onboarding/occupation', 'Education & studies'],
]);

export function onboardingAction(route) {
  if (taskIntentAnswers.has(route)) return { kind: 'answer', answer: taskIntentAnswers.get(route) };
  return { kind: 'unsupported' };
}

export function onboardingDialogAction(text) {
  if (text.includes('Integration with the calendar')
    && text.includes('The bot will join the meeting by itself!')
    && text.includes('Connect with one click')) {
    return { kind: 'dismiss', button: 'Close' };
  }
  if (text.includes('New feature')
    && text.includes('Add audio or video by link')
    && text.includes('Import files from YouTube and cloud drives!')
    && text.includes('You can now submit audio and video for processing directly')) {
    return { kind: 'dismiss', button: 'Great!' };
  }
  return { kind: 'keep' };
}
