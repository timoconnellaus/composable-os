# ADR 1316: Three page widths

Status: accepted, 2026-12-22.

Amends [ADR 0055](0055-page-shell-and-list-totals.md) (the page frame) and
[ADR 0660](0660-pack-screens-in-the-admin.md) (a pack's screens in the admin). Records the owner's
answers of 2026-12-22 to the page widths review of the same day.

## Context

The page frame (`PageLayout` in `packages/ui`) offered six widths (672, 768, 896, 1024 and
1280 px, and the whole window) with no rule for which page takes which, and its default was the
widest capped one. Each page picked for itself, so:

- lists differed: People and Organisations filled the window, Orders and Subscriptions were held
  to 896 px, Automations to 1024 px;
- Tasks changed width when its tab changed;
- settings pages were 768, 896, 1024 or 1280 px wide, page by page;
- a list and its detail page differed (Inbox 896 px, a conversation 1024 px);
- a pack's screen that draws its own header had the header centred at 1280 px over a body that
  ran edge to edge, so on a wide window the title and the content did not line up;
- the save bar was fixed at 1024 px, wider than the form on a 768 px settings page;
- the loading page used the default, so a narrower page's title moved when it loaded;
- on any page narrower than the window, the title started 24 px left of the body's content;
- record pages, the coach's pages, the assistant and the public pages each wrote a width by hand.

Designs are drawn at 1024 px, so nothing decided what a page does on a bigger screen.

## Decision

1. **Three named widths, and no others.** The page's kind decides which, never the person
   building it.
   - **Wide** fills the window, with no cap on any screen (a big monitor, a TV): tables and lists,
     boards, timetables, rosters, builders and editors.
   - **Standard** is centred, at most 1280 px: record pages, dashboards, Today, detail pages (an
     order, a subscription, an automation, a conversation) and the settings pages that are mainly
     a table (Users, Audit log, Integrations).
   - **Narrow** is centred, at most 768 px: the other settings and set-up pages, forms, wizards,
     feeds (Inbox, Notifications, Activity, Approvals) and the public pages (Enrol, Order, Accept,
     Desk).
   - On a phone all three are the full width with 16 px of padding.
2. **The frame takes one of the three and has no default.** `PageLayout`'s `width` is `wide`,
   `standard` or `narrow`, and required. The header, the body and the save bar all read the one
   value (`--page-max`), and the header adds the body's padding, so a title starts where the
   content under it does on a window of any width.
3. **A page in the shell says its width once, on its route:**
   `staticData: { pageWidth: "narrow" }`. The app's frame reads it, and so does the loading page,
   so every state of a page has the one width and a title does not move when the page loads. A
   page's width does not change with its tab or its state (Tasks is Wide on both tabs).
4. **A pack's screen says its width in the pack's manifest:** `screens.<key>.width`, beside its
   label. The admin's build carries it to the pack-screen route, which applies it to the header
   and the body, whether the page or the screen draws the header. The build fails on a screen that
   names none, and the manifest check refuses one. The schema keeps the field optional, so a
   manifest installed before this ADR is still read.
5. **A page outside the frame takes the same constant.** The record layout is Standard; the
   assistant, the coach's pages and the public pages are Narrow, each through `pageWidthClass`
   from `packages/ui`.
6. **`pnpm lint` refuses a hand-written page width** (`scripts/check-page-widths.mjs`): a class
   string that centres a column at a `max-w-*` of its own, `--page-max` set by hand, a `width`
   given to the app's frame, or a route under `_app` that draws a page and declares no
   `pageWidth`. It covers the app and the web blocks. What was hand-written when the check began
   is in `scripts/page-widths-baseline.json`, which only shrinks. A block of a customer's site is
   allowed by name: its column belongs to the client's own site, not to a page of the app.
7. **Designs are also drawn wide.** A screen's design shows it at 1440 px or wider as well as at
   1024 px, so what it does on a big screen is seen before it is built.

## Consequences

- Orders, Subscriptions and Automations fill the window as People does. Today is 1280 px (it was
  1024 px). An order, a subscription and a conversation are 1280 px.
- Every settings page is 768 px except Users, Audit log and Integrations at 1280 px. Agents and
  Voice were 1280 px; seven others were 896 px.
- Inbox, Approvals, Duplicates, Suggested contacts, Trash, the Dashboards list and the import
  wizard are 768 px.
- Enrol (448 px), Order (512 px) and Accept (672 px) are 768 px, as Desk was.
- Each of the 31 pack screens has a width. The ones without their own header were all 1280 px;
  the Knowledge screens, Team settings and the staff's own Team pages are now Narrow.
- The program builder no longer sets its own `--page-max`: its screen is Wide in the manifest.
- A new page cannot be built without choosing one of the three, and cannot choose a fourth.
- Nine centred columns remain in the baseline (the "not found" notices and two pages outside the
  shell). They are removed as those pages are next changed.
