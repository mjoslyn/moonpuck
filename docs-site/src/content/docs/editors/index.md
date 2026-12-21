---
title: Editor guide
description: "Everyday help for the people who keep a site up to date: signing in, finding your way around, adding pages, images, forms, events and more."
sidebar:
  order: 0
  label: Start here
---

This guide is for the people who keep a site up to date day to day. You don't need to know anything
about websites or code to follow it. Each page walks through one job, step by step.

The **?** button at the top of every admin screen brings you back here (it opens in a new tab). Admins
have a guide of their own for site-wide settings: the [Admin guide](/admins/).

<video controls preload="none" poster="/video/editors/index.jpg" width="1344" height="908" style="width: 100%; height: auto;">
  <source src="/video/editors/index.mp4" type="video/mp4" />
</video>

## Signing in

1. Go to your site's address and add `/admin/` to the end, for example `www.yoursite.org/admin/`.
2. The **Sign in** screen opens. Enter your **Email** and **Password**.
3. Click **Sign in**.

![The sign-in screen](../../../assets/guide/login.png)

You arrive on the home screen, or on the admin screen you were trying to open. You stay signed in on
that browser while you keep using it. After seven days away, the site asks you to sign in again.

If signing in doesn't work, the screen says why:

| Message | What to do |
| --- | --- |
| That email and password don't match an account. | Check the email address and try the password again (capital letters count). Or set a new password (below). |
| Too many tries. Please wait a while and try again later. | After 10 wrong tries in 15 minutes from the same place (the same network), signing in from there waits for a while, even with the right password. Wait, or set a new password. |
| This account does not have editor access. | This is a member's account, or one without access to the admin. Ask an admin to give you the editor role. |

### Forgot your password?

1. On the sign-in screen, click **Forgot your password?**.
2. Enter your email address and click **Send link**.
3. The screen says "If that address has an account, a link to set a new password is on its way." Open
   the email and click its link.
4. On **Set your password**, type a **New password** (at least 10 characters) and type it again under
   **Repeat it**.
5. Click **Save password**. You are signed in.

The link works once and only for an hour. If it has run out, the page says "This link has expired or was
already used." Click **Send a new one**. If no email comes, check your spam folder. You can ask for a
link up to three times an hour. Setting a new password signs you out on your other devices.

### New here?

Someone at your organization sends you an invitation by email:

1. Click the link in the email.
2. On **Set your password**, choose a password (at least 10 characters), type it again under **Repeat
   it** and click **Save password**.
3. You are signed in and arrive on the home screen.

The invitation lasts a week. If it has run out, was used already, or a newer one was sent, the page says
so. Ask an admin to send a new one (see [People and access](/admins/people/)).

### Signing out

Click your initial (and your name) at the top right. A box shows your email address and whether you are
an **Editor** or **Admin**. Click **Sign out**. Sign out when you have used a shared or public computer.

## The home screen

Signing in takes you to the home screen, which asks **What would you like to make?** It is the quickest
way to have Claude start something for you:

1. Pick what it is: a kind of content with a page (such as **Page**, **Post** or **Event**), or **Form**,
   **Campaign** (with mailing lists), **Template**, **Template part** or **Pattern**.
2. For a form, template, part or pattern, give it a name.
3. In the big box, say what it's for, for example "A page about our fall festival on October 18th at
   Riverside Park".
4. Click the button (it says **Compose page**, **Compose form** and so on), or press Ctrl+Enter (Cmd+Enter
   on a Mac).

Claude writes it in your site's style. A page or post opens in Compose, which makes a draft. A form,
campaign, template, part or pattern opens in its own editor, where you check it and save. Nothing goes
live until you publish it. To bring a flyer, photos or a link along, click **Add documents, images or
links first** instead. See [Writing with Claude](/editors/writing-with-claude/).

If it says "Claude isn't connected yet", an admin needs to add Claude's key under **Settings**,
**Connections** (see [Connections](/admins/connections/)). You can still make everything by hand.

![The home screen](../../../assets/guide/home.png)

Below the box:

- **Recently edited**: the last things edited on the site, with their kind, whether they are
  **Published** or a **Draft**, and when. Click one to open it.
- **Continue with Compose**: the latest conversations with Compose about pages, each with the last
  thing asked. Click one to open the page with its conversation and carry on.

The site's name (or logo) at the top left of every admin screen brings you back here.

## Finding your way around

The bar across the top of every admin screen takes you to each part of the site:

![The admin bar](../../../assets/guide/admin-bar.png)

