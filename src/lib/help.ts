// The guides linked from the admin bar's help button: the Editor guide for editors and the Admin guide for
// admins (docs-site/src/content/docs/editors/ and admins/): the site's own copy at /docs/ when its build
// has one (src/lib/site-docs.ts), else moonpuck.com's. HELP_URL points editors elsewhere, and admins too
// unless ADMIN_HELP_URL points them somewhere else again.
import { env } from './env';
import { docsStart } from './site-docs';

export const EDITOR_GUIDE = 'https://moonpuck.com/editors/';
export const ADMIN_GUIDE = 'https://moonpuck.com/admins/';

export const helpUrl = (isAdmin = false) =>
  isAdmin
    ? env('ADMIN_HELP_URL') || env('HELP_URL') || docsStart(true) || ADMIN_GUIDE
    : env('HELP_URL') || docsStart(false) || EDITOR_GUIDE;
