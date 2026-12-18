// A site's own guide, merged into these docs: the site's pages in ../src/site/docs/ (Markdown or MDX, with
// Starlight's frontmatter) become a section of the Editor guide (or the Admin guide), so a site's copy of
// the docs is the core's, kept current by core updates, plus its own pages.
//
//   src/site/docs/docs.json    { "label", "slug", "section", "title", "home", "screencastHost" } (all optional)
//   src/site/docs/*.md         the pages, at /<slug>/<name>/ (index.md is /<slug>/)
//   src/site/docs/media/       pictures and videos, served at /<slug>/...
//
// The site's Worker serves the docs at /docs/ to its editors and admins (`npm run build` builds them with that
// base, scripts/docs.mjs; the middleware checks the visitor, src/lib/site-docs.ts).
//
// astro.config.mjs calls siteDocs() as the config loads (dev and build alike): the pages are copied into
// src/content/docs/<slug>/ and the media into public/<slug>/ (each with a .gitignore of its own, so git
// leaves them out), replacing earlier copies. Without src/site/docs/ nothing is copied and the docs are the core's alone.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const SITE_DOCS = join(here, '..', 'src', 'site', 'docs');
// Where the copies go, and the file that lists them, so the next run removes only what it made.
const MADE = join(here, '.site-docs.json');

const PAGE = /\.(md|mdx)$/;

/** The site's guide's settings, without copying anything, or null when the site has none (the site's
 * astro.config.mjs reads it for the address the help button opens). */
export function siteGuide(root = SITE_DOCS) {
  if (!existsSync(root) || !readdirSync(root).some((f) => PAGE.test(f))) return null;
  const settings = existsSync(join(root, 'docs.json')) ? JSON.parse(readFileSync(join(root, 'docs.json'), 'utf8')) : {};
  const slug = String(settings.slug || 'site-guide').replace(/[^a-z0-9-]/g, '');
  if (['editors', 'admins', 'docs', 'site', 'content', 'features', 'internals', 'video', 'api', '_astro', 'pagefind'].includes(slug)) {
    throw new Error(`src/site/docs/docs.json: "${slug}" is one of the core docs' own folders; choose another slug`);
  }
  const section = settings.section || 'editors';
  if (!['editors', 'admins'].includes(section)) {
    throw new Error(`src/site/docs/docs.json: "section" is "editors" (the Editor guide) or "admins" (the Admin guide)`);
  }
  return { slug, section, label: settings.label || 'This site', title: settings.title, home: Boolean(settings.home), github: settings.github !== false };
}

/** Copy the site's guide in place and answer its settings, or null when the site has none. */
export function siteDocs() {
  const made = existsSync(MADE) ? JSON.parse(readFileSync(MADE, 'utf8')) : [];
  for (const path of made) rmSync(join(here, path), { recursive: true, force: true });
  rmSync(MADE, { force: true });
  const guide = siteGuide();
  if (!guide) return null;
  const { slug } = guide;
  const pages = join('src', 'content', 'docs', slug);
  const media = join('public', slug);
  const out = [pages];
  mkdirSync(join(here, pages), { recursive: true });
  for (const file of readdirSync(SITE_DOCS).filter((f) => PAGE.test(f))) {
    writeFileSync(join(here, pages, file), withoutEditLink(readFileSync(join(SITE_DOCS, file), 'utf8')));
  }
  if (existsSync(join(SITE_DOCS, 'media')) && statSync(join(SITE_DOCS, 'media')).isDirectory()) {
    cpSync(join(SITE_DOCS, 'media'), join(here, media), { recursive: true });
    out.push(media);
  }
  for (const dir of out) writeFileSync(join(here, dir, '.gitignore'), '*\n');
  writeFileSync(MADE, JSON.stringify(out));
  return guide;
}

// The site's pages aren't in the core's repository, so the core's "Edit page" link would lead nowhere: a
// page without its own editUrl gets none.
function withoutEditLink(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!front) return `---\neditUrl: false\n---\n${text}`;
  if (/^editUrl:/m.test(front[1])) return text;
  return text.replace(/^---\r?\n/, '---\neditUrl: false\n');
}

/**
 * A page built under a base (a site's /docs/) with the base on its own root links. Starlight puts it on its
 * links, not on the pages' (written from the root: /editors/..., a video's /<guide>/video/...). A link
 * already under the base names one of the built folders (`top`) after it (/docs/editors/, /docs/_astro/);
 * one that doesn't is a page's link to the developer docs' own folder (/docs/local-setup/, now
 * /docs/docs/local-setup/). Links to anything but the built folders are the site's own pages and stay.
 */
export function withBase(html, base, top) {
  const root = base.replace(/^\/|\/$/g, '');
  const fix = (url) => {
    if (url.startsWith('//')) return url;
    const [first, second = ''] = url.slice(1).split(/[/?#]/);
    if (first === root) return second === '' || top.has(second) ? url : `/${root}${url}`;
    return top.has(first) ? `/${root}${url}` : url;
  };
  return html.replace(/\b(href|src|poster)=(["'])(\/[^"']*)\2/g, (_, attr, q, url) => `${attr}=${q}${fix(url)}${q}`);
}

/** A guide's pages (`docs-site/src/content/docs/<guide>/`, one level) as sidebar slugs, in the order
 *  Starlight's autogenerated sidebar gives them: `sidebar.order`, pages without one after, then the slug. */
export function guidePages(guide, root = join(here, 'src', 'content', 'docs')) {
  const dir = join(root, guide);
  const pages = readdirSync(dir)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => {
      const name = f.replace(/\.mdx?$/, '');
      const front = readFileSync(join(dir, f), 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
      const order = front.match(/^sidebar:[\s\S]*?^\s+order:\s*(-?\d+)/m)?.[1];
      return { slug: name === 'index' ? guide : `${guide}/${name}`, order: order === undefined ? Infinity : Number(order) };
    });
  return pages.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)).map((p) => p.slug);
}

/** A guide's sidebar with a site's pages as a group in it, just before the guide's Common questions (else at
 *  the end). */
export function withSiteGroup(pages, group, guide) {
  const at = pages.indexOf(`${guide}/common-questions`);
  const i = at < 0 ? pages.length : at;
  return [...pages.slice(0, i), group, ...pages.slice(i)];
}