| Menu item | What is in it |
| --- | --- |
| The site's name | The home screen. |
| **Content** ▾ | A list for each kind of content your site has, such as **Pages**, **Posts**, **Events** and **Venues**. Also **Taxonomies** (categories, tags and the like). Below a line, **Templates**: the shared layouts every page uses, with the header, footer and patterns. See [Pages and posts](/editors/pages-and-posts/). |
| **Compose** ▾ | Have Claude make something new: each kind of content with a page. Below a line, **Form** and **Campaign** (with mailing lists). Below another, **Template**, **Template part** and **Pattern**. See [Writing with Claude](/editors/writing-with-claude/). |
| **Media** | Your photos, images, videos and documents. See [Images and files](/editors/images-and-files/). |
| **Stats** | How many people visit, and what they read. See [Stats](/editors/stats/). |
| **Forms** ▾ | **Forms** (contact forms, sign-up forms and the like) and **Submissions** (what people sent through them). See [Forms](/editors/forms/). |
| **People** ▾ | **Mailing Lists** and **Tickets**, each only when your site uses it. Admins also see **Users** and **Members**. With only one of these, it shows as that link instead of a menu. With none, it isn't there. |
| **Shop** ▾ | **Orders**, **Discounts**, **Stock** and **Stats**, only when your site has a shop. See [The shop](/editors/shop/). |
| ⚙ (the gear) | **Settings**: site-wide settings, such as the menu. Admins only. |
| 🔍 (the magnifying glass) | **Go to**: find a screen, a setting or a page by typing (see below). |
| **?** | This guide, in a new tab. |
| **View site** | Your public website in a new tab, to see your changes as visitors will. |
| Your initial and name | Your email address, your role and **Sign out**. |

Click **Content**, **Compose**, **Forms**, **People** or **Shop** to open its menu, then click the
screen you want.
Only one menu is open at a time. To close it, click anywhere else or press Escape. The menu you are in is
highlighted.

**On a phone or a narrow window**, the menus are behind the ☰ button at the top right. It lists every
screen, with each menu's name as a heading, then **Settings** (admins) and **View site**. On a phone, your
name is left out beside your initial.

### Go to: find anything by typing

Press **Ctrl** and **K** together (on a Mac, **⌘** and **K**), or click the magnifying glass in the top
bar. A box opens:

1. Type part of what you want: a screen (such as "media" or "submissions"), a setting (such as "theme"
   or "time zone"; admins only), or a page's title (at least two letters).
2. Use the **↑** and **↓** arrow keys to choose, or point with the mouse. The grey words on the right say
   where each one is (**Content**, **Settings**, or the kind of page, marked **(draft)** if it isn't
   published).
3. Press **Enter** to open it, or click it. Hold **Ctrl** (or **⌘**) as you press Enter to open it in a
   new tab.

Press **Escape** to close the box without going anywhere.

![The Go to box](../../../assets/guide/go-to.png)

**On your website**, while you are signed in, a dark editor bar appears across the top of the site's
pages:

- **Dashboard** goes to the home screen.
- **Edit page** opens the page you are looking at in the editor. On a listing or category page, which has
  no page of its own to edit, admins get **Edit template** instead.
- **Comments** (on a page you can edit) lists the page's comments, with how many are open beside it, and
  lets you add one. See [Comments](/editors/saving-and-publishing/#comments).
- **Go to** opens the same Go to box (or press **Ctrl** and **K**, **⌘** and **K** on a Mac).
- **Sign out** signs you out.

## Editors and admins

There are two kinds of account:

- **Editors** look after the content: pages, posts, events, templates, images, forms and submissions,
  tickets and Compose. They see Stats.
- **Admins** can do everything editors can, and also change site-wide settings (the menu, the home page,
  redirects, connections), refund tickets, and decide who has access.

If you can't see something this guide mentions, it is probably for admins (see the
[Admin guide](/admins/)), or a feature your site doesn't use, such as events, members or mailing lists.

## What's in this guide

- [Pages and posts](/editors/pages-and-posts/): adding, finding, copying and organizing content, with
  categories, tags and page addresses.
- [Using the page editor](/editors/page-editor/): blocks, patterns, links, the page's settings and
  templates.
- [Saving and publishing](/editors/saving-and-publishing/): drafts, publishing, previewing and going back
  to an earlier version.
- [Images and files](/editors/images-and-files/): uploading, describing and cropping images, galleries,
  videos and documents.
- [Forms](/editors/forms/): building forms, their emails, and reading what people send.
- [Writing with Claude](/editors/writing-with-claude/): having pages, forms and more drafted from your
  documents, then asking for changes.
- [Accessibility](/editors/accessibility/): making sure everyone can use your pages.
- [Events and tickets](/editors/events-and-tickets/): events, venues, the calendar, and selling tickets
  or taking sign-ups.
- [Mailing lists](/editors/mailing-lists/): writing and testing campaigns, the weekly digest, segments,
  sign-up forms, and how each email went.
- [The shop](/editors/shop/): products with sizes, colors, sales and stock, showing them on pages, and
  orders, discounts and the shop's stats.
- [Donations](/editors/donations/): Donate forms, fundraising progress bars, and the gifts that came in.
- [Members](/editors/members/): members-only pages and blocks, the account page, and member prices.
- [Popups](/editors/popups/): changing what a popup or the cookie consent banner says.
- [Stats](/editors/stats/): how many people visit, what they read and where they come from, and making
  campaign links.
- [Common questions](/editors/common-questions/): quick answers when something isn't working.
