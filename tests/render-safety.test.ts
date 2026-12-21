// Markup safety in rendered pages: addresses read as the browser reads them (character references with any
// number of leading zeros), JSON in data attributes, Compose's form text, framing, and pages whose address
// carries a token.
import { describe, expect, it } from 'vitest';
import { unsafeMarkup } from '../src/lib/demo/content';
import { cleanAttrs, safeUrl } from '../src/lib/demo/sanitize';
import { isSafeUrl } from '../src/lib/compose/safe-html';
import { decodeRefsDeep, runsScript } from '../src/lib/text/script-url';
import { button, embed, hero, image } from '../src/render/c/content';
import { entryField } from '../src/render/c/entry';
import { mapBlock } from '../src/render/c/map';
import { jsonAttr } from '../src/render/html';
import { renderForm } from '../src/render/forms/form';
import { applyComposed } from '../src/lib/forms/compose';
import { frameGuard } from '../src/lib/frame-guard';
import { siteDb } from '../src/lib/db/site';
import { carriesToken, renderRequest } from '../src/render/page';
import type { FormDef } from '../src/lib/forms/types';

const PADDED = '&#0000000106;avascript&#0000000058;alert(1)';
const HEX = '&#x000000006A;avascript&colon;alert(1)';
const NESTED = '&amp;#106;avascript:alert(1)';

/** What a browser makes of an attribute's value: references decoded once. */
const attrValue = (html: string, name: string) => decodeRefsDeep((html.match(new RegExp(`${name}="([^"]*)"`)) ?? [])[1] ?? '');

describe('addresses with character references', () => {
  it('decodes references of any length, again until nothing changes', () => {
    expect(decodeRefsDeep(PADDED)).toBe('javascript:alert(1)');
    expect(decodeRefsDeep(HEX)).toBe('javascript:alert(1)');
    expect(decodeRefsDeep(NESTED)).toBe('javascript:alert(1)');
    expect(runsScript(PADDED) && runsScript(HEX) && runsScript(` java\nscript:x`)).toBe(true);
    expect(runsScript('https://example.org/?a=1&amp;b=2') || runsScript('/about/') || runsScript('mailto:a@b.c')).toBe(false);
  });

  it('is refused by the demo guard and the demo sanitizer however the zeros are padded', () => {
    expect(unsafeMarkup(`<a href="${PADDED}">x</a>`)).toBe(true);
    expect(unsafeMarkup(`<a href="${HEX}">x</a>`)).toBe(true);
    expect(safeUrl(PADDED)).toBe(false);
    expect(safeUrl('&#106;avascript:alert(1)')).toBe(false);
    expect(cleanAttrs({ href: PADDED, url: HEX, link: '/ok/' })).toEqual({ href: '', url: '', link: '/ok/' });
    expect(isSafeUrl(PADDED)).toBe(false);
  });

  it('is left out of the blocks that put an address in href', () => {
    const env = { ctx: { loader: { media: new Map() } } } as any;
    const item = (type: string, attrs: Record<string, unknown>) => ({ type, attrs, id: 'b' }) as any;
    const none = (() => '') as any;
    const btn = button(item('button', { text: 'Go', href: PADDED }), env, none);
    expect(attrValue(btn, 'href')).not.toMatch(/javascript/i);
    const heroHtml = hero(item('hero', { title: 'Hi', primaryLabel: 'Go', primaryHref: HEX }), env, none);
    expect(heroHtml).not.toMatch(/href="[^"]*avascript/);
    const img = image(item('image', { src: '/media/a.jpg', href: PADDED }), env, none);
    expect(attrValue(img, 'href')).not.toMatch(/javascript/i);
    expect(embed(item('embed', { url: PADDED }), env, none)).not.toMatch(/href="[^"]+"/);
    const field = entryField(item('entry-field', { field: 'site', as: 'link' }), { ...env, post: { id: 1, fields: { site: PADDED } } } as any, none);
    expect(attrValue(field, 'href')).not.toMatch(/javascript/i);
    // Ordinary addresses keep their references as written.
    expect(button(item('button', { text: 'Go', href: '/a/?x=1&amp;y=2' }), env, none)).toContain('href="/a/?x=1&amp;y=2"');
  });
});

