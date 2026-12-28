---
title: "warning.* operations"
description: "The core operations named warning.*"
sidebar:
  label: "warning"
editUrl: false
---

## warning.end

End a suspension now, before its day: they can book and come in again and payments start again, unless another suspension or hold of theirs still stands. It still counts, and bookings it cancelled stay cancelled. They are told it is over. An owner's, unless the business lets managers.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `payments` | array of object | yes |   |   |
| `payments[].title` | string | yes |   | The plan |
| `payments[].ok` | boolean | yes |   |   |
| `payments[].why` | string or null | yes |   | Why not, when it could not |
| `book` | boolean | yes |   | They can book now |
| `comeIn` | boolean | yes |   | They can come in now |

## warning.give

Do something about someone who broke a house rule: only write it down (note: they are not told), warn them, suspend them (they can't book or come in from now until a day), end their membership from a day, or add a set fee to their next payment. What happened and the photo are private to staff with people:hold; the message is emailed to them, or to a child's parents or guardians, and stays in their account, where they can answer. Read warning.preview first and give back the ids of the bookings it listed. Suspending and ending a membership are an owner's unless the business lets managers. A person decides, never an AI.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `rule` | object |   |   | The house rule it is about (warning.rules); left out: something else |
| `rule.object` | string | yes | min length 1, max length 81 |   |
| `rule.id` | string | yes | min length 1, max length 64 |   |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A suspension: when it ends. Left out: until staff end it |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Ending a membership: from when. Left out: today |
| `bookings` | `"give_back"`, `"lose"`, `"keep"` |   | default `"give_back"` | The bookings in a suspension: cancelled with their uses given back, lost, or kept |
| `payments` | `"stop"`, `"go"` |   | default `"stop"` | Payments while suspended |
| `barred` | boolean |   | default `false` | Ending a membership: they can't join again |
| `fee` | object |   |   |   |
| `fee.id` | string | yes | min length 1, max length 40 | The set fee's id |
| `fee.minutes` | integer |   | ≥ 1, ≤ 1440 | How long, where it counts |
| `does` | `"note"`, `"warn"`, `"suspend"`, `"end"`, `"fee"` | yes |   |   |
| `note` | string |   | max length 4000 | Private: what happened |
| `photoId` | string |   | max length 64 | Private: a photo just sent to /api/v1/photos as this person's private file |
| `message` | string |   | min length 1, max length 2000 | What they are told; needed unless it is a note |
| `bookingIds` | array of string |   | at most 200, default `[]` | The ids of every booking the preview listed |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `until` | string or null | yes |   |   |
| `bookings` | number | yes |   | How many were cancelled or lost |
| `payments` | array of object | yes |   | Each plan they hold: ok when its payments stop, or it ends |
| `payments[].title` | string | yes |   | The plan |
| `payments[].ok` | boolean | yes |   |   |
| `payments[].why` | string or null | yes |   | Why not, when it could not |
| `charge` | object or null | yes |   | A set fee: waiting for their next payment, or ordered: an order to pay |
| `charge.state` | string | yes |   |   |
| `charge.orderId` | string or null | yes |   |   |

## warning.giveBack

Book again one booking that a warning since taken back had cancelled, under the rules every booking staff make meets. Refused, saying why, when somebody else has the place, when they have booked something else then, or when it has started. For a person on the staff with people:hold.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |
| `object` | string | yes | min length 1, max length 81 |   |
| `bookingId` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   | The new booking |

## warning.letBack

Let someone join again after their membership was ended with 'can't join again': they can buy a plan or a pass, book and come in. An owner's, unless the business lets managers.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `book` | boolean | yes |   | They can book now |
| `comeIn` | boolean | yes |   | They can come in now |

## warning.list

Someone's warnings, suspensions and set fees, the newest first: which house rule, what happened (private), what they were told and said back, who did it, what it did and what was taken back. For a person on the staff with people:hold only. Read-only.

|  |  |
| --- | --- |
| Permission | `people:hold` |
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
| `items[].does` | `"note"`, `"warn"`, `"suspend"`, `"end"`, `"fee"` | yes |   |   |
| `items[].about` | string or null | yes |   | The house rule's words then, or the fee's name |
| `items[].note` | string or null | yes |   | Private: what happened |
| `items[].photo` | string or null | yes |   | Private: a photo of it (photo.open) |
| `items[].told` | string or null | yes |   | What they were told; null: nobody was |
| `items[].givenBy` | object or null | yes |   |   |
| `items[].givenBy.id` | string | yes |   |   |
| `items[].givenBy.name` | string or null | yes |   |   |
| `items[].givenAt` | string | yes |   |   |
| `items[].counts` | boolean | yes |   | It counts towards the next step |
| `items[].from` | string or null | yes |   |   |
| `items[].until` | string or null | yes |   |   |
| `items[].live` | boolean | yes |   | A suspension or an ending that stops them now |
| `items[].after` | object or null | yes |   | Once one that stops them is over: whether they can book and come in, and whether payments start again. Another hold may still stop them; null: it stops nothing |
| `items[].after.book` | boolean | yes |   |   |
| `items[].after.comeIn` | boolean | yes |   |   |
| `items[].after.payments` | boolean | yes |   |   |
| `items[].endedAt` | string or null | yes |   | When staff ended a suspension early |
| `items[].ending` | `"due"`, `"done"` or null | yes |   | due: the membership has still to end |
| `items[].barred` | boolean | yes |   | They can't join again because of this one |
| `items[].fee` | object or null | yes |   |   |
| `items[].fee.amount` | number | yes |   |   |
| `items[].fee.currency` | string | yes |   |   |
| `items[].fee.state` | `"waiting"`, `"ordered"`, `"taken"`, `"removed"` or null | yes |   |   |
| `items[].fee.orderId` | string or null | yes |   |   |
| `items[].bookings` | array of object | yes |   |   |
| `items[].bookings[].object` | string | yes |   |   |
| `items[].bookings[].id` | string | yes |   |   |
| `items[].bookings[].title` | string | yes |   |   |
| `items[].bookings[].startsAt` | string | yes |   |   |
| `items[].bookings[].zone` | string | yes |   |   |
| `items[].bookings[].how` | `"given_back"`, `"lost"` | yes |   |   |
| `items[].bookings[].againId` | string or null | yes |   | The booking made in its place |
| `items[].messages` | array of object | yes |   |   |
| `items[].messages[].byStaff` | boolean | yes |   |   |
| `items[].messages[].name` | string or null | yes |   |   |
| `items[].messages[].words` | string | yes |   |   |
| `items[].messages[].at` | string | yes |   |   |
| `items[].waiting` | boolean | yes |   | They wrote last: nobody has answered |
| `items[].takenBack` | object or null | yes |   |   |
| `items[].takenBack.at` | string | yes |   |   |
| `items[].takenBack.by` | object or null | yes |   |   |
| `items[].takenBack.by.id` | string | yes |   |   |
| `items[].takenBack.by.name` | string or null | yes |   |   |
| `items[].takenBack.why` | string or null | yes |   |   |
| `mayDecide` | boolean | yes |   | You may take one back and let them join again |

## warning.preview

Before giving someone a warning: which time this is inside the months the business counts, what its steps say, and whether you may do that yourself. With `does`, also what that would do: the bookings in that time, which payments stop, who is told, and the message, which may be changed. Changes nothing. For a person on the staff with people:hold.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `rule` | object |   |   | The house rule it is about (warning.rules); left out: something else |
| `rule.object` | string | yes | min length 1, max length 81 |   |
| `rule.id` | string | yes | min length 1, max length 64 |   |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A suspension: when it ends. Left out: until staff end it |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Ending a membership: from when. Left out: today |
| `bookings` | `"give_back"`, `"lose"`, `"keep"` |   | default `"give_back"` | The bookings in a suspension: cancelled with their uses given back, lost, or kept |
| `payments` | `"stop"`, `"go"` |   | default `"stop"` | Payments while suspended |
| `barred` | boolean |   | default `false` | Ending a membership: they can't join again |
| `fee` | object |   |   |   |
| `fee.id` | string | yes | min length 1, max length 40 | The set fee's id |
| `fee.minutes` | integer |   | ≥ 1, ≤ 1440 | How long, where it counts |
| `does` | `"note"`, `"warn"`, `"suspend"`, `"end"`, `"fee"` |   |   | Left out: only which time, and the step |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes |   |   |
| `child` | boolean | yes |   | The person is a child: their parents or guardians are told |
| `tells` | array of string | yes |   | Who gets the message; empty when no address is held |
| `nth` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Which time this is |
| `months` | number or null | yes |   |   |
| `step` | object | yes |   |   |
| `step.does` | `"warn"`, `"suspend"`, `"end"`, `"ask"` | yes |   | ask: staff ask an owner |
| `step.days` | integer or null | yes | default `null` |   |
| `step.bookings` | `"give_back"`, `"lose"`, `"keep"` | yes | default `"give_back"` |   |
| `step.until` | string or null | yes |   | The day (YYYY-MM-DD) that suspension would end |
| `mayDecide` | boolean | yes |   | You may suspend and end a membership; else ask an owner |
| `paymentsMayGo` | boolean | yes |   |   |
| `barred` | boolean | yes |   | They can't join again, from an earlier warning |
| `until` | string or null | yes |   |   |
| `from` | string or null | yes |   |   |
| `bookings` | array of object | yes |   |   |
| `bookings[].object` | string | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].title` | string | yes |   |   |
| `bookings[].startsAt` | string | yes |   |   |
| `bookings[].zone` | string | yes |   |   |
| `payments` | array of object | yes |   | Each plan they hold: ok when its payments stop |
| `payments[].title` | string | yes |   | The plan |
| `payments[].ok` | boolean | yes |   |   |
| `payments[].why` | string or null | yes |   | Why not, when it could not |
| `lastPaid` | object or null | yes |   | Ending a membership: their last payment, for someone who may pay it back |
| `lastPaid.orderId` | string | yes |   |   |
| `lastPaid.title` | string | yes |   |   |
| `lastPaid.left` | number | yes |   | What can still be paid back, in minor units |
| `lastPaid.currency` | string | yes |   |   |
| `lastPaid.paidAt` | string | yes |   |   |
| `fee` | object or null | yes |   |   |
| `fee.title` | string | yes |   |   |
| `fee.amount` | number | yes |   |   |
| `fee.currency` | string | yes |   |   |
| `message` | string or null | yes |   |   |

## warning.reply

Answer what someone said about a warning. They read it in their account and are emailed it (a child's parents or guardians are). For a person on the staff with people:hold.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |
| `words` | string | yes | min length 1, max length 2000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## warning.rules

The business's house rules, to say which one a warning is about. For a person on the staff with people:hold. Read-only.

|  |  |
| --- | --- |
| Permission | `people:hold` |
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
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].title` | string | yes |   |   |

