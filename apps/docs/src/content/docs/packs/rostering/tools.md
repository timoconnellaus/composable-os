---
title: "Rostering: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.rostering.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### me

Who you are on the roster and what you may do here: your name, whether you roster others, whether you handle pay, the organisation's zone and today's date there, and how long before a shift offers close.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `name` | string | yes |   |   |
| `rosters` | boolean | yes |   |   |
| `pays` | boolean | yes |   |   |
| `zone` | string | yes |   |   |
| `today` | string | yes |   |   |
| `cutoffMinutes` | number | yes |   |   |
| `uncoveredDays` | number | yes |   |   |

### usualHours

One person's usual hours: the days they work each week, when each starts, its length and its unpaid break, hours set to start on a later date, and the weekdays they do not work that carry a reason (TAFE, training, a rostered day off). Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `lines` | array of object | yes |   | The hours that apply today |
| `lines[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `lines[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `lines[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `lines[].breakMinutes` | integer | yes | ≥ 0, ≤ 600, default `0` | Unpaid |
| `lines[].id` | string | yes |   |   |
| `lines[].firstDate` | string | yes |   |   |
| `lines[].lastDate` | string or null | yes |   |   |
| `later` | array of object | yes |   | Hours set to start on a later date |
| `later[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `later[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `later[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `later[].breakMinutes` | integer | yes | ≥ 0, ≤ 600, default `0` | Unpaid |
| `later[].id` | string | yes |   |   |
| `later[].firstDate` | string | yes |   |   |
| `later[].lastDate` | string or null | yes |   |   |
| `daysOff` | array of object | yes |   | Weekdays not worked that carry a reason |
| `daysOff[].weekday` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `daysOff[].reason` | `"tafe"`, `"training"`, `"rdo"`, `"other"` | yes |   |   |
| `paidMinutes` | number | yes |   | Paid minutes in a usual week |

### setUsualHours

Set one person's usual hours from a date (today when left out, never earlier): every set of days with its start, length and unpaid break, and the weekdays not worked that carry a reason. Hours that do not change are left as they are, and so is a day given hours of its own. No lines: the person has no usual hours from then. Refused if two sets overlap on a day or a day is both worked and not worked. Hours say when someone is at work: what they are booked on is not changed. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `lines` | array of object | yes | at most 14 |   |
| `lines[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `lines[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `lines[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `lines[].breakMinutes` | integer |   | ≥ 0, ≤ 600, default `0` | Unpaid |
| `daysOff` | array of object |   | at most 7, default `[]` |   |
| `daysOff[].weekday` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `daysOff[].reason` | `"tafe"`, `"training"`, `"rdo"`, `"other"` | yes |   |   |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `lines` | array of object | yes |   | The hours that apply today |
| `lines[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `lines[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `lines[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `lines[].breakMinutes` | integer | yes | ≥ 0, ≤ 600, default `0` | Unpaid |
| `lines[].id` | string | yes |   |   |
| `lines[].firstDate` | string | yes |   |   |
| `lines[].lastDate` | string or null | yes |   |   |
| `later` | array of object | yes |   | Hours set to start on a later date |
| `later[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `later[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `later[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `later[].breakMinutes` | integer | yes | ≥ 0, ≤ 600, default `0` | Unpaid |
| `later[].id` | string | yes |   |   |
| `later[].firstDate` | string | yes |   |   |
| `later[].lastDate` | string or null | yes |   |   |
| `daysOff` | array of object | yes |   | Weekdays not worked that carry a reason |
| `daysOff[].weekday` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `daysOff[].reason` | `"tafe"`, `"training"`, `"rdo"`, `"other"` | yes |   |   |
| `paidMinutes` | number | yes |   | Paid minutes in a usual week |

### hoursWeek

Seven days of everyone's hours from a date: for each person with usual hours, their usual lines and paid minutes a week, and for each day what they usually work, why not when a reason was given, and the hours they are down for that day, marked when they differ from the usual (an exception), with the week's paid minutes. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `zone` | string | yes |   |   |
| `dates` | array of string | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].account` | string | yes |   |   |
| `people[].name` | string or null | yes |   |   |
| `people[].lines` | array of object | yes |   |   |
| `people[].lines[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 |   |
| `people[].lines[].starts` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` |   |
| `people[].lines[].length` | integer | yes | ≥ 5, ≤ 1440 | Minutes from start to finish |
| `people[].lines[].breakMinutes` | integer | yes | ≥ 0, ≤ 600, default `0` | Unpaid |
| `people[].lines[].id` | string | yes |   |   |
| `people[].lines[].firstDate` | string | yes |   |   |
| `people[].lines[].lastDate` | string or null | yes |   |   |
| `people[].usualMinutes` | number | yes |   |   |
| `people[].weekMinutes` | number | yes |   |   |
| `people[].days` | array of object | yes |   |   |
| `people[].days[].date` | string | yes |   |   |
| `people[].days[].weekday` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `people[].days[].usual` | object or null | yes |   | What they usually work that day; null on a day not usually worked |
| `people[].days[].usual.starts` | string | yes |   |   |
| `people[].days[].usual.length` | number | yes |   |   |
| `people[].days[].usual.breakMinutes` | number | yes |   |   |
| `people[].days[].off` | `"tafe"`, `"training"`, `"rdo"`, `"other"` or null | yes |   | Why the day is not usually worked, when a reason was given |
| `people[].days[].hours` | array of object | yes |   |   |
| `people[].days[].hours[].startsAt` | string | yes |   |   |
| `people[].days[].hours[].endsAt` | string | yes |   |   |
| `people[].days[].hours[].breakMinutes` | number | yes |   |   |
| `people[].days[].hours[].paidMinutes` | number | yes |   |   |
| `people[].days[].hours[].asUsual` | boolean | yes |   | False: an exception, that day only |

### addException

Give one person different hours on one day, that day only: a late start, an early finish, a Saturday. The day's hours stand in place of what they usually work then; their usual hours stay as they are. On a weekday marked not worked with a reason (TAFE) it is refused once, saying why (`usually_off`), and goes ahead with `anyway`. Hours say when someone is at work: what they are booked on is not changed. Answers what the day had, for `undoException`. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date the hours start on |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `endsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600, default `0` |   |
| `anyway` | boolean |   |   | Go ahead on a day marked not worked |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `date` | string | yes |   |   |
| `was` | object or null | yes |   | The day's own hours before the exception; null when it had none |
| `was.startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `was.endsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `was.breakMinutes` | integer | yes | ≥ 0, ≤ 600 |   |

### undoException

Take back an exception just added: the day goes back to the hours of its own it had (`was`, as addException answered), or to what the person usually works when it had none. Refused when the day has no hours of its own (`not_hours`). Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `was` | object or null | yes |   | The day's own hours before the exception; null when it had none |
| `was.startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `was.endsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `was.breakMinutes` | integer | yes | ≥ 0, ≤ 600 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |

### week

The roster: every shift from `from` to `to` (local dates, both included, at most 62 days; a week from today when left out), classes and duty shifts alike, each with its kind, time, place and who is on it (or nobody), and its open offer. Someone who rosters also sees each shift's warnings. Shows nothing of a class's bookings or customers.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shifts` | array of object | yes |   |   |
| `shifts[].object` | string | yes |   | The kind of record: a class (bookings.class) or a duty shift |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].kind` | object or null | yes |   |   |
| `shifts[].kind.object` | string | yes |   |   |
| `shifts[].kind.id` | string | yes |   |   |
| `shifts[].kind.name` | string | yes |   |   |
| `shifts[].startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `shifts[].endsAt` | string or null | yes |   |   |
| `shifts[].zone` | string or null | yes |   |   |
| `shifts[].place` | string or null | yes |   |   |
| `shifts[].uncovered` | boolean | yes |   | Nobody is on it |
| `shifts[].noAccount` | boolean | yes |   | Its person has no staff account (a visiting staff member) |
| `shifts[].account` | string or null | yes |   |   |
| `shifts[].name` | string or null | yes |   | Who is on it |
| `shifts[].mine` | boolean | yes |   | It is the caller's |
| `shifts[].offer` | object or null | yes |   |   |
| `shifts[].offer.id` | string | yes |   |   |
| `shifts[].offer.to` | string or null | yes |   |   |
| `shifts[].offer.from` | string or null | yes |   |   |
| `shifts[].warnings` | array of object or null | yes |   | For someone who rosters only |
| `shifts[].warnings.code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `shifts[].warnings.object` | string | yes |   |   |
| `shifts[].warnings.id` | string | yes |   |   |
| `shifts[].warnings.account` | string or null | yes |   |   |
| `shifts[].warnings.message` | string | yes |   |   |
| `shifts[].checklist` | object or null | yes |   | Its checklist, if it has one |
| `shifts[].checklist.name` | string | yes |   |   |
| `shifts[].checklist.state` | `"not_started"`, `"in_progress"`, `"done"`, `"missed"`, `"cancelled"` or null | yes |   | For its person and whoever rosters only |
| `zone` | string | yes |   |   |
| `days` | array of object | yes |   | Each local date and its hours in the zone (23 or 25 on a clock change) |
| `days[].date` | string | yes |   |   |
| `days[].hours` | number | yes |   |   |
| `truncated` | boolean | yes |   | Cut short: more shifts than one answer holds; ask for fewer days |

### mine

Your own shifts from `from` to `to` (local dates, both included, at most 62 days; four weeks from today when left out), each with its time, place and open offer.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shifts` | array of object | yes |   |   |
| `shifts[].object` | string | yes |   | The kind of record: a class (bookings.class) or a duty shift |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].kind` | object or null | yes |   |   |
| `shifts[].kind.object` | string | yes |   |   |
| `shifts[].kind.id` | string | yes |   |   |
| `shifts[].kind.name` | string | yes |   |   |
| `shifts[].startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `shifts[].endsAt` | string or null | yes |   |   |
| `shifts[].zone` | string or null | yes |   |   |
| `shifts[].place` | string or null | yes |   |   |
| `shifts[].uncovered` | boolean | yes |   | Nobody is on it |
| `shifts[].noAccount` | boolean | yes |   | Its person has no staff account (a visiting staff member) |
| `shifts[].account` | string or null | yes |   |   |
| `shifts[].name` | string or null | yes |   | Who is on it |
| `shifts[].mine` | boolean | yes |   | It is the caller's |
| `shifts[].offer` | object or null | yes |   |   |
| `shifts[].offer.id` | string | yes |   |   |
| `shifts[].offer.to` | string or null | yes |   |   |
| `shifts[].offer.from` | string or null | yes |   |   |
| `shifts[].warnings` | array of object or null | yes |   | For someone who rosters only |
| `shifts[].warnings.code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `shifts[].warnings.object` | string | yes |   |   |
| `shifts[].warnings.id` | string | yes |   |   |
| `shifts[].warnings.account` | string or null | yes |   |   |
| `shifts[].warnings.message` | string | yes |   |   |
| `shifts[].checklist` | object or null | yes |   | Its checklist, if it has one |
| `shifts[].checklist.name` | string | yes |   |   |
| `shifts[].checklist.state` | `"not_started"`, `"in_progress"`, `"done"`, `"missed"`, `"cancelled"` or null | yes |   | For its person and whoever rosters only |
| `zone` | string | yes |   |   |
| `days` | array of object | yes |   | Each local date and its hours in the zone (23 or 25 on a clock change) |
| `days[].date` | string | yes |   |   |
| `days[].hours` | number | yes |   |   |
| `truncated` | boolean | yes |   | Cut short: more shifts than one answer holds; ask for fewer days |

### offers

Shifts offered that you could take now (you are qualified for the kind of work, free then, and it is before the cut-off; `unavailable` says you said you are away then), and your own open offers.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `open` | array of object | yes |   |   |
| `open[].id` | string | yes |   |   |
| `open[].shift` | object | yes |   |   |
| `open[].shift.object` | string | yes |   |   |
| `open[].shift.id` | string | yes |   |   |
| `open[].shift.title` | string | yes |   |   |
| `open[].shift.startsAt` | string or null | yes |   |   |
| `open[].shift.endsAt` | string or null | yes |   |   |
| `open[].from` | string or null | yes |   |   |
| `open[].fromName` | string or null | yes |   |   |
| `open[].to` | string or null | yes |   |   |
| `open[].state` | `"open"`, `"taken"`, `"withdrawn"`, `"cancelled"`, `"lapsed"` | yes |   |   |
| `open[].madeAt` | string | yes |   |   |
| `open[].takenBy` | string or null | yes |   |   |
| `open[].takenAt` | string or null | yes |   |   |
| `open[].closesAt` | string or null | yes |   |   |
| `open[].unavailable` | boolean | yes |   |   |
| `mine` | array of object | yes |   |   |
| `mine[].id` | string | yes |   |   |
| `mine[].shift` | object | yes |   |   |
| `mine[].shift.object` | string | yes |   |   |
| `mine[].shift.id` | string | yes |   |   |
| `mine[].shift.title` | string | yes |   |   |
| `mine[].shift.startsAt` | string or null | yes |   |   |
| `mine[].shift.endsAt` | string or null | yes |   |   |
| `mine[].from` | string or null | yes |   |   |
| `mine[].fromName` | string or null | yes |   |   |
| `mine[].to` | string or null | yes |   |   |
| `mine[].state` | `"open"`, `"taken"`, `"withdrawn"`, `"cancelled"`, `"lapsed"` | yes |   |   |
| `mine[].madeAt` | string | yes |   |   |
| `mine[].takenBy` | string or null | yes |   |   |
| `mine[].takenAt` | string or null | yes |   |   |
| `mine[].closesAt` | string or null | yes |   |   |

### offer

Offer one of your shifts for someone else to take: to everyone who could take it, or to one named person (`to`). It stays yours, in your list and your pay, until someone takes it. Offers close at the cut-off before the shift starts. Whoever rosters may offer any shift, and one with nobody on it. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `to` | string |   | min length 1, max length 64 | A staff account: offer it to them only |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offer` | object | yes |   |   |
| `offer.id` | string | yes |   |   |
| `offer.shift` | object | yes |   |   |
| `offer.shift.object` | string | yes |   |   |
| `offer.shift.id` | string | yes |   |   |
| `offer.shift.title` | string | yes |   |   |
| `offer.shift.startsAt` | string or null | yes |   |   |
| `offer.shift.endsAt` | string or null | yes |   |   |
| `offer.from` | string or null | yes |   |   |
| `offer.fromName` | string or null | yes |   |   |
| `offer.to` | string or null | yes |   |   |
| `offer.state` | `"open"`, `"taken"`, `"withdrawn"`, `"cancelled"`, `"lapsed"` | yes |   |   |
| `offer.madeAt` | string | yes |   |   |
| `offer.takenBy` | string or null | yes |   |   |
| `offer.takenAt` | string or null | yes |   |   |
| `offer.closesAt` | string or null | yes |   |   |
| `told` | number or null | yes |   |   |

### withdraw

Withdraw an open offer you made. The shift stays yours. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offer` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offer` | object | yes |   |   |
| `offer.id` | string | yes |   |   |
| `offer.shift` | object | yes |   |   |
| `offer.shift.object` | string | yes |   |   |
| `offer.shift.id` | string | yes |   |   |
| `offer.shift.title` | string | yes |   |   |
| `offer.shift.startsAt` | string or null | yes |   |   |
| `offer.shift.endsAt` | string or null | yes |   |   |
| `offer.from` | string or null | yes |   |   |
| `offer.fromName` | string or null | yes |   |   |
| `offer.to` | string or null | yes |   |   |
| `offer.state` | `"open"`, `"taken"`, `"withdrawn"`, `"cancelled"`, `"lapsed"` | yes |   |   |
| `offer.madeAt` | string | yes |   |   |
| `offer.takenBy` | string or null | yes |   |   |
| `offer.takenAt` | string or null | yes |   |   |
| `offer.closesAt` | string or null | yes |   |   |

### take

Take an offered shift: it becomes yours at once and nobody approves it, because you must be qualified for it and free then (otherwise it is refused). If you said you are away then, confirm with confirmUnavailable. Of several people taking one shift at once, one gets it; the others are told who took it. The person who offered it and whoever rosters are told. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offer` | string | yes | min length 1, max length 64 |   |
| `confirmUnavailable` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offer` | string | yes |   |   |
| `shift` | object | yes |   |   |
| `shift.object` | string | yes |   |   |
| `shift.id` | string | yes |   |   |
| `shift.title` | string | yes |   |   |
| `shift.startsAt` | string or null | yes |   |   |
| `shift.endsAt` | string or null | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `warnings[].object` | string | yes |   |   |
| `warnings[].id` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### away

Say when you cannot work: leave or another one-off time (startsAt and endsAt, local), or a regular time off (weekdays with a start and end time, from a date). Nobody approves it. Shifts you are already on stay yours: the answer lists them, to offer, and whoever rosters is told. Only you and whoever rosters ever see it. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"leave"`, `"other"`, `"regular"` | yes |   | leave or other: a one-off time; regular: every week |
| `note` | string |   | max length 500 |   |
| `startsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` | A one-off time's start, local |
| `endsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` | A one-off time's end, local |
| `weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` |   | at least 1, at most 7 | A regular time's days |
| `startTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` |   |
| `endTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` |   |
| `fromDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A regular time's first date |
| `untilDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A regular time's last date; empty: ongoing |
| `zone` | string |   | min length 1, max length 64 | IANA zone; the organisation's if left out |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `shifts` | array of object | yes |   | Your shifts it covers, to offer |
| `shifts[].object` | string | yes |   |   |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].startsAt` | string or null | yes |   |   |
| `shifts[].endsAt` | string or null | yes |   |   |
| `count` | number | yes |   |   |

### back

Remove a time you said you cannot work (you are back, or it was wrong). Whoever rosters may remove anyone's. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### myAway

The times you said you cannot work, from `from` (today when left out) to `to`, with your notes (shown to you only: an assistant reading them gets no notes).

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].kind` | `"leave"`, `"regular"`, `"other"` | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].startsAt` | string or null | yes |   |   |
| `items[].endsAt` | string or null | yes |   |   |
| `items[].weekdays` | array of string | yes |   |   |
| `items[].startTime` | string or null | yes |   |   |
| `items[].endTime` | string or null | yes |   |   |
| `items[].fromDate` | string or null | yes |   |   |
| `items[].untilDate` | string or null | yes |   |   |
| `items[].zone` | string | yes |   |   |

### feed

Whether you have a private calendar feed of your own shifts (for your phone's calendar), and when its address was made. The address itself is shown only once, by feedRotate.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `active` | boolean | yes |   | Whether you have a calendar feed (its address is never shown again) |
| `createdAt` | string or null | yes |   |   |

### feedRotate

A new private address for your calendar feed: your own shifts, from two weeks back to four months ahead, for a calendar app to subscribe to. Any old address stops working at once. Shown this once: anyone with it sees your shifts, so do not share it. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `path` | string | yes |   | The address on this host: put its origin before it (https://, or webcal:// to open it in a calendar app) |
| `createdAt` | string | yes |   |   |

### feedRevoke

Turn your calendar feed off: its address stops working (a calendar app keeps the shifts it last fetched and gets no more). An admin may turn off anyone's (account). A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 | Someone else's: an admin only |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `revoked` | boolean | yes |   |   |

### myPayPeriods

The pay periods you can look up your own hours for: the current one and the twelve before it, each with its dates and whether it is open or locked. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `count` | integer |   | ≥ 1, ≤ 12 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `set` | boolean | yes |   | False until the date a period starts is set: nothing is totalled |
| `periods` | array of object | yes |   |   |
| `periods[].start` | string | yes |   |   |
| `periods[].end` | string | yes |   |   |
| `periods[].zone` | string | yes |   |   |
| `periods[].state` | `"open"`, `"locked"` | yes |   |   |
| `periods[].ended` | boolean | yes |   |   |
| `periods[].version` | number or null | yes |   |   |

### myPay

Your own hours for a pay period (the current one when start is left out): how you are counted, your shifts and hours per kind of work, and each of your shifts with its minutes and whether it was marked not worked. Exactly what payroll is given for you: a locked period's locked figures, or a preview of an open one, which may still change. Nothing about anyone else. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `start` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `period` | object | yes |   |   |
| `period.start` | string | yes |   |   |
| `period.end` | string | yes |   |   |
| `period.zone` | string | yes |   |   |
| `period.ended` | boolean | yes |   |   |
| `period.locked` | boolean | yes |   |   |
| `period.preview` | boolean | yes |   |   |
| `period.version` | number or null | yes |   |   |
| `counted` | boolean | yes |   | False: you are not counted for pay then, and there are no figures |
| `basis` | `"by_time"`, `"by_class"`, `"not_counted"` | yes |   |   |
| `totals` | array of object | yes |   |   |
| `totals[].basis` | `"by_time"`, `"by_class"` | yes |   |   |
| `totals[].kind` | object or null | yes |   |   |
| `totals[].kind.object` | string | yes |   |   |
| `totals[].kind.id` | string | yes |   |   |
| `totals[].kindName` | string | yes |   |   |
| `totals[].shifts` | number | yes |   |   |
| `totals[].minutes` | number | yes |   |   |
| `totals[].hours` | string | yes |   |   |
| `totals[].notWorked` | number | yes |   |   |
| `totals[].flagged` | number | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].kindName` | string | yes |   |   |
| `lines[].basis` | `"by_time"`, `"by_class"` | yes |   |   |
| `lines[].place` | string or null | yes |   |   |
| `lines[].localDate` | string | yes |   |   |
| `lines[].localStart` | string | yes |   |   |
| `lines[].localEnd` | string | yes |   |   |
| `lines[].shiftMinutes` | number | yes |   |   |
| `lines[].beforeMinutes` | number | yes |   |   |
| `lines[].afterMinutes` | number | yes |   |   |
| `lines[].countedMinutes` | number | yes |   |   |
| `lines[].notWorked` | boolean | yes |   |   |
| `lines[].listTaken` | boolean or null | yes |   |   |
| `lines[].flagged` | boolean | yes |   |   |
| `lines[].clockChange` | string or null | yes |   |   |
| `minutes` | number or null | yes |   |   |
| `hours` | string or null | yes |   |   |

### assign

Put a member of staff on a shift (a class or a duty shift), or nobody (account null). Made with its warnings (away, not qualified, nobody on it), which `check` shows first; refused if they are on another shift then. A shift of a weekly pattern keeps it as its own. The people on and off it are told; its open offer is cancelled. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `account` | string or null | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shift` | object | yes |   |   |
| `shift.object` | string | yes |   |   |
| `shift.id` | string | yes |   |   |
| `shift.title` | string | yes |   |   |
| `shift.startsAt` | string or null | yes |   |   |
| `shift.endsAt` | string or null | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `warnings[].object` | string | yes |   |   |
| `warnings[].id` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### check

What putting someone (account; null for nobody; left out for the shift as it is) on a shift would be made with: its warnings (away, not qualified, nobody on it) and the other shift it would clash with (refused). Changes nothing. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `account` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `warnings[].object` | string | yes |   |   |
| `warnings[].id` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |
| `clash` | object or null | yes |   |   |
| `clash.object` | string | yes |   |   |
| `clash.id` | string | yes |   |   |
| `clash.title` | string | yes |   |   |
| `clash.startsAt` | string | yes |   |   |
| `clash.endsAt` | string | yes |   |   |

### qualify

Say whether a member of staff may do a kind of work (a class type, a duty): qualified people may take an offered shift of it without anybody approving, and putting someone else on it is warned about. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `kind` | object | yes |   |   |
| `kind.object` | string | yes | min length 1, max length 81 | bookings.classtype or rostering.duty |
| `kind.id` | string | yes | min length 1, max length 64 |   |
| `qualified` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `kind` | object | yes |   |   |
| `kind.object` | string | yes |   |   |
| `kind.id` | string | yes |   |   |
| `qualified` | boolean | yes |   |   |
| `changed` | boolean | yes |   |   |

### qualifications

Who may do which kind of work: everyone's, or one person's (account), or one kind of work's (kindObject). Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 |   |
| `kindObject` | string |   | min length 1, max length 81 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].kind` | object | yes |   |   |
| `items[].kind.object` | string | yes |   |   |
| `items[].kind.id` | string | yes |   |   |
| `items[].kind.name` | string | yes |   |   |
| `items[].setBy` | string | yes |   |   |
| `items[].setAt` | string | yes |   |   |

### awayFor

Say when someone else cannot work (their leave, a regular time off), as they would themselves. Their shifts stay theirs, with a warning; the answer lists them. Whoever rosters, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `kind` | `"leave"`, `"other"`, `"regular"` | yes |   | leave or other: a one-off time; regular: every week |
| `note` | string |   | max length 500 |   |
| `startsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` | A one-off time's start, local |
| `endsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` | A one-off time's end, local |
| `weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` |   | at least 1, at most 7 | A regular time's days |
| `startTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` |   |
| `endTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` |   |
| `fromDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A regular time's first date |
| `untilDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A regular time's last date; empty: ongoing |
| `zone` | string |   | min length 1, max length 64 | IANA zone; the organisation's if left out |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `shifts` | array of object | yes |   | Your shifts it covers, to offer |
| `shifts[].object` | string | yes |   |   |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].startsAt` | string or null | yes |   |   |
| `shifts[].endsAt` | string or null | yes |   |   |
| `count` | number | yes |   |   |

### awayList

Everyone's times they cannot work (or one person's, account), with their notes, from `from` (today when left out) to `to`. Whoever rosters, a person only: never read by an assistant.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 |   |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].kind` | `"leave"`, `"regular"`, `"other"` | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].startsAt` | string or null | yes |   |   |
| `items[].endsAt` | string or null | yes |   |   |
| `items[].weekdays` | array of string | yes |   |   |
| `items[].startTime` | string or null | yes |   |   |
| `items[].endTime` | string or null | yes |   |   |
| `items[].fromDate` | string or null | yes |   |   |
| `items[].untilDate` | string or null | yes |   |   |
| `items[].zone` | string | yes |   |   |

### uncovered

Shifts with nobody on them from now for `days` days (the uncovered window, a setting, when left out; at most 62), and whether each is offered. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `days` | integer |   | ≥ 1, ≤ 62 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].startsAt` | string or null | yes |   |   |
| `items[].endsAt` | string or null | yes |   |   |
| `items[].offered` | boolean | yes |   |   |

### markNotWorked

Mark a shift that has started as not worked, with why (nobody ran the class, they did not come in), so it counts for nothing in its pay period; notWorked false clears the mark. A shift in a locked pay period is refused until the period is reopened. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |
| Kept from the audit log | `reason` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `notWorked` | boolean |   | default `true` |   |
| `reason` | string |   | min length 1, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `notWorked` | boolean | yes |   |   |
| `changed` | boolean | yes |   |   |

### candidates

Who could be put on a shift: every member of staff with what putting them on it would be made with (warnings, or the shift it would clash with), the eligible first; who is on it; and, for a shift of a weekly pattern, the pattern's person and whether it keeps its own. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `current` | object | yes |   |   |
| `current.account` | string or null | yes |   |   |
| `current.name` | string or null | yes |   |   |
| `pattern` | object or null | yes |   |   |
| `pattern.account` | string or null | yes |   |   |
| `pattern.name` | string or null | yes |   |   |
| `pattern.own` | boolean | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].account` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].eligible` | boolean | yes |   | Qualified, free and available: could take it |
| `people[].noProfile` | boolean | yes |   | The shift cannot name them (whoever takes a class needs a profile) |
| `people[].warnings` | array of object | yes |   |   |
| `people[].warnings[].code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `people[].warnings[].object` | string | yes |   |   |
| `people[].warnings[].id` | string | yes |   |   |
| `people[].warnings[].account` | string or null | yes |   |   |
| `people[].warnings[].message` | string | yes |   |   |
| `people[].clash` | object or null | yes |   |   |
| `people[].clash.object` | string | yes |   |   |
| `people[].clash.id` | string | yes |   |   |
| `people[].clash.title` | string | yes |   |   |
| `people[].clash.startsAt` | string | yes |   |   |
| `people[].clash.endsAt` | string | yes |   |   |
| `truncated` | boolean | yes |   |   |

### checklist

A shift's checklist and how it is going: each step, its tick (who ticked it, and for whom), what was missed, and corrections; before it opens, its steps. Its person and whoever rosters only; `canTick` says whether you may tick it now. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `template` | object or null | yes |   |   |
| `template.id` | string | yes |   |   |
| `template.name` | string | yes |   |   |
| `run` | object or null | yes |   |   |
| `run.id` | string | yes |   |   |
| `run.object` | string | yes |   |   |
| `run.record` | string | yes |   |   |
| `run.template` | object | yes |   |   |
| `run.template.id` | string | yes |   |   |
| `run.template.name` | string | yes |   |   |
| `run.template.version` | number | yes |   |   |
| `run.state` | `"open"`, `"done"`, `"missed"`, `"cancelled"` | yes |   |   |
| `run.account` | string or null | yes |   |   |
| `run.name` | string or null | yes |   |   |
| `run.opens` | string | yes |   |   |
| `run.closes` | string | yes |   |   |
| `run.tickUntil` | string | yes |   |   |
| `run.madeAt` | string | yes |   |   |
| `run.closedAt` | string or null | yes |   |   |
| `run.closedBy` | string or null | yes |   |   |
| `run.closedByName` | string or null | yes |   |   |
| `run.closedWhy` | string or null | yes |   |   |
| `run.steps` | array of object | yes |   |   |
| `run.steps[].position` | number | yes |   |   |
| `run.steps[].text` | string | yes |   |   |
| `run.steps[].required` | boolean | yes |   |   |
| `run.steps[].asksNote` | boolean | yes |   |   |
| `run.steps[].tick` | object or null | yes |   | The latest tick |
| `run.steps[].tick.id` | string | yes |   |   |
| `run.steps[].tick.state` | `"done"`, `"not_done"`, `"cleared"` | yes |   |   |
| `run.steps[].tick.done` | boolean | yes |   |   |
| `run.steps[].tick.why` | string or null | yes |   |   |
| `run.steps[].tick.note` | string or null | yes |   |   |
| `run.steps[].tick.onBehalfWhy` | string or null | yes |   |   |
| `run.steps[].tick.withheld` | boolean | yes |   | Has words only its author and whoever rosters read |
| `run.steps[].tick.by` | string | yes |   |   |
| `run.steps[].tick.byName` | string | yes |   |   |
| `run.steps[].tick.for` | string | yes |   |   |
| `run.steps[].tick.forName` | string | yes |   |   |
| `run.steps[].tick.onBehalf` | boolean | yes |   |   |
| `run.steps[].tick.at` | string | yes |   |   |
| `run.steps[].tick.label` | string | yes |   | "Ticked by X", or "Ticked by X for Y" |
| `run.steps[].history` | array of object | yes |   | Earlier ticks, the latest 20: all for whoever rosters, your own otherwise |
| `run.steps[].history[].id` | string | yes |   |   |
| `run.steps[].history[].state` | `"done"`, `"not_done"`, `"cleared"` | yes |   |   |
| `run.steps[].history[].done` | boolean | yes |   |   |
| `run.steps[].history[].why` | string or null | yes |   |   |
| `run.steps[].history[].note` | string or null | yes |   |   |
| `run.steps[].history[].onBehalfWhy` | string or null | yes |   |   |
| `run.steps[].history[].withheld` | boolean | yes |   | Has words only its author and whoever rosters read |
| `run.steps[].history[].by` | string | yes |   |   |
| `run.steps[].history[].byName` | string | yes |   |   |
| `run.steps[].history[].for` | string | yes |   |   |
| `run.steps[].history[].forName` | string | yes |   |   |
| `run.steps[].history[].onBehalf` | boolean | yes |   |   |
| `run.steps[].history[].at` | string | yes |   |   |
| `run.steps[].history[].label` | string | yes |   | "Ticked by X", or "Ticked by X for Y" |
| `run.steps[].historyTruncated` | boolean | yes |   |   |
| `run.steps[].missed` | boolean | yes |   |   |
| `run.corrections` | array of object | yes |   |   |
| `run.corrections[].id` | string | yes |   |   |
| `run.corrections[].text` | string | yes |   |   |
| `run.corrections[].by` | string | yes |   |   |
| `run.corrections[].byName` | string | yes |   |   |
| `run.corrections[].at` | string | yes |   |   |
| `preview` | array of object or null | yes |   |   |
| `preview.text` | string | yes |   |   |
| `preview.required` | boolean | yes |   |   |
| `preview.asksNote` | boolean | yes |   |   |
| `opens` | string or null | yes |   |   |
| `closes` | string or null | yes |   |   |
| `tickUntil` | string or null | yes |   |   |
| `canTick` | boolean | yes |   |   |
| `onBehalf` | boolean | yes |   |   |
| `forName` | string or null | yes |   |   |
| `you` | string | yes |   |   |
| `youRoster` | boolean | yes |   |   |

### tick

Tick one step of your shift's checklist: done (with a note where the step asks for one), not done (with why), or clear your tick. Every tick is kept; the latest counts, and only whoever rosters changes a tick someone else made. From when the shift starts until 2 hours after it ends. Whoever rosters may tick someone's for them, saying why (forWhy): it is kept as ticked by them for that person. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note`, `why`, `forWhy`, `state` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `step` | integer | yes | ≥ 0, ≤ 49 |   |
| `state` | `"done"`, `"not_done"`, `"clear"` | yes |   |   |
| `note` | string |   | max length 1000 |   |
| `why` | string |   | max length 500 |   |
| `forWhy` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `run` | string | yes |   |   |
| `step` | number | yes |   |   |
| `state` | `"done"`, `"not_done"`, `"clear"` | yes |   |   |
| `ticked` | number | yes |   |   |
| `of` | number | yes |   |   |

### checklistDone

Mark your shift's checklist done, once every required step is ticked. Done is final: it never changes again. Whoever rosters may mark someone's done for them, saying why. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `forWhy` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `forWhy` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `run` | string | yes |   |   |
| `state` | `"done"` | yes |   |   |

### checklistRuns

How checklists went, by checklist and date: every run from `from` to `to` (local dates, at most 62 days), with its shift, its person, whether it is open, done, missed or cancelled, the steps ticked, those missed, and ticks made for the person by someone else. Whoever rosters, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `template` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `zone` | string | yes |   |   |
| `runs` | array of object | yes |   |   |
| `runs[].id` | string | yes |   |   |
| `runs[].object` | string | yes |   |   |
| `runs[].record` | string | yes |   |   |
| `runs[].title` | string | yes |   |   |
| `runs[].template` | object | yes |   |   |
| `runs[].template.id` | string | yes |   |   |
| `runs[].template.name` | string | yes |   |   |
| `runs[].state` | `"open"`, `"done"`, `"missed"`, `"cancelled"` | yes |   |   |
| `runs[].account` | string or null | yes |   |   |
| `runs[].name` | string or null | yes |   |   |
| `runs[].opens` | string | yes |   |   |
| `runs[].closes` | string | yes |   |   |
| `runs[].steps` | number | yes |   |   |
| `runs[].ticked` | number | yes |   |   |
| `runs[].onBehalf` | number | yes |   |   |
| `runs[].missed` | array of string | yes |   |   |
| `runs[].corrections` | number | yes |   |   |
| `truncated` | boolean | yes |   |   |

### checklistCorrect

Add a correction beside a closed checklist (done, missed or cancelled): a note kept with it, never a change to its ticks. Whoever rosters, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `text` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `run` | string | yes | min length 1, max length 64 |   |
| `text` | string | yes | min length 1, max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `run` | string | yes |   |   |

### follow

Put a shift of a weekly pattern back to its pattern's person: it drops its own person and follows the pattern again. Refused for a one-off shift, and if the pattern's person is on another shift then. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"unavailable"`, `"not_qualified"`, `"uncovered"`, `"certificate"`, `"outside_hours"`, `"client_busy"` | yes |   |   |
| `warnings[].object` | string | yes |   |   |
| `warnings[].id` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### people

The active members of staff and every kind of work a shift can be of (class types, duties), to say who may do which. Names only. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].account` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `kinds` | array of object | yes |   |   |
| `kinds[].object` | string | yes |   |   |
| `kinds[].objectLabel` | string | yes |   |   |
| `kinds[].id` | string | yes |   |   |
| `kinds[].name` | string | yes |   |   |
| `truncated` | boolean | yes |   |   |

### patterns

The regular week: every class series and duty series that has not ended, with its days, time, length, dates and its regular person (or nobody). Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `patterns` | array of object | yes |   |   |
| `patterns[].object` | string | yes |   |   |
| `patterns[].id` | string | yes |   |   |
| `patterns[].title` | string | yes |   |   |
| `patterns[].objectLabel` | string | yes |   |   |
| `patterns[].kind` | object or null | yes |   |   |
| `patterns[].kind.object` | string | yes |   |   |
| `patterns[].kind.id` | string | yes |   |   |
| `patterns[].kind.name` | string | yes |   |   |
| `patterns[].weekdays` | array of string | yes |   |   |
| `patterns[].time` | string or null | yes |   |   |
| `patterns[].length` | number or null | yes |   |   |
| `patterns[].firstDate` | string or null | yes |   |   |
| `patterns[].lastDate` | string or null | yes |   |   |
| `patterns[].zone` | string | yes |   |   |
| `patterns[].account` | string or null | yes |   |   |
| `patterns[].name` | string or null | yes |   |   |
| `patterns[].noAccount` | boolean | yes |   |   |
| `truncated` | boolean | yes |   |   |

### setPattern

Change a regular pattern's person (a class series' staff member, a duty series' person), or nobody (account null), from a date (today when left out): its shifts from then follow, except those that keep their own person. Refused whole if it would put them on two shifts at once on any date, naming the dates. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | bookings.series or rostering.dutyseries |
| `id` | string | yes | min length 1, max length 64 |   |
| `account` | string or null | yes |   |   |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `account` | string or null | yes |   |   |
| `from` | string | yes |   |   |

### planCheck

Before an import makes patterns or shifts: for each plan (a weekly pattern, or one dated shift, with its person), the dates it would make, the dates it would clash with a shift they are on or an earlier plan (title and start; `ended` when both are over), the dates they said they are away and whether they are not qualified. Changes nothing. Whoever rosters, a person only (it reads people's time off).

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plans` | array of object | yes | at least 1, at most 1000 |   |
| `plans[].key` | string |   | max length 80 |   |
| `plans[].kind` | object or null |   |   |   |
| `plans[].kind.object` | string | yes | min length 1, max length 81 |   |
| `plans[].kind.id` | string | yes | min length 1, max length 64 |   |
| `plans[].account` | string or null | yes |   |   |
| `plans[].weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` |   | at least 1, at most 7 |   |
| `plans[].date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `plans[].time` | string | yes | pattern `^[0-2]\d:[0-5]\d$` |   |
| `plans[].length` | integer | yes | ≥ 1, ≤ 1440 |   |
| `plans[].firstDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `plans[].lastDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `plans[].zone` | string |   | min length 1, max length 64 |   |
| `horizonDays` | integer |   | ≥ 1, ≤ 366 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plans` | array of object | yes |   |   |
| `plans[].key` | string or null | yes |   |   |
| `plans[].dates` | number | yes |   |   |
| `plans[].clashes` | array of object | yes |   |   |
| `plans[].clashes[].date` | string | yes |   |   |
| `plans[].clashes[].startsAt` | string | yes |   |   |
| `plans[].clashes[].other` | object | yes |   |   |
| `plans[].clashes[].other.title` | string | yes |   |   |
| `plans[].clashes[].other.startsAt` | string | yes |   |   |
| `plans[].clashes[].other.endsAt` | string | yes |   |   |
| `plans[].clashes[].ended` | boolean | yes |   |   |
| `plans[].away` | array of string | yes |   |   |
| `plans[].notQualified` | boolean | yes |   |   |
| `plans[].first` | object or null | yes |   |   |
| `plans[].first.date` | string | yes |   |   |
| `plans[].first.startsAt` | string | yes |   |   |
| `plans[].first.endsAt` | string | yes |   |   |
| `truncated` | boolean | yes |   |   |

### payBasis

Say how a member of staff is counted for pay from a date on (today when left out): by_time (their hours), by_class (their classes and shifts) or not_counted (salaried, the default). No rates are kept: payroll applies them. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `basis` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `basis` | `"by_time"`, `"by_class"`, `"not_counted"` | yes |   |   |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `from` | string | yes |   |   |
| `changed` | boolean | yes |   |   |

### payBases

Who is counted for pay and how (by time, by class, not counted), today and from which dates; with everyone, every member of staff. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 |   |
| `everyone` | boolean |   |   | Also every active member of staff with no basis set yet (not counted) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].basis` | `"by_time"`, `"by_class"`, `"not_counted"` | yes |   |   |
| `items[].history` | array of object | yes |   |   |
| `items[].history[].from` | string | yes |   |   |
| `items[].history[].basis` | `"by_time"`, `"by_class"`, `"not_counted"` | yes |   |   |
| `items[].history[].setBy` | string | yes |   |   |
| `items[].history[].setAt` | string | yes |   |   |
| `truncated` | boolean | yes |   | Cut short: ask for one person's (account) |

### periods

The pay periods (the pay period setting: fortnightly by default): the current one and the `count` before it, each open or locked, with its versions. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `count` | integer |   | ≥ 1, ≤ 60 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `setting` | object | yes |   |   |
| `setting.period` | `"weekly"`, `"fortnightly"`, `"monthly"` | yes |   |   |
| `setting.start` | string or null | yes |   |   |
| `setting.day` | number | yes |   |   |
| `setting.zone` | string | yes |   |   |
| `set` | boolean | yes |   | False until the date a period starts is set: nothing is totalled |
| `periods` | array of object | yes |   |   |
| `periods[].start` | string | yes |   |   |
| `periods[].end` | string | yes |   |   |
| `periods[].zone` | string | yes |   |   |
| `periods[].state` | `"open"`, `"locked"` | yes |   |   |
| `periods[].ended` | boolean | yes |   |   |
| `periods[].versions` | array of object | yes |   |   |
| `periods[].versions[].id` | string | yes |   |   |
| `periods[].versions[].version` | number | yes |   |   |
| `periods[].versions[].state` | `"locked"`, `"reopened"` | yes |   |   |
| `periods[].versions[].lockedBy` | string | yes |   |   |
| `periods[].versions[].lockedByName` | string | yes |   |   |
| `periods[].versions[].lockedAt` | string | yes |   |   |
| `periods[].versions[].reopenedBy` | string or null | yes |   |   |
| `periods[].versions[].reopenedAt` | string or null | yes |   |   |
| `periods[].versions[].reopenReason` | string or null | yes |   |   |

### periodTotals

One pay period's totals: per counted person and kind of work, the shifts and the hours (whole minutes, and hours to two places), and one line per shift with its evidence (its class list taken, by whom, flagged for review when not by its person). A locked period's are its locked lines; an open one's are a preview from the roster as it stands. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `start` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `version` | integer |   | ≥ 1, ≤ 9007199254740991 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `period` | object | yes |   |   |
| `period.start` | string | yes |   |   |
| `period.end` | string | yes |   |   |
| `period.zone` | string | yes |   |   |
| `period.locked` | boolean | yes |   |   |
| `period.preview` | boolean | yes |   |   |
| `period.version` | object or null | yes |   |   |
| `period.version.id` | string | yes |   |   |
| `period.version.version` | number | yes |   |   |
| `period.version.state` | `"locked"`, `"reopened"` | yes |   |   |
| `period.version.lockedBy` | string | yes |   |   |
| `period.version.lockedByName` | string | yes |   |   |
| `period.version.lockedAt` | string | yes |   |   |
| `period.version.reopenedBy` | string or null | yes |   |   |
| `period.version.reopenedAt` | string or null | yes |   |   |
| `period.version.reopenReason` | string or null | yes |   |   |
| `totals` | array of object | yes |   |   |
| `totals[].account` | string | yes |   |   |
| `totals[].name` | string | yes |   |   |
| `totals[].email` | string | yes |   |   |
| `totals[].basis` | `"by_time"`, `"by_class"` | yes |   |   |
| `totals[].kind` | object or null | yes |   |   |
| `totals[].kind.object` | string | yes |   |   |
| `totals[].kind.id` | string | yes |   |   |
| `totals[].kindName` | string | yes |   |   |
| `totals[].shifts` | number | yes |   |   |
| `totals[].minutes` | number | yes |   |   |
| `totals[].hours` | string | yes |   |   |
| `totals[].notWorked` | number | yes |   |   |
| `totals[].flagged` | number | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].account` | string | yes |   |   |
| `lines[].name` | string | yes |   |   |
| `lines[].email` | string | yes |   |   |
| `lines[].basis` | `"by_time"`, `"by_class"` | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].kind` | object or null | yes |   |   |
| `lines[].kind.object` | string | yes |   |   |
| `lines[].kind.id` | string | yes |   |   |
| `lines[].kindName` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].place` | string or null | yes |   |   |
| `lines[].localDate` | string | yes |   |   |
| `lines[].localStart` | string | yes |   |   |
| `lines[].localEnd` | string | yes |   |   |
| `lines[].shiftMinutes` | number | yes |   |   |
| `lines[].beforeMinutes` | number | yes |   |   |
| `lines[].afterMinutes` | number | yes |   |   |
| `lines[].countedMinutes` | number | yes |   |   |
| `lines[].counted` | boolean | yes |   |   |
| `lines[].notWorkedReason` | string or null | yes |   |   |
| `lines[].listTaken` | boolean or null | yes |   |   |
| `lines[].markedBy` | string or null | yes |   |   |
| `lines[].flagged` | boolean | yes |   |   |
| `minutes` | number | yes |   |   |
| `hours` | string | yes |   |   |

### lock

Lock a pay period that has ended: its totals are written from the roster as it stands and never change; shifts inside it can no longer be changed until it is reopened. Correct the roster first (reassign, mark not worked). Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `start` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `start` | string | yes |   |   |
| `end` | string | yes |   |   |
| `version` | number | yes |   |   |

### reopen

Reopen a locked pay period, saying why, to correct its shifts; its locked version is kept. Lock it again for a new version. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `reason` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `start` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `reason` | string | yes | min length 1, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `start` | string | yes |   |   |
| `version` | number | yes |   |   |

### export

A pay period as a CSV file for payroll: a summary row per person and kind of work (shifts, hours as a decimal and in minutes), then a row per shift. From its locked version, or a preview of an open period, marked as such. No rates and no money. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `start` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `version` | integer |   | ≥ 1, ≤ 9007199254740991 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filename` | string | yes |   |   |
| `contentType` | `"text/csv"` | yes |   |   |
| `csv` | string | yes |   |   |
| `locked` | boolean | yes |   |   |
| `version` | number or null | yes |   |   |

### clockIn

Start recording the time you work, now: the host's clock, never a time sent with the request. against: one of your own shifts, a job, or null for other work; left out, your own shift under way or starting within the hour is proposed (`proposed` says so, to offer 'not this shift'). One open entry at a time. key: an idempotency key, so a start retried on a weak connection makes one entry. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `against` | object or null |   |   |   |
| `against.object` | string | yes | min length 1, max length 81 |   |
| `against.id` | string | yes | min length 1, max length 64 |   |
| `key` | string |   | pattern `^[A-Za-z0-9._:-]{16,128}$` |   |
| `note` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |
| `proposed` | boolean | yes |   |   |
| `replayed` | boolean | yes |   |   |

### clockOut

Finish the entry you started, now (the host's clock), with the unpaid break minutes you took. Approved at once when it matches your shift within the tolerance; otherwise it waits for whoever approves time. When its finish is missing (you forgot), enter the time you finished with editTime instead. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |
| `note` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### enterTime

Enter time you worked afterwards (you forgot, or had no signal): startsAt and endsAt, local date-times (the organisation's zone unless zone says), the unpaid break minutes, and what it was against (one of your own shifts, a job, or null for other work). Up to the setting's days back, never in a locked pay period, never over another of your entries. Approved at once when it matches your shift within the tolerance; otherwise it waits. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `startsAt` | string | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `endsAt` | string | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `zone` | string |   | min length 1, max length 64 |   |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |
| `against` | object or null |   |   |   |
| `against.object` | string | yes | min length 1, max length 81 |   |
| `against.id` | string | yes | min length 1, max length 64 |   |
| `note` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### editTime

Correct one of your own entries before it is approved (open, waiting or sent back): what it was against (null: other work), the break minutes, the note, and for a finished entry its startsAt and endsAt (local date-times). For an entry whose finish is missing, endsAt enters the time you finished. One sent back waits again once corrected (or is approved when it now matches its shift). A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `endsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `zone` | string |   | min length 1, max length 64 |   |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |
| `against` | object or null |   |   |   |
| `against.object` | string | yes | min length 1, max length 81 |   |
| `against.id` | string | yes | min length 1, max length 64 |   |
| `note` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### withdrawTime

Withdraw one of your own entries before it is approved (waiting, or open with its finish missing): it is removed. One an approver sent back or reopened is corrected instead. Never in a locked pay period. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### myTime

Your own time: the entry you have open, the shift a start would propose now, and your entries from `from` to `to` (local dates of their start; the last 14 days when left out, at most 62), each with its state, whether the host or an approver approved it, and why one was sent back. Yours only. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `open` | object or null | yes |   |   |
| `open.id` | string | yes |   |   |
| `open.account` | string | yes |   |   |
| `open.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `open.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `open.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `open.endsAt` | string or null | yes |   | Null while it is open |
| `open.breakMinutes` | number | yes |   |   |
| `open.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `open.zone` | string | yes |   |   |
| `open.localDate` | string | yes |   |   |
| `open.against` | object or null | yes |   | A shift, a job, or null for other work |
| `open.against.object` | string | yes |   |   |
| `open.against.id` | string | yes |   |   |
| `open.against.title` | string | yes |   |   |
| `open.against.shift` | boolean | yes |   |   |
| `open.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `open.note` | string or null | yes |   |   |
| `open.rejectedWhy` | string or null | yes |   |   |
| `open.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `open.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `open.approval.at` | string | yes |   |   |
| `open.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `open.recorded.startsAt` | string | yes |   |   |
| `open.recorded.endsAt` | string | yes |   |   |
| `open.recorded.breakMinutes` | number | yes |   |   |
| `open.reopenedWhy` | string or null | yes |   |   |
| `proposed` | object or null | yes |   |   |
| `proposed.object` | string | yes |   |   |
| `proposed.id` | string | yes |   |   |
| `proposed.title` | string | yes |   |   |
| `proposed.startsAt` | string | yes |   |   |
| `proposed.endsAt` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `items[].how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `items[].startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `items[].endsAt` | string or null | yes |   | Null while it is open |
| `items[].breakMinutes` | number | yes |   |   |
| `items[].minutes` | number or null | yes |   | Whole minutes worked less the break |
| `items[].zone` | string | yes |   |   |
| `items[].localDate` | string | yes |   |   |
| `items[].against` | object or null | yes |   | A shift, a job, or null for other work |
| `items[].against.object` | string | yes |   |   |
| `items[].against.id` | string | yes |   |   |
| `items[].against.title` | string | yes |   |   |
| `items[].against.shift` | boolean | yes |   |   |
| `items[].finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `items[].note` | string or null | yes |   |   |
| `items[].rejectedWhy` | string or null | yes |   |   |
| `items[].approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `items[].approval.by` | `"host"`, `"approver"` | yes |   |   |
| `items[].approval.at` | string | yes |   |   |
| `items[].recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `items[].recorded.startsAt` | string | yes |   |   |
| `items[].recorded.endsAt` | string | yes |   |   |
| `items[].recorded.breakMinutes` | number | yes |   |   |
| `items[].reopenedWhy` | string or null | yes |   |   |

### leaveTypes

The kinds of leave the business offers, in order: each one's name, unit (hours or days), whether it keeps a balance and what a balance below zero does, and whether it is paid. None ship: the business sets them. inactive: also those no longer offered.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `inactive` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].unit` | `"hours"`, `"days"` | yes |   |   |
| `items[].keepsBalance` | boolean | yes |   |   |
| `items[].belowZero` | `"warn"`, `"refuse"` | yes |   | What a balance below zero does |
| `items[].paid` | boolean | yes |   | A label for payroll's export only |
| `items[].active` | boolean | yes |   |   |
| `items[].position` | number | yes |   |   |

### requestLeave

Ask for leave of a type the business sets: whole days (startDate to endDate) or part of one day (startDate, startTime, endTime), local dates. Each date's amount is proposed from your rostered time that day (an hours type) or one day each (a days type); give amounts to change them. Answers the balance after and the shifts it covers; preview writes nothing. Whoever approves leave is told. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note`, `amounts` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `type` | string | yes | min length 1, max length 64 |   |
| `startDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `endDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The last whole day; leave out for one day |
| `startTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` | Part of one day: its local start |
| `endTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` | Part of one day: its local end |
| `amounts` | array of object |   | at most 366 | Each date's amount in the type's unit; the host's proposal where left out |
| `amounts[].date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `amounts[].amount` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `note` | string |   | max length 500 | Seen by you and whoever approves leave only |
| `preview` | boolean |   |   | Answer the proposed amounts, balance after and shifts covered; write nothing |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object or null | yes |   | Null for a preview |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |
| `proposed` | array of object | yes |   |   |
| `proposed[].date` | string | yes |   |   |
| `proposed[].amount` | number | yes |   |   |
| `balance` | number or null | yes |   | Now, in the type's unit; null for a type with none |
| `balanceAfter` | number or null | yes |   |   |
| `shifts` | array of object | yes |   | Their shifts it covers that have not started |
| `shifts[].object` | string | yes |   |   |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].startsAt` | string | yes |   |   |
| `shiftCount` | number | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"below_zero"` | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### cancelLeave

Cancel your own leave request: one still waiting, or an approved one that has not started (the balance is given back; shifts it took you off are not). A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object | yes |   |   |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |

### myLeave

Your own leave requests ending on or after `from` (a local date; all when left out), newest first, each with its dates, amounts and state. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].type` | object | yes |   |   |
| `items[].type.id` | string | yes |   |   |
| `items[].type.name` | string | yes |   |   |
| `items[].type.unit` | `"hours"`, `"days"` | yes |   |   |
| `items[].startDate` | string | yes |   |   |
| `items[].endDate` | string | yes |   |   |
| `items[].startTime` | string or null | yes |   |   |
| `items[].endTime` | string or null | yes |   |   |
| `items[].zone` | string | yes |   |   |
| `items[].startsAt` | string | yes |   |   |
| `items[].endsAt` | string | yes |   |   |
| `items[].state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].askedBy` | string | yes |   |   |
| `items[].askedAt` | string | yes |   |   |
| `items[].decidedBy` | string or null | yes |   |   |
| `items[].decidedByName` | string or null | yes |   |   |
| `items[].decidedAt` | string or null | yes |   |   |
| `items[].why` | string or null | yes |   |   |
| `items[].days` | array of object | yes |   |   |
| `items[].days[].date` | string | yes |   |   |
| `items[].days[].asked` | number | yes |   |   |
| `items[].days[].approved` | number or null | yes |   |   |
| `items[].total` | number | yes |   | The days' amounts summed: approved once approved, asked before |

### myBalances

Your own leave balances, per type (with type, that type's history too): what the business entered plus and minus the leave approved. Nothing accrues on its own. Nobody else's. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `type` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].type` | object | yes |   |   |
| `items[].type.id` | string | yes |   |   |
| `items[].type.name` | string | yes |   |   |
| `items[].type.unit` | `"hours"`, `"days"` | yes |   |   |
| `items[].balance` | number | yes |   |   |
| `history` | array of object or null | yes |   | With account and type: the ledger's entries, newest first |
| `history.id` | string | yes |   |   |
| `history.amount` | number | yes |   |   |
| `history.why` | `"set"`, `"adjust"`, `"approved"`, `"cancelled"` | yes |   |   |
| `history.request` | string or null | yes |   |   |
| `history.note` | string or null | yes |   |   |
| `history.by` | string | yes |   |   |
| `history.byName` | string | yes |   |   |
| `history.at` | string | yes |   |   |

### timeWaiting

Time entries waiting for approval, dated from `from` to `to` (local dates; the last 62 days when left out, at most 62), everyone's or one person's (account), each beside its shift: minutes started and finished early or late and whether that is within the tolerance, unrostered (a job, other work), over 12 hours. Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `account` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes |   |   |
| `to` | string | yes |   |   |
| `tolerance` | number | yes |   | Minutes either way that still match the shift |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].shift` | object or null | yes |   | The shift as rostered, or null for time with no shift |
| `items[].shift.object` | string | yes |   |   |
| `items[].shift.id` | string | yes |   |   |
| `items[].shift.title` | string | yes |   |   |
| `items[].shift.startsAt` | string | yes |   |   |
| `items[].shift.endsAt` | string | yes |   |   |
| `items[].startMinutes` | number or null | yes |   | Whole minutes it started after the shift (negative: before) |
| `items[].finishMinutes` | number or null | yes |   | Whole minutes it finished after the shift (negative: before) |
| `items[].matches` | boolean | yes |   | Within the tolerance at both ends |
| `items[].notRecorded` | boolean | yes |   | A past shift of someone counted by time with no entry |
| `items[].unrostered` | boolean | yes |   | An entry with no shift: a job or other work |
| `items[].long` | boolean | yes |   | An entry over 12 hours |
| `items[].entry` | object or null | yes |   |   |
| `items[].entry.id` | string | yes |   |   |
| `items[].entry.account` | string | yes |   |   |
| `items[].entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `items[].entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `items[].entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `items[].entry.endsAt` | string or null | yes |   | Null while it is open |
| `items[].entry.breakMinutes` | number | yes |   |   |
| `items[].entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `items[].entry.zone` | string | yes |   |   |
| `items[].entry.localDate` | string | yes |   |   |
| `items[].entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `items[].entry.against.object` | string | yes |   |   |
| `items[].entry.against.id` | string | yes |   |   |
| `items[].entry.against.title` | string | yes |   |   |
| `items[].entry.against.shift` | boolean | yes |   |   |
| `items[].entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `items[].entry.note` | string or null | yes |   |   |
| `items[].entry.rejectedWhy` | string or null | yes |   |   |
| `items[].entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `items[].entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `items[].entry.approval.at` | string | yes |   |   |
| `items[].entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `items[].entry.recorded.startsAt` | string | yes |   |   |
| `items[].entry.recorded.endsAt` | string | yes |   |   |
| `items[].entry.recorded.breakMinutes` | number | yes |   |   |
| `items[].entry.reopenedWhy` | string or null | yes |   |   |

### differences

The roster beside what was recorded, from `from` to `to` (local dates, at most 62 days), everyone's or one person's (account): each entry's minutes early or late against its shift, unrostered entries, entries over 12 hours, and each past shift of someone counted by time with nothing recorded (not recorded). Nothing about why. Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `account` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes |   |   |
| `to` | string | yes |   |   |
| `tolerance` | number | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].shift` | object or null | yes |   | The shift as rostered, or null for time with no shift |
| `items[].shift.object` | string | yes |   |   |
| `items[].shift.id` | string | yes |   |   |
| `items[].shift.title` | string | yes |   |   |
| `items[].shift.startsAt` | string | yes |   |   |
| `items[].shift.endsAt` | string | yes |   |   |
| `items[].startMinutes` | number or null | yes |   | Whole minutes it started after the shift (negative: before) |
| `items[].finishMinutes` | number or null | yes |   | Whole minutes it finished after the shift (negative: before) |
| `items[].matches` | boolean | yes |   | Within the tolerance at both ends |
| `items[].notRecorded` | boolean | yes |   | A past shift of someone counted by time with no entry |
| `items[].unrostered` | boolean | yes |   | An entry with no shift: a job or other work |
| `items[].long` | boolean | yes |   | An entry over 12 hours |
| `items[].entry` | object or null | yes |   |   |
| `items[].entry.id` | string | yes |   |   |
| `items[].entry.account` | string | yes |   |   |
| `items[].entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `items[].entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `items[].entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `items[].entry.endsAt` | string or null | yes |   | Null while it is open |
| `items[].entry.breakMinutes` | number | yes |   |   |
| `items[].entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `items[].entry.zone` | string | yes |   |   |
| `items[].entry.localDate` | string | yes |   |   |
| `items[].entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `items[].entry.against.object` | string | yes |   |   |
| `items[].entry.against.id` | string | yes |   |   |
| `items[].entry.against.title` | string | yes |   |   |
| `items[].entry.against.shift` | boolean | yes |   |   |
| `items[].entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `items[].entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `items[].entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `items[].entry.approval.at` | string | yes |   |   |
| `items[].entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `items[].entry.recorded.startsAt` | string | yes |   |   |
| `items[].entry.recorded.endsAt` | string | yes |   |   |
| `items[].entry.recorded.breakMinutes` | number | yes |   |   |

### approveTime

Approve time entries that wait (ids, up to 100), as they are or, for those in `changes`, changed: startsAt and endsAt (local date-times) and the break minutes; the times as recorded are kept beside. All or none. Never your own entries. The person is told when their time was approved changed. Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `changes` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes | at least 1, at most 100 |   |
| `changes` | array of object |   | at most 100 |   |
| `changes[].id` | string | yes | min length 1, max length 64 |   |
| `changes[].startsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `changes[].endsAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `changes[].zone` | string |   | min length 1, max length 64 |   |
| `changes[].breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `approved` | array of object | yes |   |   |
| `approved[].id` | string | yes |   |   |
| `approved[].account` | string | yes |   |   |
| `approved[].state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `approved[].how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `approved[].startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `approved[].endsAt` | string or null | yes |   | Null while it is open |
| `approved[].breakMinutes` | number | yes |   |   |
| `approved[].minutes` | number or null | yes |   | Whole minutes worked less the break |
| `approved[].zone` | string | yes |   |   |
| `approved[].localDate` | string | yes |   |   |
| `approved[].against` | object or null | yes |   | A shift, a job, or null for other work |
| `approved[].against.object` | string | yes |   |   |
| `approved[].against.id` | string | yes |   |   |
| `approved[].against.title` | string | yes |   |   |
| `approved[].against.shift` | boolean | yes |   |   |
| `approved[].finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `approved[].note` | string or null | yes |   |   |
| `approved[].rejectedWhy` | string or null | yes |   |   |
| `approved[].approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `approved[].approval.by` | `"host"`, `"approver"` | yes |   |   |
| `approved[].approval.at` | string | yes |   |   |
| `approved[].recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `approved[].recorded.startsAt` | string | yes |   |   |
| `approved[].recorded.endsAt` | string | yes |   |   |
| `approved[].recorded.breakMinutes` | number | yes |   |   |
| `approved[].reopenedWhy` | string or null | yes |   |   |

### rejectTime

Send back a time entry that waits, saying why (seen by the person and whoever approves time). They are told, correct it, and it waits again. Never your own entries. Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `why` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `why` | string | yes | min length 1, max length 200 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### reopenTime

Reopen an approved time entry, saying why, while its pay period is open: it waits again. Never your own entries. Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `why` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `why` | string | yes | min length 1, max length 200 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### enterTimeFor

Enter time someone else worked (they forgot, or have no phone), saying why: account, startsAt and endsAt (local date-times), the unpaid break minutes and what it was against (one of their shifts, a job, or null for other work). It waits, never approved on a match; you may approve it (it is not your own time). Whoever approves time, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note`, `why` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `endsAt` | string | yes | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$` |   |
| `zone` | string |   | min length 1, max length 64 |   |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |
| `against` | object or null |   |   |   |
| `against.object` | string | yes | min length 1, max length 81 |   |
| `against.id` | string | yes | min length 1, max length 64 |   |
| `note` | string |   | max length 500 |   |
| `why` | string | yes | min length 1, max length 200 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `entry` | object | yes |   |   |
| `entry.id` | string | yes |   |   |
| `entry.account` | string | yes |   |   |
| `entry.state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entry.how` | `"clocked"`, `"entered"`, `"by_approver"` | yes |   |   |
| `entry.startsAt` | string | yes |   | ISO 8601, UTC: show it in `zone` |
| `entry.endsAt` | string or null | yes |   | Null while it is open |
| `entry.breakMinutes` | number | yes |   |   |
| `entry.minutes` | number or null | yes |   | Whole minutes worked less the break |
| `entry.zone` | string | yes |   |   |
| `entry.localDate` | string | yes |   |   |
| `entry.against` | object or null | yes |   | A shift, a job, or null for other work |
| `entry.against.object` | string | yes |   |   |
| `entry.against.id` | string | yes |   |   |
| `entry.against.title` | string | yes |   |   |
| `entry.against.shift` | boolean | yes |   |   |
| `entry.finishMissing` | boolean | yes |   | Left open too long: enter the time it finished |
| `entry.note` | string or null | yes |   |   |
| `entry.rejectedWhy` | string or null | yes |   |   |
| `entry.approval` | object or null | yes |   | host: it matched its shift within the tolerance |
| `entry.approval.by` | `"host"`, `"approver"` | yes |   |   |
| `entry.approval.at` | string | yes |   |   |
| `entry.recorded` | object or null | yes |   | The times as recorded, when an approver approved it changed |
| `entry.recorded.startsAt` | string | yes |   |   |
| `entry.recorded.endsAt` | string | yes |   |   |
| `entry.recorded.breakMinutes` | number | yes |   |   |
| `entry.reopenedWhy` | string or null | yes |   |   |

### leavePending

Leave requests waiting for a decision, soonest first (at most 50), each with the balance after it and the shifts it covers that have not started. Whoever approves leave, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].type` | object | yes |   |   |
| `items[].type.id` | string | yes |   |   |
| `items[].type.name` | string | yes |   |   |
| `items[].type.unit` | `"hours"`, `"days"` | yes |   |   |
| `items[].startDate` | string | yes |   |   |
| `items[].endDate` | string | yes |   |   |
| `items[].startTime` | string or null | yes |   |   |
| `items[].endTime` | string or null | yes |   |   |
| `items[].zone` | string | yes |   |   |
| `items[].startsAt` | string | yes |   |   |
| `items[].endsAt` | string | yes |   |   |
| `items[].state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].askedBy` | string | yes |   |   |
| `items[].askedAt` | string | yes |   |   |
| `items[].decidedBy` | string or null | yes |   |   |
| `items[].decidedByName` | string or null | yes |   |   |
| `items[].decidedAt` | string or null | yes |   |   |
| `items[].why` | string or null | yes |   |   |
| `items[].days` | array of object | yes |   |   |
| `items[].days[].date` | string | yes |   |   |
| `items[].days[].asked` | number | yes |   |   |
| `items[].days[].approved` | number or null | yes |   |   |
| `items[].total` | number | yes |   | The days' amounts summed: approved once approved, asked before |
| `items[].balanceAfter` | number or null | yes |   |   |
| `items[].shifts` | array of object | yes |   |   |
| `items[].shifts[].object` | string | yes |   |   |
| `items[].shifts[].id` | string | yes |   |   |
| `items[].shifts[].title` | string | yes |   |   |
| `items[].shifts[].startsAt` | string | yes |   |   |
| `items[].shiftCount` | number | yes |   |   |

### approveLeave

Approve a leave request, as asked or with amounts changed. In one step: the balance entry (refused below zero for a type that refuses it, warned otherwise), the person away then, and the person taken off each shift it covers that has not started, each offered to everyone who could take it. Answers which shifts were offered and which nobody could be offered. Never your own. Whoever approves leave, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `amounts` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `amounts` | array of object |   | at most 366 | Each date's amount in the type's unit; the host's proposal where left out |
| `amounts[].date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `amounts[].amount` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object | yes |   |   |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"below_zero"` | yes |   |   |
| `warnings[].message` | string | yes |   |   |
| `offered` | array of object | yes |   | Taken off and offered |
| `offered[].object` | string | yes |   |   |
| `offered[].id` | string | yes |   |   |
| `offered[].title` | string | yes |   |   |
| `offered[].startsAt` | string | yes |   |   |
| `offered[].told` | number | yes |   |   |
| `uncovered` | array of object | yes |   | Taken off with nobody to offer it to: reassign them |
| `uncovered[].object` | string | yes |   |   |
| `uncovered[].id` | string | yes |   |   |
| `uncovered[].title` | string | yes |   |   |
| `uncovered[].startsAt` | string | yes |   |   |

### declineLeave

Decline a leave request, saying why (seen by them and whoever approves leave). They are told. Never your own. Whoever approves leave, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `why` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `why` | string | yes | min length 1, max length 200 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object | yes |   |   |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |

### requestLeaveFor

Ask for leave for someone else (account), as requestLeave takes it; with approve, record it already approved in the same step (a sick day phoned in), with everything approving does. Never for yourself. Whoever approves leave, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note`, `amounts` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `type` | string | yes | min length 1, max length 64 |   |
| `startDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `endDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The last whole day; leave out for one day |
| `startTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` | Part of one day: its local start |
| `endTime` | string |   | pattern `^[0-2]\d:[0-5]\d$` | Part of one day: its local end |
| `amounts` | array of object |   | at most 366 | Each date's amount in the type's unit; the host's proposal where left out |
| `amounts[].date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `amounts[].amount` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `note` | string |   | max length 500 | Seen by you and whoever approves leave only |
| `preview` | boolean |   |   | Answer the proposed amounts, balance after and shifts covered; write nothing |
| `approve` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object or null | yes |   | Null for a preview |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |
| `proposed` | array of object | yes |   |   |
| `proposed[].date` | string | yes |   |   |
| `proposed[].amount` | number | yes |   |   |
| `balance` | number or null | yes |   | Now, in the type's unit; null for a type with none |
| `balanceAfter` | number or null | yes |   |   |
| `shifts` | array of object | yes |   | Their shifts it covers that have not started |
| `shifts[].object` | string | yes |   |   |
| `shifts[].id` | string | yes |   |   |
| `shifts[].title` | string | yes |   |   |
| `shifts[].startsAt` | string | yes |   |   |
| `shiftCount` | number | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | `"below_zero"` | yes |   |   |
| `warnings[].message` | string | yes |   |   |
| `offered` | array of object | yes |   | Taken off and offered |
| `offered[].object` | string | yes |   |   |
| `offered[].id` | string | yes |   |   |
| `offered[].title` | string | yes |   |   |
| `offered[].startsAt` | string | yes |   |   |
| `offered[].told` | number | yes |   |   |
| `uncovered` | array of object | yes |   | Taken off with nobody to offer it to: reassign them |
| `uncovered[].object` | string | yes |   |   |
| `uncovered[].id` | string | yes |   |   |
| `uncovered[].title` | string | yes |   |   |
| `uncovered[].startsAt` | string | yes |   |   |

### cancelApprovedLeave

Cancel someone's approved leave, saying why, while its pay period is open: the balance is given back and they are no longer away; shifts it took them off are not given back (reassign them). They and whoever rosters are told. Never your own. Whoever approves leave, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `why` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `why` | string | yes | min length 1, max length 200 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `request` | object | yes |   |   |
| `request.id` | string | yes |   |   |
| `request.account` | string | yes |   |   |
| `request.name` | string | yes |   |   |
| `request.type` | object | yes |   |   |
| `request.type.id` | string | yes |   |   |
| `request.type.name` | string | yes |   |   |
| `request.type.unit` | `"hours"`, `"days"` | yes |   |   |
| `request.startDate` | string | yes |   |   |
| `request.endDate` | string | yes |   |   |
| `request.startTime` | string or null | yes |   |   |
| `request.endTime` | string or null | yes |   |   |
| `request.zone` | string | yes |   |   |
| `request.startsAt` | string | yes |   |   |
| `request.endsAt` | string | yes |   |   |
| `request.state` | `"requested"`, `"approved"`, `"declined"`, `"cancelled"` | yes |   |   |
| `request.note` | string or null | yes |   |   |
| `request.askedBy` | string | yes |   |   |
| `request.askedAt` | string | yes |   |   |
| `request.decidedBy` | string or null | yes |   |   |
| `request.decidedByName` | string or null | yes |   |   |
| `request.decidedAt` | string or null | yes |   |   |
| `request.why` | string or null | yes |   |   |
| `request.days` | array of object | yes |   |   |
| `request.days[].date` | string | yes |   |   |
| `request.days[].asked` | number | yes |   |   |
| `request.days[].approved` | number or null | yes |   |   |
| `request.total` | number | yes |   | The days' amounts summed: approved once approved, asked before |

### saveLeaveType

Add a kind of leave (leave out id) or change one: its name, unit (hours or days), whether it keeps a balance, what a balance below zero does (warn or refuse), whether it is paid, whether it is still offered and its place in the list. A type is made inactive, never removed. Which types a business must offer is for it to confirm with its accountant or lawyer. Whoever handles pay; an assistant may draft one, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 |   |
| `name` | string | yes | min length 1, max length 80 |   |
| `unit` | `"hours"`, `"days"` | yes |   |   |
| `keepsBalance` | boolean | yes |   |   |
| `belowZero` | `"warn"`, `"refuse"` |   |   |   |
| `paid` | boolean | yes |   |   |
| `active` | boolean |   |   |   |
| `position` | integer |   | ≥ 0, ≤ 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `type` | object | yes |   |   |
| `type.id` | string | yes |   |   |
| `type.name` | string | yes |   |   |
| `type.unit` | `"hours"`, `"days"` | yes |   |   |
| `type.keepsBalance` | boolean | yes |   |   |
| `type.belowZero` | `"warn"`, `"refuse"` | yes |   | What a balance below zero does |
| `type.paid` | boolean | yes |   | A label for payroll's export only |
| `type.active` | boolean | yes |   |   |
| `type.position` | number | yes |   |   |
| `created` | boolean | yes |   |   |

### leaveBalances

Leave balances: everyone's per type that keeps one, or one person's (account) for every type, with type too that type's history. The ledger's sum, in the type's unit; nothing accrues. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 |   |
| `type` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].account` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].type` | object | yes |   |   |
| `items[].type.id` | string | yes |   |   |
| `items[].type.name` | string | yes |   |   |
| `items[].type.unit` | `"hours"`, `"days"` | yes |   |   |
| `items[].balance` | number | yes |   |   |
| `history` | array of object or null | yes |   | With account and type: the ledger's entries, newest first |
| `history.id` | string | yes |   |   |
| `history.amount` | number | yes |   |   |
| `history.why` | `"set"`, `"adjust"`, `"approved"`, `"cancelled"` | yes |   |   |
| `history.request` | string or null | yes |   |   |
| `history.note` | string or null | yes |   |   |
| `history.by` | string | yes |   |   |
| `history.byName` | string | yes |   |   |
| `history.at` | string | yes |   |   |

### setBalance

Set someone's balance of a leave type to an amount (an opening balance), in the type's unit, with a note: an entry of the ledger. Nothing accrues. They are told, never the amount. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `amount`, `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `type` | string | yes | min length 1, max length 64 |   |
| `note` | string | yes | min length 1, max length 500 |   |
| `amount` | integer | yes | ≥ -1000000, ≤ 1000000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `type` | string | yes |   |   |
| `entry` | string | yes |   |   |

