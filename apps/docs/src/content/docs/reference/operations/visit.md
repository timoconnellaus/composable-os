---
title: "visit.* operations"
description: "The core operations named visit.*"
sidebar:
  label: "visit"
editUrl: false
---

## visit.arrive

Called by the business's check-in tablet: someone holds up their code or card, or types their name and PIN. Someone who may come in is checked in and what they are booked into is ticked. Anyone else is told to see the desk and nothing more: why is on their own phone and in the staff's list. Only an enrolled device with the check-in role can call it.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `device` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"welcome"`, `"desk"`, `"not_found"`, `"locked"` | yes |   |   |
| `firstName` | string or null | yes |   |   |
| `booked` | object or null | yes |   |   |
| `booked.title` | string | yes |   |   |
| `booked.startsAt` | string | yes |   |   |
| `timezone` | string | yes |   |   |
| `locked` | `"name"`, `"code"` or null | yes |   | Which way in is off for a few minutes |
| `door` | `"open"`, `"closed"` or null | yes |   | The door beside the tablet; null: it opens none |

## visit.checkIn

Check a person in: they came, with or without something booked. What they are booked into in the next hour, or are in now, is ticked once its own list is open, even after checking in by themselves has closed. Someone the door would stop is refused with what stops them; a person on the staff may let them in anyway, with a reason that is kept. Two check-ins within three hours are one visit. Only a person on the staff can do this.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `anyway` | object |   |   | Let them in although something stops them. Kept with the visit. |
| `anyway.rules` | array of `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes | at least 1, at most 19 | The reasons you were shown. Any other still stops them |
| `anyway.reason` | string | yes | min length 1, max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"checked_in"`, `"already"`, `"refused"` | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.label` | string | yes |   | What stops them, in a few words, for staff |
| `reason.words` | string or null | yes |   | The sentence the person reads; null for an AI |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   | What puts it right |
| `reason.from` | string or null | yes |   | When it ends by itself, if that is known |
| `reason.final` | boolean | yes |   | Nobody can let them past it; always false for an AI |
| `ticked` | object or null | yes |   | What was ticked |
| `ticked.object` | string | yes |   |   |
| `ticked.id` | string | yes |   |   |
| `ticked.title` | string | yes |   |   |
| `ticked.startsAt` | string | yes |   |   |
| `ticked.came` | boolean | yes |   | Ticked as here already |
| `at` | string or null | yes |   | When they came in |
| `checkId` | boolean | yes |   | Look at a photo ID: no picture is held of a guest, or of who said no to one |
| `guestOf` | string or null | yes |   | Who brings them, for somebody's guest |
| `guests` | array of string | yes |   | Who this person brings now, by first name |

## visit.list

Visits, newest first: with personId one person's, else everyone who came to a location in the last hours (Who's in now). Each says when, how they got in, what they came for, and what staff let them past. total counts every one that matches. Customers are never told how busy it is. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `personId` | string |   | min length 1, max length 64 | The person (per_…) |
| `hours` | integer |   | ≥ 1, ≤ 9600, default `3` | How far back |
| `limit` | integer |   | ≥ 1, ≤ 200, default `100` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].at` | string | yes |   |   |
| `items[].how` | `"tablet"`, `"code"`, `"staff"`, `"door"`, `"class"` | yes |   |   |
| `items[].title` | string or null | yes |   | What they came for, when it was booked |
| `items[].guestOf` | string or null | yes |   | Who brought them, for somebody's guest |
| `items[].by` | string or null | yes |   | Who on the staff let them in |
| `items[].passed` | string or null | yes |   | What staff let them past, in a few words |
| `items[].reason` | string or null | yes |   | Why, as staff said it; null for an AI |
| `total` | number | yes |   |   |

## visit.stopped

People with a plan running who have not been in for so many days, longest away first, and when they last came (null: not since the plan began). Counted from the day a pause or a suspension of theirs ended, where that is later. Left out: someone on hold, suspended, whose plan is paused or not started yet, or who is already leaving. Empty until the business has kept visits for that many days. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `days` | integer | yes | ≥ 1, ≤ 365 | No visit in this many days |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].lastAt` | string or null | yes |   |   |
| `items[].since` | string | yes |   | When they last came, the plan began or they were back from time away |
| `items[].days` | number | yes |   | Whole days since then |
| `items[].plan` | string | yes |   |   |

## visit.undo

Take back a check-in made by mistake, within a day of it: the visit goes, and counts for nothing. What it ticked stays ticked: untick it on its own list. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The visit (vis_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
