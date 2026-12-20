const emailPattern = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function extractAccountMenuEmail(menuTexts) {
  const identities = new Set();
  for (const text of menuTexts) {
    if (!/\bsign out\b/i.test(text)) continue;
    const emails = [...new Set(text.match(emailPattern) ?? [])];
    if (emails.length === 1) identities.add(emails[0].toLowerCase());
  }
  return identities.size === 1 ? [...identities][0] : '';
}
