// Addresses read as a browser reads an href or src: character references decoded (with any number of
// leading zeros, with or without the semicolon), then spaces and controls skipped. Safe in the browser.

const NAMED: Record<string, string> = {
  colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', sol: '/', bsol: '\\', period: '.', comma: ',',
  quot: '"', apos: "'", lt: '<', gt: '>', amp: '&', nbsp: '\u00a0', excl: '!', num: '#', semi: ';', equals: '=',
};
const char = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd');

/** One pass of decoding: numeric references of any length, and the named ones a scheme could hide in. */
function decodeOnce(s: string): string {
  return s
    .replace(/&#x0*([0-9a-f]+);?/gi, (_, h: string) => char(h.length > 6 ? Infinity : Number.parseInt(h, 16)))
    .replace(/&#0*(\d+);?/g, (_, d: string) => char(d.length > 7 ? Infinity : Number(d)))
    .replace(/&([a-z]+);?/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
}

/** Character references decoded again and again until nothing changes (at most 8 passes), so references
 *  written inside references can't hide anything either. */
export function decodeRefsDeep(s: string): string {
  let out = s;
  for (let i = 0; i < 8; i++) {
    const next = decodeOnce(out);
    if (next === out) break;
    out = next;
  }
  return out;
}

/** An address as a browser would follow it: decoded, without the spaces and controls it skips, lower case. */
export const readUrl = (value: string) => decodeRefsDeep(value).replace(/[\u0000- \u007f-\u009f]+/g, '').toLowerCase();

/** Whether an address would run script when followed or loaded: javascript:, vbscript:, livescript: or an
 *  HTML data: address, however it is written. */
export function runsScript(value: unknown): boolean {
  const v = readUrl(String(value ?? ''));
  return /^(javascript|vbscript|livescript):/.test(v) || /^data:text\/html/.test(v);
}
