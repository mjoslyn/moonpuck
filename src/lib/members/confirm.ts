// Confirming a new member's address (server only; account.ts is also read by the render code in the
// editor's browser bundle).
import { confirmToken } from '../auth';
import { mayConfirm } from '../auth/attempts';
import { accountExistsMessage, confirmEmailMessage, sendLinkQuietly } from '../auth/mail';
import { accountUrl } from './account';

/**
 * Email a new account the link confirming its address (the account page with `?confirm=`, where signing
 * in with their password confirms it and goes on to `next`). At most CONFIRM_EMAILS_PER_HOUR an hour per
 * address, whoever asks (a sign-up, a sign-in before confirming): past that nothing is sent ('limited').
 * Without mail set up the link is only logged on the server.
 */
export async function sendConfirmation(email: string, origin: string, next = ''): Promise<'sent' | 'no-smtp' | 'failed' | 'limited'> {
  if (!(await mayConfirm(email))) return 'limited';
  const link = `${origin}${accountUrl({ confirm: await confirmToken(email), next })}`;
  return sendLinkQuietly(confirmEmailMessage(email, link), 'confirmation link');
}

/** Tell an address that already has an account that someone signed up with it (within the same limit). */
export async function sendAccountExists(email: string, origin: string): Promise<'sent' | 'no-smtp' | 'failed' | 'limited'> {
  if (!(await mayConfirm(email))) return 'limited';
  return sendLinkQuietly(accountExistsMessage(email, `${origin}${accountUrl()}`), 'account notice');
}
