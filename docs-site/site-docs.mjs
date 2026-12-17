// A site's own guide, merged into these docs: the site's pages in ../src/site/docs/ (Markdown or MDX, with
// Starlight's frontmatter) become a topic of their own beside the Editor, Admin and Developers guides, so a
// site's copy of the docs is the core's, kept current by core updates, plus its own pages.
//
//   src/site/docs/docs.json    { "label", "slug", "title", "site", "home", "screencastHost" } (all optional)
//   src/site/docs/*.md         the pages, at /<slug>/<name>/ (index.md is /<slug>/)
//   src/site/docs/media/       pictures and videos, served at /<slug>/...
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

/** Copy the site's guide in place and answer its settings, or null when the site has none. */
export function siteDocs() {
  const made = existsSync(MADE) ? JSON.parse(readFileSync(MADE, 'utf8')) : [];
  for (const path of made) rmSync(join(here, path), { recursive: true, force: true });
  rmSync(MADE, { force: true });
  if (!existsSync(SITE_DOCS) || !readdirSync(SITE_DOCS).some((f) => PAGE.test(f))) return null;

  const settings = existsSync(join(SITE_DOCS, 'docs.json')) ? JSON.parse(readFileSync(join(SITE_DOCS, 'docs.json'), 'utf8')) : {};
  const slug = String(settings.slug || 'site-guide').replace(/[^a-z0-9-]/g, '');
  if (['editors', 'admins', 'docs', 'site', 'content', 'features', 'internals', 'video', 'api'].includes(slug)) {
    throw new Error(`src/site/docs/docs.json: "${slug}" is one of the core docs' own folders; choose another slug`);
  }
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
  // A copy of its own opens on the site's guide (Workers' static assets read public/_redirects).
  if (settings.home) {
    writeFileSync(join(here, 'public', '_redirects'), `/ /${slug}/ 302\n`);
    out.push(join('public', '_redirects'));
  }
  for (const dir of out.filter((p) => !p.endsWith('_redirects'))) writeFileSync(join(here, dir, '.gitignore'), '*\n');
  writeFileSync(MADE, JSON.stringify(out));
  return {
    slug,
    label: settings.label || 'Site guide',
    title: settings.title,
    site: settings.site,
    home: Boolean(settings.home),
  };
}

// The site's pages aren't in the core's repository, so the core's "Edit page" link would lead nowhere: a
// page without its own editUrl gets none.
function withoutEditLink(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!front) return `---\neditUrl: false\n---\n${text}`;
  if (/^editUrl:/m.test(front[1])) return text;
  return text.replace(/^---\r?\n/, '---\neditUrl: false\n');
}