## warning.settings.get

What happens when someone breaks a house rule: what follows the 1st time, the 2nd and so on, how many months a warning counts, whether payments stop while someone is suspended, the set fees, and who may suspend. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `steps` | array of object | yes |   |   |
| `steps[].does` | `"warn"`, `"suspend"`, `"end"`, `"ask"` | yes |   | ask: staff ask an owner |
| `steps[].days` | integer or null | yes | default `null` |   |
| `steps[].bookings` | `"give_back"`, `"lose"`, `"keep"` | yes | default `"give_back"` |   |
| `months` | number or null | yes |   | Older than this does not count; null: all of it does |
| `payments` | `"stop"`, `"go"` | yes |   | go: staff may let payments go on while suspended |
| `who` | `"owner"`, `"managers"` | yes |   | Who may suspend, end a membership and take one back |
| `fees` | array of object | yes |   |   |
| `fees[].id` | string | yes | pattern `^[a-z0-9-]{1,40}$` |   |
| `fees[].name` | string | yes | min length 1, max length 60 |   |
| `fees[].amount` | integer | yes | ≥ 1, ≤ 100000 | In minor units, tax included |
| `fees[].minutes` | integer or null | yes | default `null` | The amount is for each so many minutes; null: once |
| `currency` | string or null | yes |   | The business's currency; null: it sells nothing yet |

