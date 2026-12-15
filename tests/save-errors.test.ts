// Saves refused for an address another entry has, in words an editor can act on (src/lib/admin/save.ts).
import { describe, expect, it } from 'vitest';
import { addressTakenBy, saveProblem } from '../src/lib/admin/save';
import { siteDb } from '../src/lib/db/site';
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
});
