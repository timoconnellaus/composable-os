---
title: "The builder: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `build.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`build.draft`](/reference/operations/build/#builddraft) | The business's one builder draft (admins): its changes in order, each in plain words with its kind, who asked for it, when, what it depends on and its state; the checks' state; and whether Publish is enabled. Null when nothing is waiting to publish. Read-only. | `staff` | `read` | `extensions:manage` |
| [`build.change`](/reference/operations/build/#buildchange) | Record one change in the builder's draft: a builder tool's call (an operation whose definition says how it is undone), checked now by a dry run of the whole draft and applied to live data only when a person publishes. `words` is the plain-words line people see ("Business name: Acme Studio"). Called by the builder's turns only. | `staff` | `write` | `extensions:manage` |
| [`build.undo`](/reference/operations/build/#buildundo) | Undo one change in the builder's draft, with every later change that uses what it made. Without confirm, a change others depend on is not undone: the answer lists them so the page can ask first ("Undo this and the 2 changes that use it?"). Live data is not touched. | `staff` | `write` | `extensions:manage` |
| [`build.discard`](/reference/operations/build/#builddiscard) | Discard the builder's draft: every change in it is thrown away and nothing reaches live data. The chat stays. Published versions are not touched. | `staff` | `write` | `extensions:manage` |
| [`build.lock`](/reference/operations/build/#buildlock) | Take or let go of the builder draft's publish lock (used by build.publish, so two people never publish the same draft at once, and the builder records nothing while it runs). | `staff` | `write` | `extensions:manage` |
| [`build.publish`](/reference/operations/build/#buildpublish) | Publish the builder's draft (a person with extensions:manage only): runs the checks over the list again, then replays each change on live data in order as the person publishing, records the version with what undoes each change, and ends the draft. `through` is the last change the person saw in the dialog: a change made since waits in the draft. A change that fails on live stops the publish there: what applied is a version, and the rest stays in the draft with the reason. | `staff` | `extension` | `extensions:manage` |
| [`build.check`](/reference/operations/build/#buildcheck) | Run the builder draft's checks again (admins): the whole list is dry-run in order, a change that no longer applies is marked failed with the reason, and Publish is enabled only when every change passes. Changes nothing live. | `staff` | `write` | `extensions:manage` |
| [`build.history`](/reference/operations/build/#buildhistory) | The business's published builder versions, newest first (admins): number, who published it, when, and its changes in plain words, each saying whether it can be undone. Read-only. | `staff` | `read` | `extensions:manage` |
| [`build.goBack`](/reference/operations/build/#buildgoback) | Go back to an earlier published version (a person with extensions:manage): makes a draft of the reverses of every change published after it, newest first, for the person to see in the publish dialog and publish. Needs an empty draft: discard: true throws the current one away first. Data people wrote since stays; nothing is dropped. | `staff` | `write` | `extensions:manage` |
| [`build.usage`](/reference/operations/build/#buildusage) | The builder's model use this month and the business's monthly allowance (admins): what it has cost in US dollars, the limit, what is left, and when it starts again. At the limit the builder takes no turn until the month turns; the draft, the preview, Undo, Publish and History keep working. The allowance is set by the operator, never by the business. Read-only. | `staff` | `read` | `extensions:manage` |
