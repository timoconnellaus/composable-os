---
title: "Levels and skills: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Levels (`levels.set`)

One entry of the list: levels in order, or one skill on its own. Set up on its own screen.

|  |  |
| --- | --- |
| Plural | Levels and skills |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 40 |
| Behaviours | [`signedIn`](/reference/behaviours/#signedin) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `kind` | `select` | Kind | yes | one of `levels`, `skill`; default `"levels"` |   |
| `style` | `select` | Drawn as |   | one of `belt`, `mark`; default `"mark"` |   |
| `parentsSee` | `select` | Parents see it | yes | one of `yes`, `no`; default `"yes"` |   |
| `inviteWhen` | `select` | Invite when ready |   | one of `staff`, `itself`; default `"staff"` | Who invites people to a grading once they have done all a level takes. |
| `certificate` | `select` | Certificate |   | one of `yes`, `no`; default `"no"` | People can open and save a certificate for a level they reached here. |
| `order` | `number` | Order |   | min 0 |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "signedIn": {
    "read": [
      "name",
      "kind",
      "style",
      "order",
      "certificate"
    ]
  }
}
```

</details>

## Level (`levels.level`)

One level of a set, in its order, and what it takes to reach it.

|  |  |
| --- | --- |
| Plural | Levels |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 41 |
| Behaviours | [`signedIn`](/reference/behaviours/#signedin), [`needed`](/reference/behaviours/#needed) |
| Indexes | `set, order` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `color` | `text` | Colour |   |   |   |
| `stripes` | `number` | Stripes |   | min 0; max 4 |   |
| `order` | `number` | Order | yes | min 0 |   |
| `timeCount` | `number` | Time at the level before |   | min 1; max 120 | So many weeks or months. Empty: none. |
| `timeUnit` | `select` | Counted in |   | one of `weeks`, `months`; default `"months"` |   |
| `movedBy` | `select` | Who moves them up | yes | one of `coach`, `grading`, `itself`; default `"coach"` |   |

### Relations

- `set` → `levels.set`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "signedIn": {
    "read": [
      "name",
      "set",
      "color",
      "stripes",
      "order",
      "timeCount",
      "timeUnit",
      "movedBy"
    ]
  },
  "needed": {
    "by": "levels.standing",
    "as": "level",
    "person": "person",
    "states": [
      "given"
    ],
    "in": "set",
    "order": "order"
  }
}
```

</details>

## Skill (`levels.skill`)

One thing a person can do: part of what a level takes, or a set of its own.

|  |  |
| --- | --- |
| Plural | Skills |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 42 |
| Behaviours | [`signedIn`](/reference/behaviours/#signedin), [`needed`](/reference/behaviours/#needed) |
| Indexes | `set, order` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `level` | `relation` | Level |   | to `levels.level` | The level it is needed for. Empty: it stands alone. |
| `video` | `url` | Video |   |   |   |
| `order` | `number` | Order |   | min 0 |   |
| `runsOutAfter` | `number` | Runs out after |   | min 1; max 120 | Months from the day it was done. Empty: never. |

### Relations

- `set` → `levels.set`
- `level` → `levels.level`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "signedIn": {
    "read": [
      "name",
      "set",
      "level",
      "video",
      "order",
      "runsOutAfter"
    ]
  },
  "needed": {
    "by": "levels.done",
    "as": "skill",
    "person": "person",
    "states": [
      "done"
    ],
    "in": "set",
    "until": "runsOut",
    "from": [
      "fromClass",
      "fromOneToOne"
    ]
  }
}
```

</details>

## Level reached (`levels.standing`)

That a person reached a level: when, and by whom. The highest one a person holds is the level they are at. Made by moving someone up; a mistake is undone and kept.

|  |  |
| --- | --- |
| Plural | Levels reached |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 43 |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`certificate`](/reference/behaviours/#certificate) |
| Indexes | `person, set`; `set` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Level | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `level` | `relation` | The level | yes | to `levels.level` |   |
| `since` | `date` | Since | yes |   |   |
| `how` | `select` | How |   | one of `here`, `elsewhere`, `itself`, `grading` |   |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By |   | read-only |   |
| `state` | `select` | State |   | one of `given`, `undone` |   |

### Relations

- `person` → `person`
- `set` → `levels.set`
- `level` → `levels.level`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "given",
    "moves": [
      {
        "from": "given",
        "to": "undone",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "level"
      ],
      "states": [
        "given"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "person",
      "set",
      "level",
      "since",
      "how",
      "byName",
      "state"
    ],
    "write": [],
    "guardians": {
      "when": {
        "via": "set",
        "field": "parentsSee",
        "in": [
          "yes"
        ]
      }
    }
  },
  "certificate": {
    "what": "name",
    "on": "since",
    "by": "byName",
    "colour": "level.color",
    "states": [
      "given"
    ],
    "when": {
      "path": "set.certificate",
      "in": [
        "yes"
      ]
    },
    "says": {
      "field": "how",
      "words": {
        "grading": "has passed the grading for",
        "here": "has reached",
        "itself": "has reached"
      }
    }
  }
}
```

</details>

## Skill done (`levels.done`)

That a person has a skill: the day they did it, who said so, and the day it runs out. A mistake is undone and kept, and one that ran out is replaced and kept.

