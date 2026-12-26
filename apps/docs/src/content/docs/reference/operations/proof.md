---
title: "proof.* operations"
description: "The core operations named proof.*"
sidebar:
  label: "proof"
editUrl: false
---

## proof.decide

Say yes or no to the proof someone sent. A yes has a last day (left out: what this kind usually lasts) and makes its prices theirs from now; a no says why, in words they read. They are emailed either way (a child's parents or guardians are). Only a person on the staff with proof:check can do this. Audited.

|  |  |
| --- | --- |
| Permission | `proof:check` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The proof (ppf_…) |
| `yes` | boolean | yes |   |   |
| `goodUntil` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A day (YYYY-MM-DD) in the business's calendar: the last one it counts |
| `words` | string |   | max length 300 | Why not, as they read it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `goodUntil` | string or null | yes |   |   |

## proof.end

Say that someone's proof does not count any more (they left the company). What they have bought stays; a membership at its price moves to the usual one from its next payment, once they have been told. Only a person on the staff with proof:check can do this. Audited.

|  |  |
| --- | --- |
| Permission | `proof:check` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The proof (ppf_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## proof.give

Record that someone showed their proof at the desk: its prices are theirs from now, until the last day given (left out: what this kind usually lasts). Replaces the one they had. Only a person on the staff with proof:check can do this. Audited.

|  |  |
| --- | --- |
| Permission | `proof:check` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `kindId` | string | yes | min length 1, max length 64 |   |
| `goodUntil` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A day (YYYY-MM-DD) in the business's calendar: the last one it counts |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `goodUntil` | string or null | yes |   |   |

## proof.kind.save

Add a kind of proof (Senior, the staff of a company) or change one: its name, what to show, and how long a yes lasts, so many months or until a day of the year. A change holds for the next yes; what someone was given stays as it is.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | The kind to change; left out: a new one |
| `name` | string | yes | min length 1, max length 60 |   |
| `ask` | string |   | max length 200 | Your card, with this year on it |
| `lasts` | `"months"`, `"until"` |   | default `"months"` |   |
| `months` | integer |   | ≥ 1, ≤ 120, default `12` |   |
| `untilMonth` | integer |   | ≥ 1, ≤ 12 |   |
| `untilDay` | integer |   | ≥ 1, ≤ 31 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `ask` | string or null | yes |   | What to show, as the person reads it |
| `lasts` | `"months"`, `"until"` | yes |   |   |
| `months` | number or null | yes |   |   |
| `untilMonth` | number or null | yes |   |   |
| `untilDay` | number or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `nextUntil` | string | yes |   | The last day of a yes given today |

## proof.kind.setOpen

Stop taking a kind of proof, or take it again. Stopped, nobody can send it or be given it; whoever has a yes keeps it until its last day.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `open` | boolean | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `ask` | string or null | yes |   | What to show, as the person reads it |
| `lasts` | `"months"`, `"until"` | yes |   |   |
| `months` | number or null | yes |   |   |
| `untilMonth` | number or null | yes |   |   |
| `untilDay` | number or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `nextUntil` | string | yes |   | The last day of a yes given today |

## proof.kinds

The kinds of proof this business takes for a price or an offer (seniors, people who work at a company), what someone shows for each, and how long a yes lasts. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `closed` | boolean |   | default `false` | With the ones no longer taken |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].ask` | string or null | yes |   | What to show, as the person reads it |
| `items[].lasts` | `"months"`, `"until"` | yes |   |   |
| `items[].months` | number or null | yes |   |   |
| `items[].untilMonth` | number or null | yes |   |   |
| `items[].untilDay` | number or null | yes |   |   |
| `items[].state` | `"open"`, `"closed"` | yes |   |   |
| `items[].nextUntil` | string | yes |   | The last day of a yes given today |

## proof.ofPerson

One person's proof, newest first: what counts now and until when, what waits to be checked, and what is over. For a person on the staff with proof:check only. Read-only.

|  |  |
| --- | --- |
| Permission | `proof:check` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].personName` | string | yes |   |   |
| `items[].kindId` | string | yes |   |   |
| `items[].kind` | string | yes |   |   |
| `items[].state` | `"waiting"`, `"approved"`, `"refused"`, `"ended"` | yes |   |   |
| `items[].sentBy` | `"person"`, `"guardian"`, `"staff"` | yes |   |   |
| `items[].sentAt` | string | yes |   |   |
| `items[].goodUntil` | string or null | yes |   |   |
| `items[].suggestedUntil` | string | yes |   | The last day of a yes given today |
| `items[].words` | string or null | yes |   | Why not, as they read it |
| `items[].decidedAt` | string or null | yes |   |   |
| `items[].cardId` | string or null | yes |   | The photo of the card (mfl_…, opened with photo.open), until it is answered |

## proof.toCheck

The proof people have sent that nobody has checked yet, oldest first, with the last day a yes today would give. For a person on the staff with proof:check only. Read-only.

|  |  |
| --- | --- |
| Permission | `proof:check` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].personName` | string | yes |   |   |
| `items[].kindId` | string | yes |   |   |
| `items[].kind` | string | yes |   |   |
| `items[].state` | `"waiting"`, `"approved"`, `"refused"`, `"ended"` | yes |   |   |
| `items[].sentBy` | `"person"`, `"guardian"`, `"staff"` | yes |   |   |
| `items[].sentAt` | string | yes |   |   |
| `items[].goodUntil` | string or null | yes |   |   |
| `items[].suggestedUntil` | string | yes |   | The last day of a yes given today |
| `items[].words` | string or null | yes |   | Why not, as they read it |
| `items[].decidedAt` | string or null | yes |   |   |
| `items[].cardId` | string or null | yes |   | The photo of the card (mfl_…, opened with photo.open), until it is answered |
