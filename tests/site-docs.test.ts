import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siteGuide, withBase, withSiteGroup } from '../docs-site/site-docs.mjs';
import { brandDocs } from '../src/lib/docs-brand';

const load = async (guide: { slug: string; home: boolean } | null) => {
  vi.resetModules();
  vi.doMock('virtual:site-docs', () => ({ default: guide }));
  return { docs: await import('../src/lib/site-docs'), help: await import('../src/lib/help') };
};

describe('the docs at /docs/', () => {
  afterEach(() => vi.doUnmock('virtual:site-docs'));

  it('are none without a site guide: the help button opens moonpuck.com', async () => {
    const { docs, help } = await load(null);
    expect(docs.isDocsPath('/docs/editors/')).toBe(false);
    expect(help.helpUrl(false)).toBe(help.EDITOR_GUIDE);
    expect(help.helpUrl(true)).toBe(help.ADMIN_GUIDE);
  });

  it('open on the site guide when it is their home', async () => {
    const { docs, help } = await load({ slug: 'town', home: true });
    expect(docs.isDocsPath('/docs')).toBe(true);
    expect(docs.isDocsPath('/docs/_astro/x.css')).toBe(true);
    expect(docs.isDocsPath('/docsy/')).toBe(false);
    expect(help.helpUrl(false)).toBe('/docs/');
    expect(help.helpUrl(true)).toBe('/docs/');
  });

  it('open at /docs/ without a home guide too', async () => {
    const { help } = await load({ slug: 'town', home: false });
    expect(help.helpUrl(false)).toBe('/docs/');
    expect(help.helpUrl(true)).toBe('/docs/');
  });
});

describe('withBase', () => {
  const top = new Set(['editors', 'docs', 'town', '_astro']);
  it("puts the base on the pages' own links only", () => {
    expect(withBase('<a href="/editors/forms/#x">', '/docs', top)).toBe('<a href="/docs/editors/forms/#x">');
    expect(withBase('<video poster="/town/video/a.jpg"><source src="/town/video/a.mp4">', '/docs', top)).toBe(
      '<video poster="/docs/town/video/a.jpg"><source src="/docs/town/video/a.mp4">',
    );
    expect(withBase('<a href="/docs/local-setup/">', '/docs', top)).toBe('<a href="/docs/docs/local-setup/">');
    expect(withBase('<a href="/docs/editors/"><link href="/docs/_astro/a.css"><a href="/docs/">', '/docs', top)).toBe(
      '<a href="/docs/editors/"><link href="/docs/_astro/a.css"><a href="/docs/">',
    );
    expect(withBase('<a href="/plan/"><a href="//cdn.example.org/x"><a href="https://x.org/editors/">', '/docs', top)).toBe(
      '<a href="/plan/"><a href="//cdn.example.org/x"><a href="https://x.org/editors/">',
    );
  });
});

describe('brandDocs', () => {
  const page = '<html><head><title>Overview | moonpuck</title><link rel="shortcut icon" href="/docs/favicon.svg" type="image/svg+xml"/></head><body><a href="/docs/" class="site-title sl-flex x"><img class="x" alt src="/docs/_astro/logo.svg" width="34" height="34"><span class="x" translate="no">moonpuck</span></a></body></html>';

  it("puts in the site's look, icon and name", () => {
    const out = brandDocs(page, { head: '<style id="site-theme"></style>', icons: { '32': '/media/i-32.png', '192': '/media/i-192.png' }, name: 'A & B' });
    expect(out).toContain('<style id="site-theme"></style>\n</head>');
    expect(out).not.toContain('favicon.svg');
    expect(out).toContain('<link rel="icon" href="/media/i-32.png" sizes="32x32"/>');
    expect(out).toContain('src="/media/i-192.png" width="34"');
    expect(out).toContain('translate="no">A &amp; B</span>');
    expect(out).toContain('<title>Overview | A &amp; B</title>');
  });

  it("keeps the docs' own icon and name without the site's", () => {
    const out = brandDocs(page, { head: '', icons: {}, name: '' });
    expect(out).toContain('favicon.svg');
    expect(out).toContain('/docs/_astro/logo.svg');
    expect(out).toContain('<title>Overview | moonpuck</title>');
  });
});

describe('withSiteGroup', () => {
  const group = { label: 'Site', items: [] };
  it('puts the group just before Common questions', () => {
    expect(withSiteGroup(['editors', 'editors/forms', 'editors/common-questions'], group, 'editors')).toEqual(['editors', 'editors/forms', group, 'editors/common-questions']);
  });
  it('puts it at the end without one', () => {
    expect(withSiteGroup(['admins', 'admins/shop'], group, 'admins')).toEqual(['admins', 'admins/shop', group]);
  });
});

describe("a site guide's settings", () => {
  const guide = (settings?: object) => {
    const dir = mkdtempSync(join(tmpdir(), 'site-docs-'));
    try {
      writeFileSync(join(dir, 'index.md'), '---\ntitle: Home\n---\n');
      if (settings) writeFileSync(join(dir, 'docs.json'), JSON.stringify(settings));
      return siteGuide(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  it('keeps the GitHub link unless docs.json turns it off', () => {
    expect(guide()?.github).toBe(true);
    expect(guide({ github: true })?.github).toBe(true);
    expect(guide({ github: false })?.github).toBe(false);
  });
});
