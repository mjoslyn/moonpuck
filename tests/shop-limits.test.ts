// Limits on what one visitor can do to the shop, tickets and donations: units held unpaid at once
// (shop_order_create), checkouts one address starts in a minute (before the site-wide count), and discount
// codes tried, with one answer for every code that can't be used.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { siteDb } from '../src/lib/db/site';
import { PROVIDERS } from '../src/lib/payments';
import { BUYER_HELD_UNITS, startShopCheckout } from '../src/lib/shop/orders';
import { CODE_REFUSED, CODE_TOO_MANY, CODE_TRIES, discountCandidates } from '../src/lib/shop/discount-lookup';
import { cleanDiscount } from '../src/lib/shop/discounts';
import { startDonation } from '../src/lib/donations/donations';
import { startCheckout } from '../src/lib/tickets/orders';
import { attachEvent, createTicket } from '../src/lib/tickets/setup';

vi.mock('../src/lib/forms/mail', async (actual) => ({ ...(await actual<object>()), sendMail: async () => true }));

let made = 0;
Object.assign(PROVIDERS.stripe, {
  configured: () => true,
  create: async () => ({ ref: `cs_l${++made}`, url: `https://pay.example/cs_l${made}` }),
  check: async () => ({ status: 'pending' }),
  close: async () => {},
});

const db = siteDb();
const SHOP = { enabled: true, provider: 'stripe', pickup: [{ id: 'store', name: 'The store', address: '1 Main St', fee: 0, place: 'US-NY' }], tax: { rate: 0 } };
beforeEach(async () => {
  const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
  await db.from('settings').upsert({ key: 'site', value: { ...((data?.value as object) ?? {}), shop: SHOP, events: { enabled: true }, donations: { enabled: true, provider: 'stripe' } } });
  await db.from('shop_discounts').delete().gt('id', 0);
});

let n = 0;
const product = async (fields: Record<string, unknown>) => (await db.from('entries').insert({ type: 'product', slug: `l-${++n}`, title: `Thing ${n}`, status: 'publish', fields: { shop: { price: 1000, ...fields } } }).select('id').single()).data!.id as number;
const soon = () => new Date(Date.now() + 30 * 60_000).toISOString();
const order = (more: Record<string, unknown>) => ({ token: `t-${++n}`, code: `C${n}`, status: 'pending', provider: 'stripe', name: 'A', email: 'a@example.org', quantity: 1, subtotal: 1000, total: 1000, currency: 'USD', expires_at: soon(), ...more });

describe('units held unpaid', () => {
  it('refuse an order past the units one buyer holds, by email and by address', async () => {
    const lines = (quantity: number, track = true) => [{ product: 1, variant: 'default', quantity, track }];
    await db.from('shop_orders').insert(order({ email: 'holder@example.org', ip: '198.51.100.20', lines: lines(BUYER_HELD_UNITS - 10) }));
    const limits = { client: { orders: 100, held: BUYER_HELD_UNITS } };
    const rpc = (email: string, ip: string, quantity: number, track = true) =>
      db.rpc('shop_order_create', { p_order: { ...order({ email, ip, lines: lines(quantity, track) }) }, p_limits: limits });
    expect((await rpc('holder@example.org', '', 11)).data).toMatchObject({ ok: false, held: true });
    expect((await rpc('other@example.org', '198.51.100.20', 11)).data).toMatchObject({ ok: false, held: true });
    // Lines whose stock isn't counted hold nothing.
    expect((await rpc('holder@example.org', '', 50, false)).data).toMatchObject({ ok: true });
    // Within the share: refused only for the stock (product 1 has none), not the buyer's holds.
    expect((await rpc('holder@example.org', '', 10)).data).toMatchObject({ ok: false, line: { product: 1 } });
  });

  it('send the buyer back with the limit at checkout', async () => {
    const p = await product({ trackStock: true });
    await db.from('shop_stock').insert({ product_id: p, variant: 'default', on_hand: 1000 });
    await db.from('shop_orders').insert(order({ email: 'stack@example.org', lines: [{ product: p, variant: 'default', quantity: BUYER_HELD_UNITS - 5, track: true }] }));
    const r = await startShopCheckout({ lines: [{ product: p, variant: 'default', quantity: 6 }], name: 'Stack', email: 'stack@example.org', option: 'pickup:store' }, 'http://localhost');
    expect(r).toMatchObject({ error: 'limit' });
  });
});

