---
title: A site's own guide
description: Pages about a site's own features, merged into a copy of these docs that stays current with core updates.
sidebar:
  order: 7
---

A site with features of its own (its blocks, types and endpoints) can document them for its editors in
`src/site/docs/`. The docs here (`docs-site/`) build with those pages merged in, as a section of the Editor
guide's or the Admin guide's sidebar, just before its Common questions. The core's pages come from the core, so each core update
(`npm run core:update`) brings their latest version, and the site's pages stay the site's.

## Layout

```
src/site/docs/
  docs.json          the guide's name and where its copy lives (all optional)
  index.md           the guide's first page, at /<slug>/
  build-your-day.md  a page, at /<slug>/build-your-day/
  media/             pictures and videos, served at /<slug>/...
  screencasts/       scenes for the guide's clips (below)
  wrangler.jsonc     the Worker that serves the site's copy (below)
```

Pages are Markdown or MDX with Starlight's frontmatter (`title`, `description`, `sidebar.order`). Link to
the core's pages as usual (`/editors/page-editor/`), and to media with the slug (`/<slug>/video/x.mp4`).
A page gets no "Edit page" link (it isn't in the core's repository) unless it sets `editUrl`.

`docs.json`:

```json
{
  "label": "Ellicottville features",
  "slug": "ellicottville",
  "section": "editors",
  "home": true,
  "github": false,
  "screencastHost": "www.example.org"
}
```

- `label`: the section's name in the sidebar (default This site).
- `slug`: its address (default `site-guide`); not one of the core's folders.
- `section`: the guide it sits in, `editors` (the default) or `admins`.
- `title`: the docs' name in the header (default moonpuck), on moonpuck.com's kind of build; the site's own
  copy shows the site's name.
- `home`: `/docs/` opens the site's guide (else the Editor guide).
- `github`: `false` leaves out the GitHub link in the header and the core pages' Edit page links (on by
  default).
- `screencastHost`: the host the screencasts' address bar shows.

`docs-site/site-docs.mjs` copies the pages into `docs-site/src/content/docs/<slug>/` and the media into
`docs-site/public/<slug>/` whenever the docs build or run (each with a `.gitignore` of its own), and the
sidebar gets the section. Without `src/site/docs/` the docs are the core's alone.

## Where they are served

The site serves the docs itself, at `/docs/`, to signed-in editors and admins only. `npm run build` builds
them after the site (`node scripts/docs.mjs site`), under that address, into the Worker's static files, so
a deploy carries them with the site. The Worker answers `/docs/*` before its static files, which
`wrangler.jsonc` sets:

```jsonc
"assets": { "binding": "ASSETS", "run_worker_first": ["/docs/*"] },
```

Anyone not signed in as an editor or admin is sent to sign in, and comes back to the page they asked for.
`/docs/` opens on the site's guide when `docs.json` sets `home`, else the Editor guide, and the admin bar's
**?** goes to `/docs/` (`HELP_URL` and `ADMIN_HELP_URL` still override it).

The pages are served in the site's look: its theme's colors and fonts (Settings > Theme), its icon
(Settings > Social) in the header and the tab, and its name in the header, put in as each page is served,
so a change there shows within a few minutes, without a rebuild.

The pages are written with links from the root, as on moonpuck.com (`/editors/forms/`, a video's
`/<slug>/video/...`); the build puts `/docs` in front of the links into the docs' own folders. A link to
one of the site's own pages (`/plan/`) stays as it is.

## Running them locally

```bash
npm run docs:dev
```

serves them at http://localhost:4322, at the root. `astro dev` has no `/docs/`: build the site (`npm run
build`) and run it with `npx wrangler dev` to see them as the site serves them.

## Screencasts

Clips are recorded as the core's are (`scripts/screencasts/`: Playwright, a drawn cursor and captions on
screen, made into MP4 with a poster). A scene in `src/site/docs/screencasts/<name>.ts` is a `SceneDef`
(import it from `../../../../scripts/screencasts/lib`), and

```bash
npx tsx --env-file=.env scripts/screencasts/run.ts --site [name ...]
```

records them from the running site (`npx astro dev`) into `src/site/docs/media/video/<name>.mp4` and
`.jpg`, shown on a page with:

```html
<video controls preload="none" poster="/<slug>/video/<name>.jpg" width="1344" height="908" style="width: 100%; height: auto;">
  <source src="/<slug>/video/<name>.mp4" type="video/mp4" />
</video>
```
