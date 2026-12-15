---
title: Turning features on
description: "Events, tickets, members, mailing lists, donations and the accessibility check before publishing."
sidebar:
  order: 2
---

Some parts of the site are only there when you need them. Each is turned on in **Settings**, under
**Features**, where it is marked **On** or **Off**. Turning one off hides it but deletes nothing: turn it
on again and everything is still there.

## Events

**Settings > Events**: tick the box to turn events on, and set the site's time zone. Editors then find
**Events** and **Venues** under **Content**, and the site shows its calendar at `/events/`. Turning events
on also adds two layouts under **Templates**, **Event** (an event's page) and **Events** (the calendar),
unless the site has them already. See
[Events and tickets](/editors/events-and-tickets/) in the Editor guide.

Changing the time zone moves events that use it to the new one, keeping their local times.

## Tickets

**Settings > Tickets**, once events are on: the currency, how long an unpaid order holds its tickets,
and the emails buyers get (confirmation, reminder and follow-up, with when they go out). Free tickets
and sign-ups work as they are. For paid tickets, connect Stripe or Square first (see
[Connections](/admins/connections/)). With both connected, choose which one takes the payments.

## Members

**Settings > Members**: turn members on, name the membership levels, and choose how people join: only
added by an admin, signing up and waiting for an admin to approve them, or signing up and joining at
once. Members are then listed under **People**, **Members** (see [Members](/admins/members/)).

## Mailing lists

**Settings > Mailing Lists**: turn mailing lists on, and fill in the sender's name and address and the
postal address every email must carry. Sending needs Mailgun connected (see
[Connections](/admins/connections/)). **Mailing Lists** then appears under **People**. See
[Mailing lists](/admins/mailing-lists/) for every setting, the lists, subscribers and sending.

## Donations

**Settings > Donations**: turn donations on, and set the amounts, monthly gifts, covering the fees, the
receipt's details and fundraising goals. Gifts need Stripe or Square connected (see
[Connections](/admins/connections/)). Monthly gifts need Stripe. **Donations** then appears in the top
bar. See [Donations](/admins/donations/).

## Checking accessibility before publishing

**Settings > Accessibility**: tick **Check accessibility before publishing** and save. Publishing a page
then runs the accessibility check first, and waits if anything is left to fix (see
[Accessibility](/editors/accessibility/#when-publishing-waits-for-the-check)).

To stop the check listing text over pictures (a **Hero**, a **Cover** or a background image), tick **Skip
the check of text over images** in the same place and save. The check can't measure that text's contrast,
so otherwise it lists each one until someone marks it as checked. With it ticked, nobody is asked to look,
so check such text by eye.
