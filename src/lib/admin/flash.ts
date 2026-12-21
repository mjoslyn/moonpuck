// Messages an admin screen shows after a form post (server only). The endpoint's message can name what it
// was about (an address, a term, a link to pass on), so it travels in the address it goes back to, signed
// with a key made from AUTH_SECRET (`flashParams`): the screen shows it only with its signature
// (`readFlash`), so a link someone else made can't put words of its own on an admin screen.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../env';

export type FlashKind = 'ok' | 'error' | 'notice';

const sign = (kind: FlashKind, message: string) =>
  createHmac('sha256', `flash:${env('AUTH_SECRET') ?? ''}`).update(`${kind}\n${message}`).digest('base64url').slice(0, 32);

/** The query string carrying a message and its signature (`ok=...&sig=...`). */
export function flashParams(kind: FlashKind, message: string): string {
  return new URLSearchParams({ [kind]: message, sig: sign(kind, message) }).toString();
}

/** Set a message and its signature on an address (replacing any there). */
export function setFlash(url: URL, kind: FlashKind, message: string): URL {
  url.searchParams.set(kind, message);
  url.searchParams.set('sig', sign(kind, message));
  return url;
}

/** A message of this kind the address carries, if it is signed here; otherwise null. */
export function readFlash(url: URL, kind: FlashKind): string | null {
  const message = url.searchParams.get(kind);
  const sig = url.searchParams.get('sig') ?? '';
  if (!message || !env('AUTH_SECRET')) return null;
  const want = Buffer.from(sign(kind, message));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want) ? message : null;
}