|  |  |
| --- | --- |
| Plural | Skills done |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 44 |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, set`; `set`; `runsOut` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Skill | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `skill` | `relation` | The skill | yes | to `levels.skill` |   |
| `on` | `date` | Done | yes |   |   |
| `runsOut` | `date` | Runs out |   |   | The first day it no longer counts. Empty: never. |
| `how` | `select` | How |   | one of `here`, `elsewhere`, `itself` |   |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By |   | read-only |   |
| `state` | `select` | State |   | one of `done`, `replaced`, `undone` |   |

### Relations

- `person` → `person`
- `set` → `levels.set`
- `skill` → `levels.skill`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "done",
    "moves": [
      {
        "from": "done",
        "to": "undone",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": "done",
        "to": "replaced",
        "by": [
          "staff"
        ]
      },
      {
        "from": "replaced",
        "to": "done",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "skill"
      ],
      "states": [
        "done"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "person",
      "set",
      "skill",
      "on",
      "runsOut",
      "state"
    ],
    "write": [],
    "guardians": {
      "when": {
        "via": "set",
        "field": "parentsSee",
        "in": [
          "yes"
        ]
      }
    }
  }
}
```

</details>

## Grading (`levels.grading`)

What an event grades people for: a set of levels, and which of them. Set on the event.

|  |  |
| --- | --- |
| Plural | Gradings |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 45 |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`needed`](/reference/behaviours/#needed), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `state, startsAt`; `event` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `event` | `text` | Event |   | read-only | The event's id. |
| `startsAt` | `datetime` | Starts |   | read-only |   |
| `timezone` | `timezone` | Time zone |   | read-only |   |
| `set` | `relation` | Grading for | yes | to `levels.set` |   |
| `levels` | `relation` | Levels |   | to `levels.level`, many | Which of the set's levels. Empty: any. |
| `who` | `select` | Who can book | yes | one of `invited`, `everybody`; default `"invited"` |   |
| `state` | `select` | State |   | one of `on`, `off` |   |

### Relations

- `set` → `levels.set`
- `levels` → `levels.level` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "on",
    "moves": [
      {
        "from": "on",
        "to": "off",
        "by": [
          "staff"
        ]
      },
      {
        "from": "off",
        "to": "on",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "event"
      ]
    }
  ],
  "needed": {
    "by": "levels.invitation",
    "as": "grading",
    "person": "person",
    "states": [
      "invited",
      "declined"
    ],
    "called": "an invitation"
  },
  "customerVia": {
    "from": "levels.invitation",
    "field": "grading",
    "read": [
      "name",
      "event",
      "startsAt",
      "timezone",
      "set",
      "state"
    ]
  }
}
```

</details>

## Invitation to a grading (`levels.invitation`)

That a person was invited to a grading, for one level. Somebody who said not this time may still book.

|  |  |
| --- | --- |
| Plural | Invitations to gradings |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 46 |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `grading, state`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Level | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `grading` | `relation` | Grading | yes | to `levels.grading` |   |
| `level` | `relation` | The level | yes | to `levels.level` |   |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By |   | read-only |   |
| `state` | `select` | State |   | one of `invited`, `declined`, `withdrawn` |   |

### Relations

- `person` → `person`
- `grading` → `levels.grading`
- `level` → `levels.level`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "invited",
    "moves": [
      {
        "from": "invited",
        "to": "declined",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": "declined",
        "to": "invited",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": [
          "invited",
          "declined"
        ],
        "to": "withdrawn",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "grading"
      ],
      "states": [
        "invited",
        "declined"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "person",
      "grading",
      "level",
      "state"
    ],
    "write": [
      "state"
    ],
    "guardians": {
      "write": true
    }
  }
}
```

</details>

## Grading result (`levels.result`)

That a person passed a level, or not yet: when, and who said so. A mistake is undone and kept.

|  |  |
| --- | --- |
| Plural | Grading results |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people`, position 47 |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, set`; `grading, state`; `standing` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Level | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `level` | `relation` | The level | yes | to `levels.level` |   |
| `grading` | `relation` | Grading |   | to `levels.grading` | Empty: passed on another day. |
| `standing` | `relation` | The level given |   | to `levels.standing` | What undoing it takes back. Empty: they had the level already. |
| `on` | `date` | Day | yes |   |   |
| `outcome` | `select` | Result | yes | one of `passed`, `not_yet` |   |
| `note` | `longText` | Staff note |   |   |   |
| `said` | `longText` | Note they can read |   |   | Read by the person and, where parents see the levels, their parents. |
| `noteTold` | `boolean` | Told of the note |   | read-only | They were sent the note they can read. They are sent one once. |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By |   | read-only |   |
| `state` | `select` | State |   | one of `given`, `undone` |   |

### Relations

- `person` → `person`
- `set` → `levels.set`
- `level` → `levels.level`
- `grading` → `levels.grading`
- `standing` → `levels.standing`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "given",
    "moves": [
      {
        "from": "given",
        "to": "undone",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "grading"
      ],
      "states": [
        "given"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "person",
      "set",
      "level",
      "on",
      "outcome",
      "said",
      "byName",
      "state"
    ],
    "write": [],
    "guardians": {
      "when": {
        "via": "set",
        "field": "parentsSee",
        "in": [
          "yes"
        ]
      }
    }
  }
}
```

</details>