### adjustBalance

Add to or take from someone's balance of a leave type (a signed amount in the type's unit, such as what the business worked out for a fortnight), with a note: an entry of the ledger. Nothing accrues. They are told, never the amount. Whoever handles pay, a person only.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:pay` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `amount`, `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes | min length 1, max length 64 |   |
| `type` | string | yes | min length 1, max length 64 |   |
| `note` | string | yes | min length 1, max length 500 |   |
| `amount` | integer | yes | ≥ -1000000, ≤ 1000000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `type` | string | yes |   |   |
| `entry` | string | yes |   |   |

### certificatesAsked

The certificates the business asks its staff for (first aid, a working with children check): each one's name, whether it is needed or nice to have, how long it lasts and who needs it.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `certificates` | array of object | yes |   |   |
| `certificates[].id` | string | yes |   |   |
| `certificates[].name` | string | yes |   |   |
| `certificates[].needed` | boolean | yes |   |   |
| `certificates[].lastsMonths` | integer or null | yes |   |   |
| `certificates[].needs` | array of object | yes |   |   |
| `certificates[].needs[].object` | string | yes | min length 1, max length 81 | A kind of work's object, or "role" |
| `certificates[].needs[].id` | string | yes | min length 1, max length 90 |   |
| `rosters` | boolean | yes |   |   |
| `maySet` | boolean | yes |   |   |
| `rule` | `"warn"`, `"block"` | yes |   |   |
| `remindDays` | array of number | yes |   |   |
| `kinds` | array of object | yes |   |   |
| `kinds[].object` | string | yes |   |   |
| `kinds[].objectLabel` | string | yes |   |   |
| `kinds[].id` | string | yes |   |   |
| `kinds[].name` | string | yes |   |   |
| `kinds[].children` | boolean | yes |   |   |
| `roles` | array of object | yes |   |   |
| `roles[].id` | string | yes |   |   |
| `roles[].label` | string | yes |   |   |

