import type { APIRoute } from 'astro';
import { passwordToken, userByEmail } from '../../../lib/auth';
import { mayAskLink } from '../../../lib/auth/attempts';
import { passwordEmail, sendLinkQuietly } from '../../../lib/auth/mail';
import { passwordPage } from '../../../lib/admin/invite';

/**
 * Email a password link to /admin/set-password/ (an hour, once). The answer is the same whether or not
 * the address has an account, and over the limits (3 an hour per address from one network, 10 in all, 20 per visitor), when none is
 * sent; without mail set up the link is only logged on the server (and a send that fails logs no link).
 */
export const POST: APIRoute = async ({ request, redirect, url }) => {
  const form = await request.formData();
  const email = String(form.get('email') ?? '');
  const user = (await mayAskLink(email, request)) ? await userByEmail(email) : null;
  if (user) {
    const link = `${url.origin}${passwordPage('admin', await passwordToken(user.id))}`;
    await sendLinkQuietly(passwordEmail(user.email, link), 'password link');
  }
  return redirect('/admin/login/?sent=1');
};
