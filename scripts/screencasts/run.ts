// Record the Editor guide's screencasts (see lib.ts). With names, only those scenes.
//   npx tsx --env-file=.env scripts/screencasts/run.ts [index pages-and-posts ...]
// Restores the demo state before each scene (reset.sh); NO_RESET=1 skips that.
// --site records the site's own guide's scenes instead (src/site/docs/screencasts/*.ts, into
// src/site/docs/media/video/), its address bar showing docs.json's "screencastHost", against the site's own
// local content (no reset).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { launch, record, signedInState, type RecordOptions, type SceneDef } from './lib';

const forSite = process.argv.includes('--site');
const dir = forSite ? pathToFileURL('src/site/docs/screencasts/') : new URL('./scenes/', import.meta.url);
const options: RecordOptions = {};
if (forSite) {
  const settings = existsSync('src/site/docs/docs.json') ? JSON.parse(readFileSync('src/site/docs/docs.json', 'utf8')) : {};
  options.outDir = 'src/site/docs/media/video';
  if (settings.screencastHost) options.host = settings.screencastHost;
}
const all = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const wanted = process.argv.slice(2).filter((a) => a !== '--site');
const names = wanted.length ? wanted : all;
const unknown = names.filter((n) => !all.includes(n));
if (unknown.length) throw new Error(`no scene: ${unknown.join(', ')} (have: ${all.join(', ')})`);

const browser = await launch();
try {
  for (const name of names) {
    // Every scene starts from the same demo state (reset.sh), so what one scene makes isn't in the next.
    if (!forSite && existsSync('.screencast-state') && !process.env.NO_RESET) {
      if (spawnSync('sh', ['scripts/screencasts/reset.sh'], { stdio: 'ignore' }).status !== 0) throw new Error('reset.sh failed');
    }
    const def: SceneDef = (await import(new URL(`${name}.ts`, dir).href)).default;
    // A fresh session per scene: a scene that signs out mustn't end the next one's.
    const state = def.signedIn === false ? undefined : await signedInState(browser);
    const t = Date.now();
    const out = await record(browser, def, state, options);
    console.log(`${out} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
} finally {
  await browser.close();
}
