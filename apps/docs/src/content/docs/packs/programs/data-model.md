---
title: "Programs: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A domain pack: it serves one kind of business. It may require general packs; no general pack requires it.

Requires [bookings](/packs/bookings/): the host refuses to install it while one is missing.

## Exercise (`programs.exercise`)

One exercise of the bank every program is built from.

|  |  |
| --- | --- |
| Plural | Exercises |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 20 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`customer`](/reference/behaviours/#customer), [`unique`](/reference/behaviours/#unique), [`signedIn`](/reference/behaviours/#signedin) |
| Indexes | `theme`; `measure`; `type`; `owner` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `video` | `url` | Demo video |   |   |   |
| `cues` | `longText` | Coaching cues |   |   |   |
| `theme` | `select` | Theme |   | one of `mobility`, `strength`, `handstands`, `skill`, `conditioning` |   |
| `level` | `select` | Level |   | one of `beginner`, `intermediate`, `advanced` |   |
| `equipment` | `multiSelect` | Equipment |   | one of `none`, `rings`, `bar`, `parallettes`, `kettlebell`, `dumbbell`, `barbell`, `band`, `box` |   |
| `type` | `select` | Training type |   | one of `strength`, `power`, `muscle`, `muscularEndurance`, `conditioning`, `aerobicEndurance`, `skill`, `mobility`, `stability`, `recovery` | The main kind of training it is: one of ten, the same in every gym. |
| `secondType` | `select` | Second type |   | one of `strength`, `power`, `muscle`, `muscularEndurance`, `conditioning`, `aerobicEndurance`, `skill`, `mobility`, `stability`, `recovery` | Another kind of training it also is, never the main one. Counts half. |
| `area` | `multiSelect` | Body areas |   | one of `push`, `pull`, `legs`, `core`, `fullBody` | What it works: one or two of push, pull, legs, core and full body. |
| `joints` | `multiSelect` | Joints and regions |   | one of `shoulders`, `wrists`, `spine`, `hips`, `legs`, `core`, `upper` |   |
| `measure` | `select` | Measured by | yes | one of `weight_reps`, `reps`, `time`, `hold`, `distance`; default `"reps"` | What one set of it records. |
| `easier` | `relation` | Easier versions |   | to `programs.exercise`, many |   |
| `harder` | `relation` | Harder versions |   | to `programs.exercise`, many |   |
| `owner` | `relation` | Whose own |   | to `person`; read-only | The member who added it for themselves; empty for one of the bank's. |
| `source` | `select` | Where it came from |   | one of `own`; read-only | Their own: a member added it for their own workouts. It is never in the bank, and only they and the coach they are with now read it. |
| `ownKey` | `text` | Key |   | read-only | Made on the member's phone: one record per key and member. |

### Relations

- `easier` → `programs.exercise` (many)
- `harder` → `programs.exercise` (many)
- `owner` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New exercise",
    "fields": [
      "name",
      "type",
      "measure"
    ]
  },
  "customer": {
    "field": "owner",
    "read": [
      "name",
      "video",
      "cues",
      "theme",
      "level",
      "equipment",
      "type",
      "secondType",
      "area",
      "joints",
      "measure",
      "easier",
      "harder",
      "source",
      "ownKey"
    ],
    "write": [],
    "private": {
      "field": "source",
      "in": [
        "own"
      ]
    }
  },
  "unique": [
    {
      "fields": [
        "owner",
        "ownKey"
      ]
    }
  ],
  "signedIn": {
    "read": [
      "name",
      "video",
      "cues",
      "theme",
      "level",
      "equipment",
      "type",
      "secondType",
      "area",
      "joints",
      "measure",
      "easier",
      "harder"
    ]
  }
}
```

</details>

## Program (`programs.program`)

A plan of weeks of sessions, built from the bank: a class program, a client's own, or an online program, sold as a course and done by each person from the day they join. Coaches edit the working copy; people are given a published version.

|  |  |
| --- | --- |
| Plural | Programs |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 21 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`publishable`](/reference/behaviours/#publishable), [`unique`](/reference/behaviours/#unique) |
| Indexes | `kind`; `person`; `classType`; `library`; `client` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `kind` | `select` | Kind | yes | one of `class`, `client`, `course`; default `"client"` |   |
| `person` | `relation` | For |   | to `person` | Whose program it is, for a client program written for one person. Left empty, a client program is one to reuse: it can be given to several people unchanged. |
| `classType` | `relation` | Class |   | to `bookings.classtype` | The class a class program is written for. |
| `client` | `relation` | Client |   | to `programs.client` | The client it is written for: one person or a small group. Its sessions follow the working copy, with no Publish. |
| `theme` | `text` | Theme |   |   |   |
| `sessionsPerWeek` | `number` | Sessions a week |   | min 1; max 7 | Online: how the sessions' suggested days are spread from the day a person joins. |
| `where` | `select` | Where |   | one of `home`, `gym` |   |
| `startLevel` | `select` | Starting level |   | one of `pick`, `test`, `first` | Online: how each person's starting level on a progression is set. A test on day 1 comes with assessments. |
| `sameSession` | `boolean` | Same session every day |   |   | A class program: every class of the week runs session 1, whatever number its timetable line names. |
| `inTurn` | `boolean` | Next session every class |   |   | A class program: its sessions are one list, and each class of the week takes the next, starting again after the last. Never on with Same session every day. |
| `starts` | `select` | Starts |   | one of `join`, `date`, `rule` | Online: when each person starts. Their first day (the day they get it), one date for everyone, or so long before or after a date of theirs. |
| `startsOn` | `date` | Start date |   |   | Online, starting on a date: the day everyone starts. |
| `startRule` | `document` | Start rule |   |   | Online, starting before or after a date: { n, unit: days\|weeks, side: before\|after, from: gym\|got\|finish\|own, program?, own?, late: fit\|first }. From the day they joined the gym, got the program, finished another program (program), or a date kept for them by name (own, such as Competition). |
| `after` | `relation` | Next program |   | to `programs.program` | Online: the program each person goes on to when they finish this one. |
| `copiedFrom` | `relation` | Copied from |   | to `programs.program` |   |
| `library` | `boolean` | In the program library |   |   | A named program to start others from, or to give to several people as it is. |
| `guidance` | `longText` | Guidance for coaches |   |   | For whoever runs it. Never shown to members. |
| `layout` | `document` | Layout | yes |   | Weeks of sessions of blocks of items, each item bank exercises with typed sets, or up to five levels; notes for coaches unless marked as shown to members. |
| `importKey` | `text` | Import key |   | read-only | The key it was saved under (its document's name in the source): one program per key. |
| `importedHash` | `text` | Imported content |   | read-only | What was last saved under its key, so a save again never overwrites an edit. |

### Relations

- `person` → `person`
- `classType` → `bookings.classtype`
- `client` → `programs.client`
- `after` → `programs.program`
- `copiedFrom` → `programs.program`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New program",
    "fields": [
      "title",
      "kind",
      "layout"
    ]
  },
  "publishable": {
    "content": [
      "title",
      "kind",
      "theme",
      "guidance",
      "layout",
      "sessionsPerWeek",
      "where",
      "startLevel",
      "sameSession",
      "inTurn"
    ],
    "pinnedBy": {
      "object": "assignment",
      "field": "program",
      "version": "programVersion",
      "live": {
        "field": "state",
        "in": [
          "generating",
          "active"
        ]
      }
    }
  },
  "unique": [
    {
      "fields": [
        "importKey"
      ]
    }
  ]
}
```

