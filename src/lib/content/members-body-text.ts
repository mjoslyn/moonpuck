// A core content migration (scripts/migrate-content.ts): body_text written before a Members only block's
// blocks were left out of it (src/lib/content/body-text.ts) still holds their text, which search, feeds
// and excerpts read. Rewrites body_text for the entries whose content has one, keeping updated_at.
import type { Db } from '../db/query';
import { bodyText, hasMembersOnly } from './body-text';

/** Entries whose stored body_text isn't what their content gives now, rewritten; their ids. */
export async function refreshMembersBodyText(db: Db, { dry = false } = {}): Promise<number[]> {
  const changed: number[] = [];
  for (let from = 0; ; from += 200) {
    const { data, error } = await db.from('entries').select('id, content, body_text, updated_at').order('id').range(from, from + 199);
    if (error) throw error;
    for (const e of (data ?? []) as { id: number; content: unknown; body_text: string | null; updated_at: string }[]) {
      if (!hasMembersOnly(e.content) || bodyText(e.content) === (e.body_text ?? '')) continue;
      changed.push(e.id);
      if (dry) continue;
      // Writing content makes the query layer fill body_text again; updated_at set keeps it as it was.
      const { error: err } = await db.from('entries').update({ content: e.content, updated_at: e.updated_at }).eq('id', e.id);
      if (err) throw err;
    }
    if (!data || data.length < 200) return changed;
  }
}
