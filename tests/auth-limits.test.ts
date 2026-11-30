// Sign-in limits counted before the password is checked (src/lib/auth/attempts.ts), and confirmation
// links that never sign anyone in and confirm an address only with its account's password (confirmAddress,
// signIn's `confirm` in src/lib/auth).
import { beforeAll, describe, expect, it } from 'vitest';
import { attemptWorked, takeAttempt } from '../src/lib/auth/attempts';
import { confirmAddress, confirmToken, createUser, signIn, userByEmail } from '../src/lib/auth';
import { siteDb } from '../src/lib/db/site';

const request = (ip = '203.0.113.7') => new Request('https://example.org/api/auth/login', { method: 'POST', headers: { 'CF-Connecting-IP': ip } });

beforeAll(() => {
  process.env.AUTH_SECRET = 'a-test-secret-that-is-long-enough-for-auth-limits';
});

describe('attempt limits', () => {
  it('let no more tries through than the limit when they arrive at once', async () => {
    const taken = await Promise.all(Array.from({ length: 30 }, (_, i) => takeAttempt('sign-in', 'burst@example.org', request(`198.51.100.${i}`))));
    expect(taken.filter(Boolean).length).toBeLessThanOrEqual(10);
    // Refused tries leave nothing behind: the address holds at most its limit.
    const { count } = await siteDb().from('verifications').select('id', { count: 'exact', head: true }).like('identifier', 'attempt:sign-in:email:*');
    expect(count).toBeLessThanOrEqual(10);
  });

  it('take back a try that turned out right', async () => {
    for (let i = 0; i < 15; i++) {
      const a = await takeAttempt('sign-in', 'right@example.org', request());
      expect(a).not.toBeNull();
      await attemptWorked(a);
    }
  });

  it('refuse once the limit is reached by wrong tries', async () => {
    for (let i = 0; i < 10; i++) expect(await takeAttempt('sign-in', 'wrong@example.org', request('192.0.2.1'))).not.toBeNull();
    expect(await takeAttempt('sign-in', 'wrong@example.org', request('192.0.2.2'))).toBeNull();
  });
});

describe('confirmation links', () => {
  it('confirm nothing and sign nobody in when opened without the account signed in', async () => {
    // Someone signs up with another person's address and a password of their own; that person opens the link.
    await createUser({ email: 'signup@example.org', password: 'a-long-password-1' });
    const before = await siteDb().from('sessions').select('id', { count: 'exact', head: true });
    const done = await confirmAddress(await confirmToken('signup@example.org'), new Request('https://example.org/account/'));
    expect(done?.self).toBe(false);
    expect(done && 'cookies' in done).toBe(false);
    expect((await userByEmail('signup@example.org'))?.emailVerified).toBe(false);
    const after = await siteDb().from('sessions').select('id', { count: 'exact', head: true });
    expect(after.count).toBe(before.count);
  });

  it('confirm the address when signing in with the link and the right password', async () => {
    await createUser({ email: 'owner@example.org', password: 'a-long-password-2' });
    const token = await confirmToken('owner@example.org');
    const wrong = await signIn('owner@example.org', 'not-the-password', request('192.0.2.50'), true, token);
    expect(wrong.ok).toBe(false);
    expect((await userByEmail('owner@example.org'))?.emailVerified).toBe(false);
    const right = await signIn('owner@example.org', 'a-long-password-2', request('192.0.2.50'), true, token);
    expect((await userByEmail('owner@example.org'))?.emailVerified).toBe(true);
    expect(right.ok).toBe(true);
  });

  it('confirm no other account with a link', async () => {
    await createUser({ email: 'mine@example.org', password: 'a-long-password-3' });
    await signIn('mine@example.org', 'a-long-password-3', request('192.0.2.51'), true, await confirmToken('someone-else@example.org'));
    expect((await userByEmail('mine@example.org'))?.emailVerified).toBe(false);
  });

  it('refuse a bad link', async () => {
    expect(await confirmAddress('not-a-token', new Request('https://example.org/account/'))).toBeNull();
  });
});