</details>

## Client (`programs.client`)

Someone a coach writes programs for: one person, or a small group that trains together on one program. Holds the days they train.

|  |  |
| --- | --- |
| Plural | Clients |
| Title field | `name` |
| Listed in | no menu: reached by links and search |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | The person's name, or the group's. |
| `people` | `relation` | People | yes | to `person`, many | Who it is: one person, or each person of a small group. |
| `days` | `multiSelect` | Training days |   | one of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` | The days they train. Their program's sessions fall on these days, in order. Empty: the sessions are numbered and done in order, whenever they train. |
| `sessionsPerWeek` | `number` | Sessions a week |   | min 1; max 7 | How many sessions a week a new program of theirs starts with. |

### Relations

- `people` → `person` (many)

## Date (`programs.keydate`)

A date kept for a person, by name: a competition, a holiday. An online program may start a number of days or weeks before or after it.

|  |  |
| --- | --- |
| Plural | Dates |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | What the date is: Competition. |
| `person` | `relation` | Person | yes | to `person` |   |
| `date` | `date` | Date | yes |   |   |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "name"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "date"
    ],
    "write": []
  }
}
```

</details>

## Assignment (`programs.assignment`)

A published version of a program given to a person or to a class type from a start date: its dated sessions are made from that version and keep it.

