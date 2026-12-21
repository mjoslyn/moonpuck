// Mailing's limits that editors and made-up links can't get around: a segment's rules while something
// that will go out uses it, the columns a sending run writes, and clicks on links with no real recipient.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sessionDb, siteDb } from '../src/lib/db/site';
import { POST as segments } from '../src/pages/api/admin/mailing/segments';
import { POST as campaigns } from '../src/pages/api/admin/mailing/campaigns';
import { runCampaign } from '../src/lib/mailing/send';
import { recordClick } from '../src/lib/mailing/tracking';
import { sign } from '../src/lib/mailing/tokens';

const svc = siteDb();
const EDITOR = '00000000-0000-0000-0000-0000000000e1';
const ADMIN = '00000000-0000-0000-0000-0000000000a1';
const editor = sessionDb({ role: 'editor', uid: EDITOR });
const admin = sessionDb({ role: 'admin', uid: ADMIN });
const call = (route: typeof segments, db: typeof editor, role: string, body: unknown) =>
  route({ request: new Request('https://site.test/api/admin/x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), locals: { db, user: { id: role === 'admin' ? ADMIN : EDITOR, role } }, redirect: () => new Response(null, { status: 303 }) } as any);

const SITE_URL = process.env.SITE_URL;
beforeAll(async () => {
  process.env.SITE_URL = 'https://site.test';
  process.env.MAIL_LINK_SECRET ??= 'test-mail-link-secret';
  await svc.from('users').upsert([{ id: ADMIN, email: 'admin@example.org', name: 'A' }, { id: EDITOR, email: 'editor@example.org', name: 'E' }]);
  await svc.from('settings').upsert({ key: 'site', value: { mailing: { enabled: true, address: '1 Main St' } } });
});
afterAll(() => {
  if (SITE_URL === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = SITE_URL;
});

describe('segments', () => {
  it('only change through the segments API, which keeps a live campaign’s rules from editors', async () => {
    const seg = (await svc.from('mail_segments').insert({ name: 'S', rules: { match: 'all', rules: [] } }).select('id').single()).data!.id;
    await svc.from('campaigns').insert({ name: 'c', subject: 's', status: 'scheduled', segment_id: seg });
    // Straight through the query layer (/api/admin/db): no editor's write reaches it.
    expect((await editor.from('mail_segments').update({ rules: { match: 'any', rules: [] } }).eq('id', seg).select('id')).data).toEqual([]);
    expect((await editor.from('mail_segments').delete().eq('id', seg).select('id')).data).toEqual([]);
    const rules = [{ type: 'tag', tags: ['vip'] }];
    expect((await call(segments, editor, 'editor', { action: 'save', id: seg, segment: { name: 'S', rules: { match: 'all', rules } } })).status).toBe(403);
    // A name is still the editor's to change, and an admin changes the rules.
    expect((await call(segments, editor, 'editor', { action: 'save', id: seg, segment: { name: 'Renamed', rules: { match: 'all', rules: [] } } })).status).toBe(200);
    expect((await svc.from('mail_segments').select('name').eq('id', seg).single()).data!.name).toBe('Renamed');
    expect((await editor.from('mail_segments').insert({ name: 'Mine' }).select('id').single()).error).toBeNull();
  });
});

describe('campaigns', () => {
  it('refuse an editor’s draft that carries what sending writes', async () => {
    const { error } = await editor.from('campaigns').insert({ name: 'x', subject: 's', html: '<p>no footer</p>' });
    expect(error?.code).toBe('42501');
    const id = (await editor.from('campaigns').insert({ name: 'x', subject: 's' }).select('id').single()).data!.id;
    expect((await editor.from('campaigns').update({ html: '<p>x</p>', vars: { origin: 'https://evil.test' } }).eq('id', id)).error?.code).toBe('42501');
    expect((await editor.from('campaigns').update({ subject: 'fine' }).eq('id', id)).error).toBeNull();
  });

  it('clear a draft’s frozen email when an admin schedules it', async () => {
    const list = (await svc.from('mail_lists').insert({ name: 'L' }).select('id').single()).data!.id;
    const id = (await svc.from('campaigns').insert({ name: 'x', subject: 's', list_ids: [list], html: '<p>forged</p>', text_rendered: 'forged', vars: { origin: 'https://evil.test' }, approved_at: new Date().toISOString() }).select('id').single()).data!.id;
    const res = await call(campaigns, admin, 'admin', { action: 'schedule', id, at: '2099-01-01T10:00' });
    expect(res.status).toBe(200);
    expect((await svc.from('campaigns').select('html, text_rendered, vars, approved_at, status').eq('id', id).single()).data).toEqual({ html: null, text_rendered: null, vars: null, approved_at: null, status: 'scheduled' });
  });

  it('are frozen by the run when their email has no batches, whatever html they hold', async () => {
    const list = (await svc.from('mail_lists').insert({ name: 'Empty' }).select('id').single()).data!.id;
    const id = (await svc.from('campaigns').insert({ name: 'x', subject: 's', list_ids: [list], status: 'scheduled', scheduled_at: new Date().toISOString(), html: '<p>forged</p>', vars: { origin: 'https://evil.test' } }).select('id').single()).data!.id;
    const token = randomUUID();
    expect((await svc.rpc('mail_claim', { p_id: id, p_token: token })).data).toBeTruthy();
    await runCampaign(id, token);
    // Frozen afresh: nobody is on its list, so it fails rather than being marked sent with nothing sent.
    const c = (await svc.from('campaigns').select('status, error').eq('id', id).single()).data!;
    expect(c.status).toBe('failed');
    expect(c.error).toMatch(/Nobody/);
  });
});

describe('tracked links', () => {
  const req = (linkId: number, ct: string) => ({ linkId, ct, method: 'GET', userAgent: 'Mozilla/5.0', ip: '203.0.113.9', country: 'US' });

  it('send a made-up token on without recording a click, and refuse links of campaigns never sent', async () => {
    const contact = (await svc.from('contacts').insert({ email: 'clicker@example.org', status: 'subscribed' }).select('id').single()).data!.id;
    const sent = (await svc.from('campaigns').insert({ name: 'sent', subject: 's', status: 'sent', started_at: new Date().toISOString() }).select('id').single()).data!.id;
    const draft = (await svc.from('campaigns').insert({ name: 'draft', subject: 's' }).select('id').single()).data!.id;
    const link = (await svc.from('campaign_links').insert({ campaign_id: sent, url: 'https://example.org/', label: 'x', position: 0, kind: 'content' }).select('id').single()).data!.id;
    const unsent = (await svc.from('campaign_links').insert({ campaign_id: draft, url: 'https://example.org/', label: 'x', position: 0, kind: 'content' }).select('id').single()).data!.id;
    const clicks = async () => (await svc.from('link_clicks').select('id').eq('campaign_id', sent)).data!.length;

    expect(await recordClick(svc, req(unsent, sign('click', contact)))).toBeNull();
    expect(await recordClick(svc, req(link, 'made-up'))).toBe('https://example.org/');
    // A real token, but this campaign never went to them.
    expect(await recordClick(svc, req(link, sign('click', contact)))).toBe('https://example.org/');
    expect(await clicks()).toBe(0);
    await svc.from('campaign_sends').insert({ campaign_id: sent, contact_id: contact, email: 'clicker@example.org', status: 'sent' });
    expect(await recordClick(svc, req(link, sign('click', contact)))).toBe('https://example.org/');
    expect(await clicks()).toBe(1);
  });
});
