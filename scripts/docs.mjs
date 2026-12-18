// The docs (docs-site/) with this site's own guide merged in (src/site/docs/; docs-site/site-docs.mjs).
//   npm run docs:dev       the docs at http://localhost:4322, with the site's guide
//   npm run docs:build     docs-site/dist, at the root (moonpuck.com)
//   node scripts/docs.mjs site   (the end of `npm run build`) for a site with its own guide: the docs built
//                          under /docs/ into the Worker's static files (dist/client/docs/), which the site
//                          serves to its editors and admins only (src/lib/site-docs.ts)
// Installs docs-site's packages first when they aren't there.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteGuide, withBase } from '../docs-site/site-docs.mjs';

export const DOCS_BASE = '/docs';

const run = (cmd, args, cwd = '.', env = {}) => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const what = process.argv[2];
if (!['dev', 'build', 'site'].includes(what)) {
  console.error('usage: node scripts/docs.mjs dev|build|site');
  process.exit(1);
}
const guide = siteGuide();
if (what === 'site' && !guide) process.exit(0);
if (!existsSync('docs-site/node_modules')) run('npm', ['ci'], 'docs-site');
if (what === 'dev') run('npx', ['astro', 'dev', '--port', '4322'], 'docs-site');
else if (what === 'build') run('npm', ['run', 'build'], 'docs-site');
else {
  // The site's address, for the docs' canonical links (wrangler.jsonc's SITE_URL).
  const siteUrl = /"SITE_URL"\s*:\s*"([^"]+)"/.exec(existsSync('wrangler.jsonc') ? readFileSync('wrangler.jsonc', 'utf8') : '')?.[1];
  run('npm', ['run', 'build'], 'docs-site', { DOCS_BASE, ...(siteUrl ? { DOCS_SITE: siteUrl } : {}) });
  underBase('docs-site/dist');
  // /docs/ opens on the site's guide when it says so, else the Editor guide (in place of moonpuck.com's home).
  const start = `${DOCS_BASE}/${guide.home ? guide.slug : 'editors'}/`;
  writeFileSync('docs-site/dist/index.html', `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${start}"><link rel="canonical" href="${start}"><a href="${start}">Docs</a>\n`);
  const into = `dist/client${DOCS_BASE}`;
  rmSync(into, { recursive: true, force: true });
  cpSync('docs-site/dist', into, { recursive: true });
  console.log(`the docs, at ${DOCS_BASE}/, in ${into}`);
}


/** The base on each built page's root links (withBase, docs-site/site-docs.mjs). */
function underBase(dir) {
  const top = new Set(readdirSync(dir));
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.html')) {
        const html = readFileSync(path, 'utf8');
        const out = withBase(html, DOCS_BASE, top);
        if (out !== html) writeFileSync(path, out);
      }
    }
  };
  walk(dir);
}
