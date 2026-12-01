---
title: "The builder"
description: "A business's owner and admins change how their app is set up by talking to the builder in Build; each change waits in one shared draft, checked as it is made, until someone presses Publish, and History goes back."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A business's owner and admins change how their app is set up by talking to the builder in Build; each change waits in one shared draft, checked as it is made, until someone presses Publish, and History goes back.


## What it is for

A business's owner wants Projects in the menu, a different currency, a dashboard of the month's
sales. Build is where they say so in their own words. The builder changes the setup only through
the host's operations, as the person who asked, and nothing it does is live until a person
presses Publish. If a published change was wrong, History goes back.

## Concepts

- **Build**: a full-screen page (`/build`) for the business's owner and admins
  (`extensions:manage`), reached from a Build link the app's frame draws, so no menu can remove it.
  The chat is on the left; the draft's list of changes is on the right (on a phone, behind
  Changes).
- **The builder**: one `BuilderAgent` Durable Object per business, holding one chat that every
  admin shares. Each message says who wrote it; one turn runs at a time, and a message sent while
  one runs waits for it. It runs on model role `build`.
- **A builder tool**: an operation whose definition says how its change is undone once live
  (`build` on `defineOperation`: a label, plain words, and a reverse). Today: `settings.update`,
  `extensionSettings.update`, `record.create`/`update`/`delete`/`restore`,
  `view.create`/`update`/`delete`, `dashboard.create`/`update`/`delete`,
  `journey.create`/`update`, `automation.enable`/`disable` and `automation.updateSettings`. An
  outbound operation is never one.
- **The draft**: the business's one list of changes, in order. A change is one builder tool's call
  (its operation, input and answer), its plain-words line, its kind (Record, Screen, Menu,
  Setting, Automation), who asked for it and when, and the earlier changes it uses.
- **A reverse**: what undoes a change once live: for a record, deleting what it made, setting back
  the values it replaced, or restoring what it deleted; for a setting, the earlier value; or a
  named operation (a view made is deleted, a dashboard deleted is made again).
- **A version**: what one Publish applied, with what undoes each change.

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

1. **Ask.** An admin writes "Call the business Harbour Physio". The builder calls
   `settings.update` through `call_operation`; the change goes in the draft with the line
   "Business name: Harbour Physio", which also shows as a checklist under the reply. Every other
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
5. **From the Assistant.** Asked to change the setup, the Assistant answers with a link to Build
   carrying the request (`/build?ask=…`), which Build sends as the first message.

## What is built

The draft, its checks by dry run, Undo, Discard, Publish, History and going back; the builder
agent and its chat; the Build page; the Build link; and the Assistant's hand-off. The preview of
the app on a copy of the business's data, extensions written through the builder, the checks
sandbox, starting a product, pointing at something and the monthly limit are not built yet. Until
the copy exists, a change to a record another change in the draft makes is checked when it is
published.


## Reference

Generated from the code:

- [Operations](/capabilities/build/operations/)
- [Permissions](/capabilities/build/permissions/)
- [Behaviours](/capabilities/build/behaviours/)
- [Screens](/capabilities/build/screens/)
- [Decisions](/capabilities/build/decisions/)

The specification is stage 87's, [87-the-builder.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/87-the-builder.md).

This page is [build/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/build/docs/overview.md), written by hand beside the code.
