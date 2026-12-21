// Limits on sign-in tries and password links (server only): per address and per client address, counted
// like a form's submissions, as rows in a window. Each try is a row in `verifications` (identifier
// `attempt:<kind>:<key>`) that expires when it stops counting; Better Auth deletes expired rows whenever
// it looks one up, and taking a try deletes expired tries. A try is counted before it is made (its row in
// first, then the count), so tries sent at once can't all slip under the limit; over it the row comes out
// again and nothing is recorded. Addresses are kept as hashes.
//
// The tight limit on an address counts only the tries from one network (IPv4 /24, IPv6 /64), so a
// stranger guessing an admin's password from elsewhere can't keep the admin out; a larger limit on the
// address from every network together (`all`) keeps guessing spread over many networks bounded.
import { createHash } from 'node:crypto';
import { siteDb } from '../db/site';
import { clientIp } from '../mailing/request';
import { isIP } from '../net';

export type AttemptKind = 'sign-in' | 'password-link' | 'share-password';

/** Failed sign-ins in 15 minutes, password links asked for in an hour, and wrong share link passwords in
 * 15 minutes: per address from one network (`email`), per address from all of them (`all`) and per visitor (`ip`). */
const LIMITS: Record<AttemptKind, { window: number; email: number; all: number; ip: number }> = {
  'sign-in': { window: 15 * 60_000, email: 10, all: 100, ip: 30 },
  'password-link': { window: 3600_000, email: 3, all: 10, ip: 20 },
  // A share link's password (src/lib/share): counted per link (its token in place of an address).
  'share-password': { window: 15 * 60_000, email: 20, all: 60, ip: 10 },
};

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 40);
const addressKey = (email: string) => hash(email.trim().toLowerCase());

/** A visitor's address as limits count it: IPv4 whole, IPv6 as its /64 (what one connection is given). */
export function visitorOf(ip: string): string {
  const v4 = ip.trim().replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) return v4;
  return isIP(ip.trim()) === 6 ? `${groups(ip.trim()).slice(0, 4).join(':')}::/64` : '';
}

/** The network a visitor's address is in: IPv4 /24, IPv6 /64 ('' when unknown). */
export function networkOf(ip: string): string {
  const v4 = ip.trim().replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) return `${v4.split('.').slice(0, 3).join('.')}.0/24`;
  return visitorOf(ip);
}

/** An IPv6 address's eight groups, without leading zeros. */
function groups(ip: string): string[] {
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
  return full.map((g) => parseInt(g, 16).toString(16));
}

/** The identifiers a try counts under: its address from the visitor's network, its address from anywhere,
 * and, when known, the visitor. */
function keys(kind: AttemptKind, email: string, request: Request) {
  const ip = clientIp(request);
  const visitor = visitorOf(ip) || ip;
  const address = `attempt:${kind}:email:${addressKey(email)}`;
  return [
    { id: `${address}:net:${hash(networkOf(ip) || ip)}`, max: LIMITS[kind].email },
    { id: address, max: LIMITS[kind].all },
    ...(visitor ? [{ id: `attempt:${kind}:ip:${hash(visitor)}`, max: LIMITS[kind].ip }] : []),
  ];
}

/** A try being made: its rows, counted already (`takeAttempt`), until it turns out right (`attemptWorked`). */
export interface Attempt { ids: string[] }

/**
 * Count one use under each identifier, for `window` ms: the rows go in first, then each identifier is
 * counted with them, so uses at the same time all count against each other. Over a limit the rows come
 * out again and the answer is null; otherwise the rows' ids.
 */
async function take(limits: { id: string; max: number }[], window: number): Promise<Attempt | null> {
  const db = siteDb();
  const now = new Date();
  const expires = new Date(now.getTime() + window).toISOString();
  await db.from('verifications').delete().like('identifier', 'attempt:%').lt('expires_at', now.toISOString());
  const rows = limits.map((k) => ({ ...k, row: crypto.randomUUID() }));
  const { error } = await db.from('verifications').insert(rows.map((k) => ({ id: k.row, identifier: k.id, value: '', expires_at: expires })));
  if (error) throw new Error(error.message);
  const ids = rows.map((k) => k.row);
  const over = await Promise.all(rows.map(async (k) => {
    const { count, error: e } = await db.from('verifications').select('id', { count: 'exact', head: true }).eq('identifier', k.id).gt('expires_at', now.toISOString());
    if (e) throw new Error(e.message);
    return (count ?? 0) > k.max;
  }));
  if (over.some(Boolean)) {
    await attemptWorked({ ids });
    return null;
  }
  return { ids };
}

/**
 * Count a try before it is made (a sign-in, a password link asked for): its rows go in first, then the
 * keys are counted with them, so tries sent at the same time all count against each other. Over a limit
 * the rows come out again and the answer is null (refused, nothing recorded); otherwise the try stays
 * counted until `attemptWorked` takes it back.
 */
export async function takeAttempt(kind: AttemptKind, email: string, request: Request): Promise<Attempt | null> {
  return take(keys(kind, email, request), LIMITS[kind].window);
}

/** Take back a try that turned out right (the right password): it doesn't count against anyone. */
export async function attemptWorked(attempt: Attempt | null): Promise<void> {
  if (!attempt?.ids.length) return;
  const { error } = await siteDb().from('verifications').delete().in('id', attempt.ids);
  if (error) throw new Error(error.message);
}

/** Forget an address's failed sign-ins (it signed in, or proved it is theirs with a password link), from every network. */
export async function clearAttempts(kind: AttemptKind, email: string): Promise<void> {
  await siteDb().from('verifications').delete().like('identifier', `attempt:${kind}:email:${addressKey(email)}%`);
}

/** A password link may be sent: under the limits, and counted. Over them the caller answers as if it was sent. */
export async function mayAskLink(email: string, request: Request): Promise<boolean> {
  return (await takeAttempt('password-link', email, request)) !== null;
}

/** Confirmation emails (an account's address) an hour, per address, however they are asked for. */
export const CONFIRM_EMAILS_PER_HOUR = 3;

/** A confirmation email may go to an address (counted when it may): at most CONFIRM_EMAILS_PER_HOUR an hour. */
export async function mayConfirm(email: string): Promise<boolean> {
  return (await take([{ id: `attempt:confirm-email:${addressKey(email)}`, max: CONFIRM_EMAILS_PER_HOUR }], 3600_000)) !== null;
}

/** Member sign-ups an hour from one visitor, and from everyone. */
export const SIGNUPS_PER_HOUR = { visitor: 5, all: 50 };

/** A member sign-up may go ahead (counted when it may): under SIGNUPS_PER_HOUR from the visitor and in all. */
export async function maySignUp(request: Request): Promise<boolean> {
  const ip = clientIp(request);
  const visitor = visitorOf(ip) || ip;
  return (await take([
    { id: 'attempt:sign-up:all', max: SIGNUPS_PER_HOUR.all },
    ...(visitor ? [{ id: `attempt:sign-up:ip:${hash(visitor)}`, max: SIGNUPS_PER_HOUR.visitor }] : []),
  ], 3600_000)) !== null;
}
