---
title: "build.* operations"
description: "The core operations named build.*"
sidebar:
  label: "build"
editUrl: false
---

## build.change

Record one change in the builder's draft: a builder tool's call (an operation whose definition says how it is undone), checked now by a dry run of the whole draft and applied to live data only when a person publishes. `words` is the plain-words line people see ("Business name: Acme Studio"). Called by the builder's turns only.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `assistant` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `operation` | string | yes | min length 3, max length 100 |   |
| `input` | map of any |   | default `{}` |   |
| `words` | string |   | max length 300 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `change` | object | yes |   |   |
| `change.id` | string | yes |   |   |
| `change.seq` | number | yes |   |   |
| `change.kind` | string | yes |   |   |
| `change.operation` | string or null | yes |   |   |
| `change.words` | string | yes |   |   |
| `change.label` | string | yes |   |   |
| `change.askedBy` | string | yes |   |   |
| `change.askedByName` | string or null | yes |   |   |
| `change.madeAt` | string | yes |   |   |
| `change.dependsOn` | array of string | yes |   |   |
| `change.state` | string | yes |   |   |
| `change.error` | string or null | yes |   |   |
| `change.touches` | number | yes |   |   |
| `change.live` | array of string | yes |   |   |
| `output` | any | yes |   |   |
| `checks` | object | yes |   |   |
| `checks.state` | `"passed"`, `"failed"` | yes |   |   |
| `checks.seq` | number | yes |   |   |
| `checks.issues` | array of object | yes |   |   |
| `checks.issues[].change` | string or null | yes |   |   |
| `checks.issues[].words` | string or null | yes |   |   |
| `checks.issues[].message` | string | yes |   |   |
| `checks.at` | string | yes |   |   |
| `checks.sandbox` | object | yes |   |   |
| `checks.sandbox.tests` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `checks.sandbox.screens` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `checks.sandbox.reason` | string or null | yes |   |   |
| `checks.sandbox.key` | string or null | yes |   |   |
| `checks.sandbox.issues` | array of object | yes |   |   |
| `checks.sandbox.issues[].extension` | string | yes |   |   |
| `checks.sandbox.issues[].check` | `"tests"`, `"screens"` | yes |   |   |
| `checks.sandbox.issues[].file` | string |   |   |   |
| `checks.sandbox.issues[].line` | number |   |   |   |
| `checks.sandbox.issues[].message` | string | yes |   |   |
| `checks.sandbox.issues[].change` | string or null | yes |   |   |

## build.check

Run the builder draft's checks again (admins): the whole list is dry-run in order, a change that no longer applies is marked failed with the reason, and the draft's extensions go to the checks sandbox again (their tests, every tool and automation named in a test, and the screen rules). Publish is enabled only when every change passes. Changes nothing live.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `checks` | object or null | yes |   |   |
| `checks.state` | `"passed"`, `"failed"` | yes |   |   |
| `checks.seq` | number | yes |   |   |
| `checks.issues` | array of object | yes |   |   |
| `checks.issues[].change` | string or null | yes |   |   |
| `checks.issues[].words` | string or null | yes |   |   |
| `checks.issues[].message` | string | yes |   |   |
| `checks.at` | string | yes |   |   |
| `checks.sandbox` | object | yes |   |   |
| `checks.sandbox.tests` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `checks.sandbox.screens` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `checks.sandbox.reason` | string or null | yes |   |   |
| `checks.sandbox.key` | string or null | yes |   |   |
| `checks.sandbox.issues` | array of object | yes |   |   |
| `checks.sandbox.issues[].extension` | string | yes |   |   |
| `checks.sandbox.issues[].check` | `"tests"`, `"screens"` | yes |   |   |
| `checks.sandbox.issues[].file` | string |   |   |   |
| `checks.sandbox.issues[].line` | number |   |   |   |
| `checks.sandbox.issues[].message` | string | yes |   |   |
| `checks.sandbox.issues[].change` | string or null | yes |   |   |

## build.discard

Discard the builder's draft: every change in it is thrown away and nothing reaches live data. The chat stays. Published versions are not touched.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discarded` | number | yes |   |   |

## build.draft

