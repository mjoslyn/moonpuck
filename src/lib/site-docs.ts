// The docs (docs-site/: the Editor, Admin and developer guides, with the site's own guide merged in),
// built under /docs/ into the Worker's static files by `npm run build` for a site with its own guide
// (src/site/docs/; scripts/docs.mjs site). The Worker runs first for /docs/* (wrangler.jsonc's
// assets.run_worker_first), so the middleware lets only signed-in editors and admins read them.
import guide from 'virtual:site-docs';
import { brandDocs, docsBrand } from './docs-brand';
import { bindings } from './platform';

export const DOCS_PATH = '/docs';
export const SITE_GUIDE: { slug: string; home: boolean } | null = guide ?? null;

/** Whether an address is the docs' (only on a site whose build has them). */
export const isDocsPath = (pathname: string): boolean =>
  SITE_GUIDE !== null && (pathname === DOCS_PATH || pathname.startsWith(`${DOCS_PATH}/`));

/** Where the help button opens the docs: the site's guide when it is their home, else the Editor or Admin guide. */
export const docsStart = (isAdmin: boolean): string | null =>
  SITE_GUIDE ? `${DOCS_PATH}/${SITE_GUIDE.home ? SITE_GUIDE.slug : isAdmin ? 'admins' : 'editors'}/` : null;

/** The docs' file for the request, kept out of shared caches, or null when there is none (astro dev, a missing page). */
export async function docsFile(request: Request): Promise<Response | null> {
  const assets = bindings()?.ASSETS;
  if (!assets) return null;
  // Pages are changed as they are served (the site's look), so their files' validators don't describe the
  // answer: asked for without them.
  const page = /(\/|\.html)$/.test(new URL(request.url).pathname);
  const asked = page ? new Request(request) : request;
  if (page) for (const h of ['If-None-Match', 'If-Modified-Since']) asked.headers.delete(h);
  const file = await assets.fetch(asked);
  if (file.status === 404) return null;
  const html = (file.headers.get('Content-Type') ?? '').includes('text/html');
  const res = html ? new Response(brandDocs(await file.text(), await docsBrand()), file) : new Response(file.body, file);
  if (html) for (const h of ['Content-Length', 'ETag', 'Last-Modified']) res.headers.delete(h);
  res.headers.set('Cache-Control', 'private, max-age=300');
  return res;
}
