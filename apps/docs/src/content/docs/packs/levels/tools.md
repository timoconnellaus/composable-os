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
| `sets[].inviteWhen` | `"staff"`, `"itself"` | yes |   | Who invites people to a grading once they are ready: staff, or by itself |
| `sets[].certificate` | boolean | yes |   | People can save a certificate for a level they reached |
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
| `inviteWhen` | `"staff"`, `"itself"` |   |   | A new one: staff |
| `certificate` | boolean |   |   | People can open and save a certificate for a level reached here. A new one: no |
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
| `groups[].people[].invited` | boolean | yes |   | To a grading of this set still to come |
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
| `sets[].history` | array of object | yes |   | Every level they reached, newest first |
| `sets[].history[].id` | string | yes |   |   |
| `sets[].history[].name` | string | yes |   |   |
| `sets[].history[].color` | string | yes |   |   |
| `sets[].history[].stripes` | number | yes |   |   |
| `sets[].history[].standingId` | string | yes |   |   |
| `sets[].history[].on` | string | yes |   |   |
| `sets[].history[].by` | string or null | yes |   | Who gave it. Null: nobody, it came by itself |
| `sets[].history[].passed` | boolean | yes |   | At a grading |
| `sets[].history[].elsewhere` | boolean | yes |   |   |
| `sets[].history[].certificate` | boolean | yes |   | There is one to open: record.certificate |
| `sets[].lastGrading` | object or null | yes |   | The last grading they were at. Null: none |
| `sets[].lastGrading.on` | string | yes |   |   |
| `sets[].lastGrading.level` | string | yes |   |   |
| `sets[].lastGrading.passed` | boolean | yes |   |   |
| `sets[].lastGrading.note` | string or null | yes |   |   |
| `sets[].lastGrading.by` | string or null | yes |   |   |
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

### grade

Record that a person passed a level, or not yet. A pass puts them at the level, dated the grading's day, and they or their parents are told, unless it was over a month ago. Give `gradingId` on a grading day; leave it out for somebody who missed the day and passes later, in a class. `share` lets the person and their parents read the note. The same result twice changes nothing; the other result replaces it. Take it back with undoGrade.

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
| `outcome` | `"passed"`, `"not_yet"` | yes |   |   |
| `gradingId` | string |   | min length 1, max length 64 |   |
| `note` | string |   | max length 300 |   |
| `on` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day it was. Left out: the grading's, or today |
| `share` | boolean |   | default `false` | The person and their parents can read the note |

#### Output

No fields.

### undoGrade

Take back a pass or a not yet that was a mistake. The level the pass gave goes back too, and if it is done within two minutes nobody is told. The record of it is kept.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `resultId` | string | yes | min length 1, max length 64 |   |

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
| `people[].sets[].history` | array of object | yes |   | Every level they reached, newest first |
| `people[].sets[].history[].id` | string | yes |   |   |
| `people[].sets[].history[].name` | string | yes |   |   |
| `people[].sets[].history[].color` | string | yes |   |   |
| `people[].sets[].history[].stripes` | number | yes |   |   |
| `people[].sets[].history[].standingId` | string | yes |   |   |
| `people[].sets[].history[].on` | string | yes |   |   |
| `people[].sets[].history[].by` | string or null | yes |   | Who gave it. Null: nobody, it came by itself |
| `people[].sets[].history[].passed` | boolean | yes |   | At a grading |
| `people[].sets[].history[].elsewhere` | boolean | yes |   |   |
| `people[].sets[].history[].certificate` | boolean | yes |   | There is one to open: record.certificate |
| `people[].sets[].lastGrading` | object or null | yes |   | The last grading they were at. Null: none |
| `people[].sets[].lastGrading.on` | string | yes |   |   |
| `people[].sets[].lastGrading.level` | string | yes |   |   |
| `people[].sets[].lastGrading.passed` | boolean | yes |   |   |
| `people[].sets[].lastGrading.note` | string or null | yes |   |   |
| `people[].sets[].lastGrading.by` | string or null | yes |   |   |

## Automations

### everyMorning

**Levels after enough time.** Every morning, moves up each person whose time at a level is up, on the levels that move people by themselves, once everything else the level takes is done.

|  |  |
| --- | --- |
| Trigger | schedule, 0 5 * * * |
| Steps | `settle` Move up those whose time is up |

### tellResult

**Told how a grading went.** Two minutes after somebody passes, tells them and their parents, unless it was undone. A not yet is told only when the staff member shared a note, and one over a month old is not. Routine email: Grading results.

|  |  |
| --- | --- |
| Trigger | record on levels.result (created) |
| Steps | `settle` ; `check` Check it still stands; `tell` Tell them |
| Gatekeepers | `email-send` |

### tellNote

**Told of a note shared later.** When a note on a grading is first shared after they were told how it went, tells them and their parents, once. Not for a result over a month old. Routine email: Grading results.

|  |  |
| --- | --- |
| Trigger | fieldChanged on levels.result, field said |
| Steps | `settle` ; `check` Check it is still shared; `tell` Tell them |
| Gatekeepers | `email-send` |

## Grading days