|  |  |
| --- | --- |
| Plural | Assignments |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 22 |
| Behaviours | [`team`](/reference/behaviours/#team), [`states`](/reference/behaviours/#states), [`customer`](/reference/behaviours/#customer), [`signedIn`](/reference/behaviours/#signedin) |
| Indexes | `person, state`; `kind, state`; `classType, state`; `program`; `coach, state`; `client, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `program` | `relation` | Program | yes | to `programs.program` |   |
| `programVersion` | `number` | Version |   | read-only | The program's published version this follows. |
| `kind` | `select` | For |   | one of `personal`, `class`; read-only | A person's own, or a class type's (read by every signed-in member). |
| `person` | `relation` | Person |   | to `person` |   |
| `classType` | `relation` | Class type |   | to `bookings.classtype` |   |
| `client` | `relation` | Client |   | to `programs.client`; read-only | The client whose program this is. Its sessions that are not done follow the program as it is changed, with no Publish. |
| `startDate` | `date` | Starts | yes |   |   |
| `endDate` | `date` | Ends |   |   |   |
| `sessionCount` | `number` | Sessions |   | min 0; read-only |   |
| `weekly` | `boolean` | Runs by session number |   | read-only | A class program in its class type's queue: each weekly class runs the session its timetable line names, from the start week until the next program starts. |
| `sameSession` | `boolean` | Same session every day |   | read-only |   |
| `inTurn` | `boolean` | Next session every class |   | read-only |   |
| `turnNumbers` | `text` | Session numbers in turn |   | read-only |   |
| `numbered` | `boolean` | Done in order |   | read-only |   |
| `startLevel` | `select` | Starting level |   | one of `pick`, `test`, `first`; read-only |   |
| `state` | `select` | State |   | one of `generating`, `waiting`, `starting`, `active`, `ended`, `cancelled` |   |
| `assignedBy` | `user` | Assigned by |   |   |   |
| `assignedByName` | `text` | Assigned by |   |   |   |
| `waitingOn` | `select` | Waiting for |   | one of `own`, `finish`, `gym`; read-only |   |
| `claimedOn` | `date` | Being started on |   | read-only | The gym's day a run took this entry to start it; tried again from the next. |
| `startingFrom` | `date` | Started from |   | read-only | The gym's day it was first taken to be started: a later try gives the program from the same day, so it is the same program given, not a second. |
| `waitingName` | `text` | Waiting for (name) |   | read-only | The date's name (Competition), or the other program's title. |
| `coach` | `user` | Coach |   | a person's to change | Who looks after this client on it. With the coach role, they see and log this person's training while it is active, and no one else's. A person chooses it: anyone else's change waits for a person. |

### Relations

- `program` → `programs.program`
- `person` → `person`
- `classType` → `bookings.classtype`
- `client` → `programs.client`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "team": {
    "person": "person",
    "staff": [
      "coach"
    ],
    "live": [
      "generating",
      "active"
    ]
  },
  "states": {
    "field": "state",
    "initial": "generating",
    "moves": [
      {
        "from": "generating",
        "to": "active",
        "by": [
          "staff"
        ]
      },
      {
        "from": "generating",
        "to": "waiting",
        "by": [
          "staff"
        ]
      },
      {
        "from": "waiting",
        "to": "starting",
        "by": [
          "staff"
        ]
      },
      {
        "from": "starting",
        "to": "waiting",
        "by": [
          "staff"
        ]
      },
      {
        "from": "active",
        "to": "ended",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": [
          "generating",
          "waiting",
          "starting",
          "active"
        ],
        "to": "cancelled",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "customer": {
    "field": "person",
    "read": [
      "title",
      "programVersion",
      "kind",
      "classType",
      "startDate",
      "endDate",
      "state",
      "numbered",
      "startLevel",
      "weekly",
      "sameSession",
      "inTurn",
      "waitingOn",
      "waitingName",
      "assignedByName",
      "coach"
    ],
    "write": []
  },
  "signedIn": {
    "read": [
      "title",
      "programVersion",
      "kind",
      "classType",
      "startDate",
      "endDate",
      "state",
      "weekly",
      "sameSession",
      "inTurn"
    ],
    "when": {
      "field": "kind",
      "in": [
        "class"
      ]
    }
  }
}
```

</details>

## Session (`programs.session`)

One dated session of an assignment: its plan as the assigned version had it, and whether it was done. Or one done before the platform, brought in by an import, or a workout the member made themselves.

|  |  |
| --- | --- |
| Plural | Sessions |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`counted`](/reference/behaviours/#counted), [`customer`](/reference/behaviours/#customer), [`unique`](/reference/behaviours/#unique), [`signedIn`](/reference/behaviours/#signedin) |
| Indexes | `person, date`; `kind, date`; `classType, date`; `assignment, week`; `key` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `assignment` | `relation` | Assignment |   | to `programs.assignment` | Every session but an imported one and a member's own is an assignment's. |
| `program` | `relation` | Program |   | to `programs.program` |   |
| `programVersion` | `number` | Version |   | read-only |   |
| `kind` | `select` | For |   | one of `personal`, `class`; read-only | A person's own, or a class type's (read by every signed-in member). |
| `person` | `relation` | Person |   | to `person` |   |
| `classType` | `relation` | Class type |   | to `bookings.classtype` |   |
| `programTitle` | `text` | Program |   | read-only | The program's title in the assigned version, so a member reads it with the session. |
| `classTypeName` | `text` | Class type |   | read-only |   |
| `date` | `date` | Date | yes |   |   |
| `week` | `number` | Week |   | min 1; max 52; read-only |   |
| `number` | `number` | Session |   | min 1; read-only |   |
| `weekly` | `boolean` | Run at every class of its week |   | read-only | A queued class program's session: dated by its week's first day, run on any day of that week by the classes whose series names its number. |
| `day` | `number` | Day of the week |   | min 1; max 7; read-only |   |
| `position` | `number` | Place in its week |   | read-only | The session's index in its week of the layout, from 0. |
| `key` | `text` | Key |   | read-only | Assignment, week and place: one session per place. |
| `focus` | `text` | Focus |   |   |   |
| `plan` | `document` | Plan |   | read-only | The session of the layout, as the assigned version had it. |
| `state` | `select` | State |   | one of `planned`, `done`, `skipped` |   |
| `completedAt` | `datetime` | Marked at |   |   |   |
| `completedBy` | `user` | Marked by |   |   |   |
| `completedByName` | `text` | Marked by |   |   |   |
| `source` | `select` | Where it came from |   | one of `import`, `own` | Imported: brought in from before the platform; it started nothing when it was. Their own: a workout the member made themselves, read by them and the coach they are with now. |
| `ownKey` | `text` | Key |   | read-only | Made on the member's phone: one record per key and member. |
| `changedAt` | `number` | Changed at |   | min 0 | The phone's clock when the member last changed it, in milliseconds. |
| `startedAt` | `datetime` | Started at |   |   |   |
| `minutes` | `number` | Minutes |   | min 0; max 1440 |   |
| `workoutKey` | `text` | Saved workout |   |   | The key of the member's saved workout it was made from. |
| `imported` | `formula` | Imported |   |   |   |

### Relations

- `assignment` → `programs.assignment`
- `program` → `programs.program`
- `person` → `person`
- `classType` → `bookings.classtype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "planned",
    "moves": [
      {
        "from": "planned",
        "to": "done",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": "planned",
        "to": "skipped",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": [
          "done",
          "skipped"
        ],
        "to": "planned",
        "by": [
          "staff",
          "customer"
        ],
        "staffOnly": "imported"
      }
    ]
  },
  "counted": {
    "as": "workout",
    "when": {
      "field": "state",
      "in": [
        "done"
      ]
    },
    "at": "date",
    "title": "name"
  },
  "customer": {
    "field": "person",
    "read": [
      "name",
      "assignment",
      "program",
      "programVersion",
      "kind",
      "classType",
      "programTitle",
      "classTypeName",
      "date",
      "week",
      "number",
      "weekly",
      "day",
      "position",
      "focus",
      "plan",
      "state",
      "completedAt",
      "source",
      "ownKey",
      "changedAt",
      "startedAt",
      "minutes",
      "workoutKey"
    ],
    "write": [],
    "delete": "private",
    "private": {
      "field": "source",
      "in": [
        "own"
      ]
    }
  },
  "unique": [
    {
      "fields": [
        "person",
        "ownKey"
      ]
    }
  ],
  "signedIn": {
    "read": [
      "name",
      "assignment",
      "programVersion",
      "kind",
      "classType",
      "programTitle",
      "classTypeName",
      "date",
      "week",
      "number",
      "weekly",
      "day",
      "position",
      "focus",
      "plan"
    ],
    "when": {
      "field": "kind",
      "in": [
        "class"
      ]
    }
  }
}
```

</details>

## Progression (`programs.progression`)

An ordered list of levels, each an exercise of the bank (tuck, advanced tuck, straddle, full). A program item names one, and each person does their own level.

|  |  |
| --- | --- |
| Plural | Progressions |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 24 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`signedIn`](/reference/behaviours/#signedin) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `description` | `longText` | Description |   |   |   |
| `ladder` | `document` | Levels | yes |   | 2 to 12 levels in order, each a bank exercise, with the standard to move on. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New progression",
    "fields": [
      "name",
      "ladder"
    ]
  },
  "signedIn": {
    "read": [
      "name",
      "description",
      "ladder"
    ]
  }
}
```

</details>

## Level (`programs.position`)

One person's current level on one progression. Changed only by the level operations; every change is a move.

|  |  |
| --- | --- |
| Plural | Levels |
| Title field | `label` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 25 |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `progression, level` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Level | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `progression` | `relation` | Progression | yes | to `programs.progression` |   |
| `level` | `number` | Level | yes | min 1; max 12 |   |
| `changedBy` | `user` | Changed by (coach) |   |   |   |
| `changedByName` | `text` | Changed by |   |   |   |
| `changedAt` | `datetime` | Changed |   |   |   |

### Relations

- `person` → `person`
- `progression` → `programs.progression`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "progression"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "label",
      "progression",
      "level",
      "changedByName",
      "changedAt"
    ],
    "write": []
  }
}
```

