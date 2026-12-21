// A Members only block's text stays out of body_text (search, feeds, excerpts), and the content
// migration rewrites body_text written before that.
import { describe, expect, it } from 'vitest';
import { bodyText } from '../src/lib/content/body-text';
import { refreshMembersBodyText } from '../src/lib/content/members-body-text';
import { siteDb } from '../src/lib/db/site';

const doc = {
  root: { props: {} },
  content: [
    { type: 'text', props: { id: 't1', attrs: { content: '<p>Open to all</p>' } } },
    {
      type: 'members',
      props: {
        id: 'm1',
        attrs: { message: 'Sign in' },
        children: [
          { type: 'text', props: { id: 't2', attrs: { content: '<p>The door code is 4321</p>' } } },
          { type: 'pattern', props: { id: 'p1', attrs: { slug: 'x', linked: true, overrides: { a: { content: 'Secret override' } } } } },
        ],
      },
    },
  ],
};

describe('body_text and Members only blocks', () => {
  it('leaves out everything inside a Members only block, linked pattern overrides included', () => {
    expect(bodyText(doc)).toBe('Open to all');
  });

  it('rewrites body_text stored before, keeping updated_at', async () => {
    const db = siteDb();
    const { data: e, error } = await db.from('entries').insert({ type: 'page', slug: 'members-bt', title: 'M', content: doc }).select('id').single();
    expect(error).toBeNull();
    const stamp = '2020-01-02T03:04:05.000Z';
    await db.from('entries').update({ body_text: 'Open to all The door code is 4321', updated_at: stamp }).eq('id', e!.id);
    expect(await refreshMembersBodyText(db, { dry: true })).toEqual([e!.id]);
    expect(await refreshMembersBodyText(db)).toEqual([e!.id]);
    const { data: after } = await db.from('entries').select('body_text, updated_at').eq('id', e!.id).single();
    expect(after).toEqual({ body_text: 'Open to all', updated_at: stamp });
    expect(await refreshMembersBodyText(db)).toEqual([]);
  });
});
