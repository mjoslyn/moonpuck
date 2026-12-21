// Admin routes require a session (src/lib/auth) whose profile role is editor or admin, or a share link's
// cookie (src/lib/share) for its page's preview only (the `guest` role: a view link; editing is for editors). Site settings and
// users are for admins only. locals.db reads and writes as that role (src/lib/db/policies.ts).
import { demoGuard } from './lib/demo/guard';
import { defineMiddleware } from 'astro:middleware';
import { sessionDb, siteDb } from './lib/db/site';
import { isSessionCookie, refreshedCookies, sessionUser } from './lib/auth';
import { refreshSiteTimezone } from './lib/site/timezone';
import { refreshSavedKeys } from './lib/site-keys';
import { changesPages, PAGE_CACHE_TAG } from './lib/cache';
import { AUTOSAVE } from './lib/admin/revisions';
import { env, isDemo } from './lib/env';
import { adminOnlyIn, sitePlugins } from './lib/site/plugins';
import { guestLink, guestMay } from './lib/share/links';
import { docsFile, isDocsPath } from './lib/site-docs';
import { frameGuard } from './lib/frame-guard';
// Server-only work the page renderer calls (src/render/hooks.ts).
import './lib/mailing/page-data';
import './lib/shop/page-data';
import './lib/donations/page-data';

const PUBLIC_ADMIN = ['/admin/login/', '/admin/setup/', '/admin/set-password/', '/api/auth/login', '/api/auth/logout'];
// Admin screens and APIs only admins may open (and the site's plugins' own, `adminOnly`).
const ADMIN_ONLY = ['/admin/settings', '/admin/email-log', '/api/admin/connections', '/api/admin/taxonomies', '/api/admin/types', '/admin/users', '/admin/members', '/api/admin/redirects', '/api/admin/settings', '/api/admin/sync', '/api/admin/users', '/api/admin/members', '/api/admin/mailing/contacts', '/api/admin/mailing/lists'];

// Astro's own same-site check (security.checkOrigin) is off in astro.config.mjs and done here instead, the
// same way, so that these routes can be posted to from elsewhere: mail apps' one-click unsubscribe
// (RFC 8058) comes from the mail provider's servers.
const CROSS_SITE_POSTS = ['/api/mail/unsubscribe'];
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

/** A non-GET request from another site: refused when it is form-like (or has no content type at all). */
function crossSite(request: Request, url: URL): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method) || request.headers.get('origin') === url.origin) return false;
  const type = request.headers.get('content-type');
  return type === null || FORM_TYPES.some((t) => type.toLowerCase().includes(t));
}

const ENTRY_SAVE = /^\/api\/admin\/entries\/\d+\/?$/;

/** What a sync request, an admin query from the browser or an entry save does, for changesPages. */
async function bodyAction(request: Request, pathname: string): Promise<string | undefined> {
  // The editor's autosaves (drafts, so no public page changes).
  if (request.method === 'PUT' && ENTRY_SAVE.test(pathname)) {
    const body = await request.clone().json().catch(() => ({}));
    return body?.autosave === true && body?.action === 'draft' ? AUTOSAVE : undefined;
  }
  if (request.method !== 'POST') return undefined;
  if (pathname.startsWith('/api/admin/sync')) return (await request.clone().json().catch(() => ({})))?.action;
  if (pathname === '/api/admin/db' || pathname === '/api/sync/remote') {
    const body = await request.clone().json().catch(() => ({}));
    return body?.query?.action ?? (body?.call ? 'call' : undefined);
  }
  return undefined;
}

/** An answer with its headers changed. */
function withHeaders(r: Response, change: (headers: Headers) => void): Response {
  try {
    change(r.headers);
    return r;
  } catch {
    // A response with fixed headers (Response.redirect, a fetched one): a copy whose headers can change.
    const copy = new Response(r.body, r);
    change(copy.headers);
    return copy;
  }
}

/** Marks an answer noindex for search engines. */
async function noindex(res: Response | Promise<Response>) {
  const r = await res;
  if (r.headers.has('X-Robots-Tag')) return r;
  return withHeaders(r, (h) => h.set('X-Robots-Tag', 'noindex'));
}

/**
 * The session cookie renewed while answering (src/lib/auth sessionUser), with the signed-in hint, so the
 * browser's cookie lasts as long as the session. Only on answers for this visitor alone: the admin's,
 * member endpoints and those marked private or no-store (personal pages); never on a page cached for everyone.
 */
async function keepSession(request: Request, pathname: string, res: Response | Promise<Response>): Promise<Response> {
  const r = await res;
  const cookies = refreshedCookies(request);
  if (!cookies.length || r.headers.getSetCookie().some(isSessionCookie)) return r;
  const own = pathname.startsWith('/admin') || pathname.startsWith('/api/admin') || pathname.startsWith('/api/members/');
  if (!own && !/\b(private|no-store)\b/i.test(r.headers.get('Cache-Control') ?? '')) return r;
  return withHeaders(r, (h) => cookies.forEach((c) => h.append('Set-Cookie', c)));
}

let noindexAllValue: boolean | undefined;
/** Whether the whole site is kept out of search engines (SITE_NOINDEX=1 or true: a demo or preview copy).
 * Read once in the Worker, whose variables don't change while it runs; under astro dev on each request. */
function noindexAll(): boolean {
  if (noindexAllValue !== undefined) return noindexAllValue;
  const value = /^(1|true)$/i.test(env('SITE_NOINDEX')?.trim() ?? '');
  if (!import.meta.env.DEV) noindexAllValue = value;
  return value;
}

