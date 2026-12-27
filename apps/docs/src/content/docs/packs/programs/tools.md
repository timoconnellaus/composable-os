---
title: "Programs: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.programs.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### assign

Give a published program to a person or to a class type from a start date: pins the program's current published version and makes one session per session of its layout, numbered 1, 2, 3 in order (week w's session on day d is dated start + 7(w-1) + (d-1)). A class program numbered by session (no weekdays, ADR 1290) joins its class type's queue from the start week (a Monday): each week's sessions are made once, numbered 1, 2, 3 in the week, and each weekly class runs the number its timetable line names. No two programs of a class type share a week: one that would is refused, unless cutShort ends the one running the week before this starts. An online program goes to a person only; its sessions are done in order on any day, each dated only as a suggestion, spread by its sessions a week from the start. Editing the program later changes none of them; publish a new version and assign again. Refused when the program has never been published. Safe to call again with the same program, person or class type and start date: it finishes what an interrupted call began.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:assign` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | A person: a client program |
| `classTypeId` | string |   | min length 1, max length 64 | A class type: a class program |
| `startDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `cutShort` | boolean |   |   | A class type's queue: end the program running then the week before this one starts |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `assignmentId` | string | yes |   |   |
| `programVersion` | number | yes |   |   |
| `sessions` | number | yes |   |   |
| `startDate` | string | yes |   |   |
| `endDate` | string | yes |   |   |
| `weekly` | boolean | yes |   | In the class type's queue, its classes running sessions by number |
| `shortened` | object or null | yes |   | The queued program cutShort ended early, and its new last day |
| `shortened.assignmentId` | string | yes |   |   |
| `shortened.endDate` | string | yes |   |   |
| `waiting` | `"finish"`, `"own"`, `"gym"` or null |   |   | An online program that starts from a date this person does not have yet (the other program not finished, no date of that name kept for them): no sessions are made until x.programs.onlineStartWaiting finds the date |

### today

A person's own sessions on a date (default today, the gym's day); for an online program, done in order on any day, its next session not yet done and any done that day. A workout of their own is not here (ownTraining). Each with its plan (blocks, items, levels and typed targets), the bank exercises it uses and the numbers of the last time they did each. A member sees their own; staff name the person. A class type's sessions are programs.classToday. coachName is who assigned the person's latest active program, when someone did, so an empty day can name who programs them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `sessions` | array of object | yes |   |   |
| `sessions[].id` | string | yes |   |   |
| `sessions[].name` | string or null | yes |   |   |
| `sessions[].date` | string or null | yes |   |   |
| `sessions[].week` | number or null | yes |   |   |
| `sessions[].number` | number or null |   |   | Session 1, 2, 3 of its assignment, in order (stage 93 step 19); of its week when weekly |
| `sessions[].weekly` | boolean |   |   | A queued class program's session (stage 93 step 20): run on any day of its week; its sets are logged with the class's date |
| `sessions[].day` | number or null | yes |   |   |
| `sessions[].kind` | string or null | yes |   |   |
| `sessions[].classType` | string or null | yes |   |   |
| `sessions[].assignment` | string or null | yes |   |   |
| `sessions[].programVersion` | number or null | yes |   |   |
| `sessions[].programTitle` | string or null | yes |   |   |
| `sessions[].classTypeName` | string or null | yes |   |   |
| `sessions[].focus` | string or null | yes |   |   |
| `sessions[].state` | string or null | yes |   |   |
| `sessions[].own` | boolean |   |   | The person's own workout: no program and no coach set it |
| `sessions[].ownKey` | string or null |   |   |   |
| `sessions[].plan` | map of any or null | yes |   | The session of the layout: blocks, items, levels and typed sets |
| `sessions[].exercises` | array of object | yes |   |   |
| `sessions[].exercises[].id` | string | yes |   |   |
| `sessions[].exercises[].name` | string or null | yes |   |   |
| `sessions[].exercises[].video` | string or null | yes |   |   |
| `sessions[].exercises[].cues` | string or null | yes |   |   |
| `sessions[].exercises[].measure` | string or null | yes |   |   |
| `sessions[].exercises[].last` | array of object | yes |   | The sets of the last time this person did it, before this session |
| `sessions[].exercises[].last[].date` | string or null | yes |   |   |
| `sessions[].exercises[].last[].reps` | number or null | yes |   |   |
| `sessions[].exercises[].last[].seconds` | number or null | yes |   |   |
| `sessions[].exercises[].last[].load` | number or null | yes |   |   |
| `sessions[].exercises[].last[].rpe` | number or null | yes |   |   |
| `sessions[].exercises[].last[].level` | number or null | yes |   |   |
| `sessions[].exercises[].loads` | array of object |   |   | Each percentage the session's sets name, in kilograms of the person's best one-rep max before it, to the nearest weight the gym's plates make; left out with no best to work from |
| `sessions[].exercises[].loads[].percent` | number | yes |   |   |
| `sessions[].exercises[].loads[].kg` | number | yes |   |   |
| `coachName` | string |   |   |   |

### sessionGet

One session: its plan, the bank exercises it uses with the person's last numbers at each, and the sets logged on it so far. A member reads their own sessions and their class types' (where `personId` is never given); staff read any, and name the person for a class session's logs. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sessionId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A queued class session (weekly): the class's date, whose sets are read |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `session` | object | yes |   |   |
| `session.id` | string | yes |   |   |
| `session.name` | string or null | yes |   |   |
| `session.date` | string or null | yes |   |   |
| `session.week` | number or null | yes |   |   |
| `session.number` | number or null |   |   | Session 1, 2, 3 of its assignment, in order (stage 93 step 19); of its week when weekly |
| `session.weekly` | boolean |   |   | A queued class program's session (stage 93 step 20): run on any day of its week; its sets are logged with the class's date |
| `session.day` | number or null | yes |   |   |
| `session.kind` | string or null | yes |   |   |
| `session.classType` | string or null | yes |   |   |
| `session.assignment` | string or null | yes |   |   |
| `session.programVersion` | number or null | yes |   |   |
| `session.programTitle` | string or null | yes |   |   |
| `session.classTypeName` | string or null | yes |   |   |
| `session.focus` | string or null | yes |   |   |
| `session.state` | string or null | yes |   |   |
| `session.own` | boolean |   |   | The person's own workout: no program and no coach set it |
| `session.ownKey` | string or null |   |   |   |
| `session.plan` | map of any or null | yes |   | The session of the layout: blocks, items, levels and typed sets |
| `exercises` | array of object | yes |   |   |
| `exercises[].id` | string | yes |   |   |
| `exercises[].name` | string or null | yes |   |   |
| `exercises[].video` | string or null | yes |   |   |
| `exercises[].cues` | string or null | yes |   |   |
| `exercises[].measure` | string or null | yes |   |   |
| `exercises[].last` | array of object | yes |   | The sets of the last time this person did it, before this session |
| `exercises[].last[].date` | string or null | yes |   |   |
| `exercises[].last[].reps` | number or null | yes |   |   |
| `exercises[].last[].seconds` | number or null | yes |   |   |
| `exercises[].last[].load` | number or null | yes |   |   |
| `exercises[].last[].rpe` | number or null | yes |   |   |
| `exercises[].last[].level` | number or null | yes |   |   |
| `exercises[].loads` | array of object |   |   | Each percentage the session's sets name, in kilograms of the person's best one-rep max before it, to the nearest weight the gym's plates make; left out with no best to work from |
| `exercises[].loads[].percent` | number | yes |   |   |
| `exercises[].loads[].kg` | number | yes |   |   |
| `logged` | array of object | yes |   |   |
| `logged[].id` | string | yes |   |   |
| `logged[].item` | string or null | yes |   |   |
| `logged[].exercise` | string or null | yes |   |   |
| `logged[].setNumber` | number or null | yes |   |   |
| `logged[].level` | number or null | yes |   |   |
| `logged[].progression` | string or null | yes |   | An item naming a progression: which one |
| `logged[].progressionLevel` | number or null | yes |   | The progression's level the set was done at |
| `logged[].target` | object | yes |   |   |
| `logged[].target.reps` | number or null | yes |   |   |
| `logged[].target.seconds` | number or null | yes |   |   |
| `logged[].target.load` | number or null | yes |   |   |
| `logged[].actual` | object | yes |   |   |
| `logged[].actual.reps` | number or null | yes |   |   |
| `logged[].actual.seconds` | number or null | yes |   |   |
| `logged[].actual.load` | number or null | yes |   |   |
| `logged[].actual.metres` | number or null |   |   | A set of a workout of their own |
| `logged[].rpe` | number or null | yes |   |   |
| `logged[].note` | string or null | yes |   |   |
| `logged[].recordedAs` | string or null | yes |   |   |
| `logged[].recordedByName` | string or null | yes |   |   |
| `logged[].exerciseName` | string or null | yes |   | The exercise's name, as it was when logged |

### classToday

A class type's sessions on a date (default today, the gym's day), with their plans: every level of every item, typed targets, and the bank exercises. What a coach runs a class from and a member reads before it. A class program in the class type's queue (stage 93 step 20) answers from the week of the program running that day: the session each weekly class running that day names (seriesId or classId: that one class's), with the classes whose number the week lacks in `missing`. A member gets the session of each class they booked that day (or of the class or weekly class named), read from its weekly class's session number, and none for a class they did not book. Each session's `date` is the date asked. Notes for coaches only are left out for members. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classTypeId` | string | yes | min length 1, max length 64 |   |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `seriesId` | string |   | min length 1, max length 64 | One weekly class (bookings.series): the session it runs |
| `classId` | string |   | min length 1, max length 64 | One dated class (bookings.class): the session its weekly class runs that day |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `sessions` | array of object | yes |   |   |
| `sessions[].id` | string | yes |   |   |
| `sessions[].name` | string or null | yes |   |   |
| `sessions[].date` | string or null | yes |   |   |
| `sessions[].week` | number or null | yes |   |   |
| `sessions[].number` | number or null |   |   | Session 1, 2, 3 of its assignment, in order (stage 93 step 19); of its week when weekly |
| `sessions[].weekly` | boolean |   |   | A queued class program's session (stage 93 step 20): run on any day of its week; its sets are logged with the class's date |
| `sessions[].day` | number or null | yes |   |   |
| `sessions[].kind` | string or null | yes |   |   |
| `sessions[].classType` | string or null | yes |   |   |
| `sessions[].assignment` | string or null | yes |   |   |
| `sessions[].programVersion` | number or null | yes |   |   |
| `sessions[].programTitle` | string or null | yes |   |   |
| `sessions[].classTypeName` | string or null | yes |   |   |
| `sessions[].focus` | string or null | yes |   |   |
| `sessions[].state` | string or null | yes |   |   |
| `sessions[].own` | boolean |   |   | The person's own workout: no program and no coach set it |
| `sessions[].ownKey` | string or null |   |   |   |
| `sessions[].plan` | map of any or null | yes |   | The session of the layout: blocks, items, levels and typed sets |
| `sessions[].exercises` | array of object | yes |   |   |
| `sessions[].exercises[].id` | string | yes |   |   |
| `sessions[].exercises[].name` | string or null | yes |   |   |
| `sessions[].exercises[].video` | string or null | yes |   |   |
| `sessions[].exercises[].cues` | string or null | yes |   |   |
| `sessions[].exercises[].measure` | string or null | yes |   |   |
| `sessions[].exercises[].last` | array of object | yes |   | The sets of the last time this person did it, before this session |
| `sessions[].exercises[].last[].date` | string or null | yes |   |   |
| `sessions[].exercises[].last[].reps` | number or null | yes |   |   |
| `sessions[].exercises[].last[].seconds` | number or null | yes |   |   |
| `sessions[].exercises[].last[].load` | number or null | yes |   |   |
| `sessions[].exercises[].last[].rpe` | number or null | yes |   |   |
| `sessions[].exercises[].last[].level` | number or null | yes |   |   |
| `sessions[].exercises[].loads` | array of object |   |   | Each percentage the session's sets name, in kilograms of the person's best one-rep max before it, to the nearest weight the gym's plates make; left out with no best to work from |
| `sessions[].exercises[].loads[].percent` | number | yes |   |   |
| `sessions[].exercises[].loads[].kg` | number | yes |   |   |
| `sessions[].label` | string | yes |   | How a person reads it: Handstands 1 · Press day, or Bodyweight for one a week |
| `sessions[].series` | array of string | yes |   | The weekly classes (bookings.series) that run it that day; empty when not known (a member, or a session dated by weekday) |
| `missing` | array of object | yes |   | Weekly classes that day whose session number the week does not have: they run none |
| `missing[].seriesId` | string | yes |   |   |
| `missing[].title` | string or null | yes |   |   |
| `missing[].number` | number | yes |   |   |

### logAdd

Log one set done on a session: the item (A1), the exercise when the item has more than one, the level taken when it has levels, which set (1, 2, …), what was done (reps, seconds, load) and how hard it felt (RPE). The target is taken from the session's plan, and who recorded it is the caller. A member logs on their own sessions and their class types'; a coach logs for a client (on a class session, naming them). Nobody logs on a session that is not theirs. A set already logged (a retried save, a second device) is not logged twice: its numbers and effort become these, and its note is kept unless one is given. Returns the set.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sessionId` | string | yes | min length 1, max length 64 |   |
| `item` | string | yes | min length 1, max length 6 |   |
| `exerciseId` | string |   | min length 1, max length 64 |   |
| `level` | integer |   | ≥ 1, ≤ 5 |   |
| `progressionLevel` | integer |   | ≥ 1, ≤ 12 | An item naming a progression: the level done, when not the person's own (default) |
| `setNumber` | integer | yes | ≥ 1, ≤ 30 |   |
| `actual` | object | yes |   |   |
| `actual.reps` | integer |   | ≥ 0, ≤ 999 |   |
| `actual.seconds` | integer |   | ≥ 0, ≤ 7200 |   |
| `actual.load` | number |   | ≥ 0, ≤ 1000 | Kilograms |
| `rpe` | number |   | ≥ 1, ≤ 10 | How hard it felt, 1 to 10 in halves |
| `note` | string |   | max length 500 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A queued class session (weekly): the class's date, in the session's week (default today) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `item` | string or null | yes |   |   |
| `exercise` | string or null | yes |   |   |
| `setNumber` | number or null | yes |   |   |
| `level` | number or null | yes |   |   |
| `progression` | string or null | yes |   | An item naming a progression: which one |
| `progressionLevel` | number or null | yes |   | The progression's level the set was done at |
| `target` | object | yes |   |   |
| `target.reps` | number or null | yes |   |   |
| `target.seconds` | number or null | yes |   |   |
| `target.load` | number or null | yes |   |   |
| `actual` | object | yes |   |   |
| `actual.reps` | number or null | yes |   |   |
| `actual.seconds` | number or null | yes |   |   |
| `actual.load` | number or null | yes |   |   |
| `actual.metres` | number or null |   |   | A set of a workout of their own |
| `rpe` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `recordedAs` | string or null | yes |   |   |
| `recordedByName` | string or null | yes |   |   |
| `exerciseName` | string or null | yes |   | The exercise's name, as it was when logged |

### logRemove

Take back a set logged by mistake (un-tick it): the set with this number of a session's item and exercise. A member takes back their own; a coach a client's (on a class session, naming them). A set that is not logged changes nothing, so a retried call is safe. The row goes to the Trash, where staff can restore it. A queued class session runs on several days of its week, each day's class its own set: only one day's is taken back (the date given, else the latest day the set was logged), and another day's is kept. For staff the Trash is an extension's delete, so the org's approval policy may hold it for a person: `waiting` counts those. Returns how many rows were taken back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sessionId` | string | yes | min length 1, max length 64 |   |
| `item` | string | yes | min length 1, max length 6 |   |
| `exerciseId` | string | yes | min length 1, max length 64 |   |
| `setNumber` | integer | yes | ≥ 1, ≤ 30 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A queued class session (weekly): the class's date; left out, the latest day it was logged |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Staff: rows whose removal waits for a person's approval |

### logUpdate