Makes an event a grading: who is ready, who is invited, and a pass or not yet for each. On only while [ticketing](/packs/ticketing/) is installed and on.

### grading

What an event grades people for, and everybody it concerns: who is ready for their next level, who nearly is and what they lack, who is invited, booked and here, and each result. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `event` | object or null | yes |   | Null: it is not here |
| `event.id` | string | yes |   |   |
| `event.name` | string | yes |   |   |
| `event.startsAt` | string or null | yes |   |   |
| `event.timeZone` | string | yes |   |   |
| `event.takesPeople` | boolean | yes |   | On sale and not over: people can be invited |
| `event.day` | `"coming"`, `"today"`, `"over"` | yes |   | Its day, on its own clock. today, over: people can be passed |
| `grading` | object or null | yes |   | Null: it is not a grading |
| `grading.id` | string | yes |   |   |
| `grading.set` | object | yes |   |   |
| `grading.set.id` | string | yes |   |   |
| `grading.set.name` | string | yes |   |   |
| `grading.set.style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `grading.set.levels` | array of object | yes |   |   |
| `grading.set.levels[].id` | string | yes |   |   |
| `grading.set.levels[].name` | string | yes |   |   |
| `grading.set.levels[].color` | string | yes |   |   |
| `grading.set.levels[].stripes` | number | yes |   |   |
| `grading.levelIds` | array of string | yes |   | Empty: any of them |
| `grading.open` | boolean | yes |   | Everybody can book, not only the invited |
| `grading.invitesItself` | boolean | yes |   |   |
| `sets` | array of object | yes |   | The levels it could be for |
| `sets[].id` | string | yes |   |   |
| `sets[].name` | string | yes |   |   |
| `sets[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `sets[].levels` | array of object | yes |   |   |
| `sets[].levels[].id` | string | yes |   |   |
| `sets[].levels[].name` | string | yes |   |   |
| `sets[].levels[].color` | string | yes |   |   |
| `sets[].levels[].stripes` | number | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].person` | object | yes |   |   |
| `people[].person.id` | string | yes |   |   |
| `people[].person.name` | string | yes |   |   |
| `people[].level` | object | yes |   | The level they are graded for |
| `people[].level.id` | string | yes |   |   |
| `people[].level.name` | string | yes |   |   |
| `people[].level.color` | string | yes |   |   |
| `people[].level.stripes` | number | yes |   |   |
| `people[].now` | object or null | yes |   | The level they are at. Null: none yet |
| `people[].now.id` | string | yes |   |   |
| `people[].now.name` | string | yes |   |   |
| `people[].now.color` | string | yes |   |   |
| `people[].now.stripes` | number | yes |   |   |
| `people[].next` | object or null | yes |   | What they have towards it, while it is their next |
| `people[].next.name` | string | yes |   |   |
| `people[].next.classes` | object or null | yes |   |   |
| `people[].next.classes.attended` | number | yes |   |   |
| `people[].next.classes.needed` | number | yes |   |   |
| `people[].next.skillsDone` | number | yes |   |   |
| `people[].next.skillsNeeded` | number | yes |   |   |
| `people[].next.timeOn` | string or null | yes |   | The day their time at this level is up, if it is not |
| `people[].next.ready` | boolean | yes |   |   |
| `people[].ready` | boolean | yes |   |   |
| `people[].nearly` | boolean | yes |   | Not ready, and may well be by the day |
| `people[].away` | boolean | yes |   | Ready, and no class in 60 days: not invited with everybody |
| `people[].invitation` | object or null | yes |   |   |
| `people[].invitation.id` | string | yes |   |   |
| `people[].invitation.declined` | boolean | yes |   | They said not this time |
| `people[].ticket` | `"none"`, `"booked"`, `"here"` | yes |   | here: ticked in at the event |
| `people[].result` | object or null | yes |   |   |
| `people[].result.id` | string | yes |   |   |
| `people[].result.passed` | boolean | yes |   |   |
| `people[].result.note` | string or null | yes |   |   |
| `people[].result.shared` | boolean | yes |   | The person and their parents can read the note |
| `people[].result.certificate` | string or null | yes |   | The level given, when it has a certificate |

### setGrading

Say what an event grades people for: a set of levels and which of them, or null for nothing. Only the invited can then book it, unless `everybody` is true. When the set invites people by itself, whoever is ready is invited at once. Turning it off keeps every result. Refused with `own_rule` when the event already needs any one of several things, or asks only people under an age or new since a day: change that first, or set `everybody`.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |
| `setId` | string or null | yes |   |   |
| `levelIds` | array of string |   | at most 30, default `[]` | Empty: any of the set's levels |
| `everybody` | boolean |   | default `false` | People can book without an invitation |

#### Output

No fields.

### invite

Invite people to a grading: everybody who is ready, or the people named, ready or not. Each is invited for their next level, and they or their parents are told. Somebody ready with no class in 60 days is only invited by name. Nobody is invited twice.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gradingId` | string | yes | min length 1, max length 64 |   |
| `personIds` | array of string |   | at least 1, at most 200 | Left out: everybody ready |

#### Output