describe('checkouts per address in a minute', () => {
  it('stop one address before the site-wide count in the shop', async () => {
    const p = await product({});
    // Paid orders: no part of the buyer's hourly share.
    for (let i = 0; i < 5; i++) await db.from('shop_orders').insert(order({ status: 'paid', ip: '198.51.100.30', email: `p${i}@example.org`, lines: [] }));
    const body = { lines: [{ product: p, variant: 'default', quantity: 1 }], name: 'Ada', email: 'ada-min@example.org', option: 'pickup:store' };
    expect(await startShopCheckout(body, 'http://localhost', null, '198.51.100.30')).toMatchObject({ error: 'busy' });
    expect(await startShopCheckout(body, 'http://localhost', null, '198.51.100.31')).toMatchObject({ redirect: expect.any(String) });
  });

  it('stop one address in donations', async () => {
    for (let i = 0; i < 5; i++) await db.from('donations').insert({ token: `dl-${i}`, code: `DL${i}`, provider: 'stripe', amount: 5000, total: 5000, name: 'D', email: `d${i}@example.org`, ip: '198.51.100.40' });
    expect(await startDonation({ amount: '5000', name: 'Ada', email: 'ada-gift@example.org' }, 'http://localhost', '198.51.100.40')).toMatchObject({ error: 'busy' });
    expect(await startDonation({ amount: '5000', name: 'Ada', email: 'ada-gift@example.org' }, 'http://localhost', '198.51.100.41')).toMatchObject({ redirect: expect.any(String) });
  });

  it('stop one address in tickets, whichever events it ordered for', async () => {
    const { data: ev } = await db.from('entries').insert({ type: 'event', slug: 'limits-fair', title: 'Fair', status: 'publish', content: { content: [], root: { props: {} } }, fields: { start: '2099-07-01T18:00', end: '2099-07-01T22:00' } }).select('id').single();
    const free = { types: [{ id: 'ga', name: 'General admission', price: 0 }] };
    const { id: ticket } = await createTicket(db, 'Fair entry', free);
    const { id: other } = await createTicket(db, 'Other entry', free);
    expect(await attachEvent(db, ev!.id, ticket!)).toBeNull();
    for (let i = 0; i < 5; i++) await db.from('ticket_orders').insert({ token: `tl-${i}`, code: `TL${i}`, entry_id: other, status: 'paid', provider: 'free', name: 'T', email: `t${i}@example.org`, quantity: 1, amount: 0, ip: '198.51.100.50' });
    const form = () => {
      const f = new FormData();
      f.set('event', String(ticket));
      f.set('q[ga]', '1');
      f.set('name', 'Ada');
      f.set('email', 'ada-ticket@example.org');
      return f;
    };
    expect(await startCheckout(form(), 'http://localhost', null, '198.51.100.50')).toContain('tickets=busy');
    expect(await startCheckout(form(), 'http://localhost', null, '198.51.100.51')).not.toContain('tickets=busy');
  });
});

describe('discount codes tried', () => {
  const discount = async (raw: Record<string, unknown>) => {
    const row = cleanDiscount(raw);
    if (typeof row === 'string') throw new Error(row);
    await db.from('shop_discounts').insert(row);
  };

  it('answer the same for every code that can’t be used', async () => {
    await discount({ code: 'GOLD', value: 10, members_only: true });
    await discount({ code: 'OLD', value: 10, ends_at: '2020-01-01' });
    await discount({ code: 'LATER', value: 10, starts_at: '2099-01-01' });
    await discount({ code: 'OFF', value: 10, active: false });
    for (const code of ['NOPE', 'GOLD', 'OLD', 'LATER', 'OFF']) expect((await discountCandidates(db, { code })).problem).toBe(CODE_REFUSED);
  });

  it('count different codes a visitor tries, and stop them past the limit', async () => {
    await discount({ code: 'REAL', value: 10 });
    const client = '198.51.100.60';
    // A code that works doesn't count.
    for (let i = 0; i < CODE_TRIES + 5; i++) expect((await discountCandidates(db, { code: 'REAL', client })).problem).toBeUndefined();
    for (let i = 0; i < CODE_TRIES; i++) expect((await discountCandidates(db, { code: `GUESS${i}`, client })).problem).toBe(CODE_REFUSED);
    // The same code again (the cart pricing itself again) isn't a new try.
    expect((await discountCandidates(db, { code: 'GUESS0', client })).problem).toBe(CODE_REFUSED);
    expect((await discountCandidates(db, { code: 'GUESS-NEW', client })).problem).toBe(CODE_TOO_MANY);
    // Past the limit, even a real code isn't looked up.
    expect((await discountCandidates(db, { code: 'REAL', client })).problem).toBe(CODE_TOO_MANY);
    // Another visitor is unaffected.
    expect((await discountCandidates(db, { code: 'REAL', client: '198.51.100.61' })).problem).toBeUndefined();
  });

  it('stop checkout with the same answer', async () => {
    const p = await product({});
    const r = await startShopCheckout({ lines: [{ product: p, variant: 'default', quantity: 1 }], name: 'Ada', email: 'ada-code@example.org', option: 'pickup:store', code: 'WHAT' }, 'http://localhost', null, '198.51.100.70');
    expect(r).toEqual({ error: 'discount', message: CODE_REFUSED });
  });
});