/** Whether the request came to another address than the site's own (SITE_URL): a workers.dev or preview
 * copy, which search engines are kept out of. Without SITE_URL every address counts as the site's. */
function offSite(url: URL): boolean {
  const own = env('SITE_URL');
  if (!own) return false;
  try {
    return new URL(own).host !== url.host;
  } catch {
    return false;
  }
}

// Pages are framed only by the site's own (the editor's canvas, previews, the form and email builders): no
// other site can show one in a frame to trick a click on it (clickjacking). Static files: public/_headers.
export const onRequest = defineMiddleware(async (context, next) => {
  // Every path through `answer` ends in a Response.
  return frameGuard((await answer(context, next)) as Response);
});

const answer = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (crossSite(context.request, context.url) && !CROSS_SITE_POSTS.includes(pathname)) {
    return new Response(`Cross-site ${context.request.method} form submissions are forbidden`, { status: 403 });
  }
  // Independent reads: at most once a minute each, together.
  await Promise.all([refreshSiteTimezone(), refreshSavedKeys()]);
  // The other copy's queries during a sync (signed; the route checks them) clear the pages as edits do.
  if (pathname === '/api/sync/remote') return purgeAfter(context, next);
  // The docs (src/lib/site-docs.ts) are for editors and admins, signed in as for the admin.
  const isDocs = isDocsPath(pathname);
  const isAdmin = pathname.startsWith('/admin') || pathname.startsWith('/api/admin') || isDocs;
  // The admin is never indexed, nor is any page at an address other than the site's, nor any at all
  // while SITE_NOINDEX is set.
  if (!isAdmin) {
    // A demo reads guests' comments as it reads editors' saves (src/lib/demo/guard.ts).
    if (pathname === '/api/share/comment' && isDemo()) {
      const refused = await demoGuard(context.request, pathname, { id: '', role: 'guest' });
      if (refused) return refused;
    }
    return keepSession(context.request, pathname, noindexAll() || offSite(context.url) ? noindex(next()) : next());
  }
  if (PUBLIC_ADMIN.some((p) => pathname.startsWith(p))) return noindex(next());

  const user = await sessionUser(context.request);
  const { data: profile } = user ? await siteDb().from('profiles').select('role, display_name').eq('id', user.id).maybeSingle() : { data: null };
  if (!user || !profile || !['editor', 'admin'].includes(profile.role)) {
    // Someone without an editor's account, with a share link's cookie: its page's preview only (a view link).
    const link = await guestLink(context.request, pathname);
    if (link && guestMay(link, context.request.method, pathname)) {
      context.locals.db = sessionDb({ role: 'guest' });
      context.locals.user = { id: '', email: '', role: 'guest', name: link.label ? `Guest (${link.label})` : 'Guest' };
      context.locals.share = link;
      // Links followed from the preview don't tell other sites where they came from (same-origin, not
      // no-referrer: that makes browsers send Origin: null on form posts, which the same-site check refuses).
      // Not purgeAfter: a guest only reads.
      return withHeaders(await noindex(next()), (h) => h.set('Referrer-Policy', 'same-origin'));
    }
  }
  if (!user) {
    if (pathname.startsWith('/api/')) return new Response('Unauthorized', { status: 401 });
    return context.redirect(`/admin/login/?next=${encodeURIComponent(pathname)}`);
  }
  if (!profile || !['editor', 'admin'].includes(profile.role)) {
    if (pathname.startsWith('/api/')) return new Response('Forbidden', { status: 403 });
    return context.redirect('/admin/login/?error=forbidden');
  }
  if (profile.role !== 'admin' && (ADMIN_ONLY.some((p) => pathname.startsWith(p)) || adminOnlyIn(await sitePlugins(), pathname))) {
    if (pathname.startsWith('/api/')) return new Response('Admins only', { status: 403 });
    return context.redirect('/admin/?error=admins-only');
  }
  // A demo's limits on visitors (src/lib/demo): Claude's answers counted, saves read for script and offensive words.
  if (isDemo()) {
    const refused = await demoGuard(context.request, pathname, { id: user.id, role: profile.role });
    if (refused) return refused;
  }
  if (isDocs) return keepSession(context.request, pathname, noindex(docsFile(context.request).then((file) => file ?? next())));
  context.locals.db = sessionDb({ role: profile.role, uid: user.id });
  context.locals.user = { id: user.id, email: user.email ?? '', role: profile.role, name: profile.display_name ?? '' };
  return keepSession(context.request, pathname, purgeAfter(context, () => noindex(next())));
});

/** Answers the request, then clears the CDN's cached pages if it was an edit that succeeded (src/lib/cache.ts), so it shows at once. */
async function purgeAfter(context: Parameters<Parameters<typeof defineMiddleware>[0]>[0], answer: () => Promise<Response>): Promise<Response> {
  const { method } = context.request;
  const { pathname } = context.url;
  const action = await bodyAction(context.request, pathname);
  const response = await answer();
  if ((response.ok || response.status === 303) && changesPages(method, pathname, action) && context.cache.enabled) {
    // 303: form posts (bulk actions, terms) answer with a redirect back to the list.
    // A failed purge is logged, not the edit's failure: the pages refresh within the minute anyway.
    await context.cache.invalidate({ tags: [PAGE_CACHE_TAG] }).catch((e: Error) => console.error(`page cache purge failed: ${e.message}`));
  }
  return response;
}
