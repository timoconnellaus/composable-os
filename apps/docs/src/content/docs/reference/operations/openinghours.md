---
title: "openingHours.* operations"
description: "The core operations named openingHours.*"
sidebar:
  label: "openingHours"
editUrl: false
---

## openingHours.day.get

Read one date at a location: its name, whether it is a public holiday, how its open and staffed hours differ from the usual ones, and how many classes and bookings the timetable holds that day, which closing it could cancel. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `date` | string | yes |   | A date on the location's calendar, YYYY-MM-DD |
| `count` | boolean |   | default `true` | Whether to count what is on that day; without it classes is null |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `day` | object or null | yes |   | Null: an ordinary day nobody has changed |
| `day.date` | string | yes |   |   |
| `day.until` | string | yes |   | The last day: the same as date but for a closure of several days |
| `day.name` | string | yes |   |   |
| `day.publicName` | string or null | yes |   | The name customers read; null: closed on the timetable, whose reason is for staff |
| `day.holiday` | boolean | yes |   | A public holiday of the region |
| `day.usual` | boolean | yes |   | Nothing differs: the usual hours, and what is on stays on |
| `day.open` | object | yes |   |   |
| `day.open.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `day.open.hours` | array of object | yes |   |   |
| `day.open.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `day.open.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `day.staffed` | object | yes |   |   |
| `day.staffed.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `day.staffed.hours` | array of object | yes |   |   |
| `day.staffed.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `day.staffed.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `day.things` | array of object | yes |   |   |
| `day.things[].object` | string | yes | min length 1, max length 81 |   |
| `day.things[].id` | string | yes | min length 1, max length 64 |   |
| `day.things[].as` | `"usual"`, `"closed"` | yes |   | Whether it keeps its usual hours that day |
| `day.closures` | array of object | yes |   | The timetable's closures that stop what is on that day |
| `day.closures[].object` | string | yes | min length 1, max length 81 |   |
| `day.closures[].id` | string | yes | min length 1, max length 64 |   |
| `usual` | object | yes |   | The usual week's times for that weekday; null where not set |
| `usual.open` | array of object or null | yes |   |   |
| `usual.open.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `usual.open.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `usual.staffed` | array of object or null | yes |   |   |
| `usual.staffed.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `usual.staffed.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `classes` | object or null | yes |   | What the timetable holds that day; null when there is no timetable |
| `classes.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are on that day, made already or still to be made |
| `classes.people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many bookings are on them |
| `classes.one` | string | yes |   | The word for one, e.g. Class |
| `classes.many` | string | yes |   | The word for many, e.g. Classes |
| `canCloseTimetable` | boolean | yes |   | Whether openingHours.day.set may take the day off the timetable or put it back: only while one location is open, because a closure is every location's |

## openingHours.day.set