## warning.settings.update

Set what follows when someone breaks a house rule (1 to 10 steps, the last one repeating), how many months a warning counts (null: for ever), whether staff may let payments go on while someone is suspended, the set fees, and whether managers may suspend. Warnings already given stay as they are. Ask a lawyer before setting fees or taking payments from someone suspended. Admins only, and only a human can call it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `steps` | array of object |   | at least 1, at most 10 |   |
| `steps[].does` | `"warn"`, `"suspend"`, `"end"`, `"ask"` | yes |   | ask: staff ask an owner |
| `steps[].days` | integer or null |   | default `null` |   |
| `steps[].bookings` | `"give_back"`, `"lose"`, `"keep"` |   | default `"give_back"` |   |
| `months` | integer or null |   |   |   |
| `payments` | `"stop"`, `"go"` |   |   |   |
| `who` | `"owner"`, `"managers"` |   |   |   |
| `fees` | array of object |   | at most 30 |   |
| `fees[].id` | string | yes | pattern `^[a-z0-9-]{1,40}$` |   |
| `fees[].name` | string | yes | min length 1, max length 60 |   |
| `fees[].amount` | integer | yes | ≥ 1, ≤ 100000 | In minor units, tax included |
| `fees[].minutes` | integer or null |   | default `null` | The amount is for each so many minutes; null: once |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `steps` | array of object | yes |   |   |
| `steps[].does` | `"warn"`, `"suspend"`, `"end"`, `"ask"` | yes |   | ask: staff ask an owner |
| `steps[].days` | integer or null | yes | default `null` |   |
| `steps[].bookings` | `"give_back"`, `"lose"`, `"keep"` | yes | default `"give_back"` |   |
| `months` | number or null | yes |   | Older than this does not count; null: all of it does |
| `payments` | `"stop"`, `"go"` | yes |   | go: staff may let payments go on while suspended |
| `who` | `"owner"`, `"managers"` | yes |   | Who may suspend, end a membership and take one back |
| `fees` | array of object | yes |   |   |
| `fees[].id` | string | yes | pattern `^[a-z0-9-]{1,40}$` |   |
| `fees[].name` | string | yes | min length 1, max length 60 |   |
| `fees[].amount` | integer | yes | ≥ 1, ≤ 100000 | In minor units, tax included |
| `fees[].minutes` | integer or null | yes | default `null` | The amount is for each so many minutes; null: once |
| `currency` | string or null | yes |   | The business's currency; null: it sells nothing yet |

