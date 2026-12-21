// On a demo, visitors are editors: other visitors' own details are the demo's owners' (admins) alone.
import { afterEach, describe, expect, it } from 'vitest';
import { sessionDb, siteDb } from '../src/lib/db/site';
import { DEMO_PRIVATE } from '../src/lib/db/policies';

const svc = siteDb();
const editor = sessionDb({ role: 'editor', uid: '00000000-0000-0000-0000-0000000000e2' });
const admin = sessionDb({ role: 'admin', uid: '00000000-0000-0000-0000-0000000000a2' });
afterEach(() => void delete process.env.DEMO_MODE);

describe('demo privacy', () => {
  it('shows editors no submissions, contacts or orders on a demo, and admins all of them', async () => {
    const form = (await svc.from('forms').insert({ title: 'F' }).select('id').single()).data!.id;
    expect((await svc.from('form_submissions').insert({ form: 'f', form_id: form, data: { email: 'someone@example.org' } })).error).toBeNull();
    await svc.from('contacts').insert({ email: 'visitor@example.org', status: 'subscribed' });
    expect((await editor.from('form_submissions').select('id')).data!.length).toBe(1);
    process.env.DEMO_MODE = '1';
    expect(await editor.from('form_submissions').select('id')).toMatchObject({ data: [], error: null });
    expect(await editor.from('contacts').select('email')).toMatchObject({ data: [], error: null });
    // Embedded too: a form's submissions.
    expect((await editor.from('forms').select('id, form_submissions(id)').eq('id', form).single()).data).toEqual({ id: form, form_submissions: [] });
    expect((await editor.from('form_submissions').delete().eq('form_id', form).select('id')).data).toEqual([]);
    expect((await admin.from('form_submissions').select('id')).data!.length).toBe(1);
    expect((await admin.from('contacts').select('email')).data).toEqual([{ email: 'visitor@example.org' }]);
  });

  it('covers every table of people’s details the editors could read', () => {
    for (const t of ['form_submissions', 'contacts', 'contact_lists', 'members', 'shop_orders', 'shop_order_events', 'donations', 'donation_plans', 'ticket_orders', 'ticket_waitlist', 'share_comments', 'campaign_sends', 'link_clicks', 'mail_events', 'mail_log']) expect(DEMO_PRIVATE.has(t)).toBe(true);
  });
});