### certificateSave

Add a certificate the business asks its staff for, or change one: its name, whether it is needed, how many months it lasts and who needs it (kinds of work, staff roles; the whole list each time). Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) |   | max length 64, pattern `^crt_.*` |   |
| `name` | string | yes | min length 1, max length 80 |   |
| `needed` | boolean | yes |   |   |
| `lastsMonths` | integer or null | yes |   |   |
| `needs` | array of object | yes | at most 300 |   |
| `needs[].object` | string | yes | min length 1, max length 81 | A kind of work's object, or "role" |
| `needs[].id` | string | yes | min length 1, max length 90 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `needed` | boolean | yes |   |   |
| `lastsMonths` | integer or null | yes |   |   |
| `needs` | array of object | yes |   |   |
| `needs[].object` | string | yes | min length 1, max length 81 | A kind of work's object, or "role" |
| `needs[].id` | string | yes | min length 1, max length 90 |   |

### certificateRemove

Stop asking for a certificate: nobody needs it from then on, and nobody is reminded of it. Whoever rosters; an assistant may ask, and a person applies it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^crt_.*` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### certificatesTeam

How the staff stand on the certificates the business asks for (fine, runs out soon, ran out, missing, waiting to be checked), and the work ahead whose person lacks one it needs. Whoever rosters.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].account` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].certificates` | array of object | yes |   |   |
| `people[].certificates[].certificate` | string | yes |   |   |
| `people[].certificates[].name` | string | yes |   |   |
| `people[].certificates[].needed` | boolean | yes |   |   |
| `people[].certificates[].state` | `"fine"`, `"soon"`, `"ran_out"`, `"missing"`, `"unchecked"`, `"not_started"` | yes |   |   |
| `people[].certificates[].until` | string or null | yes |   |   |
| `standIns` | array of object | yes |   |   |
| `standIns[].object` | string | yes |   |   |
| `standIns[].id` | string | yes |   |   |
| `standIns[].title` | string | yes |   |   |
| `standIns[].startsAt` | string | yes |   |   |
| `standIns[].endsAt` | string or null | yes |   |   |
| `standIns[].account` | string | yes |   |   |
| `standIns[].name` | string | yes |   |   |
| `standIns[].why` | array of string | yes |   |   |
| `truncated` | boolean | yes |   |   |

### certificatesPerson

One member of staff's certificates: how they stand on each, what they hold with its number, dates, file and who checked it, and their work ahead that needs a stand-in. Your own; whoever rosters reads anybody's, and that is recorded.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `account` | string | yes |   |   |
| `name` | string | yes |   |   |
| `own` | boolean | yes |   |   |
| `mayCheck` | boolean | yes |   |   |
| `standing` | array of object | yes |   |   |
| `standing[].certificate` | string | yes |   |   |
| `standing[].name` | string | yes |   |   |
| `standing[].needed` | boolean | yes |   |   |
| `standing[].state` | `"fine"`, `"soon"`, `"ran_out"`, `"missing"`, `"unchecked"`, `"not_started"` | yes |   |   |
| `standing[].until` | string or null | yes |   |   |
| `held` | array of object | yes |   |   |
| `held[].id` | string | yes |   |   |
| `held[].certificate` | string | yes |   |   |
| `held[].name` | string | yes |   |   |
| `held[].number` | string or null | yes |   |   |
| `held[].from` | string or null | yes |   |   |
| `held[].until` | string or null | yes |   |   |
| `held[].file` | object or null | yes |   |   |
| `held[].file.id` | string | yes |   |   |
| `held[].file.name` | string | yes |   |   |
| `held[].file.type` | string | yes |   |   |
| `held[].shown` | boolean | yes |   |   |
| `held[].checkedBy` | string or null | yes |   |   |
| `held[].checkedAt` | string or null | yes |   |   |
| `asked` | array of object | yes |   |   |
| `asked[].id` | string | yes |   |   |
| `asked[].name` | string | yes |   |   |
| `asked[].lastsMonths` | number or null | yes |   |   |
| `standIns` | array of object | yes |   |   |
| `standIns[].object` | string | yes |   |   |
| `standIns[].id` | string | yes |   |   |
| `standIns[].title` | string | yes |   |   |
| `standIns[].startsAt` | string | yes |   |   |
| `standIns[].endsAt` | string or null | yes |   |   |
| `standIns[].account` | string | yes |   |   |
| `standIns[].name` | string | yes |   |   |
| `standIns[].why` | array of string | yes |   |   |

### certificateHold

Add a certificate a member of staff holds, with its number, the dates it covers and a photo or file of it you uploaded, or correct one nobody has checked yet. Your own, or anybody's if you roster. Your own counts once whoever rosters has checked it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) |   | max length 64, pattern `^sct_.*` |   |
| `account` | string |   | min length 1, max length 64 |   |
| `certificate` | string (starts_with) | yes | max length 64, pattern `^crt_.*` |   |
| `number` | string or null |   | default `null` |   |
| `from` | string or null |   | default `null` |   |
| `until` | string or null |   | default `null` |   |
| `file` | string (starts_with) or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `checked` | boolean | yes |   |   |

### certificateCheck

Say you have checked a certificate a member of staff holds, so it counts, or that it no longer does. Whoever rosters, never their own.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^sct_.*` |   |
| `checked` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `checked` | boolean | yes |   |   |

