---
title: "The builder"
description: "A business's owner and admins change how their app is designed by talking to the builder in Build; each change waits in one shared draft, checked as it is made, until someone presses Publish, and History goes back."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A business's owner and admins change how their app is designed by talking to the builder in Build; each change waits in one shared draft, checked as it is made, until someone presses Publish, and History goes back.


## What it is for

A business's owner wants a dashboard of the month's sales for everyone, a board of open deals by
stage, and later Projects in the menu. Build is where they say so in their own words. The builder
is for the app's design: it changes the screens, and adds records and fields of the business's
own as an extension it writes, only through the host's operations, as the person who asked, and
nothing it does is live until a person presses Publish. If a published change was
wrong, History goes back. Running the business (prices, settings, classes, records, automations)
is not the builder's: that is done on the app's own screens or with the Assistant.

## Concepts

- **Build**: a full-screen page (`/build`) for the business's owner and admins
  (`extensions:manage`), reached from a Build link the app's frame draws, so no menu can remove it.
  The chat is on the left and the preview on the right; the draft's list of changes is behind
  Changes. On a phone, Chat and Preview are two tabs, with Publish in the top bar.
- **The builder**: one chat per business that every admin shares, kept as rows in the business's
  schema. Each message says who wrote it; one turn runs at a time, and a message sent while one
  runs waits for it (sent to another web process, it is refused until the turn ends). It runs on
  model role `build`.
- **A builder tool**: an operation that changes the app's design and says how its change is
  undone once live (`build` on `defineOperation`: a label, plain words, and a reverse). Today the
  screens a business shares: `view.create`/`update`/`delete` and
  `dashboard.create`/`update`/`delete`. A person still makes their own views and dashboards in the
  app as before. An outbound operation is never one.
- **The draft**: the business's one list of changes, in order. A change is one builder tool's call
  (its operation, input and answer), its plain-words line, its kind (Record, Screen, Menu,
  Setting, Automation), who asked for it and when, and the earlier changes it uses.
- **An extension change**: a new kind of record, fields, views, panels, dashboards, tools and
  automations of the business's own, written by the builder as an extension (its files in the
  extension workspace, their tests beside them) and recorded by `build.extension` as one change of
  kind Record: the commit it checked, installed on the copy. The builder reads and writes
  extensions with `extension.read`, `extension.write` and `extension.check`; it never writes a
  standard pack (a shipped id is refused), never ejects one, and never proposes or approves. A
  check that fails is recorded as a failed change with its issues, which keeps Publish disabled
  until a passing commit replaces it; a change that uses the extension's objects (a board of its
  records) is checked after it on the copy.
- **The checks sandbox**: a function with the platform's own checkout and no network, where an
  extension's files at their commit get what `cos ext test` and the screen lint give a pack:
  every tool and automation named in a test, the tests passing, and no hand-written shared part,
  local money or date formatter, or rule in a block. `build.extension` runs it with the extension
  check, so a tool no test names or a failing test fails the change and the builder is told which;
  Publish runs it again. Each check run gets a function of its own, which nothing of another run
  reaches.
- **A reverse**: what undoes a change once live: a named operation (a view made is deleted, a
  dashboard changed is changed back to what it held, a dashboard deleted is made again).
- **A version**: what one Publish applied, with what undoes each change.
- **The preview copy**: a second database for the draft, filled from the business's live data and
  thrown away at Publish and Discard (ADR 1091). Each change is applied to it as it is made.
- **The draft scope**: the business's app running on the copy, at its own preview hostname
  (`<id>-preview.<domain>`), signed in by a ticket as **Owner** (the admin), **Staff** or
  **Customer** (a sample staff member and a sample customer that exist only in the copy). Its
  files, search and queues are the draft's own, and nothing sends from it: every email, text or
  other gatekeeper call is refused and listed as "would have sent".
- **Pointing**: the Point button (📍) over the preview turns pointing on. The app's pages mark
  their parts with the names they already know: the place in the menu and its tab, a list's object
  (and the saved view its address names), a board's column, a record's object and id, a field, a
  record tab or panel, a pack's block, a dashboard and its widgets. While pointing, the preview
  outlines them; a click takes one, and its words ("Projects board · column Active") become a chip
  in the message box. The chip's names go with the next message in the turn's tail, as the
  Assistant's page context does, so "this" means what was pointed at. Names, never a picture or
  coordinates.
- **Sample rows**: made-up records the builder adds to the copy with `build.sample` (up to 20 at
  once) so something new has something to show. They are never a change and never published.
- **The monthly allowance**: what the builder's model use (role `build`) may cost a business in a
  calendar month (UTC), in US dollars. The operator sets it per business (`COS_BUILD_MONTHLY_USD`,
  `cos client setting set`); otherwise it is the host's default (`buildMonthlyUsd`). The business cannot
  change it.
- **A product without Build**: a product may turn Build off for its businesses with `build: false`
  in its `product.ts` (the gym does). The host then draws no Build link, answers `/build` and the
  builder's chat as not found, refuses every `build.*` operation, and the Assistant hands nothing
  to Build. Saved views and dashboards are not part of this: people make them from a list's views
  and from Dashboards, and the Assistant makes them when asked. What a business published before
  stays live, and its draft and history are kept. A product that leaves `build` out has Build.

