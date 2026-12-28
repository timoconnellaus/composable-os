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
| `location` | `relation` | Location |   | to `location` | What is sold at this location comes off this place. Empty for a van. |

### Relations

- `location` → `location`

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

A staff account that holds a place (a staff member and their van): they read its stock and count it in a stocktake. A place has any number.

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

Something kept and used. The host keeps how many each place holds.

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
    "places": "stockkeeping.place",
    "placesAt": "location"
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

## Part used (`stockkeeping.use`)

Some of one part taken from one place and used (on a job, from a van). Made only by the pack's tools; being used takes it off the place.

|  |  |
| --- | --- |
| Plural | Parts used |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `place, usedAt`; `part`; `usedBy, usedAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `quantity` | `number` | How many |   | min 1; read-only |   |
| `usedOn` | `text` | Used on |   | read-only | What it was used on, in words: a job's address or number. |
| `state` | `select` | State |   | one of `taking`, `used` |   |
| `usedBy` | `user` | Used by |   | read-only |   |
| `usedByName` | `text` | Used by (name) |   | read-only |   |
| `usedAt` | `datetime` | Used |   | read-only |   |
| `requestKey` | `text` | Request key |   | read-only |   |

### Relations

- `part` → `stockkeeping.part`
- `place` → `stockkeeping.place`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "taking",
    "create": {
      "requires": [
        "part",
        "place",
        "quantity"
      ]
    },
    "moves": [
      {
        "from": "taking",
        "to": "used",
        "by": [
          "host"
        ],
        "tools": [
          "useMine"
        ],
        "final": true
      }
    ]
  },
  "stockMoves": {
    "move": "remove",
    "on": "part",
    "quantity": "quantity",
    "when": "used",
    "kind": "used",
    "place": "place",
    "note": "usedOn"
  }
}
```

</details>

## Part put back (`stockkeeping.putback`)

A part used by mistake, put back where it came from. Made only by the pack's tool, once for a use; being put back adds it to the place again.

|  |  |
| --- | --- |
| Plural | Parts put back |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `use`; `part` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `use` | `relation` | Use |   | to `stockkeeping.use`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `quantity` | `number` | How many |   | min 1; read-only |   |
| `state` | `select` | State |   | one of `putting`, `back` |   |
| `putBackBy` | `user` | Put back by |   | read-only |   |
| `putBackByName` | `text` | Put back by (name) |   | read-only |   |
| `putBackAt` | `datetime` | Put back |   | read-only |   |

### Relations

- `use` → `stockkeeping.use`
- `part` → `stockkeeping.part`
- `place` → `stockkeeping.place`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "use"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "putting",
    "create": {
      "requires": [
        "use",
        "part",
        "place",
        "quantity"
      ]
    },
    "moves": [
      {
        "from": "putting",
        "to": "back",
        "by": [
          "host"
        ],
        "tools": [
          "putBackMine"
        ],
        "final": true
      }
    ]
  },
  "stockMoves": {
    "move": "add",
    "on": "part",
    "quantity": "quantity",
    "when": "back",
    "kind": "returned",
    "place": "place"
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

## Minimum (`stockkeeping.minimum`)

The fewest of one part one place should hold. Set by the pack's tool; a place below it shows in the list of stock below minimum.

|  |  |
| --- | --- |
| Plural | Minimums |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique) |
| Indexes | `part`; `place` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `quantity` | `number` | Minimum |   | min 0; read-only |   |

### Relations

