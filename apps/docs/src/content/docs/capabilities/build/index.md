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
is for the app's design: it changes the screens only through the host's operations, as the person
who asked, and nothing it does is live until a person presses Publish. If a published change was
wrong, History goes back. Running the business (prices, settings, classes, records, automations)
is not the builder's: that is done on the app's own screens or with the Assistant.

## Concepts

- **Build**: a full-screen page (`/build`) for the business's owner and admins
  (`extensions:manage`), reached from a Build link the app's frame draws, so no menu can remove it.
  The chat is on the left; the draft's list of changes is on the right (on a phone, behind
  Changes).
- **The builder**: one `BuilderAgent` Durable Object per business, holding one chat that every
  admin shares. Each message says who wrote it; one turn runs at a time, and a message sent while
  one runs waits for it. It runs on model role `build`.
- **A builder tool**: an operation that changes the app's design and says how its change is
  undone once live (`build` on `defineOperation`: a label, plain words, and a reverse). Today the
  screens a business shares: `view.create`/`update`/`delete` and
  `dashboard.create`/`update`/`delete`. A person still makes their own views and dashboards in the
  app as before. An outbound operation is never one.
- **The draft**: the business's one list of changes, in order. A change is one builder tool's call
  (its operation, input and answer), its plain-words line, its kind (Record, Screen, Menu,
  Setting, Automation), who asked for it and when, and the earlier changes it uses.
- **A reverse**: what undoes a change once live: a named operation (a view made is deleted, a
  dashboard changed is changed back to what it held, a dashboard deleted is made again).
- **A version**: what one Publish applied, with what undoes each change.
- **The monthly allowance**: what the builder's model use (role `build`) may cost a business in a
  calendar month (UTC), in US dollars. The operator sets it per business (`COS_BUILD_MONTHLY_USD`,
  `cos client setting set`); otherwise it is the host's default (`buildMonthlyUsd`). The business cannot
  change it.

## How the pieces fit

The builder's turn is an in-process MCP client of the host's own server, acting as actor
`assistant` for the admin whose message it answers, on origin surface `build`. In the builder's
mode the server lists every read the admin may make and the builder tools, and nothing else. A
builder tool's call is not applied: it becomes `build.change`, which dry-runs the whole draft and
then the new call (the approval queue's simulation, ADR 0022) and records the change only if it
would apply. The gate never queues a call on the builder's surface: Publish is the review.

`build.publish` is a person's (`extensions:manage`). It takes the publish lock, dry-runs the list
again, then replays each change on live data in order as the person publishing, with the change
and who asked for it in each audit row's origin. Ids a change made in the dry run are carried to
the ids live made. Just before each change, its reverse reads what it is about to replace; after
it applies, the reverse is recorded with the version.

## Main flows

1. **Ask.** An admin writes "Add a dashboard called This month". The builder calls
   `dashboard.create` through `call_operation`; the change goes in the draft with the line
   "New dashboard: This month", which also shows as a checklist under the reply. Every other
   admin sees the message, the reply and the change.
2. **Undo.** Undo on a change takes it out of the draft. A change that later changes use asks
   first ("Undo this and the 2 changes that use it?") and takes them with it.
3. **Publish.** The dialog lists every change with Undo on each, says the checks passed, and says
   what happens to live data. Publish applies them; everyone sees them the next time they open a
   page. A change that fails on live data stops the publish there: what applied is a version, and
   the failed change and those after it stay in the draft with the reason.
4. **Go back.** History lists the versions. Going back to one makes a draft of the reverses of
   every change published after it, newest first, shown in the publish dialog as "Going back
   undoes these N changes", and published like any draft. Data people wrote since stays.
5. **The monthly limit.** Each turn first counts the month's use from the business's own usage
   rows of role `build` (`core_ai_usage`), priced at the role's model's peak rates. At 80% the
   reply says so, once a month. At the limit a message is refused with "The builder has used this
   month's allowance. It starts again on 1 January." and no turn runs. The draft, Undo, Publish
   and History use no model and keep working. Build's menu shows the month's use and what is left
   (`build.usage`).
6. **From the Assistant.** Asked to change the app's design, the Assistant answers with a link to Build
   carrying the request (`/build?ask=…`), which Build sends as the first message.

## What is built

The draft, its checks by dry run, Undo, Discard, Publish, History and going back; the builder
agent and its chat; the Build page; the Build link; and the Assistant's hand-off. The preview of
the app on a copy of the business's data, extensions written through the builder, the checks
sandbox, starting a product and pointing at something are not built yet. The monthly limit is built. Until
the copy exists, a change to something another change in the draft makes (renaming a dashboard the draft adds) is
checked when it is published.


## Reference

Generated from the code:

- [Operations](/capabilities/build/operations/)
- [Permissions](/capabilities/build/permissions/)
- [Behaviours](/capabilities/build/behaviours/)
- [Screens](/capabilities/build/screens/)
- [Decisions](/capabilities/build/decisions/)

The specification is stage 87's, [87-the-builder.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/87-the-builder.md).

This page is [build/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/build/docs/overview.md), written by hand beside the code.
