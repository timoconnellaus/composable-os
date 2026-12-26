---
title: "rooms.* operations"
description: "The core operations named rooms.*"
sidebar:
  label: "rooms"
editUrl: false
---

## rooms.check

Tool-only (a shipped pack's tool): whether a room is free from `starts` to `ends` (ISO instants, half-open: a claim ending at `starts` does not count), and what takes it then, as rooms.week shows it. Add set-up and pack-down to the times yourself. A guide only: the database still refuses a clash when the record is written. Someone holding a pack's fixed role reads only that the room is taken, and when. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `starts` | string | yes | min length 1, max length 40 |   |
| `ends` | string | yes | min length 1, max length 40 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `free` | boolean | yes |   |   |
| `claims` | array of object | yes |   |   |
| `claims[].thing` | object | yes |   |   |
| `claims[].thing.object` | string | yes |   |   |
| `claims[].thing.id` | string | yes |   |   |
| `claims[].thing.name` | string or null | yes |   |   |
| `claims[].object` | string or null | yes |   | The occupying object (null to a fixed role) |
| `claims[].label` | string or null | yes |   | Its kind: Class, Appointment, Hire (null to a fixed role) |
| `claims[].id` | string or null | yes |   | The record, for a click-through (null to a fixed role) |
| `claims[].title` | string or null | yes |   | What the calendar shows: the object's declared title, else its label. Never a name |
| `claims[].startsAt` | string or null | yes |   | The record's own start (null to a fixed role) |
| `claims[].endsAt` | string or null | yes |   | The record's own end (null to a fixed role) |
| `claims[].takenFrom` | string | yes |   | When it takes the room from, set-up or a buffer included |
| `claims[].takenTo` | string | yes |   | When it takes the room until, pack-down or a buffer included |
| `claims[].provisional` | boolean or null | yes |   | Held, not yet firm (a hire before its deposit); it refuses a clash all the same |
| `claims[].people` | number or null | yes |   | Places it takes of a room taken by the place; null when it takes the whole room |

## rooms.free

Tool-only (a shipped pack's tool): the start times at which one room is free for a length between from and to (ISO instants; default the next 7 days, at most 31), soonest first, for so many people, each with the places left when it is booked by the place. Free means inside the room's hours, no closed day, nothing else in it then (the minutes kept free after a booking included) and room for them all throughout; for a customer or a visitor also no further ahead than they may book. passes says which limit of the room the person would pass by taking a time, so say so rather than offer it. Never says what is in the room. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object that books rooms by time |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `length` | string |   | min length 1, max length 64 | One of the room's lengths, by its record |
| `moving` | string |   | min length 1, max length 64 | One the caller may read that is being moved: as long as it is, and not in its own way |
| `from` | string |   | min length 1, max length 40 |   |
| `to` | string |   | min length 1, max length 40 |   |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `client` | string |   | min length 1, max length 64 | A Person id; a customer: themselves, or a child of theirs |
| `most` | integer |   | ≥ 1, ≤ 2000 | Stop at this many times |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `times` | array of object | yes |   |   |
| `times[].startsAt` | string | yes |   |   |
| `times[].endsAt` | string | yes |   |   |
| `times[].left` | number or null | yes |   | Places left then, when booked by the place |
| `times[].passes` | `"overlap"`, `"in_row"`, `"in_day"`, `"in_week"` or null | yes |   | The first of the room's limits the person would pass by taking it: another of theirs at the same time (overlap), one straight before or after (in_row), the most in a day or a week |
| `zone` | string | yes |   | The time zone of the room, which days and times are shown in |

## rooms.passes

Tool-only (a shipped pack's tool): what booking a room for someone would pass, for telling staff before they go on: outside the room's hours, further ahead than customers may book, or past one of the room's limits. None of them stops staff. Something else in the room does: rooms.check. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object that books rooms by time |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string | yes | min length 1, max length 40 |   |
| `endsAt` | string | yes | min length 1, max length 40 |   |
| `client` | string |   | min length 1, max length 64 |   |
| `moving` | string |   | min length 1, max length 64 | The record being moved, which does not count |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hours` | boolean | yes |   |   |
| `far` | boolean | yes |   |   |
| `limit` | `"overlap"`, `"in_row"`, `"in_day"`, `"in_week"` or null | yes |   | The first of the room's limits the person would pass by taking it: another of theirs at the same time (overlap), one straight before or after (in_row), the most in a day or a week |

## rooms.week

Tool-only (a shipped pack's tool): the room calendar, every claim on a room (one booking at a time) from `from` to `to` (local dates in the organisation's zone, both included; at most 62 days), whatever holds it (a class, an appointment, a hire, an event, a block), in order of start: the room, its kind, its title, its own times, the times it takes with set-up and pack-down, and whether it is provisional (a hold). `roomIds` keeps those rooms. Never a client's or a hirer's name, nor any money. Someone holding a pack's fixed role reads only that a room is taken, and when. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `roomIds` | array of string |   | at least 1, at most 100 | Only these rooms |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `claims` | array of object | yes |   |   |
| `claims[].thing` | object | yes |   |   |
| `claims[].thing.object` | string | yes |   |   |
| `claims[].thing.id` | string | yes |   |   |
| `claims[].thing.name` | string or null | yes |   |   |
| `claims[].object` | string or null | yes |   | The occupying object (null to a fixed role) |
| `claims[].label` | string or null | yes |   | Its kind: Class, Appointment, Hire (null to a fixed role) |
| `claims[].id` | string or null | yes |   | The record, for a click-through (null to a fixed role) |
| `claims[].title` | string or null | yes |   | What the calendar shows: the object's declared title, else its label. Never a name |
| `claims[].startsAt` | string or null | yes |   | The record's own start (null to a fixed role) |
| `claims[].endsAt` | string or null | yes |   | The record's own end (null to a fixed role) |
| `claims[].takenFrom` | string | yes |   | When it takes the room from, set-up or a buffer included |
| `claims[].takenTo` | string | yes |   | When it takes the room until, pack-down or a buffer included |
| `claims[].provisional` | boolean or null | yes |   | Held, not yet firm (a hire before its deposit); it refuses a clash all the same |
| `claims[].people` | number or null | yes |   | Places it takes of a room taken by the place; null when it takes the whole room |
| `zone` | string | yes |   |   |
| `truncated` | boolean | yes |   | More claims than one answer holds (2000): ask for fewer days or rooms |