- `place` → `stockkeeping.place`
- `part` → `stockkeeping.part`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "place",
        "part"
      ]
    }
  ]
}
```

</details>

## Transfer (`stockkeeping.transfer`)

Parts asked to go from one place to another. Made, sent, received and cancelled only by the pack's tools. Being sent takes its parts off the place they leave; they are added where they go when they are received.

|  |  |
| --- | --- |
| Plural | Transfers |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `state, askedAt`; `from, state`; `to, state`; `outcome, endedAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `from` | `relation` | From |   | to `stockkeeping.place`; read-only |   |
| `to` | `relation` | To |   | to `stockkeeping.place`; read-only |   |
| `state` | `select` | State |   | one of `asked`, `sent`, `cancelled` |   |
| `asked` | `text` | Asked for |   | read-only | The parts and numbers its key was made for: the key asks for nothing else. |
| `ready` | `boolean` | Ready |   | read-only | Its parts are all written: one not ready was left by a call that died. |
| `parts` | `number` | Parts |   | min 0; read-only |   |
| `items` | `number` | Items |   | min 0; read-only |   |
| `belowMinimum` | `boolean` | Leaves the place below minimum |   | read-only | Sending it left the place it came from below a part's minimum: one to order. |
| `askedBy` | `user` | Asked for by |   | read-only |   |
| `askedByName` | `text` | Asked for by (name) |   | read-only |   |
| `askedAt` | `datetime` | Asked for |   | read-only |   |
| `sentBy` | `user` | Sent by |   | read-only |   |
| `sentByName` | `text` | Sent by (name) |   | read-only |   |
| `sentAt` | `datetime` | Sent |   | read-only |   |
| `cancelledByName` | `text` | Cancelled by (name) |   | read-only |   |
| `cancelledAt` | `datetime` | Cancelled |   | read-only |   |
| `outcome` | `select` | Outcome |   | one of `received`, `returned`; read-only | What became of a sent transfer: received where it went, or put back. |
| `endedByName` | `text` | Received or put back by (name) |   | read-only |   |
| `endedAt` | `datetime` | Received or put back |   | read-only |   |
| `short` | `number` | Short |   | min 0; read-only | Items sent that did not arrive. |
| `restOf` | `relation` | The rest of |   | to `stockkeeping.transfer`; read-only | The transfer sent with fewer than were asked for: this is what is left. |
| `again` | `relation` | Asked for again after |   | to `stockkeeping.transfer`; read-only | The transfer whose send was undone: this asks for the same parts again. |
| `requestKey` | `text` | Request key |   | read-only |   |
| `token` | `text` | Being sent by call |   | read-only | The call sending it: another call leaves it alone while it is new. |
| `tokenAt` | `datetime` | Being sent since |   | read-only |   |

### Relations

- `from` → `stockkeeping.place`
- `to` → `stockkeeping.place`
- `restOf` → `stockkeeping.transfer`
- `again` → `stockkeeping.transfer`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "asked",
    "create": {
      "requires": [
        "from",
        "to"
      ]
    },
    "moves": [
      {
        "from": "asked",
        "to": "sent",
        "by": [
          "host"
        ],
        "tools": [
          "sendTransfer",
          "sendMine"
        ],
        "final": true
      },
      {
        "from": "asked",
        "to": "cancelled",
        "by": [
          "host"
        ],
        "tools": [
          "cancelTransfer",
          "cancelAskMine"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Transfer part (`stockkeeping.transferline`)

One part of one transfer and how many of it. It comes off the place the transfer leaves when the transfer is sent.

|  |  |
| --- | --- |
| Plural | Transfer parts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `transfer`; `part` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `transfer` | `relation` | Transfer |   | to `stockkeeping.transfer`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `quantity` | `number` | How many |   | min 1; read-only |   |
| `asked` | `number` | First asked for |   | min 1; read-only | What was asked for, where the place had fewer to send. |

### Relations

- `transfer` → `stockkeeping.transfer`
- `part` → `stockkeeping.part`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "transfer",
        "part"
      ]
    }
  ],
  "stockMoves": {
    "move": "remove",
    "on": "part",
    "quantity": "quantity",
    "when": "sent",
    "through": "transfer",
    "place": "from",
    "kind": "moved_out"
  }
}
```

</details>

## Transfer arrival (`stockkeeping.arrival`)

Where a sent transfer's parts ended up, once for a transfer: received where it was going, or put back where it came from when it was cancelled. Made only by the pack's tools; arriving adds its parts to the place.

|  |  |
| --- | --- |
| Plural | Transfer arrivals |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `transfer`; `place, at` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `transfer` | `relation` | Transfer |   | to `stockkeeping.transfer`; read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `kind` | `select` | Kind |   | one of `received`, `returned`; read-only |   |
| `state` | `select` | State |   | one of `arriving`, `arrived` |   |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By (name) |   | read-only |   |
| `at` | `datetime` | When |   | read-only |   |
| `token` | `text` | Made by call |   | read-only | The call making it: another call leaves it alone while it is new. |
| `undo` | `boolean` | Made by an undone send |   | read-only | Put back by Undo on a send, which asks for the transfer again. |
| `undoneOf` | `relation` | Undone receipt of |   | to `stockkeeping.transfer`; read-only | The transfer this received before the receipt was undone. It no longer ends it. |

### Relations

- `transfer` → `stockkeeping.transfer`
- `place` → `stockkeeping.place`
- `undoneOf` → `stockkeeping.transfer`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "transfer"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "arriving",
    "create": {
      "requires": [
        "transfer",
        "place",
        "kind"
      ]
    },
    "moves": [
      {
        "from": "arriving",
        "to": "arrived",
        "by": [
          "host"
        ],
        "tools": [
          "receiveTransfer",
          "cancelTransfer",
          "receiveMine",
          "cancelMine",
          "undoSendMine"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Arrived part (`stockkeeping.arrivalline`)

One part of one arrival and how many arrived. It is added to the arrival's place when the arrival is made.

|  |  |
| --- | --- |
| Plural | Arrived parts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `arrival`; `part` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `arrival` | `relation` | Arrival |   | to `stockkeeping.arrival`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `quantity` | `number` | How many |   | min 1; read-only |   |

### Relations

- `arrival` → `stockkeeping.arrival`
- `part` → `stockkeeping.part`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "arrival",
        "part"
      ]
    }
  ],
  "stockMoves": {
    "move": "add",
    "on": "part",
    "quantity": "quantity",
    "when": "arrived",
    "through": "arrival",
    "place": "place",
    "kind": "moved_in"
  }
}
```

