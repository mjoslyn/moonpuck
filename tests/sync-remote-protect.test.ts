// The receiving copy's sync routes (src/pages/api/sync/): a copy protected from syncs takes no writes
// from the other copy, whatever sends them, and nothing deletes files in media/ through them.
import { createHmac, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { siteDb } from '../src/lib/db/site';
import { bindings, setBindings } from '../src/lib/platform';
import { POST as remote } from '../src/pages/api/sync/remote';
import { POST as files } from '../src/pages/api/sync/files';
import { memoryBucket } from './setup/memory-bucket';

const SECRET = 'a-sync-secret-that-is-at-least-32-characters';
const db = siteDb();

const sign = (route: string, body: string) => {
  const time = String(Date.now());
  const nonce = randomBytes(16).toString('hex');
  return { 'X-Sync-Time': time, 'X-Sync-Nonce': nonce, 'X-Sync-Signature': createHmac('sha256', SECRET).update(`${route}\n${time}\n${nonce}\n${body}`).digest('hex') };
};
const query = (q: Record<string, unknown>) => {
  const body = JSON.stringify({ query: { columns: '*', returning: false, filters: [], order: [], ...q } });
  return remote({ request: new Request('https://site.test/api/sync/remote', { method: 'POST', headers: { 'Content-Type': 'application/json', ...sign('/api/sync/remote', body) }, body }) } as any) as Promise<Response>;
};
const file = (c: Record<string, unknown>) => {
  const head = JSON.stringify(c);
  return files({ request: new Request('https://site.test/api/sync/files', { method: 'POST', headers: { 'X-Sync-Call': head, ...sign('/api/sync/files', head) } }) } as any) as Promise<Response>;
};
const protect = async (on: boolean) => {
  const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
  await db.from('settings').upsert({ key: 'site', value: { ...((data?.value as any) ?? {}), sync_protected: on || undefined } }, { onConflict: 'key' });
};

beforeAll(() => {
  process.env.SYNC_SECRET = SECRET;
  setBindings({ ...bindings(), BUCKET: memoryBucket() });
});
afterAll(async () => {
  await protect(false);
  delete process.env.SYNC_SECRET;
});

describe('a copy protected from syncs', () => {
  it('answers reads but refuses writes and calls', async () => {
    await protect(true);
    expect((await query({ table: 'settings', action: 'select' })).status).toBe(200);
    const write = await query({ table: 'settings', action: 'upsert', values: { key: 'site', value: {} }, onConflict: 'key' });
    expect(write.status).toBe(403);
    expect(((await db.from('settings').select('value').eq('key', 'site').single()).data?.value as any).sync_protected).toBe(true);
    const call = JSON.stringify({ call: { fn: 'sync_reset_ids', args: {} } });
    const res = await remote({ request: new Request('https://site.test/api/sync/remote', { method: 'POST', headers: sign('/api/sync/remote', call), body: call }) } as any);
    expect(res.status).toBe(403);
  });

  it('takes no files in media/ but keeps the other copy’s backups', async () => {
    await protect(true);
    expect((await file({ op: 'upload', folder: 'media', path: 'x.txt', sha: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' })).status).toBe(403);
    expect((await file({ op: 'remove', folder: 'sync-backups', paths: ['old.json'] })).status).toBe(200);
  });

  it('takes writes again once unprotected', async () => {
    await protect(false);
    expect((await query({ table: 'redirects', action: 'delete', filters: [{ path: '', item: { col: 'id', op: 'eq', value: -1 } }] })).status).toBe(200);
  });
});

describe('files in media/', () => {
  it('are never deleted through the sync route', async () => {
    await protect(false);
    expect((await file({ op: 'remove', folder: 'media', paths: ['a.jpg'] })).status).toBe(403);
  });
});
