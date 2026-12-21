// The words the Subscribe and Email preferences blocks show for an error (safe in the browser): the
// public mailing routes send a code (`?subscribe_error=<code>`, `?error=<code>`), and the blocks show only
// the fixed words for a code they know (`mailError`), so a link can't put text of its own on the page.

export const MAIL_ERRORS = {
  failed: 'Something went wrong. Please try again.',
  closed: 'Sign-ups are closed.',
  email: 'Enter your email address.',
  lists: 'Choose what you’d like to receive.',
  unavailable: 'Email preferences aren’t available.',
  'bad-link': 'That link isn’t valid. Use the link in one of our emails.',
  'bad-confirm': 'That link isn’t valid. Sign up again for a new one.',
  'use-link': 'Use the link in one of our emails to manage your subscription.',
  gone: 'That subscription no longer exists. Sign up again.',
  'no-subscription': 'No such subscription.',
  bounced: 'Email to this address bounced, so nothing more is sent to it. Sign up again to start receiving email.',
  complained: 'This address marked an email as spam, so nothing more is sent to it.',
  pending: 'Confirm your subscription first: the link is in the email we sent.',
  'not-saved': 'Not saved.',
} as const;

export type MailError = keyof typeof MAIL_ERRORS;

/** The words for a code, or '' for one that isn't known. */
export const mailError = (code: string | null | undefined): string =>
  code && Object.prototype.hasOwnProperty.call(MAIL_ERRORS, code) ? MAIL_ERRORS[code as MailError] : '';

/** The code for an error the mailing code answered with (src/lib/mailing/contacts.ts): 'failed' for words
 * no code has, so nothing but these fixed words reaches the page. */
export const mailErrorCode = (words: string | undefined): MailError =>
  (Object.keys(MAIL_ERRORS) as MailError[]).find((k) => MAIL_ERRORS[k] === words) ?? 'failed';
