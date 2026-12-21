// Users (admins only; see middleware). Form posts, back to /admin/users/:
// action=role (id, role: viewer | editor | admin), action=invite (email, role), action=resend (id: an
// invitation not yet taken up, sent again), action=delete (id: the account, with its profile and any
// membership; what it made stays, its author left empty), action=profile (id, name, handle: their name
// and @handle, as Your profile saves one's own, saveProfile).
import type { APIRoute } from 'astro';
import { serviceClient } from '../../../lib/db/site';
import { invite, resendInvite } from '../../../lib/admin/invite';
import { deleteUser, userById } from '../../../lib/auth';
import { saveProfile } from '../../../lib/share/mentions';
import { flashParams } from '../../../lib/admin/flash';

const ROLES = ['viewer', 'editor', 'admin'];

export const POST: APIRoute = async ({ request, locals, redirect, url }) => {
  // Checked here as well as in the middleware: making and deleting accounts is the server's, which no policy guards.
  if (locals.user?.role !== 'admin') return new Response('Admins only', { status: 403 });
  const form = await request.formData();
  const action = String(form.get('action') ?? '');
  const role = String(form.get('role') ?? '');
  const back = (msg: string, ok = false) => redirect(`/admin/users/?${flashParams(ok ? 'ok' : 'error', msg)}`, 303);
  if ((action === 'role' || action === 'invite') && !ROLES.includes(role)) return back('Unknown role.');

  if (action === 'role') {
    const id = String(form.get('id') ?? '');
    if (id === locals.user.id) return back("You can't change your own role.");
    const { error } = await locals.db.from('profiles').update({ role }).eq('id', id);
    return error ? back(error.message) : back('Role updated.', true);
  }

  if (action === 'invite') {
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return back('Enter an email address.');
    const res = await invite(email, 'admin', url.origin);
    if ('error' in res) return back(res.error);
    // The profile is made with the account (src/lib/auth); give it the chosen role.
    const { error: e2 } = await serviceClient().from('profiles').update({ role }).eq('id', res.user.id);
    return e2 ? back(e2.message) : back(`Invitation sent to ${email}. ${res.note}`, true);
  }
  if (action === 'resend') {
    const res = await resendInvite(String(form.get('id') ?? ''), 'admin', url.origin);
    return 'error' in res ? back(res.error) : back(`A new invitation went to ${res.email}. ${res.note}`, true);
  }
  if (action === 'profile') {
    const id = String(form.get('id') ?? '');
    const user = id ? await userById(id) : null;
    if (!user) return back('No such account.');
    const r = await saveProfile(id, { name: form.get('name'), handle: form.get('handle') });
    return r.ok ? back(`${user.email}'s name and handle were saved.`, true) : back(r.error);
  }
  if (action === 'delete') {
    const id = String(form.get('id') ?? '');
    if (!id) return back('No account.');
    if (id === locals.user.id) return back("You can't delete your own account.");
    const user = await userById(id);
    if (!user) return back('No such account.');
    await deleteUser(id);
    return back(`${user.email} was deleted.`, true);
  }
  return back('Unknown action.');
};