Say how one date differs at a location: its name (customers see it), whether the place is open and someone is on (usual, other hours or closed), and rooms with hours of their own that are shut. classes: keep leaves the timetable alone; cancel closes the timetable that day, as closing it on the timetable does: every class is cancelled, none is made, and the people booked are told and refunded as they are today. When classes are on, cancel is refused with how many classes and bookings (rule special_day_confirm): call again with confirm set to those. keep also undoes a one-day closure, but a class already cancelled stays cancelled. Left out, the timetable stays as it is. Everything usual and the timetable open puts the day back. Closing or reopening the timetable is refused while more than one location is open: that is done on the timetable. Refused for a day that has passed. A request from an AI always waits for a person to apply it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `destructive` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `date` | string | yes |   | A date on the location's calendar, YYYY-MM-DD |
| `name` | string | yes | min length 1, max length 120 | What customers read, e.g. Good Friday |
| `open` | object | yes |   | How the day differs |
| `open.as` | `"usual"`, `"hours"`, `"closed"` | yes |   | usual: the usual week's; hours: these; closed: none |
| `open.hours` | array of object |   | at most 10, default `[]` | For `hours`: the day's times |
| `open.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `open.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `staffed` | object | yes |   | How the day differs |
| `staffed.as` | `"usual"`, `"hours"`, `"closed"` | yes |   | usual: the usual week's; hours: these; closed: none |
| `staffed.hours` | array of object |   | at most 10, default `[]` | For `hours`: the day's times |
| `staffed.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `staffed.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `things` | array of object |   | at most 100, default `[]` |   |
| `things[].object` | string | yes | min length 1, max length 81 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].as` | `"usual"`, `"closed"` | yes |   | Whether it keeps its usual hours that day |
| `classes` | `"keep"`, `"cancel"` |   |   | Left out: the timetable stays as it is, closed or not |
| `confirm` | object |   |   | The counts a refusal gave (count and people of openingHours.day.get) |
| `confirm.classes` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `confirm.people` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `day` | object or null | yes |   | The day as it is now; null: back to usual |
| `day.date` | string | yes |   |   |
| `day.until` | string | yes |   | The last day: the same as date but for a closure of several days |
| `day.name` | string | yes |   |   |
| `day.publicName` | string or null | yes |   | The name customers read; null: closed on the timetable, whose reason is for staff |
| `day.holiday` | boolean | yes |   | A public holiday of the region |
| `day.usual` | boolean | yes |   | Nothing differs: the usual hours, and what is on stays on |
| `day.open` | object | yes |   |   |
| `day.open.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `day.open.hours` | array of object | yes |   |   |
| `day.open.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `day.open.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `day.staffed` | object | yes |   |   |
| `day.staffed.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `day.staffed.hours` | array of object | yes |   |   |
| `day.staffed.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `day.staffed.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `day.things` | array of object | yes |   |   |
| `day.things[].object` | string | yes | min length 1, max length 81 |   |
| `day.things[].id` | string | yes | min length 1, max length 64 |   |
| `day.things[].as` | `"usual"`, `"closed"` | yes |   | Whether it keeps its usual hours that day |
| `day.closures` | array of object | yes |   | The timetable's closures that stop what is on that day |
| `day.closures[].object` | string | yes | min length 1, max length 81 |   |
| `day.closures[].id` | string | yes | min length 1, max length 64 |   |
| `cancelled` | object | yes |   |   |
| `cancelled.classes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `cancelled.people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## openingHours.get

Read when a location is open and when someone is on, week by week (null: not set yet), the rooms and other records that keep hours and what each goes by, and the special days of the next 12 months: public holidays (each on the usual hours until changed), days with hours of their own, and days closed on the timetable. Times are on the location's own clock. For a staff member's hours for appointments see staffing.hours. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `today` | string | yes |   |   |
| `open` | array of object or null | yes |   | Null: not set. An empty list: never |
| `open.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `open.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `open.days` | any | yes |   | The weekdays it starts on |
| `staffed` | array of object or null | yes |   | Null: not set. An empty list: never |
| `staffed.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `staffed.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `staffed.days` | any | yes |   | The weekdays it starts on |
| `region` | object or null | yes |   | Whose public holidays are listed |
| `region.id` | string | yes |   |   |
| `region.country` | string | yes |   |   |
| `region.name` | string | yes |   |   |
| `regions` | array of object | yes |   | Every region the platform has holidays for |
| `regions[].id` | string | yes |   |   |
| `regions[].country` | string | yes |   |   |
| `regions[].name` | string | yes |   |   |
| `holidaysUntil` | string or null | yes |   | The last date the region's list is known to |
| `things` | array of object | yes |   |   |
| `things[].object` | string | yes | min length 1, max length 81 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].name` | string | yes |   |   |
| `things[].label` | string | yes |   | Its kind's word, e.g. Room |
| `things[].plural` | string | yes |   |   |
| `things[].as` | `"business"`, `"staffed"`, `"own"` | yes |   | business: the location's hours; staffed: only while someone is on; own: its own |
| `things[].own` | array of object or null | yes |   | For `own`: its weekly hours, or null when none are set yet |
| `things[].own.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `things[].own.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `things[].own.days` | any | yes |   | The weekdays it starts on |
| `days` | array of object | yes |   |   |
| `days[].date` | string | yes |   |   |
| `days[].until` | string | yes |   | The last day: the same as date but for a closure of several days |
| `days[].name` | string | yes |   |   |
| `days[].publicName` | string or null | yes |   | The name customers read; null: closed on the timetable, whose reason is for staff |
| `days[].holiday` | boolean | yes |   | A public holiday of the region |
| `days[].usual` | boolean | yes |   | Nothing differs: the usual hours, and what is on stays on |
| `days[].open` | object | yes |   |   |
| `days[].open.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `days[].open.hours` | array of object | yes |   |   |
| `days[].open.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `days[].open.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `days[].staffed` | object | yes |   |   |
| `days[].staffed.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `days[].staffed.hours` | array of object | yes |   |   |
| `days[].staffed.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `days[].staffed.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `days[].things` | array of object | yes |   |   |
| `days[].things[].object` | string | yes | min length 1, max length 81 |   |
| `days[].things[].id` | string | yes | min length 1, max length 64 |   |
| `days[].things[].as` | `"usual"`, `"closed"` | yes |   | Whether it keeps its usual hours that day |
| `days[].closures` | array of object | yes |   | The timetable's closures that stop what is on that day |
| `days[].closures[].object` | string | yes | min length 1, max length 81 |   |
| `days[].closures[].id` | string | yes | min length 1, max length 64 |   |