</details>

## Level change (`programs.move`)

One change of a person's level on a progression: from, to, who and why. A position's history.

|  |  |
| --- | --- |
| Plural | Level changes |
| Title field | `label` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 26 |
| Behaviours | [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, progression, at` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Change | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `progression` | `relation` | Progression | yes | to `programs.progression` |   |
| `from` | `number` | From level |   | min 1; max 12 |   |
| `to` | `number` | To level | yes | min 1; max 12 |   |
| `byUser` | `user` | By (coach) |   |   |   |
| `byName` | `text` | By |   |   |   |
| `byRole` | `select` | By whom | yes | one of `coach`, `member` |   |
| `reason` | `select` | Why | yes | one of `set`, `up`, `down` |   |
| `note` | `text` | Note |   |   |   |
| `at` | `datetime` | When | yes |   |   |

### Relations

- `person` → `person`
- `progression` → `programs.progression`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "customer": {
    "field": "person",
    "read": [
      "label",
      "progression",
      "from",
      "to",
      "byName",
      "byRole",
      "reason",
      "note",
      "at"
    ],
    "write": []
  }
}
```

</details>

## Phase (`programs.phase`)

One of the gym's phases (Base, Build, Peak): a name, a colour and what it is for. A program's weeks are put in them, and they look the same in every program.

|  |  |
| --- | --- |
| Plural | Phases |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 27 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`signedIn`](/reference/behaviours/#signedin), [`unique`](/reference/behaviours/#unique) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `colour` | `select` | Colour | yes | one of `sky`, `emerald`, `violet`, `amber`, `rose`, `teal`, `orange`, `indigo`, `grey`; default `"sky"` |   |
| `purpose` | `text` | What it is for |   |   |   |
| `order` | `number` | Order |   | min 0 |   |
| `replacedBy` | `relation` | Replaced by |   | to `programs.phase`; read-only |   |

### Relations

- `replacedBy` → `programs.phase`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New phase",
    "fields": [
      "name",
      "colour",
      "purpose"
    ]
  },
  "signedIn": {
    "read": [
      "name",
      "colour",
      "purpose"
    ]
  },
  "unique": [
    {
      "fields": [
        "name"
      ]
    }
  ]
}
```

</details>

## Warm-up (`programs.warmup`)

A warm-up written once and reused by sessions of any program.

|  |  |
| --- | --- |
| Plural | Warm-ups |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 28 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`signedIn`](/reference/behaviours/#signedin) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `content` | `document` | Warm-up | yes |   | Its words and its exercises with their sets. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New warm-up",
    "fields": [
      "name",
      "content"
    ]
  },
  "signedIn": {
    "read": [
      "name",
      "content"
    ]
  }
}
```

