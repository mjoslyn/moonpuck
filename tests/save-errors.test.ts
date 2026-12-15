// Saves refused for an address another entry has, in words an editor can act on (src/lib/admin/save.ts).
import { describe, expect, it } from 'vitest';
import { addressTakenBy, saveProblem } from '../src/lib/admin/save';
import { siteDb } from '../src/lib/db/site';
import { PUT } from '../src/pages/api/admin/entries/[id]';
import { POST as bulk } from '../src/pages/api/admin/entries/bulk';
import { CONTENT_TYPES, typeLabel, typesSharingAddresses } from '../src/lib/site';

describe('save errors', () => {
  it('names the entry of the same type that has the address', async () => {
    const db = siteDb();
    const ins = async (type: string, slug: string, title: string, status = 'draft') => (await db.from('entries').insert({ type, slug, title, status }).select('id').single()).data!.id as number;
    await ins('event', 'winter-blues', 'Winter Blues Weekend', 'publish');
    const copy = await ins('event', 'winter-blues-copy', 'Winter Blues Weekend (copy)');
    expect(await addressTakenBy(db, 'event', 'winter-blues', copy)).toBe('the event “Winter Blues Weekend”');
    expect(await addressTakenBy(db, 'event', 'winter-blues-copy', copy)).toBeNull();
    await ins('event', 'old-one', 'Old one', 'trash');
    expect(await addressTakenBy(db, 'event', 'old-one', copy)).toBe('the event “Old one” (in the trash)');
    // Types without a URL base share addresses (pages and posts in the example site); a type with a base
    // has its own. Read from the site's types, so the test holds on every site.
    const shared = CONTENT_TYPES.map((t) => typesSharingAddresses(t.type)).find((ts) => ts.length > 1);
    if (shared) {
      await ins(shared[0], 'shared-address', 'Shared');
      expect(await addressTakenBy(db, shared[1], 'shared-address')).toBe(`the ${typeLabel(shared[0]).toLowerCase()} “Shared”`);
    }
    expect(await addressTakenBy(db, 'event', 'shared-address')).toBeNull();
  });

  it('turns the database’s refusals into plain words', () => {
    expect(saveProblem('UNIQUE constraint failed: entries.type, entries.slug: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_UNIQUE)')).toBe('Another entry already uses this address (slug). Choose another.');
    expect(saveProblem('FOREIGN KEY constraint failed: SQLITE_CONSTRAINT')).toMatch(/no longer exists/);
    expect(saveProblem('Someone else saved this since you opened it.')).toBe('Someone else saved this since you opened it.');
  });

  it('gives a save at a taken address the next free one, and says whose it was', async () => {
    const db = siteDb();
    const user = { id: '00000000-0000-4000-8000-0000000000c1', role: 'admin' };
    await db.from('users').insert({ id: user.id, email: 'c1@example.org', name: 'C' });
    const ins = async (slug: string, title: string, status = 'draft') => (await db.from('entries').insert({ type: 'event', slug, title, status }).select('id, updated_at').single()).data!;
    await ins('mardi-gras', 'Mardi Gras Weekend', 'publish');
    const copy = await ins('mardi-gras-copy', 'Winter Blues Weekend');
    const save = async (slug: string, base: string) => {
      const res = await PUT({ params: { id: String(copy.id) }, request: new Request('http://x', { method: 'PUT', body: JSON.stringify({ action: 'save', base, entry: { title: 'Winter Blues Weekend', slug, status: 'draft', fields: {} } }) }), locals: { db, user } } as any);
      expect(res.status).toBe(200);
      return res.json();
    };
    const first = await save('mardi-gras', copy.updated_at);
    expect(first.slug).toBe('mardi-gras-2');
    expect(first.slugNote).toBe('The address “mardi-gras” is used by the event “Mardi Gras Weekend”, so this page\'s address is now “mardi-gras-2”. Change it if you\'d like another.');
    expect((await db.from('entries').select('slug').eq('id', copy.id).single()).data!.slug).toBe('mardi-gras-2');
    // A free address is kept as typed, with nothing said.
    const second = await save('winter-blues-weekend', first.updated_at);
    expect(second.slug).toBe('winter-blues-weekend');
    expect(second.slugNote).toBeUndefined();


    // Bulk Publish does the same for a draft whose address an entry of a type sharing its addresses has.
    const shared = CONTENT_TYPES.map((t) => typesSharingAddresses(t.type)).find((ts) => ts.length > 1);
    if (shared) {
      await db.from('entries').insert({ type: shared[0], slug: 'bulk-clash', title: 'Live one', status: 'publish' });
      const draft = (await db.from('entries').insert({ type: shared[1], slug: 'bulk-clash', title: 'Draft one' }).select('id').single()).data!.id;
      const form = new FormData();
      form.set('action', 'publish');
      form.append('ids', String(draft));
      const res = await bulk({ request: new Request('http://x', { method: 'POST', body: form }), locals: { db, user }, redirect: (to: string, status: number) => new Response(null, { status, headers: { location: to } }) } as any);
      expect(new URL(res.headers.get('location')!, 'http://x').searchParams.get('notice')).toContain('Draft one is at “bulk-clash-2”');
      expect((await db.from('entries').select('slug, status').eq('id', draft).single()).data).toEqual({ slug: 'bulk-clash-2', status: 'publish' });
    }
  });
});
