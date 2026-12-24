---
title: "Equipment: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Item (`equipment.item`)

One thing the business owns and looks after: a machine, a rack, a tool, a van. In service, out of service (why, since when) or retired. Its tag is the code on its sticker, unique in the register.

|  |  |
| --- | --- |
| Plural | Equipment |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `equipment`, position 70 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`signedIn`](/reference/behaviours/#signedin), [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `state, category`; `category`; `keeper`; `warrantyUntil`; `listForMembers, state` |
| Owner field | `keeper` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `category` | `select` | Category |   | one of `cardio`, `strength`, `free_weights`, `studio`, `wet_area`, `tool`, `test_gear`, `vehicle`, `other` |   |
| `location` | `select` | Location |   | one of | Where it is: a room, an area of the floor, a van. Pick one, or add a new one, which is then offered for every item. |
| `place` | `text` | Place (before Location) |   | read-only | The free-text place an item had before Location, copied into Location once. |
| `tag` | `text` | Tag |   |   | The code on its sticker. No two items in the register share one; an import matches on it. Given when the item is added; after that only a manager changes it (correctTag). |
| `make` | `text` | Make |   |   |   |
| `model` | `text` | Model |   |   |   |
| `serial` | `text` | Serial number |   |   |   |
| `boughtOn` | `date` | Bought on |   |   |   |
| `cost` | `currency` | Cost |   | min 0 | What it cost to buy, in the base currency. Seen by every staff member. |
| `supplier` | `relation` | Supplier |   | to `organisation` | Who supplied it, and who services it under warranty. |
| `warrantyUntil` | `date` | Warranty until |   |   |   |
| `warrantyNotes` | `longText` | Warranty notes |   |   |   |
| `photo` | `image` | Photo |   |   |   |
| `keeper` | `user` | Keeper |   |   | Who looks after it. Empty: the managers. |
| `issuedTo` | `user` | Who has it |   |   | Who has it now (a tool or a van out with someone). |
| `renewalDue` | `date` | Renewal due |   |   | A date it must be renewed by (a van's registration). |
| `listForMembers` | `select` | Listed for {term:customers} |   | one of `listed`, `not_listed`; default `"not_listed"` | Whether {term:customers} may see it in the out-of-order list and report a fault on it. Not listed until someone chooses; after the item is added only a manager changes it (setListed); retiring an item unlists it. |
| `state` | `select` | State |   | one of `in_service`, `out_of_service`, `retired`; default `"in_service"` |   |
| `outSince` | `datetime` | Out of service since |   | read-only | When it was taken out of service. Set when it is taken out, cleared when put back. |
| `outReason` | `text` | Why out of service |   | read-only | Why it must not be used. Given when it is taken out; written only by the tools (a manager corrects it with correctOutReason), cleared when it is put back. |
| `notes` | `longText` | Notes |   |   |   |
| `retiredFlag` | `formula` | Retired |   |   | True once retired: no fault is reported on it any more. |

### Relations

- `supplier` → `organisation`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "Add equipment",
    "fields": [
      "name",
      "category",
      "location",
      "tag"
    ]
  },
  "signedIn": {
    "read": [
      "name",
      "category",
      "location",
      "state",
      "outSince"
    ],
    "when": {
      "field": "listForMembers",
      "in": [
        "listed"
      ]
    }
  },
  "unique": [
    {
      "fields": [
        "tag"
      ],
      "states": [
        "in_service",
        "out_of_service"
      ],
      "fold": true
    }
  ],
  "states": {
    "field": "state",
    "initial": "in_service",
    "moves": [
      {
        "from": "in_service",
        "to": "out_of_service",
        "by": [
          "host"
        ],
        "tools": [
          "takeOut",
          "reportFault"
        ],
        "requires": [
          "outReason"
        ]
      },
      {
        "from": "out_of_service",
        "to": "in_service",
        "by": [
          "host"
        ],
        "tools": [
          "putBack"
        ]
      },
      {
        "from": [
          "in_service",
          "out_of_service"
        ],
        "to": "retired",
        "by": [
          "host"
        ],
        "tools": [
          "retire"
        ],
        "requires": [
          "notes"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Fault (`equipment.fault`)

A report that something is wrong with an item: what is wrong and how bad. Reported by staff or a signed-in {term:customer}, then acknowledged and closed as fixed, not a fault or a duplicate by a manager.

|  |  |
| --- | --- |
| Plural | Faults |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `equipment`, position 71 |
| Behaviours | [`customer`](/reference/behaviours/#customer), [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `item, state`; `state, severity`; `reporter, createdAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `item` | `relation` | Item |   | to `equipment.item`; read-only |   |
| `description` | `longText` | What is wrong |   | read-only | What is wrong with it. Do not describe an injury here. |
| `severity` | `select` | How bad |   | one of `safety_risk`, `not_working`, `worn`; default `"not_working"`; read-only |   |
| `photo` | `image` | Photo |   |   |   |
| `reportedBy` | `user` | Reported by |   | read-only | The staff member who reported it, set by the report. |
| `reportedByName` | `text` | Reported by |   | read-only |   |
| `reporter` | `relation` | Reported by {term:customer} |   | to `person`; read-only | The signed-in {term:customer} who reported it, set by the host. |
| `reportKey` | `text` | Report key |   | read-only | Set by the report: the same report again, or a retry, finds this fault while it is open. |
| `state` | `select` | State |   | one of `reported`, `acknowledged`, `fixed`, `not_a_fault`, `duplicate`; default `"reported"` |   |
| `maintenance` | `relation` | Repair |   | to `equipment.maintenance`; read-only | The maintenance that fixed it, named when it is closed as fixed. |
| `closedWhy` | `text` | Closed because |   |   | Why it was closed: what fixed it, or why it is not a fault. |

### Relations

- `item` → `equipment.item`
- `reporter` → `person`
- `maintenance` → `equipment.maintenance`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "customer": {
    "field": "reporter",
    "read": [
      "item",
      "description",
      "severity",
      "state",
      "createdAt"
    ],
    "write": []
  },
  "unique": [
    {
      "fields": [
        "reportKey"
      ],
      "states": [
        "reported",
        "acknowledged"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "reported",
    "create": {
      "closed": "item.retiredFlag",
      "requires": [
        "item"
      ]
    },
    "holds": "item",
    "moves": [
      {
        "from": "reported",
        "to": "acknowledged",
        "by": [
          "host"
        ],
        "tools": [
          "triage"
        ]
      },
      {
        "from": [
          "reported",
          "acknowledged"
        ],
        "to": "fixed",
        "by": [
          "host"
        ],
        "tools": [
          "triage"
        ],
        "requires": [
          "closedWhy"
        ],
        "final": true
      },
      {
        "from": [
          "reported",
          "acknowledged"
        ],
        "to": "not_a_fault",
        "by": [
          "host"
        ],
        "tools": [
          "triage"
        ],
        "requires": [
          "closedWhy"
        ],
        "final": true
      },
      {
        "from": [
          "reported",
          "acknowledged"
        ],
        "to": "duplicate",
        "by": [
          "host"
        ],
        "tools": [
          "triage"
        ],
        "requires": [
          "closedWhy"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Service plan (`equipment.plan`)

A series that makes one item's maintenance on fixed dates: every so many weeks on chosen weekdays, every so many months on a day, or every so many years on a date, counted from its first date and never from when the last was done. It may name who does it, the supplier and a checklist; each maintenance it makes carries them.

|  |  |
| --- | --- |
| Plural | Service plans |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `equipment`, position 72 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`states`](/reference/behaviours/#states), [`recurring`](/reference/behaviours/#recurring) |
| Indexes | `status`; `item` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `item` | `relation` | Item | yes | to `equipment.item` |   |
| `kind` | `select` | Kind |   | one of `service`, `inspection`, `safety_test`; default `"service"` |   |
| `unit` | `select` | Repeats every | yes | one of `week`, `month`, `year`; default `"month"` |   |
| `every` | `number` | How many |   | default `1`; min 1; max 100 | Every this many weeks, months or years. Empty: every one. |
| `weekdays` | `multiSelect` | Weekdays |   | one of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` | For a plan in weeks: the days of the week. |
| `day` | `number` | Day of the month |   | min 1; max 31 | For months and years. Empty: the first date's day. In a shorter month, its last day. |
| `month` | `number` | Month |   | min 1; max 12 | For years: 1 to 12. Empty: the first date's month. |
| `time` | `text` | Starts at (local time) | yes | default `"09:00"` |   |
| `firstDate` | `date` | First date | yes |   |   |
| `lastDate` | `date` | Last date |   |   | Empty: ongoing. |
| `timezone` | `timezone` | Time zone |   |   |   |
| `windowDays` | `number` | Days to do it in | yes | default `7`; min 1; max 90 | How long each maintenance stays open, from its start to its due-by time. |
| `assignee` | `user` | Who does it |   |   | Empty: each maintenance is made with nobody on it, for a manager to assign. |
| `supplier` | `relation` | Supplier |   | to `organisation` | The outside company that does it, if one does. |
| `checklist` | `checklist` | Checklist |   | a person's to change | Ticked off on each maintenance it makes by whoever does it: its inspection record. Empty: none. |
| `status` | `select` | Status |   | one of `active`, `ended`; default `"active"` |   |

### Relations

- `item` → `equipment.item`
- `supplier` → `organisation`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New service plan",
    "help": "Makes this item's maintenance ahead on fixed dates, a year ahead.",
    "fields": [
      "item",
      "title",
      "kind",
      "unit",
      "every",
      "firstDate",
      "time",
      "assignee"
    ]
  },
  "states": {
    "field": "status",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "ended",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "recurring": {
    "generates": "maintenance",
    "link": "plan",
    "rule": {
      "unit": "unit",
      "every": "every",
      "weekdays": "weekdays",
      "day": "day",
      "month": "month",
      "time": "time",
      "lengthDays": "windowDays",
      "from": "firstDate",
      "until": "lastDate",
      "zone": "timezone"
    },
    "into": {
      "starts": "startsAt",
      "ends": "dueBy",
      "zone": "zone",
      "changed": "changed"
    },
    "copy": {
      "title": "title",
      "item": "item",
      "kind": "kind",
      "assignee": "assignee",
      "supplier": "supplier",
      "checklist": "checklist"
    },
    "cancel": "cancelled",
    "ended": {
      "field": "status",
      "in": [
        "ended"
      ]
    },
    "horizonDays": 366
  }
}
```

</details>

## Maintenance (`equipment.maintenance`)

One dated piece of work on one item: a service, an inspection, a safety test or a repair, made by a service plan or by hand. Due, then done (with how it went), missed or cancelled. An inspection carries a checklist and is finished only once it is done.

|  |  |
| --- | --- |
| Plural | Maintenance |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `equipment`, position 73 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`states`](/reference/behaviours/#states), [`checklists`](/reference/behaviours/#checklists) |
| Indexes | `item, startsAt`; `assignee, state`; `state, dueBy`; `plan` |
| Owner field | `assignee` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `item` | `relation` | Item | yes | to `equipment.item` |   |
| `plan` | `relation` | Service plan |   | to `equipment.plan`; read-only | The plan that made it. Empty for one made by hand. |
| `kind` | `select` | Kind |   | one of `service`, `inspection`, `safety_test`, `repair`; default `"service"` |   |
| `startsAt` | `datetime` | Starts | yes |   |   |
| `dueBy` | `datetime` | Due by | yes |   |   |
| `zone` | `timezone` | Time zone | yes |   |   |
| `assignee` | `user` | Who does it |   |   | Empty: nobody yet. |
| `supplier` | `relation` | Supplier |   | to `organisation` |   |
| `checklist` | `checklist` | Checklist |   | a person's to change | Ticked off by whoever does it: the inspection record. Empty: none. |
| `outcome` | `select` | How it went |   | one of `passed`, `passed_with_faults`, `failed` |   |
| `cost` | `currency` | Cost |   | min 0 | What it cost, in the base currency. Seen by every staff member. |
| `reference` | `text` | Supplier's reference |   |   | The supplier's invoice or job number. |
| `notes` | `longText` | Notes |   |   |   |
| `state` | `select` | State |   | one of `due`, `done`, `missed`, `cancelled`; default `"due"` |   |
| `changed` | `boolean` | Changed from its plan |   | read-only | Moved, or its state changed, by hand: its plan no longer changes it. |

### Relations

- `item` → `equipment.item`
- `plan` → `equipment.plan`
- `supplier` → `organisation`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New maintenance",
    "fields": [
      "item",
      "title",
      "kind",
      "startsAt",
      "dueBy",
      "assignee"
    ]
  },
  "states": {
    "field": "state",
    "initial": "due",
    "moves": [
      {
        "from": "due",
        "to": "done",
        "by": [
          "host"
        ],
        "tools": [
          "finishMaintenance",
          "finishMaintenanceFor"
        ],
        "requires": [
          "outcome"
        ],
        "final": true
      },
      {
        "from": "due",
        "to": "missed",
        "by": [
          "host"
        ],
        "tools": [
          "closeMaintenance"
        ],
        "final": true
      },
      {
        "from": "due",
        "to": "cancelled",
        "by": [
          "host"
        ],
        "tools": [
          "closeMaintenance"
        ],
        "final": true
      }
    ]
  },
  "checklists": {
    "template": "checklist",
    "who": "assignee",
    "opens": "startsAt",
    "closes": "dueBy",
    "live": [
      "due"
    ],
    "oversees": "equipment:manage",
    "requiredFor": [
      "done"
    ],
    "onMissed": "missed"
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `maintenanceDue` | `equipment.maintenance` | Maintenance due |
| `maintenanceHistory` | `equipment.maintenance` | Maintenance history |
| `openFaults` | `equipment.fault` | Open faults |
| `outOfService` | `equipment.item` | Out of service |
| `warranties` | `equipment.item` | Warranties |
| `plans` | `equipment.plan` | Service plans |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `itemMaintenance` | `equipment.item` | `maintenance` | Maintenance |
| tab | `itemFaults` | `equipment.item` | `faults` | Faults |