## warning.sweep

The host's hourly step for one person: end a membership whose day has come (what is still booked is cancelled, and the payment provider is asked again each hour until it has ended), or keep the payments of what they hold as their suspensions say. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | The warning (wrn_…) |
| `personId` | string |   | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `done` | boolean | yes |   |   |

## warning.takeBack

Take back a warning, a suspension, the ending of a membership or a set fee: it no longer counts, its hold is over and payments start again, unless another suspension or hold of theirs still stands, a fee not paid yet comes off, and what lost bookings used is given back. They are told (not for something only written down). Answers which bookings can be made again: ask warning.giveBack for each. A membership that has already ended stays ended. An owner's, unless the business lets managers.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |
| `why` | string |   | max length 500 | Private: why it was taken back |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `bookings` | array of object | yes |   | Still ahead: ask warning.giveBack for each |
| `bookings[].object` | string | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].title` | string | yes |   |   |
| `bookings[].startsAt` | string | yes |   |   |
| `bookings[].zone` | string | yes |   |   |
| `refunded` | number | yes |   | How many were paid for one by one, whose money goes back |
| `payments` | array of object | yes |   | Each plan paused by it: ok when its payments start |
| `payments[].title` | string | yes |   | The plan |
| `payments[].ok` | boolean | yes |   |   |
| `payments[].why` | string or null | yes |   | Why not, when it could not |
| `fee` | object or null | yes |   | paid: refund the order instead |
| `fee.state` | `"off"`, `"paid"` | yes |   |   |
| `fee.orderId` | string or null | yes |   |   |
| `stillEnded` | array of string | yes |   | The plans that have already ended: they join again to have them |
| `book` | boolean | yes |   | They can book now |
| `comeIn` | boolean | yes |   | They can come in now |