The business's one builder draft (admins): its changes in order, each in plain words with its kind, who asked for it, when, what it depends on and its state; the checks' state; and whether Publish is enabled. Null when nothing is waiting to publish. Read-only.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `draft` | object or null | yes |   |   |
| `draft.id` | string | yes |   |   |
| `draft.startedAt` | string | yes |   |   |
| `draft.startedBy` | string | yes |   |   |
| `draft.goingBackTo` | number or null | yes |   |   |
| `draft.publishing` | boolean | yes |   |   |
| `draft.checks` | object or null | yes |   |   |
| `draft.checks.state` | `"passed"`, `"failed"` | yes |   |   |
| `draft.checks.seq` | number | yes |   |   |
| `draft.checks.issues` | array of object | yes |   |   |
| `draft.checks.issues[].change` | string or null | yes |   |   |
| `draft.checks.issues[].words` | string or null | yes |   |   |
| `draft.checks.issues[].message` | string | yes |   |   |
| `draft.checks.at` | string | yes |   |   |
| `draft.checks.sandbox` | object | yes |   |   |
| `draft.checks.sandbox.tests` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `draft.checks.sandbox.screens` | `"passed"`, `"failed"`, `"not_run"`, `"none"` | yes |   |   |
| `draft.checks.sandbox.reason` | string or null | yes |   |   |
| `draft.checks.sandbox.key` | string or null | yes |   |   |
| `draft.checks.sandbox.issues` | array of object | yes |   |   |
| `draft.checks.sandbox.issues[].extension` | string | yes |   |   |
| `draft.checks.sandbox.issues[].check` | `"tests"`, `"screens"` | yes |   |   |
| `draft.checks.sandbox.issues[].file` | string |   |   |   |
| `draft.checks.sandbox.issues[].line` | number |   |   |   |
| `draft.checks.sandbox.issues[].message` | string | yes |   |   |
| `draft.checks.sandbox.issues[].change` | string or null | yes |   |   |
| `draft.copy` | object or null | yes |   |   |
| `draft.copy.filledAt` | string or null | yes |   |   |
| `draft.copy.made` | array of string | yes |   |   |
| `draft.copy.samples` | number | yes |   |   |
| `changes` | array of object | yes |   |   |
| `changes[].id` | string | yes |   |   |
| `changes[].seq` | number | yes |   |   |
| `changes[].kind` | string | yes |   |   |
| `changes[].operation` | string or null | yes |   |   |
| `changes[].words` | string | yes |   |   |
| `changes[].label` | string | yes |   |   |
| `changes[].askedBy` | string | yes |   |   |
| `changes[].askedByName` | string or null | yes |   |   |
| `changes[].madeAt` | string | yes |   |   |
| `changes[].dependsOn` | array of string | yes |   |   |
| `changes[].state` | string | yes |   |   |
| `changes[].error` | string or null | yes |   |   |
| `changes[].touches` | number | yes |   |   |
| `changes[].live` | array of string | yes |   |   |
| `canPublish` | boolean | yes |   |   |
| `versions` | number | yes |   |   |
| `business` | object | yes |   |   |
| `business.name` | string | yes |   |   |
| `business.startedFrom` | string or null | yes |   |   |

## build.extension