No fields.

### uninvite

Take back an invitation to a grading. They can't book it any more; a place they have already booked stays. If it is done within two minutes they are not told of the invitation.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `levels:coach` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `invitationId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"withdrawn"`, `"not_found"` | yes |   |   |

### nextGradings

The gradings somebody can be invited to now, soonest first: the set and levels each is for, and whether this person is invited. Read-only.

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
| `gradings` | array of object | yes |   |   |
| `gradings[].id` | string | yes |   |   |
| `gradings[].eventId` | string | yes |   |   |
| `gradings[].name` | string | yes |   |   |
| `gradings[].startsAt` | string or null | yes |   |   |
| `gradings[].timeZone` | string | yes |   |   |
| `gradings[].setId` | string | yes |   |   |
| `gradings[].levelIds` | array of string | yes |   | Every level it is for |
| `gradings[].invited` | boolean | yes |   |   |

### myGradings

The gradings you, or a child of yours, are invited to and can still book: for which level, when, and whether they have a place or said not this time. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `invitations` | array of object | yes |   |   |
| `invitations[].id` | string | yes |   |   |
| `invitations[].personId` | string | yes |   |   |
| `invitations[].name` | string | yes |   |   |
| `invitations[].self` | boolean | yes |   |   |
| `invitations[].level` | object | yes |   |   |
| `invitations[].level.id` | string | yes |   |   |
| `invitations[].level.name` | string | yes |   |   |
| `invitations[].level.color` | string | yes |   |   |
| `invitations[].level.stripes` | number | yes |   |   |
| `invitations[].style` | `"belt"`, `"mark"` | yes |   | How its levels are drawn |
| `invitations[].event` | object | yes |   |   |
| `invitations[].event.id` | string | yes |   |   |
| `invitations[].event.name` | string | yes |   |   |
| `invitations[].event.startsAt` | string or null | yes |   |   |
| `invitations[].event.timeZone` | string | yes |   |   |
| `invitations[].event.venue` | string or null | yes |   |   |
| `invitations[].booked` | boolean | yes |   |   |
| `invitations[].declined` | boolean | yes |   |   |

### answerInvitation

Say not this time to a grading you, or a child of yours, are invited to, or take that back. You can still book it. A place already booked is given up from the event, not here.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `invitationId` | string | yes | min length 1, max length 64 |   |
| `coming` | boolean | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"`, `"not_found"` | yes |   |   |

### tellInvited

**Told of an invitation.** Two minutes after somebody is invited to a grading, tells them and their parents, unless it was taken back. Routine email: Invitations to a grading.

|  |  |
| --- | --- |
| Trigger | record on levels.invitation (created) |
| Steps | `settle` ; `check` Check they are still invited; `tell` Tell them |
| Gatekeepers | `email-send` |

### inviteOnSale

**Invited when a grading goes on sale.** When a grading's event goes on sale, invites everybody who is ready, on the levels that invite by themselves.

|  |  |
| --- | --- |
| Trigger | fieldChanged on ticketing.event, field status |
| Steps | `invite` Invite everybody who is ready |

### inviteEachMorning

**Invited after enough time.** Every morning, invites whoever has become ready for a grading that can be booked, on the levels that invite by themselves.

|  |  |
| --- | --- |
| Trigger | schedule, 30 5 * * * |
| Steps | `invite` Invite everybody who is ready |

### inviteOnSkill

**Invited after a skill.** When a skill is ticked that makes somebody ready, invites them to the next grading, on the levels that invite by themselves.

|  |  |
| --- | --- |
| Trigger | record on levels.done (created) |
| Steps | `invite` Invite them if they are ready |

### eventChanged

**A grading's name and time.** When an event people are graded at is renamed or moved, keeps its new name and time for what they are told.

|  |  |
| --- | --- |
| Trigger | record on ticketing.event (updated) |
| Steps | `keep` Keep its name and time |

## Invited after a class

Invites somebody to a grading as soon as the last class they needed is ticked. On only while [ticketing](/packs/ticketing/) and [bookings](/packs/bookings/) are installed and on.

### inviteAfterAClass

**Invited after a class.** When the last class somebody needed is ticked, invites them to the next grading, on the levels that invite by themselves.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field state |
| Steps | `invite` Invite them if they are ready |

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
| `sets[].groups[].people[].invited` | boolean | yes |   | To a grading of this set still to come |

### nextClasses

The class types that need a level you, or a child of yours, are at: what a level just reached opens. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `opens` | array of object | yes |   |   |
| `opens[].personId` | string | yes |   |   |
| `opens[].levelId` | string | yes |   |   |
| `opens[].classes` | array of object | yes |   |   |
| `opens[].classes[].id` | string | yes |   |   |
| `opens[].classes[].name` | string | yes |   |   |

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

It may also call [`needs.check`](/reference/operations/needs/#needscheck).

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`me.family`](/reference/operations/me/#mefamily)
- [`record.usedBy`](/reference/operations/record/#recordusedby)
- [`public.list`](/reference/operations/public/#publiclist)

Host modules it asks for: `ops`, `routine-mail`, `email-send`.