### certificateShow

Whether a certificate of your own is named on your page. Customers read its name and nothing else, and only while it is checked and in date.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^sct_.*` |   |
| `shown` | boolean | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `shown` | boolean | yes |   |   |

### certificateDrop

Delete a certificate a member of staff holds, with its file. Your own while nobody has checked it, or anybody's if you roster. It can't be brought back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `rostering:team`, `rostering:roster` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^sct_.*` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`staffing.week`](/reference/operations/staffing/#staffingweek)
- [`staffing.check`](/reference/operations/staffing/#staffingcheck)
- [`staffing.assign`](/reference/operations/staffing/#staffingassign)
- [`staffing.offer`](/reference/operations/staffing/#staffingoffer)
- [`staffing.withdraw`](/reference/operations/staffing/#staffingwithdraw)
- [`staffing.take`](/reference/operations/staffing/#staffingtake)
- [`staffing.offers`](/reference/operations/staffing/#staffingoffers)
- [`staffing.away`](/reference/operations/staffing/#staffingaway)
- [`staffing.back`](/reference/operations/staffing/#staffingback)
- [`staffing.awayList`](/reference/operations/staffing/#staffingawaylist)
- [`staffing.qualify`](/reference/operations/staffing/#staffingqualify)
- [`staffing.qualifications`](/reference/operations/staffing/#staffingqualifications)
- [`staffing.uncovered`](/reference/operations/staffing/#staffinguncovered)
- [`staffing.markNotWorked`](/reference/operations/staffing/#staffingmarknotworked)
- [`staffing.payBasis`](/reference/operations/staffing/#staffingpaybasis)
- [`staffing.payBases`](/reference/operations/staffing/#staffingpaybases)
- [`staffing.payPeriod.list`](/reference/operations/staffing/#staffingpayperiodlist)
- [`staffing.payPeriod.totals`](/reference/operations/staffing/#staffingpayperiodtotals)
- [`staffing.payPeriod.lock`](/reference/operations/staffing/#staffingpayperiodlock)
- [`staffing.payPeriod.reopen`](/reference/operations/staffing/#staffingpayperiodreopen)
- [`staffing.payPeriod.export`](/reference/operations/staffing/#staffingpayperiodexport)
- [`staffing.myPay.periods`](/reference/operations/staffing/#staffingmypayperiods)
- [`staffing.myPay`](/reference/operations/staffing/#staffingmypay)
- [`staffing.me`](/reference/operations/staffing/#staffingme)
- [`staffing.hours.set`](/reference/operations/staffing/#staffinghoursset)
- [`staffing.hours.clear`](/reference/operations/staffing/#staffinghoursclear)
- [`staffing.hours.list`](/reference/operations/staffing/#staffinghourslist)
- [`staffing.candidates`](/reference/operations/staffing/#staffingcandidates)
- [`staffing.people`](/reference/operations/staffing/#staffingpeople)
- [`staffing.patterns`](/reference/operations/staffing/#staffingpatterns)
- [`staffing.setPattern`](/reference/operations/staffing/#staffingsetpattern)
- [`staffing.follow`](/reference/operations/staffing/#staffingfollow)
- [`staffing.planCheck`](/reference/operations/staffing/#staffingplancheck)
- [`staffing.feed.status`](/reference/operations/staffing/#staffingfeedstatus)
- [`staffing.feed.rotate`](/reference/operations/staffing/#staffingfeedrotate)
- [`staffing.feed.revoke`](/reference/operations/staffing/#staffingfeedrevoke)
- [`staffing.time.clockIn`](/reference/operations/staffing/#staffingtimeclockin)
- [`staffing.time.clockOut`](/reference/operations/staffing/#staffingtimeclockout)
- [`staffing.time.enter`](/reference/operations/staffing/#staffingtimeenter)
- [`staffing.time.edit`](/reference/operations/staffing/#staffingtimeedit)
- [`staffing.time.withdraw`](/reference/operations/staffing/#staffingtimewithdraw)
- [`staffing.time.mine`](/reference/operations/staffing/#staffingtimemine)
- [`staffing.time.waiting`](/reference/operations/staffing/#staffingtimewaiting)
- [`staffing.time.differences`](/reference/operations/staffing/#staffingtimedifferences)
- [`staffing.time.approve`](/reference/operations/staffing/#staffingtimeapprove)
- [`staffing.time.reject`](/reference/operations/staffing/#staffingtimereject)
- [`staffing.time.reopen`](/reference/operations/staffing/#staffingtimereopen)
- [`staffing.time.enterFor`](/reference/operations/staffing/#staffingtimeenterfor)
- [`staffing.leave.types`](/reference/operations/staffing/#staffingleavetypes)
- [`staffing.leave.saveType`](/reference/operations/staffing/#staffingleavesavetype)
- [`staffing.leave.request`](/reference/operations/staffing/#staffingleaverequest)
- [`staffing.leave.requestFor`](/reference/operations/staffing/#staffingleaverequestfor)
- [`staffing.leave.cancel`](/reference/operations/staffing/#staffingleavecancel)
- [`staffing.leave.mine`](/reference/operations/staffing/#staffingleavemine)
- [`staffing.leave.pending`](/reference/operations/staffing/#staffingleavepending)
- [`staffing.leave.approve`](/reference/operations/staffing/#staffingleaveapprove)
- [`staffing.leave.decline`](/reference/operations/staffing/#staffingleavedecline)
- [`staffing.leave.cancelApproved`](/reference/operations/staffing/#staffingleavecancelapproved)
- [`staffing.leave.balances`](/reference/operations/staffing/#staffingleavebalances)
- [`staffing.leave.setBalance`](/reference/operations/staffing/#staffingleavesetbalance)
- [`staffing.leave.adjust`](/reference/operations/staffing/#staffingleaveadjust)
- [`staffing.certificates.asked`](/reference/operations/staffing/#staffingcertificatesasked)
- [`staffing.certificates.save`](/reference/operations/staffing/#staffingcertificatessave)
- [`staffing.certificates.remove`](/reference/operations/staffing/#staffingcertificatesremove)
- [`staffing.certificates.team`](/reference/operations/staffing/#staffingcertificatesteam)
- [`staffing.certificates.person`](/reference/operations/staffing/#staffingcertificatesperson)
- [`staffing.certificates.hold`](/reference/operations/staffing/#staffingcertificateshold)
- [`staffing.certificates.check`](/reference/operations/staffing/#staffingcertificatescheck)
- [`staffing.certificates.show`](/reference/operations/staffing/#staffingcertificatesshow)
- [`staffing.certificates.drop`](/reference/operations/staffing/#staffingcertificatesdrop)
- [`checklist.forRecord`](/reference/operations/checklist/#checklistforrecord)
- [`checklist.tick`](/reference/operations/checklist/#checklisttick)
- [`checklist.complete`](/reference/operations/checklist/#checklistcomplete)
- [`checklist.runs`](/reference/operations/checklist/#checklistruns)
- [`checklist.correct`](/reference/operations/checklist/#checklistcorrect)

Host modules it asks for: `ops`.