Change a logged set's numbers, effort or note. A member changes their own sets only; staff any. The target, the exercise and who recorded it stay as they were. Returns the set.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `logId` | string | yes | min length 1, max length 64 |   |
| `actual` | object |   |   |   |
| `actual.reps` | integer |   | ≥ 0, ≤ 999 |   |
| `actual.seconds` | integer |   | ≥ 0, ≤ 7200 |   |
| `actual.load` | number |   | ≥ 0, ≤ 1000 | Kilograms |
| `rpe` | number |   | ≥ 1, ≤ 10 | How hard it felt, 1 to 10 in halves |
| `note` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `item` | string or null | yes |   |   |
| `exercise` | string or null | yes |   |   |
| `setNumber` | number or null | yes |   |   |
| `level` | number or null | yes |   |   |
| `progression` | string or null | yes |   | An item naming a progression: which one |
| `progressionLevel` | number or null | yes |   | The progression's level the set was done at |
| `target` | object | yes |   |   |
| `target.reps` | number or null | yes |   |   |
| `target.seconds` | number or null | yes |   |   |
| `target.load` | number or null | yes |   |   |
| `actual` | object | yes |   |   |
| `actual.reps` | number or null | yes |   |   |
| `actual.seconds` | number or null | yes |   |   |
| `actual.load` | number or null | yes |   |   |
| `actual.metres` | number or null |   |   | A set of a workout of their own |
| `rpe` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `recordedAs` | string or null | yes |   |   |
| `recordedByName` | string or null | yes |   |   |
| `exerciseName` | string or null | yes |   | The exercise's name, as it was when logged |

### sessionComplete

Mark one of a person's sessions done or skipped (or back to planned). A member marks their own; staff any personal session. A class type's sessions are not marked by members. Made from the session's current state, so two marks at once count once. Returns the session.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sessionId` | string | yes | min length 1, max length 64 |   |
| `state` | `"done"`, `"skipped"`, `"planned"` |   | default `"done"` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changed` | boolean | yes |   |   |
| `session` | object | yes |   |   |
| `session.id` | string | yes |   |   |
| `session.name` | string or null | yes |   |   |
| `session.date` | string or null | yes |   |   |
| `session.week` | number or null | yes |   |   |
| `session.number` | number or null |   |   | Session 1, 2, 3 of its assignment, in order (stage 93 step 19); of its week when weekly |
| `session.weekly` | boolean |   |   | A queued class program's session (stage 93 step 20): run on any day of its week; its sets are logged with the class's date |
| `session.day` | number or null | yes |   |   |
| `session.kind` | string or null | yes |   |   |
| `session.classType` | string or null | yes |   |   |
| `session.assignment` | string or null | yes |   |   |
| `session.programVersion` | number or null | yes |   |   |
| `session.programTitle` | string or null | yes |   |   |
| `session.classTypeName` | string or null | yes |   |   |
| `session.focus` | string or null | yes |   |   |
| `session.state` | string or null | yes |   |   |
| `session.own` | boolean |   |   | The person's own workout: no program and no coach set it |
| `session.ownKey` | string or null |   |   |   |
| `session.plan` | map of any or null | yes |   | The session of the layout: blocks, items, levels and typed sets |

### history

Every set a person logged of one exercise, oldest first (date, set, level, target and what was done, effort), and their bests at it (heaviest load, most reps, longest time). A member reads their own; staff name the person. At most 2,000 sets; `capped` says when there were more. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exerciseId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exercise` | object | yes |   |   |
| `exercise.id` | string | yes |   |   |
| `exercise.name` | string or null | yes |   |   |
| `sets` | array of object | yes |   |   |
| `sets[].id` | string | yes |   |   |
| `sets[].item` | string or null | yes |   |   |
| `sets[].exercise` | string or null | yes |   |   |
| `sets[].setNumber` | number or null | yes |   |   |
| `sets[].level` | number or null | yes |   |   |
| `sets[].progression` | string or null | yes |   | An item naming a progression: which one |
| `sets[].progressionLevel` | number or null | yes |   | The progression's level the set was done at |
| `sets[].target` | object | yes |   |   |
| `sets[].target.reps` | number or null | yes |   |   |
| `sets[].target.seconds` | number or null | yes |   |   |
| `sets[].target.load` | number or null | yes |   |   |
| `sets[].actual` | object | yes |   |   |
| `sets[].actual.reps` | number or null | yes |   |   |
| `sets[].actual.seconds` | number or null | yes |   |   |
| `sets[].actual.load` | number or null | yes |   |   |
| `sets[].actual.metres` | number or null |   |   | A set of a workout of their own |
| `sets[].rpe` | number or null | yes |   |   |
| `sets[].note` | string or null | yes |   |   |
| `sets[].recordedAs` | string or null | yes |   |   |
| `sets[].recordedByName` | string or null | yes |   |   |
| `sets[].exerciseName` | string or null | yes |   | The exercise's name, as it was when logged |
| `sets[].date` | string or null | yes |   |   |
| `best` | object | yes |   |   |
| `best.load` | number or null | yes |   | Heaviest load in one set |
| `best.reps` | number or null | yes |   | Most reps in one set |
| `best.seconds` | number or null | yes |   | Longest time in one set |
| `best.metres` | number or null |   |   | Furthest in one set, when one had a distance |
| `capped` | boolean | yes |   |   |

### progress

A person's training at a glance: for each exercise they logged, how many sets, the first and last date, and their bests; for each of their assignments, sessions planned, done and skipped; the workouts of their own they finished; and `tally`, the sessions they trained this week (Monday to Sunday, in the business's time zone), the weeks in a row they trained, and their sessions in all. A session counts on the date its sets carry: a planned session's own date, a weekly class's day. Optionally only one assignment (the tally is always all their training). A member reads their own; staff name the person. Worked out over at most 2,000 sets (`capped`). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `assignmentId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exercises` | array of object | yes |   |   |
| `exercises[].id` | string | yes |   |   |
| `exercises[].name` | string or null | yes |   |   |
| `exercises[].sets` | number | yes |   |   |
| `exercises[].first` | string or null | yes |   |   |
| `exercises[].last` | string or null | yes |   |   |
| `exercises[].best` | object | yes |   |   |
| `exercises[].best.load` | number or null | yes |   | Heaviest load in one set |
| `exercises[].best.reps` | number or null | yes |   | Most reps in one set |
| `exercises[].best.seconds` | number or null | yes |   | Longest time in one set |
| `exercises[].best.metres` | number or null |   |   | Furthest in one set, when one had a distance |
| `exercises[].counts` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` |   |   | What a goal on it counts: its heaviest weight, most reps, longest time |
| `assignments` | array of object | yes |   |   |
| `assignments[].id` | string | yes |   |   |
| `assignments[].title` | string or null | yes |   |   |
| `assignments[].sessions` | number | yes |   |   |
| `assignments[].done` | number | yes |   |   |
| `assignments[].skipped` | number | yes |   |   |
| `assignments[].planned` | number | yes |   |   |
| `own` | number |   |   | Workouts of their own they finished |
| `tally` | object | yes |   |   |
| `tally.thisWeek` | number | yes |   | Sessions trained this week, Monday to Sunday |
| `tally.weeksInARow` | number | yes |   | Weeks in a row with a session, up to this week or last week |
| `tally.sessions` | number | yes |   | Sessions trained in all |
| `tally.capped` | boolean | yes |   | Counted over the latest 2,000 sets only: the weeks in a row and the total may be low |
| `capped` | boolean | yes |   |   |

### standing

Where one person stands on each exercise named, from the sets they logged in the last 90 days: the measure (an estimated one-rep max in kilograms for a loaded exercise, worked out from each set by Epley's formula and taken as lifted when the set was one rep; else the most reps in a set, or the longest hold or time in seconds), the latest day's figure with its date, how far it has moved since the first day of the window, the figures day by day for a trend, and the latest days as history with the best marked; and the person's name. Give percents for an exercise to get each as kilograms of the person's best one-rep max of those 90 days (of any time when they logged none in them), to the nearest weight the gym's plates make, as their session shows it. An exercise with no sets in the window has no measure. What the program builder shows beside each exercise of one person's program. Read-only. Staff, and a coach for a client they look after; never a member.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person |
| `exercises` | array of object | yes | at most 60 | The exercises to answer; none answers the person's name alone |
| `exercises[].exerciseId` | string | yes | min length 1, max length 64 |   |
| `exercises[].percents` | array of number |   | at most 20 | Percentages of the one-rep max to answer in kilograms |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `person` | object | yes |   |   |
| `person.id` | string | yes |   |   |
| `person.name` | string or null | yes |   |   |
| `from` | string | yes |   | The first day of the window |
| `exercises` | array of object | yes |   |   |
| `exercises[].exerciseId` | string | yes |   |   |
| `exercises[].measure` | `"oneRepMax"`, `"reps"`, `"seconds"` or null | yes |   | What the figures are; null with no sets in the window |
| `exercises[].latest` | object or null | yes |   |   |
| `exercises[].latest.date` | string | yes |   | The day, YYYY-MM-DD |
| `exercises[].latest.value` | number | yes |   | The day's figure, in the measure's unit |
| `exercises[].latest.reps` | number or null | yes |   | The reps of the set the figure comes from |
| `exercises[].latest.load` | number or null | yes |   | Its load in kilograms |
| `exercises[].latest.seconds` | number or null | yes |   | Its time or hold in seconds |
| `exercises[].latest.tested` | boolean | yes |   | A one-rep max lifted for one rep, not estimated |
| `exercises[].latest.best` | boolean | yes |   | The best day of the window |
| `exercises[].change` | object or null | yes |   | Null with one day only |
| `exercises[].change.by` | number | yes |   | The latest figure less the first, in the measure's unit |
| `exercises[].change.since` | string | yes |   | The first day of the window with a figure |
| `exercises[].trend` | array of number | yes |   | The day's figures, oldest first, the latest last |
| `exercises[].history` | array of object | yes |   | The latest days, newest first |
| `exercises[].history[].date` | string | yes |   | The day, YYYY-MM-DD |
| `exercises[].history[].value` | number | yes |   | The day's figure, in the measure's unit |
| `exercises[].history[].reps` | number or null | yes |   | The reps of the set the figure comes from |
| `exercises[].history[].load` | number or null | yes |   | Its load in kilograms |
| `exercises[].history[].seconds` | number or null | yes |   | Its time or hold in seconds |
| `exercises[].history[].tested` | boolean | yes |   | A one-rep max lifted for one rep, not estimated |
| `exercises[].history[].best` | boolean | yes |   | The best day of the window |
| `exercises[].loads` | array of object | yes |   | Each percent asked for as kilograms; empty without a one-rep max |
| `exercises[].loads[].percent` | number | yes |   |   |
| `exercises[].loads[].kg` | number | yes |   |   |
| `capped` | boolean | yes |   | More sets than were read: a figure may be out of date |

### bankUsage

How many programs use each bank exercise: the working copy of every program this person may read, counted once a program however often it names the exercise. Give exerciseIds for those only; an exercise no program uses is 0. What the bank's list shows beside each exercise. Read-only. Whoever may read the bank: any member of staff, and a coach.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exerciseIds` | array of string |   | at most 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `usage` | array of object | yes |   |   |
| `usage[].exerciseId` | string | yes |   |   |
| `usage[].programs` | number | yes |   |   |
| `capped` | boolean | yes |   | More programs than were read: the counts may be low |

### draft

Draft a program from a brief ("12 weeks of handstand strength, 3 sessions a week") as a working copy for a coach to edit: weeks of sessions of blocks of exercises taken only from the bank, with default sets. The assistant reads the brief with the extract model role when the deployment has AI, and the numbers and words in it otherwise. It never publishes: a person with the publish permission does, after editing. Returns the new program.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `brief` | string | yes | min length 3, max length 2000 |   |
| `title` | string |   | min length 1, max length 200 |   |
| `kind` | `"class"`, `"client"`, `"course"` |   | default `"client"` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `weeks` | number | yes |   |   |
| `sessions` | number | yes |   |   |
| `published` | `false` | yes |   | Always false: a person publishes it |
| `exercises` | array of object | yes |   |   |
| `exercises[].id` | string | yes |   |   |
| `exercises[].name` | string | yes |   |   |

### exercisesUpsert

