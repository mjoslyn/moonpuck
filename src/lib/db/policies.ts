// Who may read and write each table, as the database's row security policies had it (the migrations
// up to *_awaiting_password.sql). The server's own role (`service`) isn't checked. Everyone else is a
// signed-in person: editors and admins get what the rules give them; anyone else (members, sign-ups,
// visitors) gets nothing. Reads a role may not make return no rows; refused inserts and writes whose
// rows fail a check are errors; updates and deletes reach only the rows the role may change. A site's
// own tables (its plugins' too) have theirs in src/site/db.ts.
import type { Filter } from './query';
import { admins, adminsOrEditorsWhen, all, editors, nobody, readOnly, type Ctx, type Rule, type TablePolicy } from './access';
import { SITE_POLICIES } from '../../site/db';
import { isDemo } from '../env';

export type { Access, Ctx, Role, Rule, TablePolicy } from './access';

/** A campaign's columns its sending run writes (src/lib/mailing/send.ts), null on every draft. */
export const SENT_COLUMNS = ['html', 'text_rendered', 'vars', 'started_at', 'sent_at', 'claim_token', 'claimed_at'];

export const POLICIES: Record<string, TablePolicy> = {
  campaign_batches: readOnly(editors),
  campaign_links: readOnly(editors),
  campaign_sends: readOnly(editors),
  link_clicks: readOnly(editors),
  mail_events: readOnly(editors),
  // Editors save campaigns only as drafts, and never what sending writes (the frozen email, its claim and
  // dates: SENT_COLUMNS); sending, scheduling and approving are admins'.
  campaigns: all(editors, adminsOrEditorsWhen({ col: 'status', op: 'eq', value: 'draft' }, (r) => r.status === 'draft' && SENT_COLUMNS.every((k) => r[k] == null))),
  // Editors change a digest only while it is off.
  digests: all(editors, adminsOrEditorsWhen({ col: 'enabled', op: 'eq', value: false }, (r) => r.enabled === false)),
  compose_jobs: all(editors, editors),
  compose_sessions: all(editors, editors),
  email_templates: all(editors, editors),
  entries: all(editors, editors),
  entry_drafts: all(editors, editors),
  entry_terms: all(editors, editors),
  forms: all(editors, editors),
  // Editors make segments; changes and deletes go through the segments API, which checks (as the server)
  // that no campaign waiting to go out or digest that is on uses the rules an editor changes.
  mail_segments: { select: editors, insert: editors, update: admins, delete: admins },
  media: all(editors, editors),
  revisions: all(editors, editors),
  // A campaign's saved versions (src/lib/mailing/revisions.ts): written by the server (the campaigns API).
  campaign_revisions: readOnly(editors),
  // Comments on shared pages and newsletters (src/lib/share/comments.ts): written by the server.
  share_comments: readOnly(editors),
  templates: all(editors, editors),
  terms: all(editors, editors),
  ticket_emails: all(editors, editors),
  // Stock counts, set in a product's settings (they save as they change).
  shop_stock: all(editors, editors),
  contact_lists: all(editors, admins),
  contacts: all(editors, admins),
  mail_lists: all(editors, admins),
  members: all(editors, admins),
  // Rules are admins' (Settings > Redirects); an entry's or term's moved address writes its own as the server.
  redirects: all(editors, admins),
  settings: all(editors, admins),
  form_submissions: { select: editors, insert: nobody, update: nobody, delete: editors },
  not_found: { select: editors, insert: nobody, update: nobody, delete: editors },
  // Orders and waitlists change through the attendee list's actions, which write as the server.
  ticket_orders: readOnly(editors),
  // Shop orders: editors read; the server writes (checkout, payment, the Orders screen's actions).
  shop_orders: readOnly(editors),
  shop_order_events: readOnly(editors),
  // Donations and monthly gifts: written by the server (checkout, webhooks, the Donations screen's API).
  donations: readOnly(editors),
  donation_plans: readOnly(editors),
  // Discounts: editors make and change them (Shop > Discounts).
  shop_discounts: all(editors, editors),
  ticket_waitlist: readOnly(editors),
  mail_suppressions: readOnly(admins),
  mail_log: readOnly(admins),
  // Signed sync requests' nonces (src/lib/sync-remote.ts): the server's only.
  sync_nonces: all(nobody, nobody),
  // Site statistics (src/lib/stats.ts): counted by the server, read by editors (Stats).
  site_stats: readOnly(editors),
  site_stat_visitors: all(nobody, nobody),
  // Admins change other people's profiles; editors rename themselves but don't change their own role.
  profiles: {
    select: editors,
    insert: nobody,
    update: {
      using: (c) => (admins(c) ? true : editors(c) ? { col: 'id', op: 'eq', value: c.uid ?? '' } : false),
      check: (c, row) => (admins(c) && row.id !== c.uid) || (editors(c) && row.id === c.uid && row.role === c.role),
    },
    delete: nobody,
  },
};

/** Tables of people's own details, closed to everyone but admins on a demo (Demo mode, policyFor). */
export const DEMO_PRIVATE = new Set([
  'form_submissions',
  'contacts',
  'contact_lists',
  'members',
  'shop_orders',
  'shop_order_events',
  'donations',
  'donation_plans',
  'ticket_orders',
  'ticket_waitlist',
  'share_comments',
  'campaign_sends',
  'link_clicks',
  'mail_events',
  'mail_log',
  'mail_suppressions',
]);

/** The core's policies with the site's (src/site/db.ts) for its own tables; a core table keeps the core's. */
export const withSitePolicies = (core: Record<string, TablePolicy>, site: Record<string, TablePolicy>): Record<string, TablePolicy> => ({ ...site, ...core });
const ALL_POLICIES = withSitePolicies(POLICIES, SITE_POLICIES);

/**
 * What `ctx` may do with `table`: `true` (all rows), `false` (nothing), or for a read a filter on the
 * rows it sees, for a write (`write`) a Rule with conditions. Tables without policies are the server's.
 */
export function policyFor(table: string, op: 'select', ctx: Ctx): boolean | Filter;
export function policyFor(table: string, op: 'insert' | 'update' | 'delete', ctx: Ctx, write: true): boolean | Rule;
export function policyFor(table: string, op: 'select' | 'insert' | 'update' | 'delete', ctx: Ctx, _write?: true): boolean | Filter | Rule {
  if (ctx.role === 'service') return true;
  // On a demo, visitors are editors: what other visitors gave (their submissions, orders, addresses,
  // comments) is the demo's owners' (admins) alone.
  if (ctx.role !== 'admin' && DEMO_PRIVATE.has(table) && isDemo()) return false;
  const p = ALL_POLICIES[table];
  if (!p || ctx.role === 'none') return false;
  const access = p[op];
  if (typeof access === 'function') return access(ctx);
  // A rule whose rows aren't reachable for this role at all is a plain refusal.
  return access.using(ctx) === false ? false : access;
}