describe('JSON in data attributes', () => {
  it('encodes every ampersand, so text holding references stays inside its string', () => {
    const address = '1 Main St&amp;quot;,&amp;quot;url&amp;quot;:&amp;quot;javascript:alert(1)';
    const out = jsonAttr({ address, url: '/a/' });
    // The browser decodes the attribute once, and the JSON it reads is the value's.
    expect(JSON.parse(decodeOnce(out))).toEqual({ address, url: '/a/' });
  });

  it('keeps a map pin address from adding keys of its own', () => {
    const markers = [{ title: 'Hall', url: '/hall/', lat: 1, lng: 2, address: '1 Main St&quot;,&quot;url&quot;:&quot;javascript:alert(1)', terms: [], featured: false }];
    const ctx = { data: new Map([['map:m', { markers, terms: [], taxonomy: '', chosen: [], filtered: false }]]) };
    const html = mapBlock({ type: 'map', attrs: { postType: 'venue' }, id: 'm' } as any, { ctx } as any, (() => '') as any);
    const data = JSON.parse(decodeOnce((html.match(/data-map="([^"]*)"/) ?? [])[1]));
    expect(data.markers[0].url).toBe('/hall/');
    expect(data.markers[0].address).toContain('javascript');
  });
});

/** One pass of the browser's decoding of an attribute (the named references jsonAttr writes, and numeric ones). */
function decodeOnce(s: string): string {
  return s.replace(/&(amp|quot|lt|gt|#039|#39);/g, (_, n: string) => ({ amp: '&', quot: '"', lt: '<', gt: '>', '#039': "'", '#39': "'" })[n]!);
}

describe("Compose's form text", () => {
  const form = (fields: FormDef['fields']): FormDef => ({ id: 1, title: 'Volunteer', fields, nextId: fields.length + 1 });

  it('escapes choice labels', () => {
    const html = renderForm(form([{ id: 'f1', type: 'radio', label: 'Pick', choices: [{ label: '<img src=x onerror=alert(1)>', value: 'a' }] }]), { action: '/x/' });
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it("keeps only inline formatting and safe links in Claude's descriptions and consent wording", () => {
    const { definition } = applyComposed(form([]), [], {
      fields: [
        { key: 'a', type: 'text', label: 'Name', required: false, width: 'full', description: 'Your <strong>name</strong><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>' },
        { key: 'b', type: 'consent', label: 'OK', required: true, width: 'full', consent_text: 'I agree <script>alert(1)</script><a href="/terms/">terms</a>' },
      ],
    });
    const [a, b] = definition.fields!;
    expect(a.description).toBe('Your <strong>name</strong><a>x</a>');
    expect(b.consentText).toBe('I agree <a href="/terms/">terms</a>');
  });
});

describe('framing', () => {
  it('lets only the site frame its HTML answers, keeping a policy they have', () => {
    const page = frameGuard(new Response('<p>x</p>', { headers: { 'Content-Type': 'text/html; charset=UTF-8' } }));
    expect(page.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'self'");
    expect(page.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    const sandboxed = frameGuard(new Response('x', { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': 'sandbox' } }));
    expect(sandboxed.headers.get('Content-Security-Policy')).toBe("sandbox; frame-ancestors 'self'");
    const own = frameGuard(new Response('x', { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': "frame-ancestors 'none'" } }));
    expect(own.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'none'");
    const json = frameGuard(Response.json({}));
    expect(json.headers.has('X-Frame-Options')).toBe(false);
    const redirect = frameGuard(Response.redirect('http://localhost/a/', 302));
    expect(redirect.headers.has('X-Frame-Options')).toBe(false);
  });
});

describe('pages whose address carries a token', () => {
  it('knows the token parameters', () => {
    for (const q of ['order=abc', 'plan=abc', 'donation=abc', 'form_payment=1.abc', 't=abc', 'confirm=abc', 'token=abc']) expect(carriesToken(new URL(`http://localhost/cart/?${q}`))).toBe(true);
    expect(carriesToken(new URL('http://localhost/cart/?tickets=sold-out&page=2'))).toBe(false);
  });

  it('leaves code snippets off them', async () => {
    const db = siteDb();
    const { data } = await db.from('settings').select('value').eq('key', 'site').maybeSingle();
    await db.from('settings').upsert({ key: 'site', value: { ...((data?.value as object) ?? {}), snippets: { head: '<script src="https://analytics.example/a.js"></script>' } } });
    await db.from('entries').insert({ type: 'page', slug: 'token-page', title: 'Token', status: 'publish', content: { content: [], root: { props: {} } } });
    expect((await renderRequest(new URL('http://localhost/token-page/'), db)).html).toContain('analytics.example');
    expect((await renderRequest(new URL('http://localhost/token-page/?order=secret'), db)).html).not.toContain('analytics.example');
    expect((await renderRequest(new URL('http://localhost/token-page/?plan=secret'), db)).html).not.toContain('analytics.example');
  });
});