</details>

## Undone receipt (`stockkeeping.unreceive`)

A receipt of a transfer taken back by the one who made it, once for a receipt. Made only by the pack's tools; being undone takes what arrived off the place again.

|  |  |
| --- | --- |
| Plural | Undone receipts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `transfer`; `place, at` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `transfer` | `relation` | Transfer |   | to `stockkeeping.transfer`; read-only |   |
| `arrival` | `relation` | Receipt |   | to `stockkeeping.arrival`; read-only |   |
| `place` | `relation` | Place |   | to `stockkeeping.place`; read-only |   |
| `state` | `select` | State |   | one of `undoing`, `undone` |   |
| `by` | `user` | By |   | read-only |   |
| `byName` | `text` | By (name) |   | read-only |   |
| `at` | `datetime` | When |   | read-only |   |
| `finished` | `boolean` | Finished |   | read-only | The transfer reads as sent again: one not finished was left by a call. |

### Relations

- `transfer` → `stockkeeping.transfer`
- `arrival` → `stockkeeping.arrival`
- `place` → `stockkeeping.place`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "arrival"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "undoing",
    "create": {
      "requires": [
        "transfer",
        "arrival",
        "place"
      ]
    },
    "moves": [
      {
        "from": "undoing",
        "to": "undone",
        "by": [
          "host"
        ],
        "tools": [
          "undoReceiveMine"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Undone receipt part (`stockkeeping.unreceiveline`)

One part of one undone receipt and how many had arrived. It comes off the place again when the receipt is undone.

|  |  |
| --- | --- |
| Plural | Undone receipt parts |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`stockMoves`](/reference/behaviours/#stockmoves) |
| Indexes | `unreceive`; `part` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `unreceive` | `relation` | Undone receipt |   | to `stockkeeping.unreceive`; read-only |   |
| `part` | `relation` | Part |   | to `stockkeeping.part`; read-only |   |
| `quantity` | `number` | How many |   | min 1; read-only |   |

### Relations

- `unreceive` → `stockkeeping.unreceive`
- `part` → `stockkeeping.part`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "unreceive",
        "part"
      ]
    }
  ],
  "stockMoves": {
    "move": "remove",
    "on": "part",
    "quantity": "quantity",
    "when": "undone",
    "through": "unreceive",
    "place": "place",
    "kind": "moved_out"
  }
}
```

</details>
