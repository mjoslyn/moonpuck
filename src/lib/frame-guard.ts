// Clickjacking: the site's HTML answers may be framed only by the site's own pages (the editor's canvas,
// previews, the form and email builders), so no other site can show one in a frame to trick a click on it.
// Applied to every answer by the middleware (src/middleware.ts); static files get the same from public/_headers.

/** An HTML answer that only this site may frame: frame-ancestors 'self' (added to a policy it has, unless that
 *  policy names its own) and X-Frame-Options for older browsers. Other answers are left as they are. */
export function frameGuard(r: Response): Response {
  if (!/text\/html/i.test(r.headers.get('Content-Type') ?? '')) return r;
  const csp = r.headers.get('Content-Security-Policy');
  const hasXfo = r.headers.has('X-Frame-Options');
  if (/frame-ancestors/i.test(csp ?? '') && hasXfo) return r;
  const set = (h: Headers) => {
    if (!csp) h.set('Content-Security-Policy', "frame-ancestors 'self'");
    else if (!/frame-ancestors/i.test(csp)) h.set('Content-Security-Policy', `${csp}; frame-ancestors 'self'`);
    if (!hasXfo) h.set('X-Frame-Options', 'SAMEORIGIN');
  };
  try {
    set(r.headers);
    return r;
  } catch {
    // A response with fixed headers (Response.redirect, a fetched one): a copy whose headers can change.
    const copy = new Response(r.body, r);
    set(copy.headers);
    return copy;
  }
}
