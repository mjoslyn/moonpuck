// A member signs in (the Member account block): back to the page they came from, or the account page.
// An address not yet confirmed gets a new confirmation link, unless the form carries the link's token
// (`confirm`, from the account page it led to): then the right password confirms it.
import type { APIRoute } from 'astro';
import { siteDb } from '../../../lib/db/site';
import { redirectWith, signIn } from '../../../lib/auth';
import { accountUrl, cleanConfirm, loadMemberSettings, safeNext } from '../../../lib/members/account';
import { sendConfirmation } from '../../../lib/members/confirm';

export const POST: APIRoute = async ({ request, redirect, url }) => {
  const form = await request.formData();
  const next = safeNext(form.get('next'));
  if (!(await loadMemberSettings(siteDb())).enabled) return redirect(accountUrl(), 303);
  const confirm = cleanConfirm(form.get('confirm'));
  const res = await signIn(String(form.get('email') ?? '').trim(), String(form.get('password') ?? ''), request, true, confirm);
  if (!res.ok) {
    // A new link, at most CONFIRM_EMAILS_PER_HOUR an hour to one address (sendConfirmation).
    if (res.unconfirmed) await sendConfirmation(res.unconfirmed.email, url.origin, next);
    // A wrong password keeps the link's token, so the next try can still confirm.
    return redirect(accountUrl({ error: res.error, next, confirming: res.unconfirmed ? undefined : confirm || undefined }), 303);
  }
  return redirectWith(next || accountUrl(), res.cookies);
};
