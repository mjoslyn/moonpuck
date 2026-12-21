// Accounts against abuse: confirmation emails limited per address, member sign-ups limited per visitor
// and in all, links never logged when a send fails, sign-in timing that doesn't say whether an account
// exists, a neutral sign-up answer for an address that has an account, and pages that show only fixed
// words for an outcome (codes, or messages signed by the admin's endpoint).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const sent: { to: string[]; subject: string; text?: string }[] = [];
let mode: 'sent' | 'none' | 'throw' = 'sent';
vi.mock('../src/lib/forms/mail', async (actual) => ({
  ...(await actual<object>()),
  sendMail: async (m: { to: string[]; subject: string; text?: string }) => {
    if (mode === 'throw') throw new Error('the mail server said no');
    if (mode === 'none') return false;
    sent.push(m);
    return true;
  },
}));

import { auth, createUser, signIn } from '../src/lib/auth';
import { CONFIRM_EMAILS_PER_HOUR, SIGNUPS_PER_HOUR } from '../src/lib/auth/attempts';
import { passwordEmail, sendLinkQuietly } from '../src/lib/auth/mail';
import { authMessage } from '../src/lib/auth/messages';
import { flashParams, readFlash } from '../src/lib/admin/flash';
import { sendConfirmation } from '../src/lib/members/confirm';
import { mailError, mailErrorCode } from '../src/lib/mailing/messages';
import { POST as signupPost } from '../src/pages/api/members/signup';
import { POST as loginPost } from '../src/pages/api/members/login';
import { siteDb } from '../src/lib/db/site';
import { renderRequest } from '../src/render/page';

const db = siteDb();
const redirect = (to: string) => new Response(null, { status: 303, headers: { location: to } });
const form = (path: string, fields: Record<string, string>, ip: string) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  return { request: new Request(`https://example.org${path}`, { method: 'POST', body, headers: { 'CF-Connecting-IP': ip } }), redirect, url: new URL(`https://example.org${path}`) } as any;
};
const signup = (email: string, ip: string) => signupPost(form('/api/members/signup', { name: 'Someone', email, password: 'a-long-password-9', confirm: 'a-long-password-9' }, ip));

beforeAll(async () => {
  process.env.AUTH_SECRET = 'a-test-secret-that-is-long-enough-for-auth-security';
  const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
  const { data: page } = await db.from('templates').select('id').eq('kind', 'template').eq('slug', 'page').maybeSingle();
  if (!page) await db.from('templates').insert({ kind: 'template', slug: 'page', title: 'Page', content: { root: { props: {} }, content: [{ type: 'entry-content', props: { id: 'pc', attrs: {} } }] } });
  await db.from('settings').upsert({ key: 'site', value: { ...((data?.value as object) ?? {}), members: { enabled: true, levels: [{ id: 'basic', name: 'Basic' }], signup: 'open', signupLevel: 'basic' } } });
});

afterEach(() => {
  mode = 'sent';
  vi.restoreAllMocks();
});

describe('confirmation emails', () => {
  it('go to one address at most a few times an hour, however they are asked for', async () => {
    const results = [];
    for (let i = 0; i < CONFIRM_EMAILS_PER_HOUR + 2; i++) results.push(await sendConfirmation('confirm-me@example.org', 'https://example.org'));
    expect(results.filter((r) => r === 'sent')).toHaveLength(CONFIRM_EMAILS_PER_HOUR);
    expect(results.at(-1)).toBe('limited');
  });

  it('are not sent again on every sign-in of an unconfirmed account', async () => {
    await createUser({ email: 'unconfirmed@example.org', password: 'a-long-password-8' });
    const before = sent.length;
    for (let i = 0; i < 8; i++) {
      const res = await loginPost(form('/api/members/login', { email: 'unconfirmed@example.org', password: 'a-long-password-8' }, `203.0.113.${i}`));
      expect(new URL(res.headers.get('location')!, 'https://x').searchParams.get('error')).toBe('unconfirmed');
    }
    expect(sent.slice(before).filter((m) => m.to[0] === 'unconfirmed@example.org')).toHaveLength(CONFIRM_EMAILS_PER_HOUR);
  });
});

