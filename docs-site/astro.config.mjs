// moonpuck.com: the home page (src/pages/index.astro) and the documentation (Starlight), served as
// static files by a Cloudflare Worker (wrangler.jsonc).
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightSidebarTopics from 'starlight-sidebar-topics';
import { guidePages, siteDocs, withSiteGroup } from './site-docs.mjs';

// A site's own guide (../src/site/docs/, see site-docs.mjs), when there is one.
const site = siteDocs();
// A guide's sidebar: its own pages, with the site's as a group just before Common questions in the guide
// it names (docs.json `section`).
const guideItems = (guide) =>
  site?.section === guide
    ? withSiteGroup(guidePages(guide), { label: site.label, items: [{ autogenerate: { directory: site.slug } }] }, guide)
    : [{ autogenerate: { directory: guide } }];
// Built for a site's Worker (scripts/docs.mjs site): served under /docs/ at the site's address.
const base = process.env.DOCS_BASE || undefined;

const FONTS =
  'https://fonts.googleapis.com/css2?family=Roboto+Serif:ital,opsz,wdth,wght@0,8..144,50..150,300..700;1,8..144,50..150,300..700&family=Instrument+Sans:wght@400;500;600;700&display=swap';

const SHARE_ALT = 'Moonpuck, the opinionated, batteries-included CMS: everything your site needs, on Cloudflare.';

export default defineConfig({
  site: process.env.DOCS_SITE || 'https://moonpuck.com',
  base,
  // This folder's own tsconfig: the repository's root one extends a package only the CMS installs, and
  // a build of the site alone (Workers Builds clones the whole repository) would look for it.
  vite: { tsconfig: './tsconfig.json' },
  // Old addresses. The site guide was one guide at /guide/ until it split into the Editor and Admin
  // guides (the admin bar's ? button on sites not yet updated still links there).
  redirects: base ? {} : {
    '/guide/': '/editors/',
    ...Object.fromEntries(
      ['pages-and-posts', 'page-editor', 'saving-and-publishing', 'images-and-files', 'forms',
        'writing-with-claude', 'accessibility', 'events-and-tickets', 'stats', 'common-questions']
        .map((page) => [`/guide/${page}/`, `/editors/${page}/`]),
    ),
    '/guide/menu-and-settings/': '/admins/settings/',
    '/guide/people/': '/admins/people/',
    '/guide/popups-and-cookies/': '/admins/popups-and-cookies/',
    // Getting started moved from /start/ to /docs/.
    '/start/': '/docs/',
    ...Object.fromEntries(['local-setup', 'hosting', 'sites-and-upstream'].map((page) => [`/start/${page}/`, `/docs/${page}/`])),
  },
  integrations: [
    starlight({
      title: site?.title || 'moonpuck',
      description: 'An open source website builder for small organisations: Astro on a Cloudflare Worker, D1 and R2, the Puck editor and Compose.',
      logo: { src: './src/assets/logo.svg' },
      customCss: ['./src/styles/moonpuck.css'],
      head: [
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true } },
        { tag: 'link', attrs: { rel: 'stylesheet', href: FONTS } },
        // The share card (public/og.png) for every docs page; Starlight writes the other Open Graph tags.
        ...[
          ['property', 'og:image', 'https://moonpuck.com/og.png'],
          ['property', 'og:image:width', '1200'],
          ['property', 'og:image:height', '630'],
          ['property', 'og:image:alt', SHARE_ALT],
          ['name', 'twitter:image', 'https://moonpuck.com/og.png'],
          ['name', 'twitter:image:alt', SHARE_ALT],
        ].map(([key, name, content]) => ({ tag: 'meta', attrs: { [key]: name, content } })),
      ],
      // The GitHub link in the header and the pages' Edit page links, unless the site's guide turns them
      // off (docs.json `github: false`).
      ...(site?.github === false
        ? {}
        : {
          social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/mjoslyn/moonpuck' }],
          editLink: { baseUrl: 'https://github.com/mjoslyn/moonpuck/edit/main/docs-site/' },
        }),
      lastUpdated: true,
      // Three guides, each with a sidebar of its own and a switcher above it.
      plugins: [
        starlightSidebarTopics([
          {
            label: 'Editor guide',
            link: '/editors/',
            icon: 'pencil',
            items: guideItems('editors'),
          },
          {
            label: 'Admin guide',
            link: '/admins/',
            icon: 'setting',
            items: guideItems('admins'),
          },
          {
            label: 'Developers',
            link: '/docs/',
            icon: 'laptop',
            items: [
              { label: 'Getting started', items: [{ autogenerate: { directory: 'docs' } }] },
              { label: 'Building a site', items: [{ autogenerate: { directory: 'site' } }] },
              { label: 'Content', items: [{ autogenerate: { directory: 'content' } }] },
              { label: 'Features', items: [{ autogenerate: { directory: 'features' } }] },
              { label: 'Internals', items: [{ autogenerate: { directory: 'internals' } }] },
            ],
          },
        ]),
      ],
    }),
  ],
});
