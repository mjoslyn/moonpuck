// Limits on sign-in tries and password links (server only): per address and per client address, counted
// like a form's submissions, as rows in a window. Each try is a row in `verifications` (identifier
// `attempt:<kind>:<key>`) that expires when it stops counting; Better Auth deletes expired rows whenever
// it looks one up, and taking a try deletes expired tries. A try is counted before it is made (its row in
// first, then the count), so tries sent at once can't all slip under the limit; over it the row comes out
// again and nothing is recorded. Addresses are kept as hashes.
import { createHash } from 'node:crypto';
import { siteDb } from '../db/site';
import { clientIp } from '../mailing/request';

export type AttemptKind = 'sign-in' | 'password-link' | 'share-password';

/** Failed sign-ins in 15 minutes, password links asked for in an hour, and wrong share link passwords in 15 minutes. */
const LIMITS: Record<AttemptKind, { window: number; email: number; ip: number }> = {
  'sign-in': { window: 15 * 60_000, email: 10, ip: 30 },
  'password-link': { window: 3600_000, email: 3, ip: 20 },
  // A share link's password (src/lib/share): counted per link (its token in place of an address).
  'share-password': { window: 15 * 60_000, email: 20, ip: 10 },
};

const hash = (s: string) => createHash('sha256').update(s).digest('base64url');

/** The identifiers a try counts under: its email address and, when known, the visitor's address. */
function keys(kind: AttemptKind, email: string, request: Request) {
  const ip = clientIp(request);
  return [
    { id: `attempt:${kind}:email:${hash(email.trim().toLowerCase())}`, max: LIMITS[kind].email },
    ...(ip ? [{ id: `attempt:${kind}:ip:${hash(ip)}`, max: LIMITS[kind].ip }] : []),
  ];
}

/** A try being made: its rows, counted already (`takeAttempt`), until it turns out right (`attemptWorked`). */
export interface Attempt { ids: string[] }

/**
 * Count a try before it is made (a sign-in, a password link asked for): its rows go in first, then the
 * keys are counted with them, so tries sent at the same time all count against each other. Over a limit
 * the rows come out again and the answer is null (refused, nothing recorded); otherwise the try stays
 * counted until `attemptWorked` takes it back.
 */
export async function takeAttempt(kind: AttemptKind, email: string, request: Request): Promise<Attempt | null> {
  const db = siteDb();
  const now = new Date();
  const expires = new Date(now.getTime() + LIMITS[kind].window).toISOString();
  await db.from('verifications').delete().like('identifier', 'attempt:%').lt('expires_at', now.toISOString());
  const rows = keys(kind, email, request).map((k) => ({ ...k, row: crypto.randomUUID() }));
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

/** Take back a try that turned out right (the right password): it doesn't count against anyone. */
export async function attemptWorked(attempt: Attempt | null): Promise<void> {
  if (!attempt?.ids.length) return;
  const { error } = await siteDb().from('verifications').delete().in('id', attempt.ids);
  if (error) throw new Error(error.message);
}

/** Forget an address's failed sign-ins (it signed in, or proved it is theirs with a password link). */
export async function clearAttempts(kind: AttemptKind, email: string): Promise<void> {
  await siteDb().from('verifications').delete().eq('identifier', `attempt:${kind}:email:${hash(email.trim().toLowerCase())}`);
}

/** A password link may be sent: under the limits, and counted. Over them the caller answers as if it was sent. */
export async function mayAskLink(email: string, request: Request): Promise<boolean> {
  return (await takeAttempt('password-link', email, request)) !== null;
}
