// A visitor creates an account (the Member sign-up block, on /sign-up/, when Settings > Members allows sign-ups): an
// account and a membership at the sign-up level, active at once or waiting for an admin. Addresses are
// confirmed by email first (AUTH_CONFIRM_EMAIL, on by default: the link leads to the account page, where
// signing in with their password confirms it); otherwise they are signed in at once. The site's admin address is told of each sign-up.
// Sign-ups are limited per visitor and in all (maySignUp), and an address that already has an account gets
// the same answer as a new one (check your email), its owner told by email instead, so the form doesn't say
// which addresses have accounts. Errors go back as codes (src/lib/auth/messages.ts).
import type { APIRoute } from 'astro';
import { serviceClient, siteDb } from '../../../lib/db/site';
import { confirmEmail, createUser, redirectWith, signIn, userByEmail } from '../../../lib/auth';
import { EMAIL, accountUrl, loadMemberSettings, safeNext, signupUrl } from '../../../lib/members/account';
import { sendAccountExists, sendConfirmation } from '../../../lib/members/confirm';
import { maySignUp } from '../../../lib/auth/attempts';
import type { AuthCode } from '../../../lib/auth/messages';
import { sendMail } from '../../../lib/forms/mail';
import { site } from '../../../lib/site';
import { mailingSettings, CONSENT_TEXT } from '../../../lib/mailing/config';
import { signUp } from '../../../lib/mailing/contacts';
import { clientIp } from '../../../lib/mailing/request';
import { env } from '../../../lib/env';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const POST: APIRoute = async ({ request, redirect, url }) => {
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  const back = (error: AuthCode) => redirect(signupUrl({ error, next }), 303);
  const settings = await loadMemberSettings(siteDb());
  if (!settings.enabled || settings.signup === 'off') return back('signups-off');
  if (String(form.get('_hp') ?? '')) return back('failed');
  const name = String(form.get('name') ?? '').trim().slice(0, 100);
  const email = String(form.get('email') ?? '').trim().toLowerCase().slice(0, 254);
  const password = String(form.get('password') ?? '');
  if (!name) return back('name');
  if (!EMAIL.test(email)) return back('email');
  if (password.length < 10) return back('short');
  if (password !== String(form.get('confirm') ?? '')) return back('mismatch');

  if (!(await maySignUp(request))) return back('sign-up-limit');
  // An address with an account: answered as a new sign-up is (with confirmation on), its owner told.
  if (await userByEmail(email)) {
    await sendAccountExists(email, url.origin);
    return redirect(accountUrl({ m: 'confirm' }), 303);
  }
  const user = await createUser({ email, name, password }).catch((e: Error) => e);
  if (user instanceof Error) {
    console.error(`members: sign-up failed: ${user.message}`);
    return back('failed');
  }
  const status = settings.signup === 'open' ? 'active' : 'pending';
  const db = serviceClient();
  const { error: e2 } = await db.from('members').upsert({ user_id: user.id, email, name, level: settings.signupLevel ?? '', status }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (e2) {
    console.error(`members: sign-up failed: ${e2.message}`);
    return back('failed');
  }
  const admin = env('FORMS_ADMIN_EMAIL') || site.adminEmail;
  if (admin) {
    const html = `<p>${esc(name)} (${esc(email)}) created an account${status === 'pending' ? '. It is waiting for approval' : ''}.</p><p><a href="${url.origin}/admin/members/">Members</a></p>`;
    await sendMail({ to: [admin], subject: `New member sign-up: ${name}`, html, kind: 'admin' }).catch((e) => console.error(`members: sign-up email failed: ${e.message}`));
  }
  // Ticked "Send me ... by email" (Mailing on): the member lists, confirmed by email like any sign-up.
  if (form.get('mail_optin')) {
    const { data: siteRow } = await siteDb().from('settings').select('value').eq('key', 'site').maybeSingle();
    const mail = mailingSettings(siteRow?.value);
    if (mail.enabled && mail.memberLists?.length) {
      const ip = clientIp(request);
      await signUp(db, { email, name, lists: mail.memberLists, source: 'members:signup', consentText: mail.consentText || CONSENT_TEXT, ip, origin: url.origin }).catch((e) => console.error(`members: mailing sign-up failed: ${e.message}`));
    }
  }
  const after = status === 'active' ? next : '';
  if (confirmEmail()) {
    await sendConfirmation(email, url.origin, after);
    return redirect(accountUrl({ m: 'confirm' }), 303);
  }
  const signedIn = await signIn(email, password, request);
  const target = accountUrl({ m: status === 'active' ? 'signed-up' : 'pending', next: after || undefined });
  return signedIn.ok ? redirectWith(target, signedIn.cookies) : redirect(target, 303);
};