</details>

## Library item (`programs.libraryitem`)

A block or a whole session saved to the gym's library, to add to any program. What is added is that program's own from then on: changing the library changes no program.

|  |  |
| --- | --- |
| Plural | Library |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 29 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique) |
| Indexes | `kind` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `kind` | `select` | Kind | yes | one of `block`, `session`; default `"block"` |   |
| `content` | `document` | Blocks | yes |   | Its blocks, written as a program's: one for a block, a session's for a session. |
| `savedBy` | `user` | Saved by (coach) |   |   |   |
| `savedByName` | `text` | Saved by |   |   |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New block",
    "fields": [
      "name",
      "kind",
      "content"
    ]
  },
  "unique": [
    {
      "fields": [
        "kind",
        "name"
      ]
    }
  ]
}
```

</details>

## Logged set (`programs.log`)

One set someone did: the exercise, the target and what was done, how hard it felt, the level taken, and who recorded it. The table training data comes from.

|  |  |
| --- | --- |
| Plural | Logged sets |
| Title field | `label` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 23 |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, exercise, date`; `session`; `exercise, date`; `person, date` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Set | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `session` | `relation` | Session | yes | to `programs.session` |   |
| `assignment` | `relation` | Assignment |   | to `programs.assignment` |   |
| `exercise` | `relation` | Exercise | yes | to `programs.exercise` |   |
| `exerciseName` | `text` | Exercise |   |   | The exercise's name when the set was logged, so a member reads it with the set. |
| `item` | `text` | Item |   |   | The item's label: A1. |
| `setNumber` | `number` | Set number |   | min 1; max 30 |   |
| `level` | `number` | Level taken |   | min 1; max 5 |   |
| `progression` | `relation` | Progression |   | to `programs.progression` | The progression a set of a progression item was on (stage 93 step 2). |
| `progressionLevel` | `number` | Progression level |   | min 1; max 12 | The person's level on that progression when they did the set. |
| `date` | `date` | Date | yes |   |   |
| `targetReps` | `number` | Target reps |   | min 0; max 999 |   |
| `targetSeconds` | `number` | Target seconds |   | min 0; max 7200 |   |
| `targetLoad` | `number` | Target load (kg) |   | min 0; max 1000 |   |
| `actualReps` | `number` | Reps |   | min 0; max 999 |   |
| `actualSeconds` | `number` | Seconds |   | min 0; max 7200 |   |
| `actualLoad` | `number` | Load (kg) |   | min 0; max 1000 |   |
| `actualDistance` | `number` | Distance (m) |   | min 0; max 1000000 |   |
| `rpe` | `number` | Effort (RPE) |   | min 1; max 10 | 1 to 10, in halves. |
| `note` | `text` | Note |   |   |   |
| `recordedAs` | `select` | Recorded by |   | one of `self`, `staff` |   |
| `recordedBy` | `user` | Recorded by (coach) |   |   |   |
| `recordedByName` | `text` | Recorded by (coach) |   |   |   |
| `setKey` | `text` | Set key |   |   | Session, item, exercise and set number: one row per set and person, however many saves of it arrive. |
| `source` | `select` | Where it came from |   | one of `import`, `own` | Imported: brought in from before the platform; it started nothing when it was. Their own: a workout the member made themselves, read by them and the coach they are with now. |

