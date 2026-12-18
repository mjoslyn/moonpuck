import type { APIRoute } from 'astro';
import { redirectWith, signIn } from '../../../lib/auth';
import { isDocsPath } from '../../../lib/site-docs';

export const POST: APIRoute = async ({ request, redirect }) => {
  const form = await request.formData();
  const next = String(form.get('next') || '/admin/');
  const res = await signIn(String(form.get('email') ?? ''), String(form.get('password') ?? ''), request);
  if (!res.ok) return redirect(`/admin/login/?error=${encodeURIComponent(res.error)}&next=${encodeURIComponent(next)}`);
  // Back to the admin page, or the docs page (src/lib/site-docs.ts), that sent them to sign in.
  return redirectWith(next.startsWith('/admin') || isDocsPath(next) ? next : '/admin/', res.cookies, 302);
};
