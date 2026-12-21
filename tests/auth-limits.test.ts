// Sign-in limits counted before the password is checked (src/lib/auth/attempts.ts), per address from one
// network with a larger limit across all of them, and confirmation
// links that never sign anyone in and confirm an address only with its account's password (confirmAddress,
// signIn's `confirm` in src/lib/auth).
import { beforeAll, describe, expect, it } from 'vitest';
import { attemptWorked, clearAttempts, networkOf, takeAttempt, visitorOf } from '../src/lib/auth/attempts';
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
    // Refused tries leave nothing behind: the address holds at most its limit from that network.
    const { count } = await siteDb().from('verifications').select('id', { count: 'exact', head: true }).like('identifier', 'attempt:sign-in:email:%:net:%');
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

  it('keep an address open to other networks while one is locked out', async () => {
    // Someone guessing an admin's password from their network doesn't keep the admin out.
    for (let i = 0; i < 12; i++) await takeAttempt('sign-in', 'admin@example.org', request(`192.0.2.${i}`));
    expect(await takeAttempt('sign-in', 'admin@example.org', request('192.0.2.99'))).toBeNull();
    expect(await takeAttempt('sign-in', 'admin@example.org', request('198.18.0.1'))).not.toBeNull();
    // IPv6: one /64 is one network.
    for (let i = 0; i < 10; i++) await takeAttempt('sign-in', 'six@example.org', request(`2001:db8:1:2::${i + 1}`));
    expect(await takeAttempt('sign-in', 'six@example.org', request('2001:db8:1:2:ffff::1'))).toBeNull();
    expect(await takeAttempt('sign-in', 'six@example.org', request('2001:db8:1:3::1'))).not.toBeNull();
  });

  it('bound guessing spread over many networks', async () => {
    const taken = [];
    for (let i = 0; i < 105; i++) taken.push(await takeAttempt('sign-in', 'spread@example.org', request(`10.${Math.floor(i / 200)}.${i % 200}.1`)));
    expect(taken.filter(Boolean).length).toBe(100);
  });

  it('forget the tries on an address from every network once it signs in', async () => {
    for (let i = 0; i < 10; i++) await takeAttempt('sign-in', 'cleared@example.org', request('192.0.2.30'));
    expect(await takeAttempt('sign-in', 'cleared@example.org', request('192.0.2.30'))).toBeNull();
    await clearAttempts('sign-in', 'cleared@example.org');
    expect(await takeAttempt('sign-in', 'cleared@example.org', request('192.0.2.30'))).not.toBeNull();
  });

  it('count a visitor and a network as Cloudflare gives them', () => {
    expect(networkOf('203.0.113.77')).toBe('203.0.113.0/24');
    expect(visitorOf('203.0.113.77')).toBe('203.0.113.77');
    expect(networkOf('2001:db8:0:1:2:3:4:5')).toBe('2001:db8:0:1::/64');
    expect(networkOf('::ffff:198.51.100.3')).toBe('198.51.100.0/24');
    expect(networkOf('')).toBe('');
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