### Relations

- `person` → `person`
- `session` → `programs.session`
- `assignment` → `programs.assignment`
- `exercise` → `programs.exercise`
- `progression` → `programs.progression`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "setKey"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "label",
      "session",
      "assignment",
      "exercise",
      "exerciseName",
      "item",
      "setNumber",
      "level",
      "progression",
      "progressionLevel",
      "date",
      "targetReps",
      "targetSeconds",
      "targetLoad",
      "actualReps",
      "actualSeconds",
      "actualLoad",
      "actualDistance",
      "rpe",
      "note",
      "recordedAs",
      "recordedByName",
      "source"
    ],
    "write": [
      "actualReps",
      "actualSeconds",
      "actualLoad",
      "actualDistance",
      "rpe",
      "note"
    ],
    "delete": true,
    "private": {
      "field": "source",
      "in": [
        "own"
      ]
    }
  }
}
```

</details>

## Saved workout (`programs.workout`)

A workout a member keeps to do again: its name, its exercises and their sets. Read by them alone.

|  |  |
| --- | --- |
| Plural | Saved workouts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `plan` | `document` | Exercises |   |   | Its exercises and sets, as a session's plan holds them. |
| `ownKey` | `text` | Key |   | read-only | Made on the member's phone: one record per key and member. |
| `changedAt` | `number` | Changed at |   | min 0 | The phone's clock when the member last changed it, in milliseconds. |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "ownKey"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "plan",
      "ownKey",
      "changedAt"
    ],
    "write": [
      "name",
      "plan",
      "changedAt"
    ],
    "delete": true,
    "private": "alone"
  }
}
```

</details>

## Weekly goal (`programs.goal`)

How many workouts a week a member goes for, by the week each number began.

|  |  |
| --- | --- |
| Plural | Weekly goals |
| Title field | `label` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Name | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `perWeek` | `number` | Workouts a week | yes | min 1; max 7 |   |
| `numbers` | `document` | Numbers so far |   |   | Each number and the Monday it began. |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "label",
      "perWeek",
      "numbers"
    ],
    "write": [
      "perWeek",
      "numbers"
    ],
    "private": "alone"
  }
}
```

</details>

## Test (`programs.test`)

Something the gym tests people on (2 km row, max pull-ups): how it is measured, whether a higher or a lower result is better, and how often it is done again.

|  |  |
| --- | --- |
| Plural | Tests |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 30 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique), [`signedIn`](/reference/behaviours/#signedin) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `measure` | `select` | Measured in | yes | one of `weight`, `reps`, `time`, `distance`, `rounds`, `score` |   |
| `better` | `select` | Which is better | yes | one of `higher`, `lower`; default `"higher"` |   |
| `againEvery` | `number` | Again every (weeks) |   | min 1; max 104 | Left empty, no next test is shown. |
| `coachesOnly` | `boolean` | Only coaches add results |   | default `false` |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New test",
    "fields": [
      "name",
      "measure",
      "better",
      "againEvery"
    ]
  },
  "unique": [
    {
      "fields": [
        "name"
      ]
    }
  ],
  "signedIn": {
    "read": [
      "name",
      "measure",
      "better",
      "againEvery",
      "coachesOnly"
    ]
  }
}
```

</details>

## Result (`programs.result`)

What a person got in one of the gym's tests, or for a whole workout done for time or for rounds: the number, the weight used and whether it was done as written.