describe('member sign-ups', () => {
  it('are limited per visitor', async () => {
    const answers = [];
    for (let i = 0; i <= SIGNUPS_PER_HOUR.visitor; i++) answers.push((await signup(`visitor-${i}@example.org`, '198.51.100.20')).headers.get('location'));
    expect(answers.slice(0, SIGNUPS_PER_HOUR.visitor).every((l) => l?.includes('m=confirm'))).toBe(true);
    expect(answers.at(-1)).toContain('error=sign-up-limit');
    // Another visitor still signs up.
    expect((await signup('elsewhere@example.org', '192.0.2.200')).headers.get('location')).toContain('m=confirm');
  });

  it('answer an address with an account as a new one, and tell its owner instead', async () => {
    await createUser({ email: 'taken@example.org', password: 'a-long-password-7' });
    const before = sent.length;
    const res = await signup('taken@example.org', '198.51.100.40');
    expect(res.headers.get('location')).toBe((await signup('brand-new@example.org', '198.51.100.41')).headers.get('location'));
    const mail = sent.slice(before).find((m) => m.to[0] === 'taken@example.org');
    expect(mail?.subject).toMatch(/account/);
    expect(mail?.text).not.toMatch(/confirm=/);
  });
});

describe('link emails', () => {
  it('log no link when the send fails, and log it only when no mail is set up', async () => {
    const lines: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => void lines.push(a.join(' ')));
    vi.spyOn(console, 'warn').mockImplementation((...a) => void lines.push(a.join(' ')));
    const link = 'https://example.org/admin/set-password/?token=secret-token-value';
    mode = 'throw';
    expect(await sendLinkQuietly(passwordEmail('who@example.org', link), 'password link')).toBe('failed');
    expect(lines.join('\n')).not.toContain('secret-token-value');
    expect(lines.join('\n')).toContain('failed');
    mode = 'none';
    expect(await sendLinkQuietly(passwordEmail('who@example.org', link), 'password link')).toBe('no-smtp');
    expect(lines.join('\n')).toContain('secret-token-value');
  });
});

describe('sign-in', () => {
  it('checks a password even when there is no such account', async () => {
    const ctx = await auth().$context;
    await signIn('warm-up@example.org', 'whatever-password', new Request('https://example.org/', { headers: { 'CF-Connecting-IP': '192.0.2.90' } }));
    const verify = vi.spyOn(ctx.password, 'verify');
    const res = await signIn('nobody-here@example.org', 'whatever-password', new Request('https://example.org/', { headers: { 'CF-Connecting-IP': '192.0.2.91' } }));
    expect(res.ok).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);
  });
});

describe('messages on pages', () => {
  it('show fixed words for a code and nothing for text a link brings', async () => {
    expect(authMessage('wrong')).toMatch(/don’t match/);
    expect(authMessage('Your account is locked, call 555-0100')).toBe('');
    expect(authMessage('constructor')).toBe('');
    const spoof = await renderRequest(new URL('http://localhost/account/?error=Your%20account%20is%20locked%2C%20call%20555-0100'), db);
    expect(spoof.html).not.toContain('555-0100');
    const known = await renderRequest(new URL('http://localhost/account/?error=too-many'), db);
    expect(known.html).toContain('Too many tries');
    const signupPage = await renderRequest(new URL('http://localhost/sign-up/?error=Visit%20evil.example'), db);
    expect(signupPage.html).not.toContain('evil.example');
  });

  it('turn mailing errors into codes', () => {
    expect(mailErrorCode('Enter your email address.')).toBe('email');
    expect(mailErrorCode('something nobody wrote')).toBe('failed');
    expect(mailError('Visit evil.example')).toBe('');
  });

  it('show an admin screen only the messages its endpoints signed', () => {
    const url = (q: string) => new URL(`http://localhost/admin/users/?${q}`);
    expect(readFlash(url(flashParams('ok', 'A new invitation went to a@example.org.')), 'ok')).toBe('A new invitation went to a@example.org.');
    expect(readFlash(url('ok=Your%20session%20expired%2C%20sign%20in%20at%20evil.example'), 'ok')).toBeNull();
    // A signature is for its own words and kind only.
    const signed = new URLSearchParams(flashParams('ok', 'Saved.'));
    expect(readFlash(url(`ok=Deleted.&sig=${signed.get('sig')}`), 'ok')).toBeNull();
    expect(readFlash(url(`error=Saved.&sig=${signed.get('sig')}`), 'error')).toBeNull();
  });
});
