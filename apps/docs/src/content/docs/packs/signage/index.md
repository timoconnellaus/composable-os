---
title: "Signage"
description: "What a business's screens show. Slides of checked HTML, a message, a timer, a menu and a clock on each paired TV, chosen by staff on the web or by MCP, or from the TV's own remote; other packs add views of their own."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

What a business's screens show. Slides of checked HTML, a message, a timer, a menu and a clock on each paired TV, chosen by staff on the web or by MCP, or from the TV's own remote; other packs add views of their own.


## What it is for

Signage runs the screens on a business's walls: a TV by the front desk turning through notices,
one on the floor showing a timer or today's work, a clock when the place is closed. Staff pair a
TV once with the code it shows, then choose what each screen shows from the Screens place in the
admin, or through MCP. Someone standing at the TV chooses with its remote: the menu, a view,
the next block of a class's program, the timer's start and pause.

A slide is a page of HTML for a 1920 by 1080 frame, written by staff or by an assistant. The host
checks it when it is saved and refuses what a screen never shows, with the reason: scripts, event
attributes, `javascript:` links, frames and forms, pictures from outside the media library,
fonts from outside Google Fonts. On the TV each slide is drawn in a sandboxed frame of its own,
under a content security policy, so its HTML never runs in the screen's page.

It requires no other pack. [Programs](/packs/programs/) adds a class's program as a view, and
[Bookings](/packs/bookings/) adds today's classes from the booking system's timetable file.

## Concepts

- **Screen**: a TV paired to the business, a device of the host's (`screen.*` operations). Each
  shows one view at a time, with its arguments.
- **View**: something a screen can show, declared by a pack (`screenViews`): its label, the block
  and export that draw it, and the read tool the screen calls for its data. A view marked
  `selfSelect` may be chosen at the TV, by its remote.
- **Slide** (`signage.slide`): a title for staff, its HTML, on or off, its place in the turn, the
  first and last days it shows and how long it stays up (the screen's interval when empty). A slide
  the check would now refuse is never shown.
- **A screen's settings** (`screen.configure`): its home view (where Back goes), its quiet hours
  (when it shows the clock until a key is pressed) and the slides' interval, 15 seconds by default.
- **The views of this pack**: the menu (the views the TV may open), a message (a headline and a
  line under it), a timer (a countdown, a stopwatch or work and rest rounds, counted on the TV from
  when it started), the slides in turn, and the clock.

## How the pieces fit

- **The host keeps what each screen shows.** Staff set it with `screen.show`, the TV with
  `screen.select`, and the TV reads it with `screen.current`, whose live ticket tells it at once
  when it changes. A screen may read only its current view's read tool, with exactly the arguments
  it shows.
- **The TV's page is this pack's block** (`signage-tv`, declared as the contract's `screenPage`).
  It draws whichever pack's view block is showing, hands it the data its read returned, and turns
  the remote's keys into a new view or new arguments: drawn at once on the TV, sent to the host a
  moment later, so a quick run of presses is one call.
- **A timer is its arguments.** Starting, pausing and stopping change `startedAt`, `pausedAt` and
  `pausedMs`; every screen showing it counts from them, with no command each second.
- **Slides are written only through the pack's tools**, which check the HTML on every write. The
  HTML field is read-only on the record page; the Slides screen is the pack's own editor, with the
  check as you type and a preview drawn as the TV draws it.
- **Permissions**: staff with `screens:control` (admins, and those granted it) choose what screens
  show and write slides; a screen reads its views with `signage:screen`, a device permission.

## Main flows

1. **Pair a screen.** The TV opens the desk origin's `/screen` and shows a code; staff type it with
   a name under Screens → Screens.
2. **Show something.** Under Screens, each screen's buttons put a view on it: a message is typed
   first; a timer starts set and is started, paused and stopped from there or the remote; a
   class's program pages back and forth.
3. **Write a slide.** Under Screens → Slides, add a slide: write its HTML, see what the check
   refuses and the slide as a screen draws it, set its days, and switch it on. Screens showing the
   slides pick it up when it is next their turn.
4. **At the TV.** Back goes to the screen's home view (or the menu); the arrows and OK choose a
   view; a view's own keys page through it or run the timer.

## What is built

Stage 83's step 5, as the code has them:

- the pack, its slide object and the slide check, the screen views' read tools, and the staff
  tools to list, check, add, change and remove slides;
- the screen settings (`screen.configure`) and the TV's live socket and remote;
- the web blocks: the TV's page, the views, the Screens control and the Slides library;
- Programs' class program view and Bookings' classes view from the timetable file.

Not in the code: a person's or a semi-private class's view (step 15), the TV shell in the client
template (step 6), and control of the screens in the app (step 11).


## Reference

Generated from the code:

- [Data model](/packs/signage/data-model/)
- [Operations and tools](/packs/signage/tools/)
- [Permissions and roles](/packs/signage/permissions/)
- [Screens](/packs/signage/screens/)
- [Messages](/packs/signage/messages/)
- [Settings](/packs/signage/settings/)
- [Decisions](/packs/signage/decisions/)

The specification is stage 83's, [83-live-session-tv-and-app.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/83-live-session-tv-and-app.md).

This page is [signage/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/signage/docs/overview.md), written by hand beside the code.