Put a business's own extension in the builder's draft (the builder's turns only), in place of extension.propose: commits the working copy written with extension.write, checks it as extension.check does, runs its tests and the screen rules in the checks sandbox (every tool and automation must be named in a test, and the tests must pass), and records ONE change in the draft. When the check passes the change is installed on the preview copy at once (the business sees it beside the chat) and reaches live data only when a person presses Publish. When it fails, the answer is status 'check_failed' with the issues, and the change is recorded as needing a fix: fix the files with extension.write and call build.extension again, which replaces it. A standard pack's id is refused: write your own extension that adds to it. `words` is the plain-words line people see ("New record: Project, linked to Organisation"). Bump `version` in defineExtension for each change.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `assistant` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | pattern `^[a-z][a-z0-9]{1,29}$` | The extension's id, as written |
| `words` | string |   | max length 300 | The change's plain-words line |

### Output

No fields.

## build.goBack

Go back to an earlier published version (a person with extensions:manage): makes a draft of the reverses of every change published after it, newest first, for the person to see in the publish dialog and publish. Needs an empty draft: discard: true throws the current one away first. Data people wrote since stays; nothing is dropped.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `version` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `discard` | boolean |   | default `false` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changes` | number | yes |   |   |

## build.history

The business's published builder versions, newest first (admins): number, who published it, when, and its changes in plain words, each saying whether it can be undone. Read-only.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `versions` | array of object | yes |   |   |
| `versions[].number` | number | yes |   |   |
| `versions[].publishedBy` | string | yes |   |   |
| `versions[].publishedByName` | string or null | yes |   |   |
| `versions[].publishedAt` | string | yes |   |   |
| `versions[].wentBackTo` | number or null | yes |   |   |
| `versions[].changes` | array of object | yes |   |   |
| `versions[].changes[].id` | string | yes |   |   |
| `versions[].changes[].words` | string | yes |   |   |
| `versions[].changes[].label` | string | yes |   |   |
| `versions[].changes[].undoable` | boolean | yes |   |   |

## build.lock

Take or let go of the builder draft's publish lock (used by build.publish, so two people never publish the same draft at once, and the builder records nothing while it runs).

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `token` | string | yes | min length 1, max length 64 |   |
| `take` | boolean | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `held` | boolean | yes |   |   |

## build.preview

Open the builder's preview as a viewer (admins): Owner (yourself), Staff (a sample staff member) or Customer (a sample customer), each existing only in the preview copy. Answers the address that signs a frame in on the business's preview hostname for 15 minutes; the copy is filled first when the draft has none.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `viewer` | `"owner"`, `"staff"`, `"customer"` |   | default `"owner"` |   |
| `to` | string |   | max length 500, pattern `^\/(?![/\\])`, default `"/"` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   |   |
| `expiresAt` | string | yes |   |   |
| `filledAt` | string or null | yes |   |   |

## build.publish

Publish the builder's draft (a person with extensions:manage only): runs the checks over the list again, then replays each change on live data in order as the person publishing, records the version with what undoes each change, and ends the draft. `through` is the last change the person saw in the dialog: a change made since waits in the draft. A change that fails on live stops the publish there: what applied is a version, and the rest stays in the draft with the reason.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `extension` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `through` | integer | yes | ≥ 1, ≤ 9007199254740991 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `version` | number or null | yes |   |   |
| `published` | number | yes |   |   |
| `failed` | object or null | yes |   |   |
| `failed.change` | string | yes |   |   |
| `failed.words` | string | yes |   |   |
| `failed.message` | string | yes |   |   |
| `left` | number | yes |   |   |

## build.refresh

Fill the builder's preview copy again from today's live data and replay the draft's changes and sample rows on it (admins). A change that no longer applies is marked failed with the reason. Live data is only read.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filledAt` | string | yes |   |   |
| `failed` | array of object | yes |   |   |
| `failed[].id` | string | yes |   |   |
| `failed[].words` | string | yes |   |   |
| `failed[].message` | string | yes |   |   |

## build.sample

Make up to 20 made-up rows of one kind of record in the builder's preview copy, so a new list or board has something to show ('three made-up projects'). They exist only in the preview: they are never a change, never published, and the publish dialog says they stay behind. `rows` are the records' values, as record.create takes them.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `assistant`, `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 100 |   |
| `rows` | array of map of any | yes | at least 1, at most 20 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `made` | array of string | yes |   |   |

## build.undo

Undo one change in the builder's draft, with every later change that uses what it made. Without confirm, a change others depend on is not undone: the answer lists them so the page can ask first ("Undo this and the 2 changes that use it?"). Live data is not touched.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `change` | string | yes | min length 1, max length 64 |   |
| `confirm` | boolean |   | default `false` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `undone` | array of object | yes |   |   |
| `undone[].id` | string | yes |   |   |
| `undone[].words` | string | yes |   |   |
| `needsConfirm` | array of object | yes |   |   |
| `needsConfirm[].id` | string | yes |   |   |
| `needsConfirm[].words` | string | yes |   |   |

## build.usage

The builder's model use this month and the business's monthly allowance (admins): what it has cost in US dollars, the limit, what is left, and when it starts again. At the limit the builder takes no turn until the month turns; the draft, the preview, Undo, Publish and History keep working. The allowance is set by the operator, never by the business. Read-only.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human`, `assistant` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `month` | string | yes |   | The calendar month counted, YYYY-MM (UTC) |
| `usedUsd` | number | yes |   | What the builder's model use cost this month, in US dollars, at peak rates |
| `limitUsd` | number or null | yes |   | This month's allowance in US dollars, set by the operator; null: no limit |
| `leftUsd` | number or null | yes |   | What is left of the allowance; null: no limit |
| `share` | number or null | yes |   | Used over allowance (1 or more at the limit) |
| `state` | `"open"`, `"nearly"`, `"reached"` | yes |   | nearly: 80% or more used; reached: the builder takes no turn until startsAgainOn |
| `startsAgainOn` | string | yes |   | The first day of next month (UTC), YYYY-MM-DD |
| `source` | `"operator"`, `"host"`, `"none"` | yes |   | Where the allowance comes from: the operator's setting, the host's default, none |

## build.wouldHaveSent

What the draft's preview would have sent (admins): every email, text or other gatekeeper call made on the preview copy was refused, and each is listed here in plain words, newest first. Nothing is sent from a draft.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].at` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