## openingHours.now

Whether a location is open at this moment, whether someone is on, whether each room is open, and when each next changes; the usual week; and the special days coming up. null means the business has not said. A room that is shut says why: staffed (it is open only while someone is on) or closed. Open to customers and the public. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `at` | string | yes |   |   |
| `today` | object | yes |   |   |
| `today.date` | string | yes |   |   |
| `today.name` | string or null | yes |   | The special day's name, when it is one |
| `today.open` | array of object or null | yes |   |   |
| `today.open.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `today.open.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `today.staffed` | array of object or null | yes |   |   |
| `today.staffed.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `today.staffed.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `open` | object | yes |   |   |
| `open.now` | boolean or null | yes |   | Null: the business has not said |
| `open.changesAt` | string or null | yes |   | When that next changes; null: it does not |
| `open.always` | boolean | yes |   | Every hour of the usual week |
| `staffed` | object | yes |   |   |
| `staffed.now` | boolean or null | yes |   | Null: the business has not said |
| `staffed.changesAt` | string or null | yes |   | When that next changes; null: it does not |
| `staffed.always` | boolean | yes |   | Every hour of the usual week |
| `week` | object | yes |   |   |
| `week.open` | array of object or null | yes |   | Null: not set. An empty list: never |
| `week.open.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `week.open.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `week.open.days` | any | yes |   | The weekdays it starts on |
| `week.staffed` | array of object or null | yes |   | Null: not set. An empty list: never |
| `week.staffed.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `week.staffed.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `week.staffed.days` | any | yes |   | The weekdays it starts on |
| `things` | array of object | yes |   |   |
| `things[].object` | string | yes | min length 1, max length 81 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].name` | string | yes |   |   |
| `things[].label` | string | yes |   | Its kind's word, e.g. Room |
| `things[].plural` | string | yes |   |   |
| `things[].as` | `"business"`, `"staffed"`, `"own"` | yes |   | business: the location's hours; staffed: only while someone is on; own: its own |
| `things[].own` | array of object or null | yes |   | For `own`: its weekly hours, or null when none are set yet |
| `things[].own.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `things[].own.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `things[].own.days` | any | yes |   | The weekdays it starts on |
| `things[].now` | boolean or null | yes |   |   |
| `things[].changesAt` | string or null | yes |   |   |
| `things[].why` | `"staffed"`, `"closed"` or null | yes |   | Why it is shut now, when it is |
| `comingUp` | array of object | yes |   |   |
| `comingUp[].date` | string | yes |   |   |
| `comingUp[].until` | string | yes |   |   |
| `comingUp[].name` | string or null | yes |   | Null: closed, with no name given |
| `comingUp[].open` | object | yes |   |   |
| `comingUp[].open.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `comingUp[].open.hours` | array of object | yes |   |   |
| `comingUp[].open.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `comingUp[].open.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `comingUp[].staffed` | object | yes |   |   |
| `comingUp[].staffed.as` | `"usual"`, `"hours"`, `"closed"` | yes |   |   |
| `comingUp[].staffed.hours` | array of object | yes |   |   |
| `comingUp[].staffed.hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `comingUp[].staffed.hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `comingUp[].classes` | boolean | yes |   | Whether the day's classes run |

## openingHours.set

Set when a location is open, when someone is on, whose public holidays are listed, and which hours a room goes by. Only what is given changes. open and staffed each replace the whole week: a list of days with a from and a to (24 hours every day is every day from 00:00 to 00:00), an empty list for never, null for not set. things names records that keep hours: business (the location's), staffed (only while someone is on) or own with its hours. Customers see these in the app and on the website. Refuses times that overlap on one day. A request from an AI always waits for a person to apply it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `open` | array of object or null |   |   |   |
| `open.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `open.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `open.days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 | The weekdays it starts on |
| `staffed` | array of object or null |   |   |   |
| `staffed.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `staffed.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `staffed.days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 | The weekdays it starts on |
| `region` | string or null |   |   | A region's id from openingHours.get; null: the business's own country's |
| `things` | array of object |   | at most 100 |   |
| `things[].object` | string | yes | min length 1, max length 81 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].as` | `"business"`, `"staffed"`, `"own"` | yes |   |   |
| `things[].own` | array of object |   | at most 50 | For `own`: its weekly hours |
| `things[].own[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `things[].own[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `things[].own[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 | The weekdays it starts on |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |
