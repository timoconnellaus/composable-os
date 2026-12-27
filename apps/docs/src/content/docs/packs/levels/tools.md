---
title: "Levels and skills: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.levels.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### sets

Every set of levels and every single skill the business has set up, in order: each level's name, colour and what it takes (skills, classes at the level before, time), and the class types there are to choose from. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach`, `levels:setup` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sets` | array of object | yes |   |   |
| `sets[].id` | string | yes |   |   |
| `sets[].name` | string | yes |   |   |
| `sets[].kind` | `"levels"`, `"skill"` | yes |   |   |
| `sets[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `sets[].parentsSee` | boolean | yes |   |   |
| `sets[].classTypes` | array of string | yes |   |   |
| `sets[].levels` | array of object | yes |   |   |
| `sets[].levels[].id` | string | yes | min length 1, max length 64 | Left out: a new one |
| `sets[].levels[].name` | string | yes | min length 1, max length 60 |   |
| `sets[].levels[].color` | string | yes | pattern `^#[0-9a-f]{6}$` |   |
| `sets[].levels[].stripes` | integer | yes | ≥ 0, ≤ 4 |   |
| `sets[].levels[].movedBy` | `"coach"`, `"grading"`, `"itself"` | yes |   | Who moves people up to this level: staff at any time, at a grading, or by itself as soon as everything it takes is done |
| `sets[].levels[].classesNeeded` | integer or null | yes |   | Classes to attend at the level before. Needs Bookings |
| `sets[].levels[].classTypes` | array of string | yes | at most 50 | The class types counted. Empty: the set's |
| `sets[].levels[].time` | object or null | yes |   | Time to spend at the level before |
| `sets[].levels[].time.count` | integer | yes | ≥ 1, ≤ 120 |   |
| `sets[].levels[].time.unit` | `"weeks"`, `"months"` | yes |   |   |
| `sets[].levels[].skills` | array of object | yes |   |   |
| `sets[].levels[].skills[].id` | string | yes | min length 1, max length 64 | Left out: a new one |
| `sets[].levels[].skills[].name` | string | yes | min length 1, max length 120 |   |
| `sets[].levels[].skills[].video` | string (uri) or null | yes |   |   |
| `sets[].levels[].skills[].runsOutAfter` | integer or null | yes |   | Months a tick counts for. Null: for good |
| `sets[].levels[].skills[].auto` | object or null | yes |   |   |
| `sets[].levels[].skills[].auto.classes` | integer | yes | ≥ 1, ≤ 500 |   |
| `sets[].levels[].skills[].auto.classTypes` | array of string | yes | at most 50 | The class types counted. Empty: any |
| `sets[].levels[].skills[].from` | object or null | yes |   | The class type or one to one people get it in. Null: they ask. Needs Bookings |
| `sets[].levels[].skills[].from.kind` | `"class"`, `"oneToOne"` | yes |   |   |
| `sets[].levels[].skills[].from.id` | string | yes | min length 1, max length 64 |   |
| `sets[].levels[].skills[].afterOneToOne` | boolean | yes |   | With a one to one in `from`: ticked by itself once they came to it |
| `sets[].skill` | object or null | yes |   |   |
| `sets[].skill.id` | string | yes | min length 1, max length 64 | Left out: a new one |
| `sets[].skill.name` | string | yes | min length 1, max length 120 |   |
| `sets[].skill.video` | string (uri) or null | yes |   |   |
| `sets[].skill.runsOutAfter` | integer or null | yes |   | Months a tick counts for. Null: for good |
| `sets[].skill.auto` | object or null | yes |   |   |
| `sets[].skill.auto.classes` | integer | yes | ≥ 1, ≤ 500 |   |
| `sets[].skill.auto.classTypes` | array of string | yes | at most 50 | The class types counted. Empty: any |
| `sets[].skill.from` | object or null | yes |   | The class type or one to one people get it in. Null: they ask. Needs Bookings |
| `sets[].skill.from.kind` | `"class"`, `"oneToOne"` | yes |   |   |
| `sets[].skill.from.id` | string | yes | min length 1, max length 64 |   |
| `sets[].skill.afterOneToOne` | boolean | yes |   | With a one to one in `from`: ticked by itself once they came to it |
| `classTypes` | array of object or null | yes |   | Null: the business has no classes here, so nothing can count them |
| `classTypes.id` | string | yes |   |   |
| `classTypes.name` | string | yes |   |   |
| `oneToOnes` | array of object | yes |   | The one to ones people can get a skill in |
| `oneToOnes[].id` | string | yes |   |   |
| `oneToOnes[].name` | string | yes |   |   |

### save

Set up levels in order (belts, swim levels) or one skill on its own (an induction, a licence), or change one already there: give its id, and the ids of the levels and skills kept. On a change, whatever is left out stays as it is. Levels are saved in the order given. A level or skill is removed only when it is named in `remove`; one left out stays. Refused with nothing changed when two levels have the same name, or a level to remove has people at it, or something needs what is removed.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | The set to change. Left out: a new one |
| `name` | string | yes | min length 1, max length 80 |   |
| `kind` | `"levels"`, `"skill"` | yes |   |   |
| `style` | `"belt"`, `"mark"` |   |   | How its levels are drawn. A new one: mark |
| `parentsSee` | boolean |   |   | Whether a parent sees where their child is. A new one: yes |
| `classTypes` | array of string |   | at most 50 | The class types it is for. Empty: any. Needs Bookings |
| `levels` | array of object |   | at most 30 |   |
| `levels[].id` | string |   | min length 1, max length 64 | Left out: a new one |
| `levels[].name` | string | yes | min length 1, max length 60 |   |
| `levels[].color` | string | yes | pattern `^#[0-9a-f]{6}$` |   |
| `levels[].stripes` | integer |   | ≥ 0, ≤ 4 |   |
| `levels[].movedBy` | `"coach"`, `"grading"`, `"itself"` |   |   | Who moves people up to this level: staff at any time, at a grading, or by itself as soon as everything it takes is done |
| `levels[].classesNeeded` | integer or null |   |   | Classes to attend at the level before. Needs Bookings |
| `levels[].classTypes` | array of string |   | at most 50 | The class types counted. Empty: the set's |
| `levels[].time` | object or null |   |   | Time to spend at the level before |
| `levels[].time.count` | integer | yes | ≥ 1, ≤ 120 |   |
| `levels[].time.unit` | `"weeks"`, `"months"` | yes |   |   |
| `levels[].skills` | array of object |   | at most 40 |   |
| `levels[].skills[].id` | string |   | min length 1, max length 64 | Left out: a new one |
| `levels[].skills[].name` | string | yes | min length 1, max length 120 |   |
| `levels[].skills[].video` | string (uri) or null |   |   |   |
| `levels[].skills[].runsOutAfter` | integer or null |   |   | Months a tick counts for. Null: for good |
| `levels[].skills[].auto` | object or null |   |   |   |
| `levels[].skills[].auto.classes` | integer | yes | ≥ 1, ≤ 500 |   |
| `levels[].skills[].auto.classTypes` | array of string | yes | at most 50 | The class types counted. Empty: any |
| `levels[].skills[].from` | object or null |   |   | The class type or one to one people get it in. Null: they ask. Needs Bookings |
| `levels[].skills[].from.kind` | `"class"`, `"oneToOne"` | yes |   |   |
| `levels[].skills[].from.id` | string | yes | min length 1, max length 64 |   |
| `levels[].skills[].afterOneToOne` | boolean |   |   | With a one to one in `from`: ticked by itself once they came to it |
| `skill` | object or null |   |   | For one skill: the skill |
| `skill.id` | string |   | min length 1, max length 64 | Left out: a new one |
| `skill.name` | string | yes | min length 1, max length 120 |   |
| `skill.video` | string (uri) or null |   |   |   |
| `skill.runsOutAfter` | integer or null |   |   | Months a tick counts for. Null: for good |
| `skill.auto` | object or null |   |   |   |
| `skill.auto.classes` | integer | yes | ≥ 1, ≤ 500 |   |
| `skill.auto.classTypes` | array of string | yes | at most 50 | The class types counted. Empty: any |
| `skill.from` | object or null |   |   | The class type or one to one people get it in. Null: they ask. Needs Bookings |
| `skill.from.kind` | `"class"`, `"oneToOne"` | yes |   |   |
| `skill.from.id` | string | yes | min length 1, max length 64 |   |
| `skill.afterOneToOne` | boolean |   |   | With a one to one in `from`: ticked by itself once they came to it |
| `remove` | object |   | default `{"levels":[],"skills":[]}` |   |
| `remove.levels` | array of string |   | at most 30, default `[]` |   |
| `remove.skills` | array of string |   | at most 200, default `[]` |   |

#### Output

No fields.

### remove

Take a set of levels, or a single skill, out of the list. Nobody sees it any more; what each person reached is kept, and comes back if it is put back with putBack.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### putBack

Put back a set of levels, or a single skill, that was taken out of the list.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"back"`, `"not_found"` | yes |   |   |

### people

Who is at each level of a set, with what each has towards the next, or for a single skill who has it and when it runs out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `setId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groups` | array of object | yes |   |   |
| `groups[].level` | object or null | yes |   | Null: no level yet |
| `groups[].level.id` | string | yes |   |   |
| `groups[].level.name` | string | yes |   |   |
| `groups[].level.color` | string | yes |   |   |
| `groups[].level.stripes` | number | yes |   |   |
| `groups[].people` | array of object | yes |   |   |
| `groups[].people[].person` | object | yes |   |   |
| `groups[].people[].person.id` | string | yes |   |   |
| `groups[].people[].person.name` | string | yes |   |   |
| `groups[].people[].since` | string or null | yes |   |   |
| `groups[].people[].next` | object or null | yes |   | What is left for the next level. Null: they are at the top |
| `groups[].people[].next.name` | string | yes |   |   |
| `groups[].people[].next.classes` | object or null | yes |   |   |
| `groups[].people[].next.classes.attended` | number | yes |   |   |
| `groups[].people[].next.classes.needed` | number | yes |   |   |
| `groups[].people[].next.skillsDone` | number | yes |   |   |
| `groups[].people[].next.skillsNeeded` | number | yes |   |   |
| `groups[].people[].next.timeOn` | string or null | yes |   | The day their time at this level is up, if it is not |
| `groups[].people[].next.ready` | boolean | yes |   |   |
| `skill` | array of object | yes |   | For a single skill: who has it, the ones that ran out too |
| `skill[].person` | object | yes |   |   |
| `skill[].person.id` | string | yes |   |   |
| `skill[].person.name` | string | yes |   |   |
| `skill[].doneOn` | string | yes |   |   |
| `skill[].runsOut` | string or null | yes |   |   |
| `skill[].counts` | boolean | yes |   |   |

### person

One person in every set of levels and every single skill: the level they are at and since when, each skill of the next with whether it is done, classes and time towards it, and whether they are ready to move up. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `person` | object | yes |   |   |
| `person.id` | string | yes |   |   |
| `person.name` | string | yes |   |   |
| `sets` | array of object | yes |   |   |
| `sets[].setId` | string | yes |   |   |
| `sets[].set` | string | yes |   |   |
| `sets[].kind` | `"levels"`, `"skill"` | yes |   |   |
| `sets[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `sets[].level` | object or null | yes |   | The level they are at. Null: none yet |
| `sets[].level.id` | string | yes |   |   |
| `sets[].level.name` | string | yes |   |   |
| `sets[].level.color` | string | yes |   |   |
| `sets[].level.stripes` | number | yes |   |   |
| `sets[].level.standingId` | string | yes |   |   |
| `sets[].level.since` | string | yes |   |   |
| `sets[].next` | object or null | yes |   | What is left for the next level. Null: they are at the top |
| `sets[].next.id` | string | yes |   |   |
| `sets[].next.name` | string | yes |   |   |
| `sets[].next.color` | string | yes |   |   |
| `sets[].next.stripes` | number | yes |   |   |
| `sets[].next.movedBy` | `"coach"`, `"grading"`, `"itself"` | yes |   | Who moves people up to this level: staff at any time, at a grading, or by itself as soon as everything it takes is done |
| `sets[].next.skills` | array of object | yes |   |   |
| `sets[].next.skills[].id` | string | yes |   |   |
| `sets[].next.skills[].name` | string | yes |   |   |
| `sets[].next.skills[].video` | string or null | yes |   |   |
| `sets[].next.skills[].done` | boolean | yes |   | Done, and counting today |
| `sets[].next.skills[].doneId` | string or null | yes |   |   |
| `sets[].next.skills[].doneOn` | string or null | yes |   |   |
| `sets[].next.skills[].runsOut` | string or null | yes |   | The day it stops, or stopped, counting |
| `sets[].next.classes` | object or null | yes |   | Classes attended since they reached their level. Null: none are needed |
| `sets[].next.classes.attended` | number | yes |   |   |
| `sets[].next.classes.needed` | number | yes |   |   |
| `sets[].next.time` | object or null | yes |   | Time at their level, and the day it is up. Null: none is needed |
| `sets[].next.time.count` | number | yes |   |   |
| `sets[].next.time.unit` | `"weeks"`, `"months"` | yes |   |   |
| `sets[].next.time.on` | string | yes |   |   |
| `sets[].next.time.met` | boolean | yes |   |   |
| `sets[].next.ready` | boolean | yes |   | Everything it takes is done. False for a level that asks for nothing |
| `sets[].skill` | object or null | yes |   | The one skill of a set that is a single skill |
| `sets[].skill.id` | string | yes |   |   |
| `sets[].skill.name` | string | yes |   |   |
| `sets[].skill.video` | string or null | yes |   |   |
| `sets[].skill.done` | boolean | yes |   | Done, and counting today |
| `sets[].skill.doneId` | string or null | yes |   |   |
| `sets[].skill.doneOn` | string or null | yes |   |   |
| `sets[].skill.runsOut` | string or null | yes |   | The day it stops, or stopped, counting |
| `sets[].levels` | array of object | yes |   |   |
| `sets[].levels[].id` | string | yes |   |   |
| `sets[].levels[].name` | string | yes |   |   |
| `sets[].levels[].color` | string | yes |   |   |
| `sets[].levels[].stripes` | number | yes |   |   |

### find

Look a person up by name to give them a level or a skill: at most 10 people whose name contains the text, each with their email so two of one name are told apart. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | min length 2, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].id` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].email` | string or null | yes |   |   |

### tickSkill

Mark that a person has a skill, today unless a day is given. `elsewhere` is for one they learned before coming here. If it completes a level that moves people by itself, they move. Take it back with untick.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `skillId` | string | yes | min length 1, max length 64 |   |
| `on` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day they did it. Left out: today. Never a day to come |
| `elsewhere` | boolean |   | default `false` |   |

#### Output

No fields.

### untick

Take back that a person has a skill, when it was ticked by mistake. It stops counting at once; the record of it is kept.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `doneId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"undone"`, `"not_found"` | yes |   |   |

### move

Put a person at a level: their first, the next one up, or any other, whether or not they have done all it takes. Moving down takes back the levels above. Give `from` (the level on the screen, null for none) so that a person someone else moved meanwhile is not moved twice. Take a move up back with undoMove.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `levelId` | string | yes | min length 1, max length 64 |   |
| `from` | string or null |   |   |   |
| `since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day they reached it. Left out: today. Never a day to come |

#### Output

No fields.

### undoMove

Take back a move up that was a mistake: the person is at the level they were at before. The record of the move is kept.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `standingId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"undone"`, `"not_found"` | yes |   |   |

### holds

Whether a person has a level or higher (and no higher than another, when one is given), or has a skill, today. For a rule that depends on it, such as who may book a class. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `levelId` | string |   | min length 1, max length 64 | This level or any above it |
| `noHigherThanId` | string |   | min length 1, max length 64 | With levelId: a level of the same set |
| `skillId` | string |   | min length 1, max length 64 | In place of a level: this skill |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `holds` | boolean | yes |   |   |
| `reason` | `"ok"`, `"no_level"`, `"below"`, `"above"`, `"not_done"`, `"ran_out"`, `"not_found"` | yes |   |   |
| `level` | object or null | yes |   | The level they are at, when a level was asked about |
| `level.id` | string | yes |   |   |
| `level.name` | string | yes |   |   |

### mine

Your levels and skills, and your children's where the business shows them to parents: the level each is at and since when, and what is left for the next. Only sets they have started. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].self` | boolean | yes |   |   |
| `people[].sets` | array of object | yes |   |   |
| `people[].sets[].setId` | string | yes |   |   |
| `people[].sets[].set` | string | yes |   |   |
| `people[].sets[].kind` | `"levels"`, `"skill"` | yes |   |   |
| `people[].sets[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `people[].sets[].level` | object or null | yes |   | The level they are at. Null: none yet |
| `people[].sets[].level.id` | string | yes |   |   |
| `people[].sets[].level.name` | string | yes |   |   |
| `people[].sets[].level.color` | string | yes |   |   |
| `people[].sets[].level.stripes` | number | yes |   |   |
| `people[].sets[].level.standingId` | string | yes |   |   |
| `people[].sets[].level.since` | string | yes |   |   |
| `people[].sets[].next` | object or null | yes |   | What is left for the next level. Null: they are at the top |
| `people[].sets[].next.id` | string | yes |   |   |
| `people[].sets[].next.name` | string | yes |   |   |
| `people[].sets[].next.color` | string | yes |   |   |
| `people[].sets[].next.stripes` | number | yes |   |   |
| `people[].sets[].next.movedBy` | `"coach"`, `"grading"`, `"itself"` | yes |   | Who moves people up to this level: staff at any time, at a grading, or by itself as soon as everything it takes is done |
| `people[].sets[].next.skills` | array of object | yes |   |   |
| `people[].sets[].next.skills[].id` | string | yes |   |   |
| `people[].sets[].next.skills[].name` | string | yes |   |   |
| `people[].sets[].next.skills[].video` | string or null | yes |   |   |
| `people[].sets[].next.skills[].done` | boolean | yes |   | Done, and counting today |
| `people[].sets[].next.skills[].doneId` | string or null | yes |   |   |
| `people[].sets[].next.skills[].doneOn` | string or null | yes |   |   |
| `people[].sets[].next.skills[].runsOut` | string or null | yes |   | The day it stops, or stopped, counting |
| `people[].sets[].next.classes` | object or null | yes |   | Classes attended since they reached their level. Null: none are needed |
| `people[].sets[].next.classes.attended` | number | yes |   |   |
| `people[].sets[].next.classes.needed` | number | yes |   |   |
| `people[].sets[].next.time` | object or null | yes |   | Time at their level, and the day it is up. Null: none is needed |
| `people[].sets[].next.time.count` | number | yes |   |   |
| `people[].sets[].next.time.unit` | `"weeks"`, `"months"` | yes |   |   |
| `people[].sets[].next.time.on` | string | yes |   |   |
| `people[].sets[].next.time.met` | boolean | yes |   |   |
| `people[].sets[].next.ready` | boolean | yes |   | Everything it takes is done. False for a level that asks for nothing |
| `people[].sets[].skill` | object or null | yes |   | The one skill of a set that is a single skill |
| `people[].sets[].skill.id` | string | yes |   |   |
| `people[].sets[].skill.name` | string | yes |   |   |
| `people[].sets[].skill.video` | string or null | yes |   |   |
| `people[].sets[].skill.done` | boolean | yes |   | Done, and counting today |
| `people[].sets[].skill.doneId` | string or null | yes |   |   |
| `people[].sets[].skill.doneOn` | string or null | yes |   |   |
| `people[].sets[].skill.runsOut` | string or null | yes |   | The day it stops, or stopped, counting |

## Automations

### everyMorning

**Levels after enough time.** Every morning, moves up each person whose time at a level is up, on the levels that move people by themselves, once everything else the level takes is done.

|  |  |
| --- | --- |
| Trigger | schedule, 0 5 * * * |
| Steps | `settle` Move up those whose time is up |

## Classes

Counts the classes a person attended towards their next level or a skill, and shows a class's people by level. On only while [bookings](/packs/bookings/) is installed and on.

### classLevels

A class's people by level: for each set of levels the class is for, who is at which level, how many classes and skills they have towards the next, and who is ready to move up. Everyone booked or marked on the class. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `class` | object | yes |   |   |
| `class.id` | string | yes |   |   |
| `class.title` | string | yes |   |   |
| `class.startsAt` | string or null | yes |   |   |
| `class.timeZone` | string | yes |   |   |
| `class.booked` | number | yes |   |   |
| `sets` | array of object | yes |   |   |
| `sets[].id` | string | yes |   |   |
| `sets[].name` | string | yes |   |   |
| `sets[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `sets[].groups` | array of object | yes |   |   |
| `sets[].groups[].level` | object or null | yes |   | Null: no level yet |
| `sets[].groups[].level.id` | string | yes |   |   |
| `sets[].groups[].level.name` | string | yes |   |   |
| `sets[].groups[].level.color` | string | yes |   |   |
| `sets[].groups[].level.stripes` | number | yes |   |   |
| `sets[].groups[].people` | array of object | yes |   |   |
| `sets[].groups[].people[].person` | object | yes |   |   |
| `sets[].groups[].people[].person.id` | string | yes |   |   |
| `sets[].groups[].people[].person.name` | string | yes |   |   |
| `sets[].groups[].people[].since` | string or null | yes |   |   |
| `sets[].groups[].people[].next` | object or null | yes |   | What is left for the next level. Null: they are at the top |
| `sets[].groups[].people[].next.name` | string | yes |   |   |
| `sets[].groups[].people[].next.classes` | object or null | yes |   |   |
| `sets[].groups[].people[].next.classes.attended` | number | yes |   |   |
| `sets[].groups[].people[].next.classes.needed` | number | yes |   |   |
| `sets[].groups[].people[].next.skillsDone` | number | yes |   |   |
| `sets[].groups[].people[].next.skillsNeeded` | number | yes |   |   |
| `sets[].groups[].people[].next.timeOn` | string or null | yes |   | The day their time at this level is up, if it is not |
| `sets[].groups[].people[].next.ready` | boolean | yes |   |   |

### afterAClass

**Skills and levels after a class.** When a customer is marked as attended, ticks a skill set to be done by itself after a number of classes, and moves them up to a level that moves people by itself once everything it takes is done. Does nothing for the levels and skills a person decides.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field state |
| Steps | `settle` Tick skills and move them up |

### afterAOneToOne

**Skills after a one to one.** When a customer came to a one to one that a skill is done by itself after (a first assessment), ticks that skill. Does nothing for the skills a person ticks.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.appointment, field state |
| Steps | `tick` Tick the skill |

### everyMorningWithClasses

**Levels after enough time and classes.** Every morning, moves up each person whose time at a level is up and who has attended the classes it takes, on the levels that move people by themselves.

|  |  |
| --- | --- |
| Trigger | schedule, 15 5 * * * |
| Steps | `settle` Move up those whose time is up |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`me.family`](/reference/operations/me/#mefamily)
- [`record.usedBy`](/reference/operations/record/#recordusedby)

Host modules it asks for: `ops`.