|  |  |
| --- | --- |
| Plural | Results |
| Title field | `label` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 31 |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`counted`](/reference/behaviours/#counted), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, date`; `person, workoutKey, date`; `test`; `session` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Result | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `test` | `relation` | Test |   | to `programs.test` |   |
| `session` | `relation` | Session |   | to `programs.session` |   |
| `workoutName` | `text` | Workout |   |   |   |
| `workoutKey` | `text` | Workout key |   |   | Names the work itself, so the same workout finds its last result. |
| `measure` | `select` | Measured in | yes | one of `weight`, `reps`, `time`, `distance`, `rounds`, `score` | The test's when it was done. |
| `value` | `number` | Number | yes | min 0; max 1000000 | In the measure's unit: kilograms, reps, seconds, metres. Rounds and reps are kept as rounds times 1,000 plus the reps. |
| `weightUsed` | `text` | Weight used |   |   |   |
| `scaling` | `select` | How it was done |   | one of `written`, `changed` |   |
| `date` | `date` | Date | yes |   |   |
| `note` | `text` | Note |   |   |   |
| `recordedAs` | `select` | Recorded by |   | one of `self`, `staff` |   |
| `recordedBy` | `user` | Recorded by (coach) |   |   |   |
| `recordedByName` | `text` | Recorded by (coach) |   |   |   |
| `resultKey` | `text` | Result key |   |   | One result a test a day, and one a session, however many saves arrive. |

### Relations

- `person` → `person`
- `test` → `programs.test`
- `session` → `programs.session`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "resultKey"
      ]
    }
  ],
  "counted": {
    "as": "result",
    "at": "date",
    "kind": "test",
    "title": "label",
    "amount": "value",
    "better": "test.better"
  },
  "customer": {
    "field": "person",
    "read": [
      "label",
      "test",
      "session",
      "workoutName",
      "workoutKey",
      "measure",
      "value",
      "weightUsed",
      "scaling",
      "date",
      "note",
      "recordedAs",
      "recordedByName",
      "resultKey"
    ],
    "write": [],
    "delete": true
  }
}
```

</details>

## Body number (`programs.bodynumber`)

A number read off a body scan (weight, body fat, muscle), with its unit. A gym ticks the ones it uses and adds its own.

|  |  |
| --- | --- |
| Plural | Body scan numbers |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `programs`, position 32 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique), [`signedIn`](/reference/behaviours/#signedin) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `unit` | `text` | Unit |   |   | kg, %, cm. Left empty for a plain number. |
| `used` | `boolean` | We use this |   | default `true` |   |
| `order` | `number` | Order |   | min 0 |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New number",
    "fields": [
      "name",
      "unit",
      "used"
    ]
  },
  "unique": [
    {
      "fields": [
        "name"
      ]
    }
  ],
  "signedIn": {
    "read": [
      "name",
      "unit",
      "used",
      "order"
    ]
  }
}
```

</details>

## Body scan (`programs.scan`)

One body scan: its day, the numbers a person read off it and, if they kept it, the file. Read by the person and the coach they are with now alone.

|  |  |
| --- | --- |
| Plural | Body scans |
| Title field | `label` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, date` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Name | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `date` | `date` | Date | yes |   |   |
| `numbers` | `document` | Numbers | yes |   | Each with its name and unit as they were that day. |
| `file` | `file` | File |   |   |   |
| `addedAs` | `select` | Added by |   | one of `self`, `staff` |   |
| `addedByName` | `text` | Added by (coach) |   |   |   |
| `scanKey` | `text` | Key |   |   |   |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "scanKey"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "label",
      "date",
      "numbers",
      "file",
      "addedAs",
      "addedByName",
      "scanKey"
    ],
    "write": [
      "file"
    ],
    "createOnly": [
      "file"
    ],
    "delete": "private",
    "private": true,
    "teamWrites": true,
    "adults": true
  }
}
```

</details>

## Goal (`programs.target`)

A goal of one person's: in words, or a number to reach in an exercise or a test, perhaps by a day. Read by the person and the coach they are with now alone.

|  |  |
| --- | --- |
| Plural | Goals |
| Title field | `words` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `words` | `text` | Goal | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `exercise` | `relation` | Exercise |   | to `programs.exercise` |   |
| `test` | `relation` | Test |   | to `programs.test` |   |
| `measure` | `select` | Measured in |   | one of `weight`, `reps`, `time`, `distance`, `rounds`, `score` |   |
| `better` | `select` | Which is better |   | one of `higher`, `lower` |   |
| `target` | `number` | Number to reach |   | min 0; max 1000000 |   |
| `start` | `number` | Best when it was set |   | min 0; max 1000000 |   |
| `by` | `date` | By |   |   |   |
| `doneOn` | `date` | Done on |   |   | A goal in words, once it is done. |
| `setAs` | `select` | Set by |   | one of `self`, `staff` |   |
| `setByName` | `text` | Set by (coach) |   |   |   |
| `setOn` | `date` | Set on |   |   |   |
| `targetKey` | `text` | Key |   |   |   |

### Relations

