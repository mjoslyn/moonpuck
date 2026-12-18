import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error a plain script of the docs site's, without types
import { withBase } from '../docs-site/site-docs.mjs';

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
    expect(help.helpUrl(false)).toBe('/docs/town/');
    expect(help.helpUrl(true)).toBe('/docs/town/');
  });

  it('else open on the Editor or Admin guide', async () => {
    const { help } = await load({ slug: 'town', home: false });
    expect(help.helpUrl(false)).toBe('/docs/editors/');
    expect(help.helpUrl(true)).toBe('/docs/admins/');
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
