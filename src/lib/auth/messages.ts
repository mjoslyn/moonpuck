// The words account pages show for an outcome (safe in the browser): endpoints send a code
// (`?error=<code>`), and pages show only the fixed words for a code they know (`authMessage`), so a link
// can't put text of its own on the site's pages.

export const AUTH_MESSAGES = {
  wrong: 'That email and password don’t match an account.',
  'too-many': 'Too many tries. Please wait a while and try again later.',
  unconfirmed: 'Confirm your email address first: use the link we sent you.',
  link: 'That link has expired or was already used. Ask for a new one.',
  'confirm-expired': 'That link has expired. Sign in to get a new one.',
  invite: 'This invitation has expired, was replaced by a newer one, or was already used. Ask for a new one.',
  short: 'Use at least 10 characters.',
  mismatch: 'The two passwords don’t match.',
  current: 'Your current password isn’t right.',
  'sign-in-again': 'Sign in again to change your password.',
  forbidden: 'This account does not have editor access.',
  failed: 'Something went wrong. Please try again.',
  // Member sign-up.
  'signups-off': 'Accounts are made by our staff. Get in touch to join.',
  name: 'Enter your name.',
  email: 'Enter your email address.',
  'sign-up-limit': 'We’re getting a lot of sign-ups right now. Please try again later.',
  // The first admin (src/lib/admin/first-run.ts).
  'setup-email': 'Enter an email address.',
  'setup-password': 'The password needs at least 10 characters.',
  'setup-code': 'That setup code is not right.',
  'setup-taken': 'That address already has an account. Make it an admin with scripts/create-editor.ts, or use another.',
} as const;

export type AuthCode = keyof typeof AUTH_MESSAGES;

/** The words for a code, or '' for one that isn't known. */
export const authMessage = (code: string | null | undefined): string =>
  code && Object.prototype.hasOwnProperty.call(AUTH_MESSAGES, code) ? AUTH_MESSAGES[code as AuthCode] : '';

/** The code whose words these are ('failed' for words no code has). */
export const authCode = (words: string): AuthCode =>
  (Object.keys(AUTH_MESSAGES) as AuthCode[]).find((k) => AUTH_MESSAGES[k] === words) ?? 'failed';
