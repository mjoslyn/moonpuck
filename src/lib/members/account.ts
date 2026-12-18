// The members' account endpoints (src/pages/api/members/): shared checks and where each answer goes
// (back to the account page, with a message or an error). Server only.
import type { Db } from '../db/query';
import { ACCOUNT_PATH, SIGNUP_PATH, memberSettings, type MemberSettings } from './config';

/** The account page with a message (`m`), an error, a page to go back to, a view or a token for it
 * (`confirming`: a confirmation link's, sent with the sign-in). */
export function accountUrl(q: { m?: string; error?: string; next?: string; view?: string; token?: string; confirm?: string; confirming?: string } = {}): string {
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
  return `${ACCOUNT_PATH}${params.size ? `?${params}` : ''}`;
}

/** The sign-up page with an error and a page to go back to. */
export function signupUrl(q: { error?: string; next?: string } = {}): string {
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
  return `${SIGNUP_PATH}${params.size ? `?${params}` : ''}`;
}

/** The member settings, read with any client (settings are public). */
export async function loadMemberSettings(db: Db): Promise<MemberSettings> {
  const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
  return memberSettings(data?.value);
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** A path on this site to come back to ('' if none). */
/** A confirmation link's token as the account page carries it ('' if it isn't one's shape: a JWT). */
export const cleanConfirm = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v) && v.length <= 2000 ? v : '');
export const safeNext = (v: unknown) => (typeof v === 'string' && /^\/(?![\/\\])[^\s\\]*$/.test(v) ? v.slice(0, 500) : '');