Add exercises to the bank, or change ones already in it, many at once: what loading a gym's programs starts with, before x.programs.programSave names them. Each is matched by id, or else by its exact name (case, spaces and punctuation aside); a name the bank has twice is a problem, never guessed. Give each its training type (one of ten, with an optional second that is never the same) and one or two body areas. A new exercise left without a measure is measured as its type is (strength: weight and reps; skill: a hold). Only the fields given change. Answers each as made, changed or unchanged; with dryRun, says so and writes nothing. Run it twice with the same input and the second run changes nothing. Example: { exercises: [{ name: "Back squat", type: "strength", area: ["legs"] }] }

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:bank` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exercises` | array of object | yes | at least 1, at most 200 |   |
| `exercises[].id` | string |   | min length 1, max length 64 | The bank exercise to change, by id; left out, matched by name |
| `exercises[].name` | string | yes | min length 1, max length 120 | Its name. Matched case, spaces and punctuation aside; never guessed |
| `exercises[].type` | `"strength"`, `"power"`, `"muscle"`, `"muscularEndurance"`, `"conditioning"`, `"aerobicEndurance"`, `"skill"`, `"mobility"`, `"stability"`, `"recovery"` |   |   | The main kind of training it is: strength, power, muscle, muscularEndurance, conditioning, aerobicEndurance, skill, mobility, stability or recovery |
| `exercises[].secondType` | `"strength"`, `"power"`, `"muscle"`, `"muscularEndurance"`, `"conditioning"`, `"aerobicEndurance"`, `"skill"`, `"mobility"`, `"stability"`, `"recovery"` |   |   | Another kind it also is, never the main one |
| `exercises[].area` | array of `"push"`, `"pull"`, `"legs"`, `"core"`, `"fullBody"` |   | at least 1, at most 2 | What it works, one or two of: push, pull, legs, core, fullBody |
| `exercises[].joints` | array of string |   | at most 10 | The gym's joints and regions for filtering: shoulders, wrists, hips |
| `exercises[].measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"` |   |   | What one set records. A new exercise left without it is measured as its type is |
| `exercises[].theme` | string |   | max length 40 | The gym's own grouping: mobility, handstands |
| `exercises[].level` | `"beginner"`, `"intermediate"`, `"advanced"` |   |   |   |
| `exercises[].equipment` | array of string |   | at most 10 |   |
| `exercises[].video` | string (uri) |   | max length 500 | A link to a demo video |
| `exercises[].cues` | string |   | max length 2000 | The coach's cues, one a line |
| `dryRun` | boolean |   |   | Say what would happen, and write nothing |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exercises` | array of object | yes |   |   |
| `exercises[].name` | string | yes |   |   |
| `exercises[].id` | string or null | yes |   | Its bank id; null on a dry run of a new one |
| `exercises[].outcome` | `"made"`, `"changed"`, `"unchanged"`, `"problem"` | yes |   |   |
| `exercises[].problem` | string |   |   |   |
| `dryRun` | boolean | yes |   |   |

### programSave

Make or change a program from structured data: how an agent loads a coach's program from their document (programs are data; there is no text form). Give the whole program: title, kind (class, client or course), guidance, its phases (the gym's, by name, over runs of weeks; a later week of a phase may repeat its first) and weeks of sessions, numbered by their order (an optional name, a focus, a warm-up or a saved one; a client program may give a day 1 to 7, a class program never), blocks (A, B, … with a kind and its settings, or rounds as a number and as words such as 'About 3-5 rounds') and items (labels as written, A1, B3). An item has exercises for everyone, up to five levels (a level is one exercise, or two to five done together or as alternatives), both, or a progression. Each exercise is a bank exercise by id or exact name, with one entry per set (reps with a range, time, holds, a distance or max; % of best, RPE, tempo, rest; load in kilograms, never on a class program), each side, its target in the coach's own words when the sets cannot say it (rx: 20-30 sec, 4 reps with a 6 sec hold each rep; shown as written), its note (members see it) and a coach's note (they never do). Notes are for coaches only unless marked members: true. A name the bank lacks is a problem, never guessed. With programId it replaces that program; with key it makes one program per key, changed while it holds what was last saved under it, unchanged when the same, and a conflict when edited since. dryRun checks and writes nothing. Always a working copy, which a person publishes. Read it back with x.programs.programGet.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `program` | object | yes |   |   |
| `program.title` | string | yes | min length 1, max length 200 |   |
| `program.kind` | `"class"`, `"client"`, `"course"`, `"online"` | yes |   | class: run in a class type's classes (a person assigns it to the class type); client: one person's own; online (stored and read back as course): done by each person on their own from the day they join, sold as a course |
| `program.theme` | string |   | min length 1, max length 200 |   |
| `program.sessionsPerWeek` | integer |   | ≥ 1, ≤ 7 | Online: sessions a week, which spreads the suggested days |
| `program.where` | `"home"`, `"gym"` |   |   | Online: where it is done |
| `program.startLevel` | `"pick"`, `"test"`, `"first"` |   |   | Online: how a person's starting level on a progression is set: each picks, a test on day 1 (refused until assessments are built), or everyone at level 1 |
| `program.guidance` | string |   | min length 1, max length 5000 | Guidance for coaches on running it; never shown to members |
| `program.weeks` | array of object | yes | at least 1, at most 52 | Its weeks in order, each with its sessions; a program of one repeating week is one week |
| `program.weeks[].label` | string |   | min length 1, max length 60 | Week 1, Deload week |
| `program.weeks[].repeat` | boolean |   |   | Repeats the first week of its phase: no sessions of its own |
| `program.weeks[].sessions` | array of object | yes | at most 14 |   |
| `program.weeks[].sessions[].name` | string |   | min length 1, max length 60 | Its name, after its number: Press day, Pull day. Sessions are numbered by their order in the week |
| `program.weeks[].sessions[].day` | integer |   | ≥ 1, ≤ 7 | A client program only: day of its week, Monday 1 to Sunday 7, which dates the session from the start date. A class program has none: each weekly class runs a session by number |
| `program.weeks[].sessions[].focus` | string |   | min length 1, max length 200 | What the session is about |
| `program.weeks[].sessions[].warmup` | object |   |   |   |
| `program.weeks[].sessions[].warmup.saved` | string |   | min length 1, max length 200 | A saved warm-up, by its id or exact name: reused as it is, no words or exercises here |
| `program.weeks[].sessions[].warmup.text` | string |   | min length 1, max length 1200 | The warm-up's words as written |
| `program.weeks[].sessions[].warmup.exercises` | array of object |   | at most 15 | Bank exercises of the warm-up, with their sets |
| `program.weeks[].sessions[].warmup.exercises[].exercise` | string | yes | min length 1, max length 200 | The bank exercise: its id, or its exact name in the bank (case and punctuation aside). A name the bank does not have is a problem, never guessed: add the exercise to the bank first (record.create on programs.exercise) or use the bank's name for it |
| `program.weeks[].sessions[].warmup.exercises[].sets` | array of object | yes | at least 1, at most 12 | One entry per set. An exercise in a block of 4 rounds has four sets: 4 rounds of 8 reps is four of {"kind":"reps","reps":8} |
| `program.weeks[].sessions[].warmup.exercises[].note` | string |   | min length 1, max length 300 | The coach's words beside the numbers, kept as written and shown to members: knees soft, a video link |
| `program.weeks[].sessions[].warmup.exercises[].rx` | string |   | max length 160 | The target in the coach's own words, shown as written on the gym's TV and to members in place of the sets read out: 20-30 sec, 4 reps with a 6 sec hold each rep, 45 sec easy then 4 x 6 sec hard. Give it whenever the document says more than the sets can (a range of seconds, one rep held longer, parts in a row, 2+1); the sets stay the nearest numbers. Empty text: no target shown (a level that is only a choice of set-up) |
| `program.weeks[].sessions[].warmup.exercises[].eachSide` | boolean |   |   | Done on each side: 8 each side |
| `program.weeks[].sessions[].warmup.exercises[].byRound` | boolean |   |   | In a rounds block: one set a round (R1, R2, R3); left out, one set done each round |
| `program.weeks[].sessions[].warmup.exercises[].coachNote` | string |   | min length 1, max length 600 | For coaches only: never shown to a member or on the TV |
| `program.weeks[].sessions[].blocks` | array of object | yes | at most 10 |   |
| `program.weeks[].sessions[].blocks[].label` | string | yes | min length 1, max length 4 | A, B, …; unique in its session |
| `program.weeks[].sessions[].blocks[].format` | object |   |   | The kind of block and its settings: rounds, everyMinute (EMOM), amrap, intervals (work and rest, Tabata), forTime (optional cap), practice, ladder or deathBy |
| `program.weeks[].sessions[].blocks[].rounds` | integer |   | ≥ 1, ≤ 50 | The number of rounds when the coach gives one number |
| `program.weeks[].sessions[].blocks[].name` | string |   | max length 60 | What the block is, beside its letter: Strength, Skill, Core circuit |
| `program.weeks[].sessions[].blocks[].roundsText` | string |   | min length 1, max length 160 | The rounds as written when they are more than a number (About 3-5 rounds, EMOM 10 min); shown to members |
| `program.weeks[].sessions[].blocks[].loading` | string |   | min length 1, max length 600 | How the load or reps change across the rounds, shown to everyone: Wave loading: Round 1 = 10 reps, Round 2 = 6 reps, Round 3 = 4 reps |
| `program.weeks[].sessions[].blocks[].items` | array of object | yes | at least 1, at most 12 |   |
| `program.weeks[].sessions[].blocks[].items[].label` | string | yes | min length 1, max length 6 | Its label as written (A1, B3, B4: numbers may skip); unique in its block |
| `program.weeks[].sessions[].blocks[].items[].exercises` | array of object |   | at least 1, at most 5 | For everyone: one exercise, or two to five done together. Beside levels: what everyone does whatever level they take |
| `program.weeks[].sessions[].blocks[].items[].levels` | array of object |   | at least 1, at most 5 | Up to five levels, each its own number; a member takes one |
| `program.weeks[].sessions[].blocks[].items[].progression` | object |   |   | A progression's levels instead of exercises: each person does their own level's exercise |
| `program.weeks[].sessions[].blocks[].items[].name` | string |   | min length 1, max length 80 | The movement's name, shown above it |
| `program.weeks[].sessions[].blocks[].items[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].blocks[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].blocks[].notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.weeks[].sessions[].blocks[].notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `program.weeks[].sessions[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.weeks[].sessions[].notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `program.phases` | array of object |   | at most 52 | The program's phases in order, never sharing a week |
| `program.phases[].phase` | string | yes | min length 1, max length 200 | One of the gym's phases, by its id or exact name: Base, Build, Deload |
| `program.phases[].from` | integer | yes | ≥ 1, ≤ 52 | Its first week, 1 the program's first |
| `program.phases[].to` | integer | yes | ≥ 1, ≤ 52 | Its last week |
| `program.notes` | array of object |   | at most 10 | At most ten notes |
| `program.notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `programId` | string |   | min length 1, max length 64 | Change this program; leave out to make one |
| `key` | string |   | min length 1, max length 200 | The program's key in the source (its document's name): one program per key |
| `dryRun` | boolean |   | default `false` | Check only and say what would happen; write nothing |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string or null | yes |   | Null only for a dry run that would make one |
| `title` | string | yes |   |   |
| `weeks` | number | yes |   |   |
| `sessions` | number | yes |   |   |
| `published` | `false` | yes |   | Always false: a person publishes it |
| `outcome` | `"created"`, `"updated"`, `"unchanged"`, `"conflict"`, `"invalid"` | yes |   |   |
| `items` | number | yes |   |   |
| `problems` | array of object | yes |   | What keeps it from being saved, with where it is (a dry run's check) |
| `problems[].path` | string | yes |   |   |
| `problems[].message` | string | yes |   |   |

### programGet

Read a program as data, in the shape x.programs.programSave takes: its title, kind, theme, guidance and weeks of sessions, blocks, items, levels and sets, each exercise by its bank id, with the names of the bank exercises it uses beside it. The working copy, as a coach last saved it, and which version is published. Use it to check a program after saving it, or to change one: read it, change the data, and save it with its programId.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes |   |   |
| `program` | object | yes |   |   |
| `program.title` | string | yes | min length 1, max length 200 |   |
| `program.kind` | `"class"`, `"client"`, `"course"`, `"online"` | yes |   | class: run in a class type's classes (a person assigns it to the class type); client: one person's own; online (stored and read back as course): done by each person on their own from the day they join, sold as a course |
| `program.theme` | string |   | min length 1, max length 200 |   |
| `program.sessionsPerWeek` | integer |   | ≥ 1, ≤ 7 | Online: sessions a week, which spreads the suggested days |
| `program.where` | `"home"`, `"gym"` |   |   | Online: where it is done |
| `program.startLevel` | `"pick"`, `"test"`, `"first"` |   |   | Online: how a person's starting level on a progression is set: each picks, a test on day 1 (refused until assessments are built), or everyone at level 1 |
| `program.guidance` | string |   | min length 1, max length 5000 | Guidance for coaches on running it; never shown to members |
| `program.weeks` | array of object | yes | at least 1, at most 52 | Its weeks in order, each with its sessions; a program of one repeating week is one week |
| `program.weeks[].label` | string |   | min length 1, max length 60 | Week 1, Deload week |
| `program.weeks[].repeat` | boolean |   |   | Repeats the first week of its phase: no sessions of its own |
| `program.weeks[].sessions` | array of object | yes | at most 14 |   |
| `program.weeks[].sessions[].name` | string |   | min length 1, max length 60 | Its name, after its number: Press day, Pull day. Sessions are numbered by their order in the week |
| `program.weeks[].sessions[].day` | integer |   | ≥ 1, ≤ 7 | A client program only: day of its week, Monday 1 to Sunday 7, which dates the session from the start date. A class program has none: each weekly class runs a session by number |
| `program.weeks[].sessions[].focus` | string |   | min length 1, max length 200 | What the session is about |
| `program.weeks[].sessions[].warmup` | object |   |   |   |
| `program.weeks[].sessions[].warmup.saved` | string |   | min length 1, max length 200 | A saved warm-up, by its id or exact name: reused as it is, no words or exercises here |
| `program.weeks[].sessions[].warmup.text` | string |   | min length 1, max length 1200 | The warm-up's words as written |
| `program.weeks[].sessions[].warmup.exercises` | array of object |   | at most 15 | Bank exercises of the warm-up, with their sets |
| `program.weeks[].sessions[].warmup.exercises[].exercise` | string | yes | min length 1, max length 200 | The bank exercise: its id, or its exact name in the bank (case and punctuation aside). A name the bank does not have is a problem, never guessed: add the exercise to the bank first (record.create on programs.exercise) or use the bank's name for it |
| `program.weeks[].sessions[].warmup.exercises[].sets` | array of object | yes | at least 1, at most 12 | One entry per set. An exercise in a block of 4 rounds has four sets: 4 rounds of 8 reps is four of {"kind":"reps","reps":8} |
| `program.weeks[].sessions[].warmup.exercises[].note` | string |   | min length 1, max length 300 | The coach's words beside the numbers, kept as written and shown to members: knees soft, a video link |
| `program.weeks[].sessions[].warmup.exercises[].rx` | string |   | max length 160 | The target in the coach's own words, shown as written on the gym's TV and to members in place of the sets read out: 20-30 sec, 4 reps with a 6 sec hold each rep, 45 sec easy then 4 x 6 sec hard. Give it whenever the document says more than the sets can (a range of seconds, one rep held longer, parts in a row, 2+1); the sets stay the nearest numbers. Empty text: no target shown (a level that is only a choice of set-up) |
| `program.weeks[].sessions[].warmup.exercises[].eachSide` | boolean |   |   | Done on each side: 8 each side |
| `program.weeks[].sessions[].warmup.exercises[].byRound` | boolean |   |   | In a rounds block: one set a round (R1, R2, R3); left out, one set done each round |
| `program.weeks[].sessions[].warmup.exercises[].coachNote` | string |   | min length 1, max length 600 | For coaches only: never shown to a member or on the TV |
| `program.weeks[].sessions[].blocks` | array of object | yes | at most 10 |   |
| `program.weeks[].sessions[].blocks[].label` | string | yes | min length 1, max length 4 | A, B, …; unique in its session |
| `program.weeks[].sessions[].blocks[].format` | object |   |   | The kind of block and its settings: rounds, everyMinute (EMOM), amrap, intervals (work and rest, Tabata), forTime (optional cap), practice, ladder or deathBy |
| `program.weeks[].sessions[].blocks[].rounds` | integer |   | ≥ 1, ≤ 50 | The number of rounds when the coach gives one number |
| `program.weeks[].sessions[].blocks[].name` | string |   | max length 60 | What the block is, beside its letter: Strength, Skill, Core circuit |
| `program.weeks[].sessions[].blocks[].roundsText` | string |   | min length 1, max length 160 | The rounds as written when they are more than a number (About 3-5 rounds, EMOM 10 min); shown to members |
| `program.weeks[].sessions[].blocks[].loading` | string |   | min length 1, max length 600 | How the load or reps change across the rounds, shown to everyone: Wave loading: Round 1 = 10 reps, Round 2 = 6 reps, Round 3 = 4 reps |
| `program.weeks[].sessions[].blocks[].items` | array of object | yes | at least 1, at most 12 |   |
| `program.weeks[].sessions[].blocks[].items[].label` | string | yes | min length 1, max length 6 | Its label as written (A1, B3, B4: numbers may skip); unique in its block |
| `program.weeks[].sessions[].blocks[].items[].exercises` | array of object |   | at least 1, at most 5 | For everyone: one exercise, or two to five done together. Beside levels: what everyone does whatever level they take |
| `program.weeks[].sessions[].blocks[].items[].levels` | array of object |   | at least 1, at most 5 | Up to five levels, each its own number; a member takes one |
| `program.weeks[].sessions[].blocks[].items[].progression` | object |   |   | A progression's levels instead of exercises: each person does their own level's exercise |
| `program.weeks[].sessions[].blocks[].items[].name` | string |   | min length 1, max length 80 | The movement's name, shown above it |
| `program.weeks[].sessions[].blocks[].items[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].blocks[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].blocks[].notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.weeks[].sessions[].blocks[].notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `program.weeks[].sessions[].notes` | array of object |   | at most 10 | At most ten notes |
| `program.weeks[].sessions[].notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.weeks[].sessions[].notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `program.phases` | array of object |   | at most 52 | The program's phases in order, never sharing a week |
| `program.phases[].phase` | string | yes | min length 1, max length 200 | One of the gym's phases, by its id or exact name: Base, Build, Deload |
| `program.phases[].from` | integer | yes | ≥ 1, ≤ 52 | Its first week, 1 the program's first |
| `program.phases[].to` | integer | yes | ≥ 1, ≤ 52 | Its last week |
| `program.notes` | array of object |   | at most 10 | At most ten notes |
| `program.notes[].text` | string | yes | min length 1, max length 800 |   |
| `program.notes[].members` | boolean |   |   | true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV |
| `exercises` | array of object | yes |   | The bank exercises it uses, by id |
| `exercises[].id` | string | yes |   |   |
| `exercises[].name` | string | yes |   |   |
| `publishedVersion` | number or null | yes |   | The published version, or null if none |
| `key` | string or null | yes |   | The key it was saved under, if any |

### screenClass

A class's program on a screen on the wall: with no class type, the class types with a class session on the date (to pick from); with one, its session that day as pages (the warm-up, then each block) and the page showing. A class type running its queue's program (stage 93 step 20) shows the session the weekly class names (seriesId), or else the first session its classes run that day. Only notes written for everyone; a coach's notes never. Called by a screen showing it, with exactly these arguments.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `programs:screen` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The business's date (the screen's today); left out, the gym's day |
| `classTypeId` | string |   | min length 1, max length 64 | The class type; left out, the screen's list of them |
| `seriesId` | string |   | min length 1, max length 64 | The weekly class (bookings.series) on now: its session |
| `page` | integer |   | ≥ 0, ≤ 40, default `0` | The page showing: 0 is the first |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `classTypes` | array of object | yes |   | The class types with a class session on the date |
| `classTypes[].id` | string | yes |   |   |
| `classTypes[].name` | string | yes |   |   |
| `session` | object or null | yes |   |   |
| `session.classTypeId` | string | yes |   |   |
| `session.classTypeName` | string or null | yes |   |   |
| `session.name` | string or null | yes |   |   |
| `session.label` | string | yes |   | Handstands 1 · Press day; Bodyweight for one a week |
| `session.focus` | string or null | yes |   |   |
| `session.programTitle` | string or null | yes |   |   |
| `session.notes` | array of string | yes |   |   |
| `session.pages` | array of object | yes |   |   |
| `session.pages[].label` | string | yes |   | Warm-up, or the block's label |
| `session.pages[].warmup` | boolean | yes |   |   |
| `session.pages[].rounds` | string or null | yes |   | The rounds as the coach wrote them: About 3-5 rounds |
| `session.pages[].roundsNote` | string or null | yes |   | What follows the rounds: if time allows |
| `session.pages[].loading` | object or null | yes |   | Loading across rounds, when written as Round 1 = 10 reps, … |
| `session.pages[].loading.title` | string | yes |   |   |
| `session.pages[].loading.rounds` | array of object | yes |   |   |
| `session.pages[].loading.rounds[].round` | number | yes |   |   |
| `session.pages[].loading.rounds[].count` | string | yes |   |   |
| `session.pages[].loading.rounds[].unit` | string | yes |   |   |
| `session.pages[].loading.note` | string | yes |   |   |
| `session.pages[].loadingText` | string or null | yes |   | Loading as written, when it is not round by round |
| `session.pages[].text` | string or null | yes |   | A warm-up's words |
| `session.pages[].drills` | array of object | yes |   | A warm-up's exercises |
| `session.pages[].drills[].name` | string | yes |   |   |
| `session.pages[].drills[].rx` | string | yes |   | The target, tidied for the wall: 20–30 sec · knees soft |
| `session.pages[].drills[].tempo` | string | yes |   |   |
| `session.pages[].drills[].note` | string | yes |   |   |
| `session.pages[].groups` | array of object | yes |   |   |
| `session.pages[].groups[].kind` | `"all"`, `"levels"` | yes |   |   |
| `session.pages[].groups[].movements` | array of object | yes |   |   |
| `session.pages[].groups[].movements[].label` | string | yes |   |   |
| `session.pages[].groups[].movements[].name` | string | yes |   | The movement's own name, or empty |
| `session.pages[].groups[].movements[].kind` | `"all"`, `"levels"`, `"setup"` | yes |   | setup: for everyone, its levels only a choice of set-up, drawn inside its ALL lane |
| `session.pages[].groups[].movements[].everyone` | array of object | yes |   | Done by everyone (an ALL movement, or beside the levels) |
| `session.pages[].groups[].movements[].everyone[].name` | string | yes |   |   |
| `session.pages[].groups[].movements[].everyone[].rx` | string | yes |   | The target, tidied for the wall: 20–30 sec · knees soft |
| `session.pages[].groups[].movements[].everyone[].tempo` | string | yes |   |   |
| `session.pages[].groups[].movements[].everyone[].note` | string | yes |   |   |
| `session.pages[].groups[].movements[].levels` | array of object | yes |   |   |
| `session.pages[].groups[].movements[].levels[].level` | number | yes |   |   |
| `session.pages[].groups[].movements[].levels[].exercises` | array of object | yes |   | The exercise, or those done together |
| `session.pages[].groups[].movements[].levels[].alternatives` | array of object | yes |   | Another choice at the level |
| `session.pages[].groups[].movements[].levels[].notes` | array of string | yes |   |   |
| `session.pages[].groups[].movements[].notes` | array of string | yes |   |   |
| `session.pages[].groups[].rows` | array of object | yes |   |   |
| `session.pages[].groups[].rows[].level` | number |   |   |   |
| `session.pages[].groups[].rows[].gap` | array of number |   |   |   |
| `session.pages[].notes` | array of string | yes |   | Notes written for everyone in the class |
| `page` | number | yes |   |   |

### progressionWrite

Make a progression, or change one: a name and its levels in order, 2 to 12, each an exercise of the bank (front lever: tuck, advanced tuck, straddle, full). Level 1 is the first. Each exercise is named by its bank id or its exact bank name (case, spaces and punctuation aside); a name the bank does not have, or has twice, is refused, never guessed: add it first with x.programs.exercisesUpsert. With id it changes that progression; without, a progression of the same name is changed rather than made twice. A program item names it next, through x.programs.programSave. Example: { name: "Front lever", levels: [{ exercise: "Tuck front lever", moveOn: "3 x 10 s" }, { exercise: "Straddle front lever" }] }

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:bank` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | The progression to change |
| `name` | string | yes | min length 1, max length 120 |   |
| `description` | string |   | max length 2000 |   |
| `levels` | array of object | yes | at least 2, at most 12 |   |
| `levels[].exercise` | string | yes | min length 1, max length 200 | The level's bank exercise: its id, or its exact name (case and punctuation aside) |
| `levels[].label` | string |   | min length 1, max length 60 | Its own name, if not the exercise's |
| `levels[].moveOn` | string |   | min length 1, max length 200 | The standard to move up from it: 3 x 10 s clean |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes |   |   |
| `outcome` | `"made"`, `"changed"`, `"unchanged"` | yes |   |   |

### levelSet

Set a person's level on a progression, their starting level included: a coach's to set, at any level of it. Writes a move (who, from, to) the coaches see. Returns the position.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `progressionId` | string | yes | min length 1, max length 64 |   |
| `level` | integer | yes | ≥ 1, ≤ 12 | The level, 1 the progression's first |
| `note` | string |   | max length 300 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes |   |   |
| `progressionName` | string or null | yes |   |   |
| `level` | number | yes |   |   |
| `levels` | number | yes |   | How many levels the progression has |
| `exerciseId` | string or null | yes |   | The bank exercise at this level |
| `changedByName` | string or null | yes |   |   |
| `changedAt` | string or null | yes |   |   |

### levelMove

Move a person up one level on a progression, or down one. A member moves only their own: up one, or back down one to undo their own last move up. A coach moves anyone's up or down one (x.programs.levelSet sets any level). The starting level is the coach's to set: with none set, nobody moves it. Writes a move the coaches see. Returns the position.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes | min length 1, max length 64 |   |
| `direction` | `"up"`, `"down"` | yes |   |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes |   |   |
| `progressionName` | string or null | yes |   |   |
| `level` | number | yes |   |   |
| `levels` | number | yes |   | How many levels the progression has |
| `exerciseId` | string or null | yes |   | The bank exercise at this level |
| `changedByName` | string or null | yes |   |   |
| `changedAt` | string or null | yes |   |   |

### levels

A person's levels on their progressions, each with its history of moves, newest first. A member reads their own; staff name the person. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `progressionId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `positions` | array of object | yes |   |   |
| `positions[].progressionId` | string | yes |   |   |
| `positions[].progressionName` | string or null | yes |   |   |
| `positions[].level` | number | yes |   |   |
| `positions[].levels` | number | yes |   | How many levels the progression has |
| `positions[].exerciseId` | string or null | yes |   | The bank exercise at this level |
| `positions[].changedByName` | string or null | yes |   |   |
| `positions[].changedAt` | string or null | yes |   |   |
| `positions[].moves` | array of object | yes |   |   |
| `positions[].moves[].id` | string | yes |   |   |
| `positions[].moves[].progressionId` | string or null | yes |   |   |
| `positions[].moves[].from` | number or null | yes |   |   |
| `positions[].moves[].to` | number or null | yes |   |   |
| `positions[].moves[].byName` | string or null | yes |   |   |
| `positions[].moves[].byRole` | string or null | yes |   |   |
| `positions[].moves[].reason` | string or null | yes |   |   |
| `positions[].moves[].note` | string or null | yes |   |   |
| `positions[].moves[].at` | string or null | yes |   |   |

### levelCounts

For a program item that names a progression: where its people are. A class program: how many of the people of its class types (those who logged a set on one of their latest 400 sessions) are at each level, and how many have no level set. An online program: the same for the people it is assigned to. A person's program: each person it is assigned to or was written for, with their level and when they reached it. A class program counts the class it was written for too. Staff only. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 |   |
| `progressionId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"class"`, `"online"`, `"personal"` | yes |   |   |
| `progression` | object | yes |   |   |
| `progression.id` | string | yes |   |   |
| `progression.name` | string | yes |   |   |
| `progression.levels` | array of object | yes |   |   |
| `progression.levels[].level` | number | yes |   |   |
| `progression.levels[].exerciseId` | string | yes |   |   |
| `counts` | array of object | yes |   | A class program: people at each level (levels with none included) |
| `counts[].level` | number | yes |   |   |
| `counts[].people` | number | yes |   |   |
| `notSet` | number | yes |   | A class program: its people with no level set |
| `people` | array of object | yes |   | A person's program: each person it is assigned to |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string or null | yes |   |   |
| `people[].level` | number or null | yes |   |   |
| `people[].since` | string or null | yes |   | When they reached it |

### levelPick

Pick a starting level on a progression, from its levels' videos and standards (read with x.programs.levels and the bank): once, only on a progression an online program assigned to the person names, and only where that program has each person pick. A level already set is moved with x.programs.levelMove. Writes a move. Returns the position.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes | min length 1, max length 64 |   |
| `level` | integer | yes | ≥ 1, ≤ 12 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `progressionId` | string | yes |   |   |
| `progressionName` | string or null | yes |   |   |
| `level` | number | yes |   |   |
| `levels` | number | yes |   | How many levels the progression has |
| `exerciseId` | string or null | yes |   | The bank exercise at this level |
| `changedByName` | string or null | yes |   |   |
| `changedAt` | string or null | yes |   |   |

### programCopy

Start a program from another (decision 39): a working copy of it, with its layout and set-up, that names the program it was copied from. With library, the copy is put in the program library under its title. A class program with a weekday or a load is refused. Returns the copy, never published: a person publishes it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 | The program to start from |
| `title` | string |   | min length 1, max length 200 | Left out: the same title |
| `library` | boolean |   | default `false` | Put the copy in the program library |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `copiedFrom` | string | yes |   |   |

### classQueue

A class type's programs (stage 93 step 20): its queue of class programs, each from a start week (the current one first, then those to come), the program running on the date and its week, and each weekly class of the timetable with the session number it runs, saying which run no session because the week has no such number. With nothing running, `current` is null: the classes run without a program. Set a weekly class's number with record.update on bookings.series, field programs.sessionNumber (empty runs 1). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classTypeId` | string | yes | min length 1, max length 64 |   |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day the current program is read for; default today, the gym's day |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `classTypeName` | string or null | yes |   |   |
| `current` | object or null | yes |   |   |
| `current.assignmentId` | string | yes |   |   |
| `current.programId` | string or null | yes |   |   |
| `current.title` | string or null | yes |   |   |
| `current.programVersion` | number or null | yes |   |   |
| `current.startDate` | string | yes |   |   |
| `current.endDate` | string or null | yes |   |   |
| `current.weeks` | number or null | yes |   | Weeks it runs, from its start date to its end |
| `current.state` | string or null | yes |   |   |
| `week` | number or null | yes |   | The current program's week on the date, 1 the first |
| `sessionsInWeek` | number | yes |   | Sessions the current week has, numbered 1 to this |
| `queue` | array of object | yes |   | Running or to come, by start date |
| `queue[].assignmentId` | string | yes |   |   |
| `queue[].programId` | string or null | yes |   |   |
| `queue[].title` | string or null | yes |   |   |
| `queue[].programVersion` | number or null | yes |   |   |
| `queue[].startDate` | string | yes |   |   |
| `queue[].endDate` | string or null | yes |   |   |
| `queue[].weeks` | number or null | yes |   | Weeks it runs, from its start date to its end |
| `queue[].state` | string or null | yes |   |   |
| `series` | array of object | yes |   |   |
| `series[].seriesId` | string | yes |   |   |
| `series[].title` | string or null | yes |   |   |
| `series[].weekdays` | array of string | yes |   |   |
| `series[].time` | string or null | yes |   |   |
| `series[].number` | number | yes |   | The session it runs (1 when it names none) |
| `series[].named` | boolean | yes |   | Its number is set, not the default 1 |
| `series[].runs` | boolean | yes |   | The current week has that session |
| `missing` | array of object | yes |   | Weekly classes whose number the current week lacks: they run no session |
| `missing[].seriesId` | string | yes |   |   |
| `missing[].title` | string or null | yes |   |   |
| `missing[].number` | number | yes |   |   |

### classMove

The one-off move of live class programs to numbered sessions (stage 93 decision 45, ADR 1290). For each class program still written with weekdays: its working copy's weeks have their sessions numbered in weekday order (Tuesday 1, Thursday 2, Saturday 3) and their weekdays dropped, and each weekly class of its class type is set to the number its weekdays' session became. A dry run by default: it says what it would do, writes nothing, and names what a person settles (a weekly class on days that became different numbers, a week numbered differently from week 1, kilograms a class program no longer carries). Run with dryRun false to write it; then a person checks the working copy, publishes it, and queues it for the class type (x.programs.assign). Running it again changes nothing.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string |   | min length 1, max length 64 | One program; left out, every class program |
| `dryRun` | boolean |   | default `true` | Say what would happen; write nothing (default) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `dryRun` | boolean | yes |   |   |
| `programs` | array of object | yes |   |   |
| `programs[].programId` | string | yes |   |   |
| `programs[].title` | string or null | yes |   |   |
| `programs[].classTypeId` | string or null | yes |   |   |
| `programs[].moved` | boolean | yes |   | Numbered by this run (false on a dry run, or when it already was) |
| `programs[].alreadyNumbered` | boolean | yes |   |   |
| `programs[].numbers` | array of object | yes |   | Week 1's weekdays and the numbers they became |
| `programs[].numbers[].weekday` | string | yes |   |   |
| `programs[].numbers[].number` | number | yes |   |   |
| `programs[].weeksNumberedDifferently` | array of number | yes |   |   |
| `programs[].series` | array of object | yes |   |   |
| `programs[].series[].seriesId` | string | yes |   |   |
| `programs[].series[].title` | string or null | yes |   |   |
| `programs[].series[].weekdays` | array of string | yes |   |   |
| `programs[].series[].from` | number or null | yes |   | The number it names now (empty runs 1) |
| `programs[].series[].to` | number or null | yes |   | The number it should run; null: a person settles it |
| `programs[].series[].problem` | string or null | yes |   |   |
| `programs[].toCheck` | array of string | yes |   | What a person checks before publishing |

### phaseList

The gym's phases (Base, Build, Peak, Deload, Test and its own), each with its name, colour, what it is for and how many programs' working copies use it. Change one with record.update on programs.phase (it changes in every program), add one with record.create, and delete one with x.programs.phaseDelete. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `phases` | array of object | yes |   |   |
| `phases[].id` | string | yes |   |   |
| `phases[].name` | string | yes |   |   |
| `phases[].colour` | string or null | yes |   |   |
| `phases[].purpose` | string or null | yes |   |   |
| `phases[].programs` | number | yes |   | Programs whose working copy uses it |

### phaseDelete

Make ready to delete one of the gym's phases (decision 47). One that programs use needs the phase that replaces it (replacementId): every working copy using it then names the replacement. It deletes nothing itself: delete the phase it names (deletePhaseId) with record.delete on programs.phase, which puts it in the Trash; the host refuses that delete while a program's working copy, or a published version still in use, names it. Refused before it writes anything, naming the programs, when a published version in use names it (reason `published`: programs to change and publish again, `publishAgain`, and programs whose classes or people still run an older version, `running`), and when it is in use and no replacement is given. The phase keeps its replacement: restoring an old version that names it names the replacement.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `phaseId` | string | yes | min length 1, max length 64 |   |
| `replacementId` | string |   | min length 1, max length 64 | The phase that takes its place in every program |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deletePhaseId` | string | yes |   | The phase to delete now, with record.delete: no working copy names it |
| `programs` | array of object | yes |   |   |
| `programs[].programId` | string | yes |   |   |
| `programs[].title` | string or null | yes |   |   |
| `replacementId` | string or null | yes |   |   |

### librarySave

Save a block or a whole session of a program to the gym's library, to add to any program later. With no answer, when the library already has one of that kind with the same name (or, failing that, the same exercises), nothing is saved and it is returned as `same` with `identical` saying whether it is written the same: the caller then uses that one (adds its blocks to the program; no call needed), updates it (answer "update" with its itemId: its blocks are replaced, its name kept), or saves beside it (answer "new", under a name the library does not have; a taken name is returned as `nameTaken`). Changing the library changes no program: what was added from it is that program's own. Kilograms are kept as written. Example: { kind: "block", name: "Core finisher", blocks: [{ label: "A", items: [...] }] }

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"block"`, `"session"` | yes |   |   |
| `name` | string | yes | min length 1, max length 120 |   |
| `blocks` | array of map of any | yes | at least 1, at most 10 | One block for a block; a session's blocks for a session |
| `answer` | `"update"`, `"new"` |   |   | What to do when the library already has it; left out, it is asked |
| `itemId` | string |   | min length 1, max length 64 | The library item to update (answer "update") |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `outcome` | `"saved"`, `"updated"`, `"same"`, `"nameTaken"` | yes |   |   |
| `item` | object or null | yes |   | The item saved or updated |
| `item.id` | string | yes |   |   |
| `item.kind` | `"block"`, `"session"` | yes |   |   |
| `item.name` | string | yes |   |   |
| `item.blocks` | array of map of any | yes |   | Its blocks, written as a program's |
| `item.savedByName` | string or null | yes |   |   |
| `same` | object or null | yes |   | The library's item it already is |
| `same.id` | string | yes |   |   |
| `same.kind` | `"block"`, `"session"` | yes |   |   |
| `same.name` | string | yes |   |   |
| `same.blocks` | array of map of any | yes |   | Its blocks, written as a program's |
| `same.savedByName` | string or null | yes |   |   |
| `identical` | boolean | yes |   | `same` is written the same, set for set |

### libraryFind

What can be added to a session of a program, found by what is typed: the library's blocks and sessions, the sessions written in programs (those of the program asked about first among what matches as well, its open session left out), and the bank's exercises. Matches a name that starts with the words, then a name (or, for a session, whose program it is) that has them, then one with such a block or exercise inside. With nothing typed: everything but the exercises. Each comes with the blocks adding it would put in; the caller adds them to its working copy, where they are that program's own. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string |   | max length 80, default `""` |   |
| `programId` | string |   | min length 1, max length 64 | The program being written: its other sessions come first |
| `week` | integer |   | ≥ 1, ≤ 52 | The open session's written week |
| `session` | integer |   | ≥ 1, ≤ 14 | The open session's number |
| `limit` | integer |   | ≥ 1, ≤ 100, default `40` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `results` | array of object | yes |   |   |
| `results[].id` | string | yes |   | Unique in the answer |
| `results[].type` | `"block"`, `"session"`, `"exercise"` | yes |   |   |
| `results[].from` | `"library"`, `"program"`, `"bank"` | yes |   | The library, a session written in a program, or the exercise bank |
| `results[].own` | boolean | yes |   | A session of the program asked about |
| `results[].name` | string | yes |   |   |
| `results[].about` | string or null | yes |   | A library item's exercises; whose program a session is from; null otherwise |
| `results[].blocks` | array of map of any | yes |   | What adding it puts in the session; none for an exercise |
| `results[].exercise` | object or null | yes |   | The bank exercise, for an exercise |
| `results[].exercise.id` | string | yes |   |   |
| `results[].exercise.name` | string | yes |   |   |
| `results[].exercise.measure` | string or null | yes |   |   |

### classNext

Add a class's next program to its queue from a start week (a Monday): a new program with the name given (title; 8 weeks unless weeks says otherwise, in the gym's first phase, with as many sessions a week as the class's last program), or one already written (programId: used as it is when it is this class's own and in no queue, otherwise a copy made for this class of its published version (of its working copy when it was never published), which does not follow its original; refused when it has a weekday or a load). A class has one program at a time: one that starts the same week is refused, and so is one that starts before this week; one still running that week is ended the week before only with cutShort; and the new one ends the day before a later one starts. A program not yet published waits in the queue with no sessions, and its classes run none, until it is published and x.programs.classRefresh is called. Returns what x.programs.classUnqueue needs to take it back.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:assign` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classTypeId` | string | yes | min length 1, max length 64 |   |
| `startDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `programId` | string |   | min length 1, max length 64 | A class program already written |
| `title` | string |   | min length 1, max length 200 | A new program's name |
| `weeks` | integer |   | ≥ 1, ≤ 52, default `8` | A new program's length |
| `cutShort` | boolean |   |   | End the program running then the week before this one starts |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `assignmentId` | string | yes |   |   |
| `programId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `startDate` | string | yes |   |   |
| `endDate` | string | yes |   |   |
| `weeks` | number | yes |   |   |
| `published` | boolean | yes |   | It has a published version, and its sessions are made |
| `sessions` | number | yes |   |   |
| `madeProgram` | boolean | yes |   | The program was made by this call: new, or a copy |
| `shortened` | object or null | yes |   | The program cutShort ended early |
| `shortened.assignmentId` | string | yes |   |   |
| `shortened.title` | string or null | yes |   |   |
| `shortened.endDate` | string | yes |   |   |
| `shortened.was` | string or null | yes |   | Its last day before |

### classRefresh

Bring a class program's place in its class's queue up to its published version: called after publishing it. For each queue entry of the program that is running or to come, the sessions of this week and the weeks after are rewritten from the published version (made where there were none), the weeks already run are left as they were, and its last day follows the program's length, never past the day before the next program starts. An entry already on that version is not rewritten. Returns each entry it brought up to date, and the sessions of weeks to come that the new version no longer has (staleSessionIds), also for an entry already on it, so a call again finishes deletes that failed: it deletes nothing itself, so delete each with record.delete.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:assign` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programVersion` | number or null | yes |   | The published version; null when none |
| `refreshed` | array of object | yes |   |   |
| `refreshed[].assignmentId` | string | yes |   |   |
| `refreshed[].classTypeId` | string or null | yes |   |   |
| `refreshed[].fromWeek` | number | yes |   | The first week rewritten |
| `refreshed[].sessions` | number | yes |   |   |
| `refreshed[].endDate` | string | yes |   |   |
| `staleSessionIds` | array of string | yes |   | Sessions of weeks to come the new version no longer has: delete each |

### classUnqueue

Take a program that has not started out of its class's queue: the way back from x.programs.classNext. Its queue entry is cancelled, so no class runs its sessions. With restore, the program that was cut short for it gets its last day back. It deletes nothing itself: it answers with the sessions to delete (staleSessionIds) and, with removeProgram, the program when it has never been published and is in no other queue (removableProgramId); delete each with record.delete. Refused once its first week has begun, unless it was never published (it has made no sessions): a program that has started is ended, not taken back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:assign` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `assignmentId` | string | yes | min length 1, max length 64 |   |
| `restore` | object |   |   | The program cut short for it, and the last day it had |
| `restore.assignmentId` | string | yes | min length 1, max length 64 |   |
| `restore.endDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `removeProgram` | boolean |   | default `false` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |
| `staleSessionIds` | array of string | yes |   | Its sessions, which no class runs any more: delete each |
| `removableProgramId` | string or null | yes |   | The program, when removeProgram was asked and nothing else uses it: delete it |
| `restored` | boolean | yes |   |   |

### clients

The gym's clients as a coach reads them: each one's people, training days, the program they are on today with the week it is in, the programs lined up after it, and the first session nobody has done yet. With clientId, that client alone, with every session of the program they are on (sessions): each person's state, and the day it was marked. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `clientId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `clients` | array of object | yes |   |   |
| `clients[].id` | string | yes |   |   |
| `clients[].name` | string | yes |   |   |
| `clients[].people` | array of object | yes |   |   |
| `clients[].people[].id` | string | yes |   |   |
| `clients[].people[].name` | string or null | yes |   |   |
| `clients[].days` | array of number | yes |   | Training days, 1 Monday to 7 Sunday |
| `clients[].sessionsPerWeek` | number or null | yes |   |   |
| `clients[].now` | object or null | yes |   | The program they are on today |
| `clients[].now.programId` | string | yes |   |   |
| `clients[].now.title` | string | yes |   |   |
| `clients[].now.startDate` | string | yes |   |   |
| `clients[].now.endDate` | string or null | yes |   |   |
| `clients[].now.weeks` | number | yes |   |   |
| `clients[].now.week` | number or null | yes |   | The week of it today is in; null before it starts |
| `clients[].next` | array of object | yes |   | Programs lined up after it, the earliest first |
| `clients[].next[].programId` | string | yes |   |   |
| `clients[].next[].title` | string | yes |   |   |
| `clients[].next[].startDate` | string | yes |   |   |
| `clients[].next[].endDate` | string or null | yes |   |   |
| `clients[].next[].weeks` | number | yes |   |   |
| `clients[].next[].week` | number or null | yes |   | The week of it today is in; null before it starts |
| `clients[].upNext` | object or null | yes |   | The first session nobody has done yet |
| `clients[].upNext.week` | number | yes |   |   |
| `clients[].upNext.position` | number | yes |   | Its place in its week, from 0 |
| `clients[].upNext.number` | number or null | yes |   |   |
| `clients[].upNext.name` | string or null | yes |   | The session's own name, when it has one |
| `clients[].upNext.date` | string or null | yes |   | The day it falls on; null when done in order |
| `clients[].upNext.people` | array of object | yes |   | Each person's, in the client's order |
| `clients[].upNext.people[].personId` | string | yes |   |   |
| `clients[].upNext.people[].state` | string | yes |   | planned, done or skipped |
| `clients[].upNext.people[].on` | string or null | yes |   | The day it was marked |
| `clients[].sessions` | array of object |   |   |   |
| `clients[].sessions[].week` | number | yes |   |   |
| `clients[].sessions[].position` | number | yes |   | Its place in its week, from 0 |
| `clients[].sessions[].number` | number or null | yes |   |   |
| `clients[].sessions[].name` | string or null | yes |   | The session's own name, when it has one |
| `clients[].sessions[].date` | string or null | yes |   | The day it falls on; null when done in order |
| `clients[].sessions[].people` | array of object | yes |   | Each person's, in the client's order |
| `clients[].sessions[].people[].personId` | string | yes |   |   |
| `clients[].sessions[].people[].state` | string | yes |   | planned, done or skipped |
| `clients[].sessions[].people[].on` | string or null | yes |   | The day it was marked |

### clientProgram

Start a client's program, or line up their next one, from the week of a start date: a new program with the name given (title; 6 weeks unless weeks says otherwise, with as many sessions a week as the client's days, or sessionsPerWeek), or one already written (programId: used as it is when it is this client's own and nobody is on it, otherwise a copy made for this client, which does not follow its original). Each person of the client gets its sessions, on the client's training days or, with none, numbered and done in order. It needs no publishing: the sessions follow the program as it is changed (x.programs.clientRefresh). Left out, the start is the Monday after the client's last program ends. A program of theirs still running that week ends the day before, and its sessions from then on that are not done are named (staleSessionIds): delete each with record.delete. One that starts the same week is refused. Returns what x.programs.clientUndo needs to take it back.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `clientId` | string | yes | min length 1, max length 64 |   |
| `startDate` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Any day of its first week; left out, after the last |
| `programId` | string |   | min length 1, max length 64 | A program already written, to use or start from |
| `title` | string |   | min length 1, max length 200 | A new program's name |
| `weeks` | integer |   | ≥ 1, ≤ 52, default `6` | A new program's length |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `startDate` | string | yes |   |   |
| `endDate` | string | yes |   |   |
| `weeks` | number | yes |   |   |
| `madeProgram` | boolean | yes |   | The program was made by this call: new, or a copy |
| `assignmentIds` | array of string | yes |   | One for each person of the client |
| `sessions` | number | yes |   | Sessions made, for all its people |
| `shortened` | array of object | yes |   | The program each person was on, ended the day before this one starts |
| `shortened[].assignmentId` | string | yes |   |   |
| `shortened[].endDate` | string | yes |   |   |
| `shortened[].was` | string or null | yes |   |   |
| `staleSessionIds` | array of string | yes |   | Sessions of the program cut short that will not be done: delete each |

### clientRefresh

Bring a client's sessions up to their program as it is written now, and to their training days: called after the program is saved (programId) or the client's days are changed (clientId). For each person on it, the sessions not yet done take the program's plan, name and the client's day (numbered and done in order when the client has no set days); sessions the program gained are made; a session done or skipped is left as it was. The program's last day follows its length. Sessions the program no longer has are named (staleSessionIds): it deletes nothing itself, so delete each with record.delete. A program that is not a client's own is left alone.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string |   | min length 1, max length 64 |   |
| `clientId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `refreshed` | array of object | yes |   |   |
| `refreshed[].assignmentId` | string | yes |   |   |
| `refreshed[].sessions` | number | yes |   |   |
| `refreshed[].endDate` | string | yes |   |   |
| `staleSessionIds` | array of string | yes |   |   |

### clientUndo

Take back a client's program that has not started: the way back from x.programs.clientProgram. Each person's assignment of it is cancelled, and the program each was on gets its last day back (restore). It deletes nothing itself: it answers with the sessions to delete (staleSessionIds) and, with removeProgram, the program when nobody else is on it (removableProgramId); delete each with record.delete, then call x.programs.clientRefresh for the client so the sessions of the program given back are made again. Refused once any of its sessions is done or skipped.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `clientId` | string | yes | min length 1, max length 64 |   |
| `programId` | string | yes | min length 1, max length 64 |   |
| `restore` | array of object |   | at most 20, default `[]` | The programs cut short for it, and the last day each had |
| `restore[].assignmentId` | string | yes | min length 1, max length 64 |   |
| `restore[].endDate` | string or null | yes |   |   |
| `removeProgram` | boolean |   | default `false` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cancelled` | number | yes |   |   |
| `staleSessionIds` | array of string | yes |   |   |
| `removableProgramId` | string or null | yes |   |   |

### clientDid

What each person of a client did in one session of their program (its week and its place in the week), to read beside what was planned: for each person, whether it is done or skipped and when, and the sets they logged at each exercise. For a session not yet done, the sets of the last time they did that place in an earlier week of the same program (last). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string | yes | min length 1, max length 64 |   |
| `clientId` | string | yes | min length 1, max length 64 |   |
| `week` | integer | yes | ≥ 1, ≤ 52 |   |
| `position` | integer | yes | ≥ 0, ≤ 14 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string or null | yes |   |   |
| `people[].state` | string or null | yes |   | planned, done or skipped; null: no such session |
| `people[].on` | string or null | yes |   |   |
| `people[].did` | array of object | yes |   |   |
| `people[].did[].exerciseId` | string | yes |   |   |
| `people[].did[].sets` | array of object | yes |   |   |
| `people[].did[].sets[].setNumber` | number or null | yes |   |   |
| `people[].did[].sets[].reps` | number or null | yes |   |   |
| `people[].did[].sets[].seconds` | number or null | yes |   |   |
| `people[].did[].sets[].load` | number or null | yes |   |   |
| `people[].did[].sets[].rpe` | number or null | yes |   |   |
| `people[].last` | object or null | yes |   |   |
| `people[].last.week` | number | yes |   |   |
| `people[].last.on` | string or null | yes |   |   |
| `people[].last.did` | array of object | yes |   |   |
| `people[].last.did[].exerciseId` | string | yes |   |   |
| `people[].last.did[].sets` | array of object | yes |   |   |
| `people[].last.did[].sets[].setNumber` | number or null | yes |   |   |
| `people[].last.did[].sets[].reps` | number or null | yes |   |   |
| `people[].last.did[].sets[].seconds` | number or null | yes |   |   |
| `people[].last.did[].sets[].load` | number or null | yes |   |   |
| `people[].last.did[].sets[].rpe` | number or null | yes |   |   |

### onlineList

The gym's online programs as a coach reads them: each one's length and sessions a week, whether it is published, when each person starts (their first day, one date, or so long before or after a date of theirs), the program people go on to, and its people: how many are in each week of it today, how many start later, and how many wait for a date. With programId, that program alone, with the people who wait, by name. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:online` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `programId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `programs` | array of object | yes |   |   |
| `programs[].id` | string | yes |   |   |
| `programs[].title` | string | yes |   |   |
| `programs[].weeks` | number | yes |   |   |
| `programs[].sessionsPerWeek` | number or null | yes |   |   |
| `programs[].published` | boolean | yes |   |   |
| `programs[].starts` | `"join"`, `"date"`, `"rule"` | yes |   |   |
| `programs[].startsOn` | string or null | yes |   |   |
| `programs[].rule` | object or null | yes |   |   |
| `programs[].rule.n` | number | yes |   |   |
| `programs[].rule.unit` | `"days"`, `"weeks"` | yes |   |   |
| `programs[].rule.side` | `"before"`, `"after"` | yes |   |   |
| `programs[].rule.from` | `"gym"`, `"got"`, `"finish"`, `"own"` | yes |   |   |
| `programs[].rule.program` | string |   |   |   |
| `programs[].rule.own` | string |   |   |   |
| `programs[].rule.late` | `"fit"`, `"first"` |   |   |   |
| `programs[].after` | string or null | yes |   | The program people go on to |
| `programs[].people` | number | yes |   | Everyone on it or about to be |
| `programs[].byWeek` | array of number | yes |   | People in each week today, week 1 first |
| `programs[].later` | number | yes |   | People whose first day is still to come |
| `programs[].waiting` | number | yes |   | People who wait for the date their start counts from |
| `programs[].waitingPeople` | array of object |   |   |   |
| `programs[].waitingPeople[].personId` | string | yes |   |   |
| `programs[].waitingPeople[].name` | string or null | yes |   |   |
| `programs[].ownDates` | array of string | yes |   | The names of the dates the gym keeps for people |

### onlineStartWaiting

Start the people who were waiting for a date to start an online program, where the date is now known: a person named (personId), the people of one program (programId), or everyone waiting. Each is given the program again from today's rules (x.programs.assign), and the entry that waited is cancelled. Someone whose date is still not known goes on waiting, and so does someone the program could not be given to (notStarted says why). Safe to run twice at once: a person is started by one run only. Called after a date is kept for a person (x.programs.keyDateSet) and when the Online screen is opened.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `programs:online` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 |   |
| `programId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `started` | array of object | yes |   |   |
| `started[].assignmentId` | string | yes |   |   |
| `started[].personId` | string | yes |   |   |
| `started[].startDate` | string | yes |   |   |
| `waiting` | number | yes |   | Still waiting |
| `notStarted` | array of object | yes |   | People whose date is known but who could not be given the program: they wait on |
| `notStarted[].personId` | string | yes |   |   |
| `notStarted[].programId` | string | yes |   |   |
| `notStarted[].reason` | string | yes |   |   |

### keyDateSet

Keep a date for a person by name (Competition, Holiday), or change the one kept: an online program may start so long before or after it. Staff name the person, and anyone who was waiting for this date to start a program is started at once. A member keeps their own (never naming a person), and only a date one of their programs waits for; the programs that waited start a few seconds later.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:online` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `name` | string | yes | min length 1, max length 60 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `started` | number | yes |   | Programs this person was waiting to start, now started |

### startsMine

For the signed-in member: the online programs they have that have not started, each with what it waits for (a date of their own by its name, with the date kept if there is one; another program to be finished) or the day it starts. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `waiting` | array of object | yes |   |   |
| `waiting[].assignmentId` | string | yes |   |   |
| `waiting[].title` | string | yes |   |   |
| `waiting[].on` | `"own"`, `"finish"`, `"gym"` or null | yes |   |   |
| `waiting[].name` | string or null | yes |   | The date's name, or the other program's title |
| `waiting[].kept` | string or null | yes |   | own: the date kept now, when there is one |
| `later` | array of object | yes |   |   |
| `later[].assignmentId` | string | yes |   |   |
| `later[].title` | string | yes |   |   |
| `later[].startDate` | string | yes |   |   |

### ownTraining

For the signed-in member: their own workouts. Whether the gym lets members make them and add exercises of their own, their weekly goal (this week and the weeks in a row they met it, counting every finished session, their own or not), the workouts they keep to do again, one they have started or set up for today or later, and the ones they finished, newest first. Each with its exercises and sets, so a phone starts one with no signal. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `allowed` | boolean | yes |   | The gym lets members make their own workouts |
| `ownExercises` | boolean | yes |   | The gym lets them add an exercise it doesn't have |
| `goal` | object | yes |   |   |
| `goal.perWeek` | number | yes |   |   |
| `goal.thisWeek` | number | yes |   | Workouts finished this week, Monday to Sunday |
| `goal.weeksInARow` | number | yes |   | Weeks in a row the goal was met, up to this week or last |
| `workouts` | array of object | yes |   |   |
| `workouts[].id` | string | yes |   |   |
| `workouts[].key` | string or null | yes |   |   |
| `workouts[].changedAt` | number or null | yes |   |   |
| `workouts[].name` | string or null | yes |   |   |
| `workouts[].exercises` | array of object | yes |   |   |
| `workouts[].exercises[].exercise` | string | yes |   |   |
| `workouts[].exercises[].name` | string or null | yes |   |   |
| `workouts[].exercises[].measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `workouts[].exercises[].sets` | array of object | yes |   |   |
| `workouts[].exercises[].sets[].reps` | number |   |   |   |
| `workouts[].exercises[].sets[].seconds` | number |   |   |   |
| `workouts[].exercises[].sets[].load` | number |   |   |   |
| `workouts[].exercises[].sets[].metres` | number |   |   |   |
| `workouts[].exercises[].sets[].done` | boolean |   |   |   |
| `workouts[].lastDone` | string or null | yes |   | The day last done |
| `open` | array of object | yes |   | Started and not finished, or set for today or later |
| `open[].id` | string | yes |   |   |
| `open[].key` | string or null | yes |   |   |
| `open[].changedAt` | number or null | yes |   |   |
| `open[].name` | string or null | yes |   |   |
| `open[].exercises` | array of object | yes |   |   |
| `open[].exercises[].exercise` | string | yes |   |   |
| `open[].exercises[].name` | string or null | yes |   |   |
| `open[].exercises[].measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `open[].exercises[].sets` | array of object | yes |   |   |
| `open[].exercises[].sets[].reps` | number |   |   |   |
| `open[].exercises[].sets[].seconds` | number |   |   |   |
| `open[].exercises[].sets[].load` | number |   |   |   |
| `open[].exercises[].sets[].metres` | number |   |   |   |
| `open[].exercises[].sets[].done` | boolean |   |   |   |
| `open[].date` | string or null | yes |   |   |
| `open[].state` | `"planned"`, `"started"`, `"done"` | yes |   |   |
| `open[].startedAt` | string or null | yes |   |   |
| `open[].minutes` | number or null | yes |   |   |
| `open[].workoutKey` | string or null | yes |   |   |
| `done` | array of object | yes |   | Finished, newest first: at most 20 |
| `done[].id` | string | yes |   |   |
| `done[].key` | string or null | yes |   |   |
| `done[].changedAt` | number or null | yes |   |   |
| `done[].name` | string or null | yes |   |   |
| `done[].exercises` | array of object | yes |   |   |
| `done[].exercises[].exercise` | string | yes |   |   |
| `done[].exercises[].name` | string or null | yes |   |   |
| `done[].exercises[].measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `done[].exercises[].sets` | array of object | yes |   |   |
| `done[].exercises[].sets[].reps` | number |   |   |   |
| `done[].exercises[].sets[].seconds` | number |   |   |   |
| `done[].exercises[].sets[].load` | number |   |   |   |
| `done[].exercises[].sets[].metres` | number |   |   |   |
| `done[].exercises[].sets[].done` | boolean |   |   |   |
| `done[].date` | string or null | yes |   |   |
| `done[].state` | `"planned"`, `"started"`, `"done"` | yes |   |   |
| `done[].startedAt` | string or null | yes |   |   |
| `done[].minutes` | number or null | yes |   |   |
| `done[].workoutKey` | string or null | yes |   |   |

### ownBank

For the signed-in member: every exercise they can put in a workout, the gym's bank and their own, by name; and for each one they have logged, the sets of the last time they did it, that day, and their best before today's workout (heaviest, most reps, longest, furthest). What the picker and the workout screen read, kept on the phone. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exceptKey` | string |   | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Leave out the sets of this workout: the one under way |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `exercises` | array of object | yes |   |   |
| `exercises[].id` | string | yes |   |   |
| `exercises[].name` | string | yes |   |   |
| `exercises[].measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `exercises[].own` | boolean | yes |   |   |
| `exercises[].lastDay` | string or null | yes |   |   |
| `exercises[].last` | array of object | yes |   |   |
| `exercises[].last[].reps` | number |   |   |   |
| `exercises[].last[].seconds` | number |   |   |   |
| `exercises[].last[].load` | number |   |   |   |
| `exercises[].last[].metres` | number |   |   |   |
| `exercises[].last[].done` | boolean |   |   |   |
| `exercises[].best` | object or null | yes |   |   |
| `exercises[].best.load` | number or null | yes |   |   |
| `exercises[].best.reps` | number or null | yes |   |   |
| `exercises[].best.seconds` | number or null | yes |   |   |
| `exercises[].best.metres` | number or null | yes |   |   |

### ownSave

For the signed-in member: save a workout of their own, whole, as it is now: its name, day, exercises in order with their sets, which sets are done, and whether it is set up for later (planned), under way (started) or finished (done). The first save under a key makes it, each later one changes it to match: a set ticked is logged, one no longer ticked is taken back. Sending it twice, or an older save late, changes nothing. An exercise the gym doesn't have is made the member's own when the gym allows it. No program and no coach is needed. Only the member and the coach they are with now can read it. Returns the session's id.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `name`, `exercises` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |
| `changedAt` | integer | yes | ≥ 0, ≤ 8640000000000000 | The phone's clock when it was last changed, in milliseconds: an older save is ignored |
| `name` | string | yes | min length 1, max length 80 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The day it is done, or set for |
| `state` | `"planned"`, `"started"`, `"done"` | yes |   |   |
| `startedAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `minutes` | integer |   | ≥ 0, ≤ 1440 | How long it took |
| `workoutKey` | string |   | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | The saved workout it was made from |
| `exercises` | array of object | yes | at most 30 |   |
| `exercises[].exerciseId` | string |   | min length 1, max length 64 | An exercise of the bank, or one of the member's own |
| `exercises[].own` | object |   |   | An exercise the gym doesn't have: made the member's own the first time it is saved |
| `exercises[].own.key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |
| `exercises[].own.name` | string | yes | min length 1, max length 80 |   |
| `exercises[].own.measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `exercises[].sets` | array of object | yes | at least 1, at most 12 |   |
| `exercises[].sets[].reps` | integer |   | ≥ 0, ≤ 999 |   |
| `exercises[].sets[].seconds` | integer |   | ≥ 0, ≤ 7200 |   |
| `exercises[].sets[].load` | number |   | ≥ 0, ≤ 1000 | Kilograms |
| `exercises[].sets[].metres` | integer |   | ≥ 0, ≤ 100000 |   |
| `exercises[].sets[].done` | boolean |   |   | Ticked: it is logged |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `saved` | boolean | yes |   | False: a newer save was already there, and stays |
| `exercises` | array of string | yes |   | The exercises' ids in order, new ones of the member's own included |

### ownDelete

For the signed-in member: delete a workout of their own, finished or not, with the sets logged on it. It leaves their history, their bests and their weekly goal. Never a session of a program. One that is not there changes nothing. It cannot be undone by the gym's staff, who do not read it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deleted` | boolean | yes |   |   |

### workoutSave

For the signed-in member: keep a workout to do again, or change one they keep: its name and its exercises with their sets. Under a key, so saving it twice keeps one, and an older save arriving late changes nothing. Theirs alone. Returns its id.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `name`, `exercises` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |
| `changedAt` | integer | yes | ≥ 0, ≤ 8640000000000000 | The phone's clock when it was last changed, in milliseconds: an older save is ignored |
| `name` | string | yes | min length 1, max length 80 |   |
| `exercises` | array of object | yes | at least 1, at most 30 |   |
| `exercises[].exerciseId` | string |   | min length 1, max length 64 | An exercise of the bank, or one of the member's own |
| `exercises[].own` | object |   |   | An exercise the gym doesn't have: made the member's own the first time it is saved |
| `exercises[].own.key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |
| `exercises[].own.name` | string | yes | min length 1, max length 80 |   |
| `exercises[].own.measure` | `"weight_reps"`, `"reps"`, `"time"`, `"hold"`, `"distance"` | yes |   |   |
| `exercises[].sets` | array of object | yes | at least 1, at most 12 |   |
| `exercises[].sets[].reps` | integer |   | ≥ 0, ≤ 999 |   |
| `exercises[].sets[].seconds` | integer |   | ≥ 0, ≤ 7200 |   |
| `exercises[].sets[].load` | number |   | ≥ 0, ≤ 1000 | Kilograms |
| `exercises[].sets[].metres` | integer |   | ≥ 0, ≤ 100000 |   |
| `exercises[].sets[].done` | boolean |   |   | Ticked: it is logged |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `saved` | boolean | yes |   |   |

### workoutDelete

For the signed-in member: stop keeping a workout to do again. The times they did it stay in their history. One that is not there changes nothing.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made on the phone and kept by it: a save sent twice makes one record |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deleted` | boolean | yes |   |   |

### goalSet

For the signed-in member: how many workouts a week they go for, 1 to 7, from this week on. Weeks they already met on the number they had stay met. Returns this week against it and the weeks in a row.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `perWeek` | integer | yes | ≥ 1, ≤ 7 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `perWeek` | number | yes |   |   |
| `thisWeek` | number | yes |   | Workouts finished this week, Monday to Sunday |
| `weeksInARow` | number | yes |   | Weeks in a row the goal was met, up to this week or last |

### tests

The gym's tests with a person's results in each: their best (the lowest where lower is better, such as a time), their latest, every result oldest first, and the week it is due again. And `workouts`: whole workouts they have a result for (a time, or rounds and reps), the latest first. A member reads their own; staff name the person. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `tests` | array of object | yes |   |   |
| `tests[].id` | string | yes |   |   |
| `tests[].name` | string | yes |   |   |
| `tests[].measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `tests[].better` | `"higher"`, `"lower"` | yes |   |   |
| `tests[].againEvery` | number or null | yes |   | Weeks until it is done again |
| `tests[].coachesOnly` | boolean | yes |   | Only a coach adds its results |
| `tests[].mayAdd` | boolean | yes |   |   |
| `tests[].best` | object or null | yes |   |   |
| `tests[].best.id` | string | yes |   |   |
| `tests[].best.date` | string | yes |   |   |
| `tests[].best.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `tests[].best.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `tests[].best.text` | string | yes |   | As a person reads it: 8:42 |
| `tests[].best.weightUsed` | string or null | yes |   |   |
| `tests[].best.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `tests[].best.note` | string or null | yes |   |   |
| `tests[].best.recordedAs` | string or null | yes |   |   |
| `tests[].best.recordedByName` | string or null | yes |   |   |
| `tests[].latest` | object or null | yes |   |   |
| `tests[].latest.id` | string | yes |   |   |
| `tests[].latest.date` | string | yes |   |   |
| `tests[].latest.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `tests[].latest.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `tests[].latest.text` | string | yes |   | As a person reads it: 8:42 |
| `tests[].latest.weightUsed` | string or null | yes |   |   |
| `tests[].latest.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `tests[].latest.note` | string or null | yes |   |   |
| `tests[].latest.recordedAs` | string or null | yes |   |   |
| `tests[].latest.recordedByName` | string or null | yes |   |   |
| `tests[].next` | string or null | yes |   | The Monday of the week it is due again |
| `tests[].results` | array of object | yes |   | Oldest first |
| `tests[].results[].id` | string | yes |   |   |
| `tests[].results[].date` | string | yes |   |   |
| `tests[].results[].measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `tests[].results[].value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `tests[].results[].text` | string | yes |   | As a person reads it: 8:42 |
| `tests[].results[].weightUsed` | string or null | yes |   |   |
| `tests[].results[].scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `tests[].results[].note` | string or null | yes |   |   |
| `tests[].results[].recordedAs` | string or null | yes |   |   |
| `tests[].results[].recordedByName` | string or null | yes |   |   |
| `workouts` | array of object | yes |   |   |
| `workouts[].key` | string | yes |   |   |
| `workouts[].name` | string | yes |   |   |
| `workouts[].best` | object | yes |   |   |
| `workouts[].best.id` | string | yes |   |   |
| `workouts[].best.date` | string | yes |   |   |
| `workouts[].best.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `workouts[].best.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `workouts[].best.text` | string | yes |   | As a person reads it: 8:42 |
| `workouts[].best.weightUsed` | string or null | yes |   |   |
| `workouts[].best.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `workouts[].best.note` | string or null | yes |   |   |
| `workouts[].best.recordedAs` | string or null | yes |   |   |
| `workouts[].best.recordedByName` | string or null | yes |   |   |
| `workouts[].latest` | object | yes |   |   |
| `workouts[].latest.id` | string | yes |   |   |
| `workouts[].latest.date` | string | yes |   |   |
| `workouts[].latest.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `workouts[].latest.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `workouts[].latest.text` | string | yes |   | As a person reads it: 8:42 |
| `workouts[].latest.weightUsed` | string or null | yes |   |   |
| `workouts[].latest.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `workouts[].latest.note` | string or null | yes |   |   |
| `workouts[].latest.recordedAs` | string or null | yes |   |   |
| `workouts[].latest.recordedByName` | string or null | yes |   |   |
| `workouts[].results` | array of object | yes |   |   |
| `workouts[].results[].id` | string | yes |   |   |
| `workouts[].results[].date` | string | yes |   |   |
| `workouts[].results[].measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `workouts[].results[].value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `workouts[].results[].text` | string | yes |   | As a person reads it: 8:42 |
| `workouts[].results[].weightUsed` | string or null | yes |   |   |
| `workouts[].results[].scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `workouts[].results[].note` | string or null | yes |   |   |
| `workouts[].results[].recordedAs` | string or null | yes |   |   |
| `workouts[].results[].recordedByName` | string or null | yes |   |   |
| `capped` | boolean | yes |   |   |

### resultSave

Save a person's result: of one of the gym's tests (testId), or of a whole session's workout done for time or for rounds (sessionId; on a class session staff name the person). Give `value` in the measure's unit (kilograms, reps, seconds, metres, a score), or rounds and reps. One result a test a day and one a session: saving again changes it. A member saves their own, and not in a test only coaches add to. A result of the past is dated. Returns it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `testId` | string |   | min length 1, max length 64 |   |
| `sessionId` | string |   | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day it was done; left out, today or the session's day |
| `value` | number |   | ≥ 0, ≤ 1000000 |   |
| `rounds` | integer |   | ≥ 0, ≤ 999 |   |
| `reps` | integer |   | ≥ 0, ≤ 999 | Reps past the last whole round |
| `weightUsed` | string |   | max length 60 | As they say it: 43 kg |
| `scaling` | `"written"`, `"changed"` |   |   | Done as written, or changed |
| `note` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `date` | string | yes |   |   |
| `measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `text` | string | yes |   | As a person reads it: 8:42 |
| `weightUsed` | string or null | yes |   |   |
| `scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `recordedAs` | string or null | yes |   |   |
| `recordedByName` | string or null | yes |   |   |

### resultRemove

Take back a result of a test or a workout: to the Trash, where staff can restore it. A member takes back their own, but not in a test only coaches add to; staff take back a person's. For staff the approval policy may hold it for a person: `waiting` says so.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `resultId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |
| `waiting` | boolean | yes |   |   |

### workoutResult

Whether a session's workout has one result (its last part done for time or for as many rounds as possible), the person's result on it, and `last`: theirs the last time they did the same workout, on any session. A member reads their own; staff name the person on a class session. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sessionId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A queued class session (weekly): the class's date |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `measure` | `"time"`, `"rounds"` or null | yes |   | Null when it has no one result |
| `result` | object or null | yes |   |   |
| `result.id` | string | yes |   |   |
| `result.date` | string | yes |   |   |
| `result.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `result.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `result.text` | string | yes |   | As a person reads it: 8:42 |
| `result.weightUsed` | string or null | yes |   |   |
| `result.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `result.note` | string or null | yes |   |   |
| `result.recordedAs` | string or null | yes |   |   |
| `result.recordedByName` | string or null | yes |   |   |
| `last` | object or null | yes |   |   |
| `last.id` | string | yes |   |   |
| `last.date` | string | yes |   |   |
| `last.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` | yes |   |   |
| `last.value` | number | yes |   | Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps |
| `last.text` | string | yes |   | As a person reads it: 8:42 |
| `last.weightUsed` | string or null | yes |   |   |
| `last.scaling` | `"written"`, `"changed"` or null | yes |   |   |
| `last.note` | string or null | yes |   |   |
| `last.recordedAs` | string or null | yes |   |   |
| `last.recordedByName` | string or null | yes |   |   |

### scans

A person's body scans, oldest first: each with its day, its numbers, who added it and the file kept with it. `state` is on; off while the gym has not turned body scans on; child for someone under 18; closed for staff who do not coach the person now. Only the person and the coach they are with now ever read one: an assistant or an automation gets none. `numbers` are the ones the gym uses. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"on"`, `"off"`, `"child"`, `"closed"` | yes |   |   |
| `mayAdd` | boolean | yes |   |   |
| `numbers` | array of object | yes |   |   |
| `numbers[].id` | string | yes |   |   |
| `numbers[].name` | string | yes |   |   |
| `numbers[].unit` | string or null | yes |   |   |
| `scans` | array of object | yes |   |   |
| `scans[].id` | string | yes |   |   |
| `scans[].date` | string | yes |   |   |
| `scans[].numbers` | array of object | yes |   |   |
| `scans[].numbers[].id` | string | yes |   |   |
| `scans[].numbers[].name` | string | yes |   |   |
| `scans[].numbers[].unit` | string |   |   |   |
| `scans[].numbers[].value` | number | yes |   |   |
| `scans[].file` | string or null | yes |   | The file kept with it, opened with photo.open |
| `scans[].addedAs` | string or null | yes |   |   |
| `scans[].addedByName` | string or null | yes |   |   |

### scanAdd

A member adds a body scan of their own, where the gym lets members: the numbers read off it by a person, for the ones the gym uses, and optionally a picture or PDF of it. Seen only by the person and the coach they are with now. Refused while the gym has body scans off, and for anyone under 18.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `date`, `numbers`, `file` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made by the screen and kept by it: a save sent twice makes one record |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day of the scan; left out, today |
| `numbers` | array of object | yes | at least 1, at most 20 | Each number read off the scan, by the id `scans` gives it |
| `numbers[].id` | string | yes | min length 1, max length 64 |   |
| `numbers[].value` | number | yes | ≥ 0, ≤ 100000 |   |
| `file` | string |   | min length 1, max length 64 | A picture or PDF of it, uploaded with photo.upload |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### clientScanAdd

A coach adds a body scan of someone they coach now: the numbers read off it by a person, for the ones the gym uses, and optionally a picture or PDF of it. Seen only by the person and the coach they are with now. Refused while the gym has body scans off, and for anyone under 18.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `personId`, `date`, `numbers`, `file` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | Made by the screen and kept by it: a save sent twice makes one record |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day of the scan; left out, today |
| `numbers` | array of object | yes | at least 1, at most 20 | Each number read off the scan, by the id `scans` gives it |
| `numbers[].id` | string | yes | min length 1, max length 64 |   |
| `numbers[].value` | number | yes | ≥ 0, ≤ 100000 |   |
| `file` | string |   | min length 1, max length 64 | A picture or PDF of it, uploaded with photo.upload |
| `personId` | string | yes | min length 1, max length 64 | The person, someone you coach now |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### scanRemove

A member deletes one of their body scans, with the file kept with it. It cannot be brought back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `scanId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### clientScanRemove

A coach deletes a body scan of someone they coach now, such as one added by mistake, with the file kept with it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `scanId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### targets

A person's goals, the newest first: in words, or a number to reach in an exercise or a test, perhaps by a day; for a number, how far along they are and the day they reached it. A goal reached stays in the list. A member reads their own; a coach those of someone they coach now; an assistant or an automation gets none. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff: the person. A member is always themselves. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `goals` | array of object | yes |   |   |
| `goals[].id` | string | yes |   |   |
| `goals[].words` | string | yes |   | The goal as it reads: Deadlift 100 kg |
| `goals[].kind` | `"words"`, `"number"` | yes |   |   |
| `goals[].by` | string or null | yes |   |   |
| `goals[].exerciseId` | string or null | yes |   |   |
| `goals[].testId` | string or null | yes |   |   |
| `goals[].measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` or null | yes |   |   |
| `goals[].target` | number or null | yes |   |   |
| `goals[].start` | number or null | yes |   | Their best when it was set |
| `goals[].now` | number or null | yes |   | Their best now |
| `goals[].nowText` | string or null | yes |   |   |
| `goals[].percent` | number or null | yes |   | How far along, 0 to 100; null for words alone |
| `goals[].reachedOn` | string or null | yes |   |   |
| `goals[].setAs` | string or null | yes |   |   |
| `goals[].setByName` | string or null | yes |   |   |
| `goals[].setOn` | string or null | yes |   |   |

### targetSave

A member sets or changes a goal of their own: in words, or a number to reach in an exercise (its heaviest weight, most reps, longest time or furthest) or in one of the gym's tests, perhaps by a day. Never a body number. Give goalId to change one's words, number or day, or to say a goal in words is done.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `words`, `exerciseId`, `testId`, `target`, `by` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `goalId` | string |   | min length 1, max length 64 | A goal to change; left out, a new one |
| `key` | string |   | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | A new goal's: a save sent twice makes one |
| `words` | string |   | min length 1, max length 200 | A goal in words |
| `exerciseId` | string |   | min length 1, max length 64 |   |
| `testId` | string |   | min length 1, max length 64 |   |
| `target` | number |   | ≥ 0, ≤ 1000000 | The number to reach, in the exercise's or test's unit, as results are kept |
| `by` | string or null |   |   | The day to reach it by |
| `done` | boolean |   |   | A goal in words: reached, or not after all |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### clientTargetSave

A coach sets or changes a goal of someone they coach now: in words, or a number to reach in an exercise (its heaviest weight, most reps, longest time or furthest) or in one of the gym's tests, perhaps by a day. Never a body number. Give goalId to change one's words, number or day, or to say a goal in words is done.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `personId`, `words`, `exerciseId`, `testId`, `target`, `by` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `goalId` | string |   | min length 1, max length 64 | A goal to change; left out, a new one |
| `key` | string |   | min length 8, max length 64, pattern `^[A-Za-z0-9_-]+$` | A new goal's: a save sent twice makes one |
| `words` | string |   | min length 1, max length 200 | A goal in words |
| `exerciseId` | string |   | min length 1, max length 64 |   |
| `testId` | string |   | min length 1, max length 64 |   |
| `target` | number |   | ≥ 0, ≤ 1000000 | The number to reach, in the exercise's or test's unit, as results are kept |
| `by` | string or null |   |   | The day to reach it by |
| `done` | boolean |   |   | A goal in words: reached, or not after all |
| `personId` | string | yes | min length 1, max length 64 | The person, someone you coach now |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### targetRemove

A member deletes one of their goals.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `goalId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### clientTargetRemove

A coach deletes a goal of someone they coach now, such as one set by mistake.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `goalId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

### updatesMine

For the signed-in member: the updates their coach asks for. The ones to send now (the newest of each, late ones too) with their questions, the ones they sent with their answers and the coach's reply, newest first, and the crisis line of the gym's country, shown under the last question of every update. Nothing to send for someone under 18, or with no coach now. If their coach has changed, how many earlier updates the new one can't read (earlier): theirs to share or not. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `today` | string | yes |   |   |
| `toSend` | array of object | yes |   |   |
| `toSend[].id` | string | yes |   |   |
| `toSend[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `toSend[].day` | string | yes |   | The gym's day it is due |
| `toSend[].dueAt` | string | yes |   |   |
| `toSend[].hour` | number | yes |   | The hour of that day it is due by |
| `toSend[].state` | `"waiting"`, `"sent"`, `"missed"`, `"excused"` | yes |   |   |
| `toSend[].coach` | string or null | yes |   |   |
| `toSend[].questions` | array of object | yes |   |   |
| `toSend[].questions[].id` | string | yes | min length 1, max length 40 |   |
| `toSend[].questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `toSend[].questions[].words` | string | yes | min length 1, max length 120 |   |
| `toSend[].questions[].low` | string |   | max length 30 | rating: what 1 means |
| `toSend[].questions[].high` | string |   | max length 30 | rating: what 5 means |
| `toSend[].questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `sent` | array of object | yes |   |   |
| `sent[].id` | string | yes |   |   |
| `sent[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `sent[].day` | string | yes |   |   |
| `sent[].dueAt` | string | yes |   |   |
| `sent[].hour` | number | yes |   |   |
| `sent[].sentAt` | string or null | yes |   |   |
| `sent[].late` | boolean | yes |   |   |
| `sent[].coach` | string or null | yes |   |   |
| `sent[].answers` | array of object | yes |   |   |
| `sent[].answers[].id` | string | yes | min length 1, max length 40 |   |
| `sent[].answers[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `sent[].answers[].words` | string | yes | min length 1, max length 120 |   |
| `sent[].answers[].low` | string |   | max length 30 | rating: what 1 means |
| `sent[].answers[].high` | string |   | max length 30 | rating: what 5 means |
| `sent[].answers[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `sent[].answers[].number` | number |   |   |   |
| `sent[].answers[].yes` | boolean |   |   |   |
| `sent[].answers[].text` | string |   |   |   |
| `sent[].photo` | string or null | yes |   |   |
| `sent[].reply` | string or null | yes |   |   |
| `sent[].repliedAt` | string or null | yes |   |   |
| `messages` | array of object | yes |   | What the coach or the gym wrote after some were missed, newest first |
| `messages[].id` | string | yes |   |   |
| `messages[].coach` | string or null | yes |   |   |
| `messages[].words` | string | yes |   |   |
| `messages[].at` | string | yes |   |   |
| `earlier` | object or null | yes |   |   |
| `earlier.coachId` | string | yes |   | Who would read them: given back to updatesShare |
| `earlier.coach` | string or null | yes |   |   |
| `earlier.count` | number | yes |   |   |
| `help` | object | yes |   |   |
| `help.name` | string | yes |   |   |
| `help.phone` | string or null | yes |   |   |
| `help.dial` | string or null | yes |   |   |
| `help.emergency` | string or null | yes |   |   |
| `help.url` | string | yes |   |   |

### updateSend

For the signed-in member: send an update to their coach, the answer to each question by its id (one left out is sent empty) and the photo's file if it asks for one. Only the newest of each can be sent, late or not; one sent already stays as it was sent. It goes to the coach they have now, whoever asked for it, and is refused with none, or for someone under 18. Read by the member and that coach alone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `answers` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `answers` | array of object | yes | at most 10 |   |
| `answers[].id` | string | yes | min length 1, max length 40 |   |
| `answers[].number` | number |   | ≥ -100000, ≤ 100000 |   |
| `answers[].yes` | boolean |   |   |   |
| `answers[].text` | string |   | max length 2000 |   |
| `photo` | string |   | min length 1, max length 64 | A private photo uploaded for it |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | boolean | yes |   |   |
| `late` | boolean | yes |   |   |
| `coach` | string or null | yes |   |   |

### updatesShare

For the signed-in member whose coach has changed: let the new coach read the updates they sent before, with their answers and the replies. coachId is the one they were shown (updatesMine's earlier): refused if their coach has changed since. Until they say so the new coach reads only those sent since they became their coach. Returns how many were shared.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `coachId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shared` | number | yes |   |   |

### updates

A coach's own list of their clients' updates: the new ones (sent and not answered), oldest first, each with what the client answered the time before beside it and their sessions of that week; the ones they answered lately; the ones waiting to be sent; and each client who has missed several in a row, once, with a message ready to send; and every client they look after with what each is asked, and when. Only what was sent to the caller, or shown to them by the client. For a person: an assistant reads no answer. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `only` | `"missed"` |   |   | Just who has missed several, for Today |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `today` | string | yes |   |   |
| `tellAfter` | number | yes |   |   |
| `unanswered` | number | yes |   | How many were sent and wait for a reply |
| `clients` | array of object | yes |   |   |
| `clients[].personId` | string | yes |   |   |
| `clients[].name` | string or null | yes |   |   |
| `clients[].setUps` | array of object | yes |   | What they are asked themselves, not through a plan |
| `clients[].setUps[].id` | string | yes |   |   |
| `clients[].setUps[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `clients[].setUps[].day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `clients[].setUps[].hour` | number | yes |   |   |
| `clients[].setUps[].questions` | array of object | yes |   |   |
| `clients[].setUps[].questions[].id` | string | yes | min length 1, max length 40 |   |
| `clients[].setUps[].questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `clients[].setUps[].questions[].words` | string | yes | min length 1, max length 120 |   |
| `clients[].setUps[].questions[].low` | string |   | max length 30 | rating: what 1 means |
| `clients[].setUps[].questions[].high` | string |   | max length 30 | rating: what 5 means |
| `clients[].setUps[].questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `clients[].setUps[].on` | boolean | yes |   |   |
| `clients[].setUps[].next` | string or null | yes |   | The next day one is due; null while it is off |
| `fresh` | array of object | yes |   |   |
| `fresh[].id` | string | yes |   |   |
| `fresh[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `fresh[].day` | string | yes |   |   |
| `fresh[].dueAt` | string | yes |   |   |
| `fresh[].hour` | number | yes |   |   |
| `fresh[].sentAt` | string or null | yes |   |   |
| `fresh[].late` | boolean | yes |   |   |
| `fresh[].coach` | string or null | yes |   |   |
| `fresh[].answers` | array of object | yes |   |   |
| `fresh[].answers[].id` | string | yes | min length 1, max length 40 |   |
| `fresh[].answers[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `fresh[].answers[].words` | string | yes | min length 1, max length 120 |   |
| `fresh[].answers[].low` | string |   | max length 30 | rating: what 1 means |
| `fresh[].answers[].high` | string |   | max length 30 | rating: what 5 means |
| `fresh[].answers[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `fresh[].answers[].number` | number |   |   |   |
| `fresh[].answers[].yes` | boolean |   |   |   |
| `fresh[].answers[].text` | string |   |   |   |
| `fresh[].photo` | string or null | yes |   |   |
| `fresh[].reply` | string or null | yes |   |   |
| `fresh[].repliedAt` | string or null | yes |   |   |
| `fresh[].personId` | string | yes |   |   |
| `fresh[].person` | string or null | yes |   |   |
| `fresh[].before` | array of object | yes |   | The time before, by the same question's id; empty: none |
| `fresh[].before[].id` | string | yes | min length 1, max length 40 |   |
| `fresh[].before[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `fresh[].before[].words` | string | yes | min length 1, max length 120 |   |
| `fresh[].before[].low` | string |   | max length 30 | rating: what 1 means |
| `fresh[].before[].high` | string |   | max length 30 | rating: what 5 means |
| `fresh[].before[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `fresh[].before[].number` | number |   |   |   |
| `fresh[].before[].yes` | boolean |   |   |   |
| `fresh[].before[].text` | string |   |   |   |
| `fresh[].beforeDay` | string or null | yes |   |   |
| `fresh[].sessions` | array of object | yes |   |   |
| `fresh[].sessions[].name` | string or null | yes |   |   |
| `fresh[].sessions[].date` | string or null | yes |   |   |
| `fresh[].sessions[].state` | string or null | yes |   | planned, done or skipped |
| `answered` | array of object | yes |   |   |
| `answered[].id` | string | yes |   |   |
| `answered[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `answered[].day` | string | yes |   |   |
| `answered[].dueAt` | string | yes |   |   |
| `answered[].hour` | number | yes |   |   |
| `answered[].sentAt` | string or null | yes |   |   |
| `answered[].late` | boolean | yes |   |   |
| `answered[].coach` | string or null | yes |   |   |
| `answered[].answers` | array of object | yes |   |   |
| `answered[].answers[].id` | string | yes | min length 1, max length 40 |   |
| `answered[].answers[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `answered[].answers[].words` | string | yes | min length 1, max length 120 |   |
| `answered[].answers[].low` | string |   | max length 30 | rating: what 1 means |
| `answered[].answers[].high` | string |   | max length 30 | rating: what 5 means |
| `answered[].answers[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `answered[].answers[].number` | number |   |   |   |
| `answered[].answers[].yes` | boolean |   |   |   |
| `answered[].answers[].text` | string |   |   |   |
| `answered[].photo` | string or null | yes |   |   |
| `answered[].reply` | string or null | yes |   |   |
| `answered[].repliedAt` | string or null | yes |   |   |
| `answered[].personId` | string | yes |   |   |
| `answered[].person` | string or null | yes |   |   |
| `waiting` | array of object | yes |   |   |
| `waiting[].id` | string | yes |   |   |
| `waiting[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `waiting[].day` | string | yes |   | The gym's day it is due |
| `waiting[].dueAt` | string | yes |   |   |
| `waiting[].hour` | number | yes |   | The hour of that day it is due by |
| `waiting[].state` | `"waiting"`, `"sent"`, `"missed"`, `"excused"` | yes |   |   |
| `waiting[].coach` | string or null | yes |   |   |
| `waiting[].questions` | array of object | yes |   |   |
| `waiting[].questions[].id` | string | yes | min length 1, max length 40 |   |
| `waiting[].questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `waiting[].questions[].words` | string | yes | min length 1, max length 120 |   |
| `waiting[].questions[].low` | string |   | max length 30 | rating: what 1 means |
| `waiting[].questions[].high` | string |   | max length 30 | rating: what 5 means |
| `waiting[].questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `waiting[].personId` | string | yes |   |   |
| `waiting[].person` | string or null | yes |   |   |
| `missed` | array of object | yes |   |   |
| `missed[].id` | string | yes |   |   |
| `missed[].personId` | string | yes |   |   |
| `missed[].person` | string or null | yes |   |   |
| `missed[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `missed[].count` | number | yes |   | Missed in a row |
| `missed[].days` | array of object | yes |   | Each one, newest first |
| `missed[].days[].id` | string | yes |   |   |
| `missed[].days[].day` | string | yes |   |   |
| `missed[].words` | string | yes |   | A message ready to send, theirs to change |
| `missed[].messagedOn` | string or null | yes |   | The day the coach last wrote about this run |

### updateHistory

One client's updates as their coach reads them, newest first: what they answered, the photo and the reply. Only those sent to the caller while they are that client's coach, and the earlier ones the client chose to show them. For a person. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | array of object | yes |   |   |
| `sent[].id` | string | yes |   |   |
| `sent[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `sent[].day` | string | yes |   |   |
| `sent[].dueAt` | string | yes |   |   |
| `sent[].hour` | number | yes |   |   |
| `sent[].sentAt` | string or null | yes |   |   |
| `sent[].late` | boolean | yes |   |   |
| `sent[].coach` | string or null | yes |   |   |
| `sent[].answers` | array of object | yes |   |   |
| `sent[].answers[].id` | string | yes | min length 1, max length 40 |   |
| `sent[].answers[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `sent[].answers[].words` | string | yes | min length 1, max length 120 |   |
| `sent[].answers[].low` | string |   | max length 30 | rating: what 1 means |
| `sent[].answers[].high` | string |   | max length 30 | rating: what 5 means |
| `sent[].answers[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `sent[].answers[].number` | number |   |   |   |
| `sent[].answers[].yes` | boolean |   |   |   |
| `sent[].answers[].text` | string |   |   |   |
| `sent[].photo` | string or null | yes |   |   |
| `sent[].reply` | string or null | yes |   |   |
| `sent[].repliedAt` | string or null | yes |   |   |

### updateReply

A coach answers an update sent to them. The client gets an alert that their coach replied, without the words. Sent again it changes the reply and tells nobody twice. A person's own words: never an assistant's.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `reply` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `reply` | string | yes | min length 1, max length 2000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repliedAt` | string | yes |   |   |

### updateExcuse

Excuse updates a client did not send, or one still to be sent: they don't count as missed. Several at once (the app was down). With undo, puts back ones excused by mistake. One the client sent is left as it is.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes | at least 1, at most 100 |   |
| `undo` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changed` | number | yes |   |   |

### updateMessage

A coach writes to a client who has missed several updates in a row: an alert on their phone with the coach's words, which they also find beside their update. No links and no phone numbers. A person's own words: never an assistant's.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `words` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `words` | string | yes | min length 1, max length 300 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sentAt` | string | yes |   |   |

### updateSetUps

The updates asked of one client, each with its questions, how often and by when it is due, whether it is on and the next day; and what a new one starts with: the gym's own day and hour and the ready questions. Nobody under 18 is asked (adult is false). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `allowed` | boolean | yes |   | The gym has updates turned on |
| `adult` | boolean | yes |   | False for someone under 18, who is never asked |
| `today` | string | yes |   |   |
| `setUps` | array of object | yes |   |   |
| `setUps[].id` | string | yes |   |   |
| `setUps[].every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `setUps[].day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `setUps[].hour` | number | yes |   |   |
| `setUps[].questions` | array of object | yes |   |   |
| `setUps[].questions[].id` | string | yes | min length 1, max length 40 |   |
| `setUps[].questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `setUps[].questions[].words` | string | yes | min length 1, max length 120 |   |
| `setUps[].questions[].low` | string |   | max length 30 | rating: what 1 means |
| `setUps[].questions[].high` | string |   | max length 30 | rating: what 5 means |
| `setUps[].questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `setUps[].on` | boolean | yes |   |   |
| `setUps[].next` | string or null | yes |   | The next day one is due; null while it is off |
| `start` | object | yes |   |   |
| `start.every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `start.day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `start.hour` | number | yes |   |   |
| `start.questions` | array of object | yes |   |   |
| `start.questions[].id` | string | yes | min length 1, max length 40 |   |
| `start.questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `start.questions[].words` | string | yes | min length 1, max length 120 |   |
| `start.questions[].low` | string |   | max length 30 | rating: what 1 means |
| `start.questions[].high` | string |   | max length 30 | rating: what 5 means |
| `start.questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |

### updateSave

Ask a client for an update: the questions, how often (every day, week, 2 weeks or month), the day and the hour it is due by. Every day asks at most three questions. Changing the questions changes the next one, never what was sent. Turned off, no more are asked for. Sent to whoever is the client's coach at the time. Nobody under 18 is asked: only their coach would read the answers.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:coach` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `id` | string |   | min length 1, max length 64 | The one to change; left out, a new one |
| `every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   | The day it is due; a daily one has none that matters |
| `hour` | integer | yes | ≥ 9, ≤ 22 | The hour of the gym's day it is due by |
| `questions` | array of object | yes | at least 1, at most 10 |   |
| `questions[].id` | string | yes | min length 1, max length 40 |   |
| `questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `questions[].words` | string | yes | min length 1, max length 120 |   |
| `questions[].low` | string |   | max length 30 | rating: what 1 means |
| `questions[].high` | string |   | max length 30 | rating: what 5 means |
| `questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `on` | boolean |   |   | False stops it; what was sent stays |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `hour` | number | yes |   |   |
| `questions` | array of object | yes |   |   |
| `questions[].id` | string | yes | min length 1, max length 40 |   |
| `questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `questions[].words` | string | yes | min length 1, max length 120 |   |
| `questions[].low` | string |   | max length 30 | rating: what 1 means |
| `questions[].high` | string |   | max length 30 | rating: what 5 means |
| `questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `on` | boolean | yes |   |   |
| `next` | string or null | yes |   | The next day one is due; null while it is off |

## Automations

### startOnDate

**Start a program when its date is known.** When a date is kept for a person (a competition), starts the online programs they were waiting to start from it, on the day each program's start rule gives.

|  |  |
| --- | --- |
| Trigger | record on programs.keydate (created, updated) |
| Steps | `start` Start the programs that waited for the date |

### afterTheLast

**After a program's last session.** When a person finishes the last session of a program, starts the online programs they were waiting to start once it was finished, and gives them the program it names to go on to, from the day that program's start rule gives.

|  |  |
| --- | --- |
| Trigger | fieldChanged on programs.session, field state |
| Steps | `finished` See whether that was the program's last session; `start` Start what waited for it; `next` Give them the next program |

### updatesDaily

**Make the next updates.** Once a day, makes the updates to be asked for in the next day, each for its customer's coach, and closes any left open from before. Only while Weekly updates is on.

|  |  |
| --- | --- |
| Trigger | schedule, 0 3 * * * |
| Steps | `close` Close what was left open; `make` Make the next ones |

### updateSetUp

**Ask, when an update is set up.** When a coach sets up an update that is due today, asks for it today. A change to the questions, the day or the hour goes into the next one. Turned off, one still waiting to be sent no longer counts.

|  |  |
| --- | --- |
| Trigger | record on programs.update (created, updated) |
| Steps | `stop` Let go of one no longer asked for; `make` Make the next ones |

### updateOpens

**Tell a client their update is due today.** On the day an update is due, tells the customer it is ready to fill in. Not when their membership is paused, they have no coach now, the coach is on leave or they are under 18: that one doesn't count. Message: Update due.

|  |  |
| --- | --- |
| Trigger | dateRelative on programs.updatedue, field opensAt |
| Steps | `check` See whether this one counts; `send` Tell the customer |
| Gatekeepers | `email-send` |

### updateCoach

**Give an open update to a new coach.** When a customer's coach changes, puts the new one on the update they can still send, so it goes to someone who can read it.

|  |  |
| --- | --- |
| Trigger | record on programs.assignment (created, updated) |
| Steps | `give` Put the new coach on it |

### updateSent

**Keep who an update was sent to.** When a customer sends an update just after their coach changed, puts it in the new coach's list: it was sent to them.

|  |  |
| --- | --- |
| Trigger | fieldChanged on programs.updatedue, field state |
| Steps | `give` Put it in the new coach's list |

### updateCloses

**When an update isn't sent in time.** At the hour an update is due, marks one not sent as missed, or as excused when the customer's membership is paused, they have no coach now, the coach is on leave or they are under 18. At the gym's number missed in a row, tells the coach once. It can still be sent, marked late.

|  |  |
| --- | --- |
| Trigger | dateRelative on programs.updatedue, field dueAt |
| Steps | `close` Mark it, and tell the coach |

### updateReplied

**Tell a client their coach replied.** When a coach answers an update, tells the customer there is a reply to read, without its words. Message: Coach replied.

|  |  |
| --- | --- |
| Trigger | fieldChanged on programs.updatedue, field repliedAt |
| Steps | `send` Tell the customer |
| Gatekeepers | `email-send` |

### updateNoted

**Send a coach's message about missed updates.** When a coach writes to a customer who has missed several updates, sends their words. Message: Coach's message.

|  |  |
| --- | --- |
| Trigger | fieldChanged on programs.updatedue, field noteAt |
| Steps | `send` Tell the customer |
| Gatekeepers | `email-send` |

### updateNoticed

**Send the notice after missed updates.** When a customer has missed as many updates in a row as Programs settings say, sends them the notice in the business's own words. Message: Missed updates notice.

|  |  |
| --- | --- |
| Trigger | fieldChanged on programs.updatedue, field noticeAt |
| Steps | `send` Tell the customer |
| Gatekeepers | `email-send` |

## Updates for a whole plan

Asks everyone on a membership plan who has a coach for the same updates. On only while [memberships](/packs/memberships/) is installed and on.

### updatePlans

The membership plans, and the updates asked of everyone on each: the questions, how often, by when, whether it is on. With what a new one starts with. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `programs:clients` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `allowed` | boolean | yes |   |   |
| `today` | string | yes |   |   |
| `plans` | array of object | yes |   |   |
| `plans[].planId` | string | yes |   |   |
| `plans[].plan` | string or null | yes |   |   |
| `plans[].setUp` | object or null | yes |   |   |
| `plans[].setUp.id` | string | yes |   |   |
| `plans[].setUp.every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `plans[].setUp.day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `plans[].setUp.hour` | number | yes |   |   |
| `plans[].setUp.questions` | array of object | yes |   |   |
| `plans[].setUp.questions[].id` | string | yes | min length 1, max length 40 |   |
| `plans[].setUp.questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `plans[].setUp.questions[].words` | string | yes | min length 1, max length 120 |   |
| `plans[].setUp.questions[].low` | string |   | max length 30 | rating: what 1 means |
| `plans[].setUp.questions[].high` | string |   | max length 30 | rating: what 5 means |
| `plans[].setUp.questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `plans[].setUp.on` | boolean | yes |   |   |
| `plans[].setUp.next` | string or null | yes |   | The next day one is due; null while it is off |
| `start` | object | yes |   |   |
| `start.every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `start.day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   | The day it is due; a daily one has none that matters |
| `start.hour` | number | yes |   |   |
| `start.questions` | array of object | yes | at least 1, at most 10 |   |
| `start.questions[].id` | string | yes | min length 1, max length 40 |   |
| `start.questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `start.questions[].words` | string | yes | min length 1, max length 120 |   |
| `start.questions[].low` | string |   | max length 30 | rating: what 1 means |
| `start.questions[].high` | string |   | max length 30 | rating: what 5 means |
| `start.questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |

### updatePlanSave

Ask everyone on a membership plan for an update, as updateSave does for one client: each person on the plan who has a coach, sent to that coach. Someone whose coach asks them for updates of their own is asked those instead. Turned off, no more are asked for.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `programs:clients` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `planId` | string | yes | min length 1, max length 64 |   |
| `id` | string |   | min length 1, max length 64 | The one to change; left out, a new one |
| `every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   | The day it is due; a daily one has none that matters |
| `hour` | integer | yes | ≥ 9, ≤ 22 | The hour of the gym's day it is due by |
| `questions` | array of object | yes | at least 1, at most 10 |   |
| `questions[].id` | string | yes | min length 1, max length 40 |   |
| `questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `questions[].words` | string | yes | min length 1, max length 120 |   |
| `questions[].low` | string |   | max length 30 | rating: what 1 means |
| `questions[].high` | string |   | max length 30 | rating: what 5 means |
| `questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `on` | boolean |   |   | False stops it; what was sent stays |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `every` | `"day"`, `"week"`, `"fortnight"`, `"month"` | yes |   |   |
| `day` | `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes |   |   |
| `hour` | number | yes |   |   |
| `questions` | array of object | yes |   |   |
| `questions[].id` | string | yes | min length 1, max length 40 |   |
| `questions[].kind` | `"rating"`, `"number"`, `"yesno"`, `"words"`, `"photo"`, `"body"` | yes |   | rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number |
| `questions[].words` | string | yes | min length 1, max length 120 |   |
| `questions[].low` | string |   | max length 30 | rating: what 1 means |
| `questions[].high` | string |   | max length 30 | rating: what 5 means |
| `questions[].unit` | string |   | max length 12 | A number's unit: hours, kg |
| `on` | boolean | yes |   |   |
| `next` | string or null | yes |   | The next day one is due; null while it is off |

### planUpdatesDaily

**Make the next updates for whole plans.** Once a day, makes the updates to be asked for in the next day of everyone on a membership plan whose customers are asked for them, each for their own coach. Someone with no coach, or with updates of their own, is not asked.

|  |  |
| --- | --- |
| Trigger | schedule, 10 3 * * * |
| Steps | `make` Make the next ones |

### planUpdateSetUp

**Ask a plan, when its update is set up.** When updates are set up or changed for everyone on a membership plan, makes the next ones.

|  |  |
| --- | --- |
| Trigger | record on programs.update (created, updated) |
| Steps | `make` Make the next ones |

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `training` |   | 8 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`record.usedBy`](/reference/operations/record/#recordusedby)
- [`extensionSettings.mine`](/reference/operations/extensionsettings/#extensionsettingsmine)
- [`settings.helpLine`](/reference/operations/settings/#settingshelpline)
- [`subscription.list`](/reference/operations/subscription/#subscriptionlist)
- [`staffing.now`](/reference/operations/staffing/#staffingnow)
- [`record.adultMayKeep`](/reference/operations/record/#recordadultmaykeep)
- [`notification.send`](/reference/operations/notification/#notificationsend)

Host modules it asks for: `ops`, `ai`, `routine-mail`, `email-send`.