- `person` → `person`
- `exercise` → `programs.exercise`
- `test` → `programs.test`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "targetKey"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "words",
      "exercise",
      "test",
      "measure",
      "better",
      "target",
      "start",
      "by",
      "doneOn",
      "setAs",
      "setByName",
      "setOn",
      "targetKey"
    ],
    "write": [],
    "delete": "private",
    "private": true,
    "teamWrites": true
  }
}
```

</details>

## Update asked for (`programs.update`)

The questions a coach asks a client every day, week, 2 weeks or month, and the day and hour the answers are due.

|  |  |
| --- | --- |
| Plural | Updates asked for |
| Title field | `label` |
| Listed in | no menu: reached by links and search |
| Indexes | `person`; `on` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Name | yes |   |   |
| `person` | `relation` | Person |   | to `person` |   |
| `every` | `select` | How often | yes | one of `day`, `week`, `fortnight`, `month` |   |
| `day` | `select` | Due on | yes | one of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |   |
| `hour` | `number` | Due by (hour) | yes | min 9; max 22 | The hour of the business's day: 18 is 6:00 pm. |
| `from` | `date` | Set on |   |   | Which weeks one asked for every 2 weeks falls on is counted from here. |
| `questions` | `document` | Questions |   |   | What is asked, in order: 1 to 5, a number, yes or no, words, a photo. |
| `on` | `boolean` | On |   |   |   |

### Relations

- `person` → `person`

## Update due (`programs.updatedue`)

An update a client was asked for on a day: sent, missed or excused. Never what they answered.

|  |  |
| --- | --- |
| Plural | Updates due |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, dueAt`; `coach, dueAt`; `update, dueAt`; `opensAt`; `dueAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Name | yes |   |   |
| `update` | `relation` | Asked for by |   | to `programs.update`; read-only |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `personName` | `text` | Person's name |   | read-only |   |
| `coach` | `user` | Coach |   | read-only |   |
| `coachName` | `text` | Coach's name |   | read-only |   |
| `every` | `select` | How often |   | one of `day`, `week`, `fortnight`, `month`; read-only |   |
| `day` | `date` | Day | yes |   |   |
| `opensAt` | `datetime` | Asked at |   | read-only |   |
| `dueAt` | `datetime` | Due |   | read-only |   |
| `timezone` | `timezone` | Time zone |   | read-only |   |
| `questions` | `document` | Questions |   | read-only | What is asked, in order: 1 to 5, a number, yes or no, words, a photo. |
| `state` | `select` | State |   | one of `waiting`, `sent`, `missed`, `excused` |   |
| `repliedAt` | `datetime` | Replied at |   | read-only |   |
| `note` | `text` | Coach's message |   | read-only | What the coach wrote after several were missed. |
| `noteAt` | `datetime` | Message sent at |   | read-only |   |
| `notice` | `text` | Notice |   | read-only | The business's own words, sent after several were missed. |
| `noticeAt` | `datetime` | Notice sent at |   | read-only |   |

### Relations

- `update` → `programs.update`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "update",
        "person",
        "day"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "waiting",
    "moves": [
      {
        "from": [
          "waiting",
          "missed",
          "excused"
        ],
        "to": "sent",
        "by": [
          "customer"
        ],
        "final": true
      },
      {
        "from": [
          "waiting",
          "excused"
        ],
        "to": "missed",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "waiting",
          "missed"
        ],
        "to": "excused",
        "by": [
          "staff"
        ]
      },
      {
        "from": "excused",
        "to": "waiting",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "customer": {
    "field": "person",
    "read": [
      "title",
      "update",
      "coach",
      "coachName",
      "every",
      "day",
      "opensAt",
      "dueAt",
      "timezone",
      "questions",
      "state",
      "repliedAt",
      "note",
      "noteAt",
      "notice",
      "noticeAt"
    ],
    "write": []
  }
}
```

</details>

## Update (`programs.updateanswer`)

What a client answered their coach, with the reply. Read by the two of them alone.

|  |  |
| --- | --- |
| Plural | Updates |
| Title field | `label` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person`; `due` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Name | yes |   |   |
| `due` | `relation` | Update due | yes | to `programs.updatedue` |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `day` | `date` | Day |   |   |   |
| `coach` | `user` | Sent to |   |   |   |
| `sentAt` | `datetime` | Sent at |   | read-only |   |
| `shownTo` | `user` | Also shown to |   |   | A later coach the client chose to show it to. |
| `answers` | `document` | Answers |   |   | Each question as it was asked, with its answer. |
| `photo` | `file` | Photo |   |   |   |
| `reply` | `text` | Reply |   |   |   |
| `repliedAt` | `datetime` | Replied at |   |   |   |

### Relations

- `due` → `programs.updatedue`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "due"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "label",
      "due",
      "day",
      "coach",
      "shownTo",
      "sentAt",
      "answers",
      "photo",
      "reply",
      "repliedAt"
    ],
    "write": [],
    "private": true,
    "adults": true,
    "carers": {
      "named": [
        "coach",
        "shownTo"
      ],
      "write": [
        "reply",
        "repliedAt"
      ]
    }
  }
}
```

</details>

## Fields on other objects

### On `bookings.series`

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `sessionNumber` | `number` | Program session |   | min 1; max 14; customers read it with `signedIn` | The session of its class type's program this class runs each week: 1, 2, 3. Empty runs session 1. A number the week does not have runs no session. |

## Views

| View | Object | Label |
| --- | --- | --- |
| `bankByTheme` | `programs.exercise` | Bank by theme |
| `programsPublished` | `programs.program` | Published programs |
| `activeAssignments` | `programs.assignment` | Active assignments |
| `sessionsThisWeek` | `programs.session` | Sessions this week |
| `sessionsCalendar` | `programs.session` | Sessions calendar |
| `setsThisWeek` | `programs.log` | Sets logged this week |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `personTraining` | `person` | `training` | Logged sets |
| panel | `personAssignments` | `person` | `training` | Assigned programs |
| panel | `personSessions` | `person` | `training` | Sessions |
