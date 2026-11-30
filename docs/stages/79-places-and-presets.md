# Stage 79: Places and presets

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/ui-rules.md`](../ui-rules.md) (U1, U2, U3, U14,
U15, U16, U25, U26), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[1000](../adr/1000-places-and-presets-how-a-business-sees-the-admin.md) (the decisions this stage
builds), [0100](../adr/0100-stage-behaviour-and-object-contract-additions.md) (`navigation`),
[0660](../adr/0660-pack-screens-in-the-admin.md) (pack screens, the fixed-role shell),
[0874](../adr/0874-today-get-the-host-items-and-a-pack-roles-today.md) (Today), [0980](../adr/0980-general-and-domain-packs.md)
and [0990](../adr/0990-a-pack-role-is-named-by-its-key.md); the mockups in `.kim/mockups/`; code:
`apps/app/src/components/app-sidebar.tsx`, `apps/app/src/lib/nav.ts`,
`apps/app/src/components/screens/`, `apps/app/src/components/command-palette.tsx`,
`apps/app/src/routes/_app/settings/index.tsx`, `packages/core/src/operations/screens.ts`,
`packages/core/src/operations/today.ts`, `packages/sdk/src/contract.ts` (`ObjectSpec.navigation`,
`ScreenSpec.nav`, `recordTabs`).

Status: **spec agreed (owner, 2026-11-30)**: the model (ADR 1000), his answers on the coach and
the first screen, and the build order.

## Goal

A business sees the admin as a short menu of places in its own words, each role sees its own menu,
a record page has a few tabs, Settings is grouped by the same places, and none of the machinery
shows. The first client's owner goes from a sidebar of 67 entries to 14, and a coach to 6.

## What exists today (from the code, release 0.1.0-beta.18)

- **The sidebar is the sum of what each pack declares.** 15 fixed core entries (`MAIN_NAV`,
  `apps/app/src/lib/nav.ts`); one entry per object whose `navigation` is `main`, the default, under
  a hard-coded "Extensions" heading (`app-sidebar.tsx`); one group per `nav.group` a pack screen
  names (`screens-nav.tsx`); Settings and System status. No entry is filtered by role except by a
  screen's gate.
- **A pack role gets the small shell** (`fixed-role-shell.tsx`): only its screens, no search.
- **A record page has one tab per declaration**: six core tabs on a person, then every pack's
  `recordTabs` and record screens.
- **Settings is one flat grid** of 28 cards and a "Set-up" list of every `navigation: "settings"`
  object. A pack's typed settings are edited only under Settings → Extensions.
- **The command palette** lists the core entries and some settings pages; no pack screen, no list.
- **Today** (`today.get`, `today.rows`) is built in core and no screen shows it. Home is a
  dashboard.

## Decided by the owner (2026-11-30, ADR 1000)

Places in the menu, lists inside a place; a preset per kind of business in code, `gym` first; words
per client, structure not; a pack offers and suggests; a record page's tabs are questions; Settings
in three sections with personal preferences in the account menu; "Installed features" for
"Extensions"; the menu flat for now; the gym preset's 14 places for an owner and 6 for a coach; no
front-desk menu for the first client.

Decided the same day, in the interview on this spec:

- **A coach is the fixed coach role** (ADR 0990): the host limits what they reach, and the
  fixed-role shell shows the preset's coach menu.
- **Under Members a coach finds anyone by name, with the basics** (what they hold, their
  bookings). Training and notes show only for the people they look after (ADR 0889). No payments.
  This is a new, reviewed reach on Person.
- **In Programs a coach builds programs for their own clients and adds to the exercise bank.**
  Class programs are the owner's.
- **A coach sees the whole timetable**, and ticks who came only on today's classes.
- **Today is always the first screen.** "Set as Home" goes; dashboards live in Reports. This
  replaces stage 60 step 7.

## The design in one page

- **A place key on what a pack offers.** A screen and an object each suggest a place
  (`ScreenSpec.place`, `ObjectSpec.place`) in place of `nav` and of `navigation: "main"`; an object
  with no place is reached by links and search only. A pack's settings name the place they are
  about (`settingsPlace`).
- **A preset** (`packages/presets`, `definePreset`): its places in order, each with a label, an
  icon and what it holds (a pack screen, a list with an optional saved view, or a core page, each a
  tab); which place each pack's settings and set-up lists sit under; the menu of each role by key
  (`admin`, `member`, `viewer`, and pack role keys such as `coach`); the order and labels of
  record-page tabs. Its format allows a group heading over places, unused.
- **The check** runs at build over every pack the release carries: every screen, object, core
  page, role and tab key a preset names exists; nothing is held twice (U2); and for each pack a
  preset covers, every screen and list with a place is held or named as left to search. A pack that
  adds a screen fails the check until the preset says where it goes.
- **A client picks its preset** with the client setting `COS_PRESET`, validated against the known
  presets; a single-client deployment takes its product's default. With none set, the menu is built
  from the packs' suggestions alone.
- **One read, `places.mine`,** gives the app the caller's menu: the preset, the installed packs,
  the gates and the caller's role, with anything the preset does not mention placed where its pack
  suggests. The sidebar, the place's tab strip, Settings → Your business, the palette and the
  fixed-role shell all render it. A tab whose pack is not installed, or whose gate the caller
  fails, is dropped, and a place left empty is dropped.
- **Named record tabs.** A pack's `recordTabs` and record screens name a tab key; packs naming the
  same key add sections to one tab, as packs add parts to one role (ADR 0990). The preset orders
  and labels the keys.
- **URLs do not change.** A place's tabs link to the routes that exist, so links, bookmarks and
  most e2e specs keep working.

## Out of scope

- **What is inside each place.** A staff timetable, a "To send" screen for the shop, the member
  page's Overview: stage 80, place by place, each with a "what good looks like" agreed first
  (`docs/screen-standards.md`). This stage's gym preset holds only screens and lists that exist.
- **The shared parts** (one set of components, no hand-written elements): its own round of fixes.
- **Areas** (grouping places under Sales, Marketing, Team): later, on the format this stage ships.
- **Arranging a menu by hand in the app**, and per-client structure.
- **Per-client wording beyond place and tab labels**: stage 78 steps 9 and 10.

## Acceptance criteria

1. **Step 1, the notes and the words.** Dated notes on ADRs 0058, 0100 and 0660; stage 60 step 7
   and stage 78 step 9 point here; `CONTEXT.md` has Place, Preset and Tab key.
2. **Step 2, places in the contract.** `cos ext check` refuses `nav` and accepts `place`; every
   shipped pack and the core screens declare places and pass `pnpm cos ext check` and `test`; a
   screen's placement is no longer part of its gate fingerprint (a test shows it); the skills and
   pack overviews are updated and the docs regenerated. Until step 6 the sidebar groups by
   suggested place, so nothing disappears.
3. **Step 3, the preset package and its check.** `gym` and `crm` presets exist; the check fails on
   a missing screen, a duplicate, an unknown role and an unplaced screen of a covered pack, and
   passes for both presets over every carried pack.
4. **Step 4, picking a preset.** `cos client add --setting COS_PRESET=gym` and `cos client setting
   set` work; an unknown preset is refused; two clients on one host get different presets.
5. **Step 5, `places.mine`.** With the first client's 12 packs, an admin, a member, a coach and a
   door account each get the expected places; an uninstalled pack's tabs are absent; an
   organisation's own extension's list lands in its suggested place; the read is bounded in
   statements.
6. **Step 6, the sidebar and a place's tabs.** A gym admin's menu is the preset's places in order;
   no entry appears twice; there is no "Extensions", System status, Assistant, Trash or Automations
   entry; the phone drawer shows the same menu with 44px targets (U10).
7. **Step 7, search.** The palette finds every place, tab and settings page, and each by the name
   it had before ("roster", "exercises", "suggested contacts"); a coach's palette offers only the
   coach's places (U16).
8. **Step 8, Today.** `/` is Today for every role with one: what is on, tasks, what waits for the
   person (approvals), today's checklists; a coach's Today holds only their items.
9. **Step 9, named record tabs in the host.** With the 12 packs a person has at most the preset's
   tabs; no two tabs share a label (a test, U26); an uninstalled pack's section is absent.
10. **Step 10, named record tabs in the app.** A member's page shows Overview, Bookings, Training,
    Payments, Messages and Paperwork, and what was on two "Memberships" tabs appears once.
11. **Step 11, Settings.** Three sections; Bookings' booking window is edited under Your business →
    Classes; "Installed features" is in Platform and "Extensions" appears nowhere else; a person's
    own preferences are in the account menu; a role with nothing in Settings has no Settings entry.
12. **Step 12, the coach's menu.** A coach sees the preset's coach menu and nothing that refuses
    them (U3): Today; the whole timetable, ticking only today's classes, and booking someone in;
    Members by name with the basics, and training and notes only for the people they look after;
    Programs for their own clients and adding to the exercise bank, never a class program; their
    own shifts; what they must read. The new reaches (Person by name, the timetable beyond today,
    the builder and the bank for a coach) each get a dated ADR note and a test that the host
    refuses what is outside them.
13. **Step 13, a client's own words.** Withdrawn by the owner on 2026-12-01: wording belongs to
    the preset, per kind of business, not per client.
14. **Step 14, docs, pictures and the site.** `docs/architecture.md`, `CONTEXT.md` and the pack
    overviews are true; the screens' pictures are re-shot; `SITE.md` is checked; the docs check
    passes.

## Dependencies

- Stage 77 (an organisation's own screens) builds its menu position and person-page regions on
  steps 5 and 9 of this stage; an own screen stores the place key it sits in.
- Stage 78 step 9 (wording and presets) shares the preset and `COS_PRESET` with steps 3, 4 and 13.
- Stage 60 step 7 (Today as a Home choice) is replaced by step 8.

## Migrations and numbers

Block CI (`docs/parallel-work.md`): migrations 1570 to 1589, ADRs 1000 to 1009. ADR 1000 is
written. Step 13 was the only step expected to need a migration (stored labels); it was withdrawn,
so the stage needs none.

## Suggested build order

The menu first, as a thin version: steps 2, 3, 4, 5 and 6 in that order put the gym menu on
staging with each place pointing at what exists. Step 8 can start at once. Step 9 can start after
step 3. Steps 6, 7 and 11 run in parallel after step 5.

| # | Step | Kind |
| --- | --- | --- |
| 1 | The notes and the words | docs |
| 2 | Places in the contract | the extension contract, every pack |
| 3 | The preset package and its check | host |
| 4 | Picking a preset | operator, host |
| 5 | `places.mine` | host |
| 6 | The sidebar and a place's tabs | app |
| 7 | Search over places | app |
| 8 | Today as the first screen | app |
| 9 | Named record tabs, host | the extension contract, host |
| 10 | Named record tabs, app | app |
| 11 | Settings in three sections | app |
| 12 | The coach's menu and its reach | app, host, the Bookings and Programs packs |
| 13 | A client's own words for places and tabs | host, app |
| 14 | Docs, pictures and the site | docs |

## Decided by this spec, open to override

- **Staff who are neither admin nor a pack role** see the admin's menu, cut down to what they may
  open.
- **The preset's words are in code** ("Members", "Classes" for `gym`), and they stay the preset's:
  the owner withdrew a client's own words on 2026-12-01 (step 13, superseded).
- **Record tabs are named by a shared key** that packs join; a pack may bring a new key when it
  brings a new question (U26), and the preset must then place it or the check fails.
- **A coach can book someone into a class and see their own shifts** by default, because the first
  client has no front desk.
- **An unset `COS_PRESET` means no preset**: a menu from the packs' suggestions.
- **A coach's "basics" under Members** (step 12; decided by the owner on 2026-12-01, who added the
  phone to the coordinator's reading): a person's name, email and primary phone, what they hold
  (each pass or membership with its state and the uses left, never a price) and their bookings
  (coming up and the last month). No other phones, address, birthday or custom fields; training
  and notes only for the people the coach looks after; never payments, orders, agreements or the
  history. Finding someone by name gives the name and email only.
- **What a coach may change in Programs** (step 12; decided by the owner on 2026-12-01, overruling
  the coordinator's narrower reading: "any client program, treat them as shared templates"): a
  coach reads, makes, changes and publishes any client program, never a class or course program
  (those stay invisible and refused). They assign a program only to people they look after, and
  add to the exercise bank without changing or removing what is there.

## Risks

- **e2e churn**: about a third of the app's specs click sidebar links. Keeping URLs limits the
  change to those clicks.
- **An organisation's own extension** written before this stage loses its sidebar entries until it
  names a place; none is known in production.
- **A preset that lags a pack**: the completeness check is what stops a new screen landing
  unreviewed; it must not be loosened to get a build through.

## Status

Spec agreed (owner, 2026-11-30). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #582 — The notes and the words: dated notes on ADRs 0058, 0100 and 0660; stage 60 step 7 superseded and stage 78 step 9 pointed here; Place, Preset and Tab key in `CONTEXT.md`

- **Step 2** — built — PR #582 — Places in the contract: `place: { key, order }` on a screen and an object, `settingsPlace`; `nav`, `navigation: "main"` and `navigationOrder` refused by name; placement out of the gate fingerprint; every pack and core's screen declare places; the sidebar grouped by suggested place. No migration, no new ADR

- **Step 3** — built — PR #583 — The preset package and its check: `packages/presets`
  (`definePreset`, `CORE_PAGES`, `checkPreset`), the `gym` preset (an owner's 14 places, a coach's
  6) and the `crm` preset; the package's tests run the check over every carried pack and prove
  each failure. No migration, no ADR. Left: tabs with nothing behind them yet (stage 80); no
  menu for the `team`, `door` and `stockroom` roles (their small shell, step 5)

- **Step 4** — built — PR #584 — Picking a preset: the client setting `COS_PRESET` (checked
  against the release's presets at `cos client add` and `cos client setting set`), `preset` on a
  product (`crm` for products/crm), the client scope's `preset`, read per request by core's
  `currentPreset`. No migration, no ADR. Left: no `preset` on a client repository's product

- **Step 5** — built — PR #587 — `places.mine`: the caller's menu from the preset, the installed
  packs, the gates and the role (a pack role without a menu gets the places holding what it
  passes), unmentioned screens and lists placed by suggestion, Settings → Your business by place;
  two statements; every pack role reaches it. No migration, no ADR

- **Step 6** — built — PR #590 — The sidebar and a place's tabs: one entry per place from
  `places.mine`, a tab strip over today's routes, no machinery entry, 44px entries in the phone
  drawer, Today the first place; the fixed-role shell unchanged (step 12). No migration, no ADR

- **Step 7** — built — PR #594 — Search over places: the palette's places, tabs and settings
  entries from `places.mine`, each by the name it had before; a tab of several parts shows them
  one under another (To review). No migration, no ADR

- **Step 8** — built — PR #579 — Today as the first screen: `/` is Today for every account (the
  host's numbers from `today.get` and `today.rows`, the person's tasks due today, the changes
  waiting, today's checklists); "Set as Home" removed; stage 60 step 7 superseded. No migration,
  no ADR. Left: no pack feeds Today yet (stage 80); the host's `dashboard.home` and
  `dashboard.setHome` remain, unused by any screen.

- **Step 9** — built — PR #588 — Named record tabs, host: `tab` on a record tab, a panel and a
  record screen's `record`, checked by `cos ext check`; `view.recordViews`' `pageTabs` (core's own
  sections, `CORE_RECORD_SECTIONS`, and every installed pack's, merged by key and ordered and
  labelled by `currentPreset`); every pack's keys; the `gym` and `crm` presets' record tabs, held
  by `checkPreset`. No migration, no ADR. Left: "coming up" on Overview (stage 80)

- **Step 10** — built — PR #592 — Named record tabs, app: the person, organisation and
  pack-record pages draw the host's keyed tabs (`useRecordTabs`), with the summary, Needs
  attention (documents due, failing payments, open tasks) and recurring payments moved from the
  side into their tabs; a tab's URL is its key and older links open the tab holding them; one e2e
  journey. No migration, no ADR. Left: "coming up" on Overview (stage 80)

- **Step 11** — built — PR #593 — Settings in three sections: Your business from `places.mine`
  by place (`/settings/business/<place>`, each pack's settings edited there), People and access,
  and Platform for admins (Installed features in place of Extensions); a person's preferences in
  the account menu; no Settings entry for a role with nothing to change. No migration, no ADR.
  Core's own set-up pages (general, agreements, kinds of note, checklists, order rules, inbox
  categories, routine email, duplicate rules) are Your business entries under the place each
  suggests. Left: S4's links from each place's screens to their set-up (stage 80)

- **Step 12** — built — PRs #595, #596 — The coach's menu and its reach: the
  small shell draws `places.mine` (the preset's coach menu whole); Bookings' coach reads every
  day's classes and lists and ticks only today's, books someone in and finds anyone by name with
  the basics; Rostering gives the coach their own shifts; a coach makes client programs and
  changes, publishes and assigns those they made or that a client they look after has, and adds to
  the exercise bank (`RoleSpec.writes`, `access.mine`, ADR 1001). Dated notes on ADRs 0436, 0553,
  0600, 0660, 0889, 0990 and 1000. No migration. The owner's decisions of 2026-12-01 (PR naming
  them): any client program is a coach's to change (`change: { any: true }`), and the basics
  include the primary phone

- **Step 13** — superseded — withdrawn by the owner on 2026-12-01: wording belongs to the preset,
  per kind of business, not per client (ADR 1000 as amended) — A client's own words for places and tabs

- **Step 14** — built — PR #597 — Docs, pictures and the site: `docs/architecture.md`,
  `CONTEXT.md` (Screen, Coach, Pack role, Basics, Settings sections), every pack's overview (where
  its lists sit by preset, its settings under Settings → Your business), Settings' section paths
  in every doc, guide and skill, a guide to presets (`docs/guides/presets.md`); the pictures were
  current; `SITE.md` checked (the page unchanged). No migration, no ADR. Left: a client repo's
  `product.ts` has no `preset` (step 4)
