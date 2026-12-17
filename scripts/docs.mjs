// The docs (docs-site/) with this site's own guide merged in (src/site/docs/; docs-site/site-docs.mjs).
//   npm run docs:dev       the docs at http://localhost:4322, with the site's guide
//   npm run docs:build     docs-site/dist
//   npm run docs:deploy    build, then deploy to the site's own Worker (src/site/docs/wrangler.jsonc)
// Installs docs-site's packages first when they aren't there.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const run = (cmd, args, cwd = '.') => {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const what = process.argv[2];
if (!['dev', 'build', 'deploy'].includes(what)) {
  console.error('usage: node scripts/docs.mjs dev|build|deploy');
  process.exit(1);
}
if (what === 'deploy' && !existsSync('src/site/docs/wrangler.jsonc')) {
  console.error('no src/site/docs/wrangler.jsonc: the site\'s docs Worker (its name and domain) goes there; see CORE.md, Site guide');
  process.exit(1);
}
if (!existsSync('docs-site/node_modules')) run('npm', ['ci'], 'docs-site');
if (what === 'dev') run('npx', ['astro', 'dev', '--port', '4322'], 'docs-site');
else {
  run('npm', ['run', 'build'], 'docs-site');
  if (what === 'deploy') run('npx', ['wrangler', 'deploy', '-c', 'src/site/docs/wrangler.jsonc']);
}
