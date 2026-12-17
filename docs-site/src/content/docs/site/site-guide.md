---
title: A site's own guide
description: Pages about a site's own features, merged into a copy of these docs that stays current with core updates.
sidebar:
  order: 7
---

A site with features of its own (its blocks, types and endpoints) can document them for its editors in
`src/site/docs/`. The docs here (`docs-site/`) build with those pages merged in, as a guide of their own
beside the Editor, Admin and Developers guides. The core's pages come from the core, so each core update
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
  "label": "Ellicottville guide",
  "slug": "ellicottville",
  "title": "Ellicottville Chamber guide",
  "site": "https://help.example.org",
  "home": true,
  "screencastHost": "www.example.org"
}
```

- `label`: the guide's name in the guide switcher (default Site guide).
- `slug`: its address (default `site-guide`); not one of the core's folders.
- `title`: the docs' name in the header (default moonpuck); `site`: the copy's address, for canonical links.
- `home`: the copy's home page opens the site's guide.
- `screencastHost`: the host the screencasts' address bar shows.

`docs-site/site-docs.mjs` copies the pages into `docs-site/src/content/docs/<slug>/` and the media into
`docs-site/public/<slug>/` whenever the docs build or run (each with a `.gitignore` of its own), and the
sidebar gets the topic. Without `src/site/docs/` the docs are the core's alone.

## Running and deploying

```bash
npm run docs:dev
```

```bash
npm run docs:deploy
```

`docs:dev` serves them at http://localhost:4322. `docs:deploy` builds them and deploys the build with
`src/site/docs/wrangler.jsonc`, the site's own Worker, serving the build as static files:

```jsonc
{
  "name": "example-docs",
  "compatibility_date": "2026-10-01",
  "assets": { "directory": "../../../docs-site/dist", "not_found_handling": "404-page" },
  "routes": [{ "pattern": "help.example.org", "custom_domain": true }]
}
```

Point the admin bar's **?** at it with the site's `HELP_URL` (and `ADMIN_HELP_URL`), such as
`https://help.example.org/<slug>/`.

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
