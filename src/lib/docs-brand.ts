// The site's look on its own copy of the docs (`/docs/`, see site-docs.ts): its theme's colors and fonts,
// its icon and its name, put into each page as it is served, so the docs built once follow Settings >
// Theme and Settings > Social without a rebuild. Server only.
import type { Db } from './db/query';
import { siteDb } from './db/site';
import { siteThemeHead } from './theme/site';

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Starlight's and the moonpuck look's custom properties (docs-site/src/styles/moonpuck.css) mapped onto
 *  the site theme's roles: the header in the dark color, headings in the heading font, the body font, the
 *  accent for links and the current page, light pages on the site's surfaces, dark ones on its dark color. */
export const DOCS_BRAND_CSS = `:root{--mp-sky:var(--color-dark);--mp-navy:var(--color-dark);--mp-night:var(--color-dark);--mp-ink:var(--color-dark);--mp-paper:var(--color-on-dark);--mp-pink:var(--color-on-dark);--mp-blush:var(--color-surface-soft);--mp-lime:var(--color-surface-soft);--mp-marigold:var(--color-surface-alt);--mp-serif:var(--font-display);--sl-font:var(--font-body);--sl-color-accent:color-mix(in srgb,var(--color-accent) 60%,white);--sl-color-accent-high:color-mix(in srgb,var(--color-accent) 25%,white);--sl-color-accent-low:color-mix(in srgb,var(--color-accent) 35%,var(--color-dark));--sl-color-black:var(--color-dark);--sl-color-bg-nav:var(--color-dark);--sl-color-bg-sidebar:color-mix(in srgb,var(--color-dark) 92%,white);--sl-color-gray-5:color-mix(in srgb,var(--color-dark) 72%,white);--sl-color-gray-6:color-mix(in srgb,var(--color-dark) 86%,white)}
:root[data-theme='light']{--sl-color-accent:var(--color-accent);--sl-color-accent-high:var(--color-accent-hover);--sl-color-accent-low:var(--color-surface-soft);--sl-color-white:var(--color-text);--sl-color-gray-1:var(--color-text);--sl-color-gray-2:color-mix(in srgb,var(--color-text) 85%,var(--color-surface));--sl-color-gray-3:var(--color-muted);--sl-color-gray-4:color-mix(in srgb,var(--color-muted) 75%,var(--color-surface));--sl-color-gray-5:color-mix(in srgb,var(--color-text) 22%,var(--color-surface));--sl-color-gray-6:var(--color-surface-alt);--sl-color-gray-7:var(--color-surface-soft);--sl-color-black:var(--color-surface);--sl-color-bg-sidebar:var(--color-surface-alt)}
header.header .site-title,h1#_top,.sl-markdown-content :is(h1,h2,h3),.pagination-links .link-title{font-variation-settings:normal}
header.header .site-title{font-size:1.6rem}
header.header .site-title img{border-radius:6px}`;

export interface DocsBrand {
  head: string;
  icons: Record<string, string>;
  name: string;
}

let cached: { at: number; brand: DocsBrand } | null = null;

/** The site's theme, icons and name, read at most once a minute per instance. */
export async function docsBrand(db: Db = siteDb()): Promise<DocsBrand> {
  if (cached && Date.now() - cached.at < 60_000) return cached.brand;
  const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
  const site = (data?.value ?? null) as Record<string, any> | null;
  const icons: Record<string, string> = {};
  for (const [size, url] of Object.entries(site?.icons ?? {})) if (typeof url === 'string' && url.startsWith('/media/')) icons[size] = url;
  const brand = { head: `${siteThemeHead(site)}\n<style id="docs-brand">\n${DOCS_BRAND_CSS}\n</style>`, icons, name: typeof site?.name === 'string' ? site.name.trim() : '' };
  cached = { at: Date.now(), brand };
  return brand;
}

/** A docs page with the site's look: its theme and the mapping before </head>, its icon as the tab's icon and
 *  the header's logo, its name as the header's title and in the tab's title. Without an icon or a name, the
 *  docs' own stay. */
export function brandDocs(html: string, brand: DocsBrand): string {
  let out = html.replace('</head>', `${brand.head}\n</head>`);
  const icon = brand.icons['192'] || brand.icons['180'] || brand.icons['32'];
  if (icon) {
    const links = [
      brand.icons['32'] && `<link rel="icon" href="${escAttr(brand.icons['32'])}" sizes="32x32"/>`,
      brand.icons['192'] && `<link rel="icon" href="${escAttr(brand.icons['192'])}" sizes="192x192"/>`,
      brand.icons['180'] && `<link rel="apple-touch-icon" href="${escAttr(brand.icons['180'])}"/>`,
    ]
      .filter(Boolean)
      .join('');
    out = out.replace(/<link rel="shortcut icon"[^>]*>/, links || '');
    out = out.replace(/(<a [^>]*class="site-title[^"]*"[^>]*>\s*<img\b[^>]*?\s)src="[^"]*"/, `$1src="${escAttr(icon)}"`);
  }
  if (brand.name) {
    const title = out.match(/<a [^>]*class="site-title[^"]*"[^>]*>[\s\S]*?<span[^>]*>([^<]*)<\/span>/);
    const old = title?.[1]?.trim();
    out = out.replace(/(<a [^>]*class="site-title[^"]*"[^>]*>[\s\S]*?<span[^>]*>)[^<]*(<\/span>)/, `$1${escText(brand.name)}$2`);
    if (old) out = out.replace(/(<title>[^<]*\| )([^<]*)(<\/title>)/, (m, a, b, c) => (b.trim() === old ? `${a}${escText(brand.name)}${c}` : m));
  }
  return out;
}
