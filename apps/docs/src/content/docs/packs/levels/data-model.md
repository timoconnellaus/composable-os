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
      "order"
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
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, set`; `set` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Level | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `set` | `relation` | Set | yes | to `levels.set` |   |
| `level` | `relation` | The level | yes | to `levels.level` |   |
| `since` | `date` | Since | yes |   |   |
| `how` | `select` | How |   | one of `here`, `elsewhere`, `itself` |   |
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
