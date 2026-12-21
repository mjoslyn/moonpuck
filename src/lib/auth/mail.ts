// The emails accounts get from the site (over SMTP, src/lib/forms/mail.ts): invitations, password links
// and confirming an address. Each is a short message with one button. Without SMTP nothing can be
// sent: `sendLink` says so, and the caller decides (admins are shown the link to pass on; a visitor's
// own request is answered the same either way, the link only logged on the server, `sendLinkQuietly`).
import { sendMail } from '../forms/mail';
import { site } from '../site';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&${({ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' } as Record<string, string>)[c]};`);

export interface LinkEmail {
  to: string;
  subject: string;
  /** What the email is for, a sentence before the button. */
  intro: string;
  button: string;
  url: string;
  /** The small print under the button (how long the link works). */
  note: string;
}

/** Send a link email: 'sent', or 'no-smtp' when the site has no mail set up. */
export async function sendLink(m: LinkEmail): Promise<'sent' | 'no-smtp'> {
  const html = `<p>Hello,</p><p>${esc(m.intro)}</p><p><a href="${esc(m.url)}" style="display:inline-block;padding:10px 18px;background:#1a1a2e;color:#ffffff;text-decoration:none;border-radius:3px">${esc(m.button)}</a></p><p style="color:#666666;font-size:13px">${esc(m.note)}</p>`;
  const text = `${m.intro}\n\n${m.url}\n\n${m.note}`;
  return (await sendMail({ to: [m.to], subject: m.subject, html, text, kind: 'account', secret: true })) ? 'sent' : 'no-smtp';
}

/**
 * Send a link email for a visitor's own request (a password link, a confirmation), where nobody else is
 * shown the link: logged on the server only when the site has no mail set up at all (no Email Service, no
 * SMTP), so a developer can follow it. A send that fails is logged without the link, which still works
 * and would let whoever reads the logs use it. Never throws.
 */
export async function sendLinkQuietly(m: LinkEmail, what: string): Promise<'sent' | 'no-smtp' | 'failed'> {
  try {
    const sent = await sendLink(m);
    if (sent === 'no-smtp') console.warn(`[auth] no mail set up; ${what} for ${m.to}: ${m.url}`);
    return sent;
  } catch (e) {
    console.error(`[auth] ${what} email to ${m.to} failed: ${(e as Error).message}`);
    return 'failed';
  }
}

/** A password link (forgot password, or an admin sending one). */
export const passwordEmail = (to: string, url: string): LinkEmail => ({
  to,
  subject: `Set a new password for ${site.name}`,
  intro: `Someone asked to set a new password for your ${site.name} account. Choose one here:`,
  button: 'Set a new password',
  url,
  note: 'This link works for an hour, once. If you didn’t ask for it, you can ignore this email.',
});

/** Confirming a new account's address. */
export const confirmEmailMessage = (to: string, url: string): LinkEmail => ({
  to,
  subject: `Confirm your email for ${site.name}`,
  intro: `Thanks for creating an account with ${site.name}. Confirm your email address to sign in:`,
  button: 'Confirm my email',
  url,
  note: 'This link works for a day. If you didn’t create an account, you can ignore this email.',
});

/** Someone tried to sign up with an address that already has an account: its owner is told, with no link
 * that does anything (the answer to the sign-up is the same as for a new address). */
export const accountExistsMessage = (to: string, url: string): LinkEmail => ({
  to,
  subject: `Your ${site.name} account`,
  intro: `Someone tried to create an account with ${site.name} using this email address, which already has one. If it was you, sign in, or ask for a new password from the sign-in form:`,
  button: 'Sign in',
  url,
  note: 'If it wasn’t you, you can ignore this email: nothing has changed.',
});