## How the pieces fit

The preview frame and Build talk by `postMessage` between the two known origins only: the frame
(`PreviewBridge`) takes messages only from the window that framed it, at its origin, and sends what
was pointed at only to it; Build takes them only from the frame's window at the preview's origin,
in the one shape it allows, and `/api/build/turn` checks that shape again.

The builder's turn is an in-process MCP client of the host's own server, acting as actor
`assistant` for the admin whose message it answers, on origin surface `build`. In the builder's
mode the server lists every read the admin may make and the builder tools, and nothing else. A
builder tool's call is not applied: it becomes `build.change`, which dry-runs the whole draft and
then the new call (the approval queue's simulation, ADR 0022) and records the change only if it
would apply. The gate never queues a call on the builder's surface: Publish is the review.

`build.publish` is a person's (`extensions:manage`). It takes the publish lock, dry-runs the list
again, fills a fresh preview copy from today's data and replays the whole draft on it (so what is
published is known to apply), then replays each change on live data in order as the person publishing, with the change
and who asked for it in each audit row's origin. An extension change is applied with
`extension.apply`, which is never queued here: from the Assistant or an MCP client the same call
still waits for a person. The dialog says what live gets from it ("Projects: a new kind of record,
empty"; a field removed in a later version is hidden with its data kept, never dropped). Ids a change made in the dry run are carried to
the ids live made. Just before each change, its reverse reads what it is about to replace; after
it applies, the reverse is recorded with the version.

## Main flows

1. **Ask.** An admin writes "Add a dashboard called This month". The builder calls
   `dashboard.create` through `call_operation`; the change goes in the draft with the line
   "New dashboard: This month", which also shows as a checklist under the reply. Every other
   admin sees the message, the reply and the change.
2. **See it.** The preview beside the chat shows the app on the copy with the change in it,
   outlined as new, at desktop or phone width, as Owner, Staff or Customer. **Refresh** fills a
   new copy from today's data and replays the draft and its sample rows on it; a change that no
   longer applies is marked as needing fixing.
3. **Undo.** Undo on a change takes it out of the draft, and the copy is rebuilt without it. A change that later changes use asks
   first ("Undo this and the 2 changes that use it?") and takes them with it.
4. **Publish.** The dialog lists every change with Undo on each, says the checks passed (with an
   extension in the draft, "the extension check, its tests, and the screen rules"), and says
   what happens to live data. Publish applies them; everyone sees them the next time they open a
   page. A change that fails on live data stops the publish there: what applied is a version, and
   the failed change and those after it stay in the draft with the reason.
5. **Go back.** History lists the versions. Going back to one makes a draft of the reverses of
   every change published after it, newest first, shown in the publish dialog as "Going back
   undoes these N changes", and published like any draft. Data people wrote since stays.
6. **A new record.** An admin writes "Add a record called Projects". The builder writes an
   extension (Projects with its fields and a board), checks it, and records it with
   `build.extension`: "New record: Projects" in the draft, its list in the preview. Publish
   installs it on live. Going back reinstalls the version before (its data kept), or turns off an
   extension the version did not have.
7. **The monthly limit.** Each turn first counts the month's use from the business's own usage
   rows of role `build` (`core_ai_usage`), priced at the role's model's peak rates. At 80% the
   reply says so, once a month. At the limit a message is refused with "The builder has used this
   month's allowance. It starts again on 1 January." and no turn runs. The draft, Undo, Publish
   and History use no model and keep working. Build's menu shows the month's use and what is left
   (`build.usage`).
8. **Point.** An admin presses Point, clicks a project's Budget field in the preview, and writes
   "show what's left of it". The chip ("Acme site · field Budget") shows over the message in the
   chat for everyone, and the builder reads the field's object, record and name from the turn's
   tail. Escape, or Point again, stops pointing; a chip can be removed before sending.
9. **From the Assistant.** Asked to change the app's design, the Assistant answers with a link to Build
   carrying the request (`/build?ask=…`), which Build sends as the first message.

## What is built

The draft, its checks by dry run, Undo, Discard, Publish, History and going back; the builder
agent and its chat; the Build page; the Build link; the Assistant's hand-off; the preview of
the app on a copy of the business's data, with its viewers, widths, outlines, Refresh, sample rows
and the would-have-sent list; the monthly limit; pointing at something in the preview; and
extensions written through the builder; and the checks sandbox. Export and import of the
extension workspace and starting a product are not built yet. On a deployment without the
checks sandbox (a release without the checks image, or development without the local server),
the checks pass without an extension's tests and screen rules, and the dialog says they did not
run. Without a
copy (a deployment that has none), a change to something another change in the draft makes
(renaming a dashboard the draft adds) is checked when it is published.


## Reference

Generated from the code:

- [Operations](/capabilities/build/operations/)
- [Permissions](/capabilities/build/permissions/)
- [Behaviours](/capabilities/build/behaviours/)
- [Screens](/capabilities/build/screens/)
- [Decisions](/capabilities/build/decisions/)

The specification is stage 87's, [87-the-builder.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/87-the-builder.md).

This page is [build/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/build/docs/overview.md), written by hand beside the code.
