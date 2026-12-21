// The discounts a buyer may take (server only): the code they typed, or, without one, the automatic
// discounts running now, each checked for its uses (paid orders and unexpired holds, against its limit and,
// once per email, the buyer's own) and its members. Categories are widened to the categories under them.
// What fits the cart is decided by pickDiscount (src/lib/shop/discounts.ts); shop_order_create counts the
// uses again in the statement that makes the order.
//
// A code that can't be used (unknown, not running, members only, used up, used by this email) gets one
// message, so a code can't be found out from the answer, and tries per visitor's address are counted
// (`CODE_TRIES` different codes in `CODE_WINDOW_MS`, rows in `verifications`, as sign-in tries are): over them no code is
// looked up until the window passes.
import { createHash } from 'node:crypto';
import type { Db } from '../db/query';
import { categoryOf } from '../site';
import { isActive, type MemberRow } from '../members/config';
import { cleanCode, running, type Discount } from './discounts';

/** A discount row as the query layer answers it. */
export const asDiscount = (r: any): Discount => ({
  ...r,
  products: Array.isArray(r.products) ? r.products.map(Number) : [],
  categories: Array.isArray(r.categories) ? r.categories.map(Number) : [],
  levels: Array.isArray(r.levels) ? r.levels.map(String) : [],
  value: Number(r.value) || 0,
  min_subtotal: Number(r.min_subtotal) || 0,
});

/** What the buyer is told of a code that can't be used, whatever the reason. */
export const CODE_REFUSED = 'That code can’t be used.';
/** What the buyer is told past their tries. */
export const CODE_TOO_MANY = 'Too many codes tried. Try again in a few minutes.';
/** Different codes one visitor (by address) may try that turn out unusable, in the window. */
export const CODE_TRIES = 20;
const CODE_WINDOW_MS = 10 * 60_000;

const hashOf = (s: string) => createHash('sha256').update(s).digest('base64url');

/**
 * Count a code tried by `client` before it is looked up (its row in first, then the count, so tries sent
 * at once all count). A code is counted once per window: the cart prices itself again with the code as
 * the buyer types their address, which tells them nothing new. Answers the new row's id ('' for a code
 * counted already), or null when over the limit (the row taken out again).
 */
async function takeTry(db: Db, client: string, code: string): Promise<string | null> {
  const now = new Date();
  const key = `attempt:discount-code:${hashOf(client)}`;
  const value = hashOf(code);
  await db.from('verifications').delete().like('identifier', 'attempt:%').lt('expires_at', now.toISOString());
  const { count: seen } = await db.from('verifications').select('id', { count: 'exact', head: true }).eq('identifier', key).eq('value', value);
  if (seen) return '';
  const id = crypto.randomUUID();
  const { error } = await db.from('verifications').insert({ id, identifier: key, value, expires_at: new Date(now.getTime() + CODE_WINDOW_MS).toISOString() });
  if (error) throw new Error(error.message);
  const { count } = await db.from('verifications').select('id', { count: 'exact', head: true }).eq('identifier', key).gt('expires_at', now.toISOString());
  if ((count ?? 0) > CODE_TRIES) {
    await db.from('verifications').delete().eq('id', id);
    return null;
  }
  return id;
}

/** Orders that count as a discount's uses: paid ones and holds not yet expired. */
const usesOf = (db: Db, id: number) =>
  db.from('shop_orders').select('id', { count: 'exact', head: true }).eq('discount_id', id).or(`status.eq.paid,and(status.eq.pending,expires_at.gt.${new Date().toISOString()})`);

/** Whether a buyer may not use a discount now (members, uses). */
async function blocked(db: Db, d: Discount, email: string | null, member: MemberRow | null | undefined): Promise<boolean> {
  if (d.members_only && !(isActive(member) && (!d.levels.length || d.levels.includes(member.level)))) return true;
  if (d.max_uses != null) {
    const { count } = await usesOf(db, d.id);
    if ((count ?? 0) >= d.max_uses) return true;
  }
  if (d.once_per_email && email) {
    const { count } = await usesOf(db, d.id).ilike('email', email);
    if (count) return true;
  }
  return false;
}

/** The product categories' children, to widen a discount's categories to those under them. */
async function widen(db: Db, list: Discount[]): Promise<Discount[]> {
  if (!list.some((d) => d.applies === 'categories')) return list;
  const tax = categoryOf('product')?.[0];
  const { data } = tax ? await db.from('terms').select('id, parent_id').eq('taxonomy', tax) : { data: [] };
  const children = new Map<number, number[]>();
  for (const t of (data ?? []) as { id: number; parent_id: number | null }[]) if (t.parent_id) children.set(t.parent_id, [...(children.get(t.parent_id) ?? []), t.id]);
  return list.map((d) => {
    if (d.applies !== 'categories') return d;
    const all = new Set(d.categories);
    for (const id of [...all]) for (const queue = [id]; queue.length; ) for (const c of children.get(queue.pop()!) ?? []) if (!all.has(c)) (all.add(c), queue.push(c));
    return { ...d, categories: [...all] };
  });
}

/**
 * The discounts this buyer may take: the code's (or `CODE_REFUSED`), else the automatic ones running now.
 * `email` is known at checkout (once-per-email codes are checked then); `member` is the buyer's
 * membership; `client` the visitor's address (`buyerAddress`), whose tries are counted (none: not counted).
 */
export async function discountCandidates(db: Db, input: { code?: string | null; email?: string | null; member?: MemberRow | null; client?: string }): Promise<{ discounts: Discount[]; code: string | null; problem?: string }> {
  const code = cleanCode(input.code);
  const email = input.email?.trim().toLowerCase() || null;
  if (code) {
    const tried = input.client ? await takeTry(db, input.client, code) : '';
    if (tried === null) return { discounts: [], code, problem: CODE_TOO_MANY };
    const { data } = await db.from('shop_discounts').select('*').eq('code', code).maybeSingle();
    const d = data ? asDiscount(data) : null;
    if (!d || !running(d) || (await blocked(db, d, email, input.member))) return { discounts: [], code, problem: CODE_REFUSED };
    // A code that can be used doesn't count against the visitor.
    if (tried) await db.from('verifications').delete().eq('id', tried);
    return { discounts: await widen(db, [d]), code };
  }
  const now = new Date().toISOString();
  const { data } = await db.from('shop_discounts').select('*').is('code', null).eq('active', true);
  const ok: Discount[] = [];
  for (const d of (data ?? []).map(asDiscount)) if (running(d, now) && !(await blocked(db, d, email, input.member))) ok.push(d);
  return { discounts: await widen(db, ok), code: null };
}
