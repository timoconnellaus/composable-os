---
title: "Stock: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Stock place (`stockkeeping.place`)

Where stock is kept: the warehouse, a van, a second site.

|  |  |
| --- | --- |
| Plural | Stock places |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `stock`, position 40 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `kind` | `select` | Kind | yes | one of `warehouse`, `vehicle`, `other`; default `"warehouse"` |   |
| `inUse` | `boolean` | In use |   | default `true` | A place no longer used keeps its history and is left out of new counts. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New stock place",
    "fields": [
      "name",
      "kind"
    ]
  }
}
```

</details>

## Place holder (`stockkeeping.holder`)

A staff account that holds a place (a tradie and their van): they read its stock and count it in a stocktake. A place has any number.

|  |  |
| --- | --- |
| Plural | Place holders |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `stock`, position 41 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique) |
| Indexes | `staff`; `place` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   |   |   |
| `place` | `relation` | Place | yes | to `stockkeeping.place` |   |
| `staff` | `user` | Person | yes |   |   |

### Relations

- `place` → `stockkeeping.place`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New place holder",
    "fields": [
      "place",
      "staff"
    ]
  },
  "unique": [
    {
      "fields": [
        "place",
        "staff"
      ]
    }
  ]
}
```

</details>

## Part (`stockkeeping.part`)

Something kept and used, never sold here. The host keeps how many each place holds.

|  |  |
| --- | --- |
| Plural | Parts |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `stock`, position 10 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`stock`](/reference/behaviours/#stock) |
| Indexes | `code`; `name` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `code` | `text` | Code |   |   | The supplier's or your own code. |
| `unit` | `text` | Counted in |   |   | What one of it is: "Lengths", "Rolls", "Boxes of 50". Empty: each. |
| `notes` | `longText` | Notes |   |   |   |
| `inUse` | `boolean` | In use |   | default `true` |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New part",
    "fields": [
      "name",
      "code",
      "unit"
    ]
  },
  "stock": {
    "places": "stockkeeping.place"
  }
}
```

</details>

## Stocktake (`stockkeeping.stocktake`)

One count of one place. Made, counted and finished only by the pack's tools; finishing sets the place's stock to what was counted.

|  |  |
| --- | --- |
| Plural | Stocktakes |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `place, state`; `state, startedAt`; `undoes` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `state` | `select` | State |   | one of `counting`, `finished` |   |
| `startedBy` | `user` | Started by |   | read-only |   |
| `startedByName` | `text` | Started by (name) |   | read-only |   |
| `startedAt` | `datetime` | Started |   | read-only |   |
| `finishedBy` | `user` | Finished by |   | read-only |   |
| `finishedByName` | `text` | Finished by (name) |   | read-only |   |
| `finishedAt` | `datetime` | Finished |   | read-only |   |
| `partsCounted` | `number` | Parts counted |   | min 0; read-only |   |
| `differences` | `number` | Differences |   | min 0; read-only | Parts counted above or below what was recorded, kept when it finished. |
| `undoes` | `relation` | Undoes |   | to `stockkeeping.stocktake`; read-only | Set on the stocktake that put a place back after a finish was undone. |
| `continues` | `relation` | Continues |   | to `stockkeeping.stocktake`; read-only | Set on the stocktake that carries on the counts of an undone one. |
| `requestKey` | `text` | Request key |   | read-only |   |

### Relations

- `place` → `stockkeeping.place`
- `undoes` → `stockkeeping.stocktake`
- `continues` → `stockkeeping.stocktake`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "place"
      ],
      "states": [
        "counting"
      ]
    },
    {
      "fields": [
        "requestKey"
      ]
    },
    {
      "fields": [
        "undoes"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "counting",
    "create": {
      "requires": [
        "place"
      ]
    },
    "moves": [
      {
        "from": "counting",
        "to": "finished",
        "by": [
          "host"
        ],
        "tools": [
          "finishStocktake",
          "undoFinish",
          "startStocktake"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Count (`stockkeeping.countline`)

One part counted in one stocktake: what was counted, what the place held, and the number the place is set to when the stocktake is finished.

|  |  |
| --- | --- |
| Plural | Counts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `stocktake`; `part` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `stocktake` | `relation` | Stocktake |   | to `stockkeeping.stocktake`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `counted` | `number` | Counted |   | min 0; read-only |   |
| `recorded` | `number` | Recorded |   | read-only | What the place held of the part when it was counted. |
| `moved` | `number` | Moved since |   | read-only | What came on or off the place after the part was counted. |
| `final` | `number` | Set to |   | min 0; read-only | Counted, with what moved since: what finishing sets the place to. |
| `countedBy` | `user` | Counted by |   | read-only |   |
| `countedByName` | `text` | Counted by (name) |   | read-only |   |
| `countedAt` | `datetime` | Counted |   | read-only |   |
| `firstCountedBy` | `user` | First counted by |   | read-only |   |
| `firstCountedByName` | `text` | First counted by (name) |   | read-only |   |
| `countKey` | `text` | Count key |   | read-only |   |

### Relations

- `stocktake` → `stockkeeping.stocktake`
- `part` → `stockkeeping.part`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "stocktake",
        "part"
      ]
    }
  ],
  "stockMoves": {
    "move": "set",
    "on": "part",
    "quantity": "final",
    "when": "finished",
    "through": "stocktake",
    "place": "place"
  }
}
```

</details>
