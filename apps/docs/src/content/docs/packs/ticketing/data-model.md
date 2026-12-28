---
title: "Ticketing: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Event (`ticketing.event`)

Something tickets are sold for: a camp, a workshop, a night.

|  |  |
| --- | --- |
| Plural | Events |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `events`, position 10 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`needs`](/reference/behaviours/#needs), [`bring`](/reference/behaviours/#bring), [`states`](/reference/behaviours/#states), [`capacity`](/reference/behaviours/#capacity), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `status, startsAt`; `startsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `startsAt` | `datetime` | Starts |   |   |   |
| `endsAt` | `datetime` | Ends |   |   |   |
| `timezone` | `timezone` | Time zone | yes |   | The event's own time zone, e.g. Asia/Bangkok for a camp in Thailand. Its dates are shown, and its reminders sent, on this zone's days. Empty: this deployment's zone. |
| `venue` | `text` | Venue |   |   |   |
| `taxCountry` | `country` | Country (for tax) |   |   | Where the event is held. Needed to sell tickets while tax at checkout is on: tickets are taxed where the event is held. Empty: the business's country. |
| `taxRegion` | `text` | State or region (for tax) |   |   |   |
| `taxPostcode` | `text` | Postcode (for tax) |   |   |   |
| `taxCity` | `text` | City (for tax) |   |   |   |
| `taxAddress` | `text` | Street address (for tax) |   |   |   |
| `description` | `longText` | Description |   |   |   |
| `image` | `url` | Image |   |   |   |
| `status` | `select` | Status |   | one of `draft`, `on_sale`, `ended`, `cancelled` |   |
| `places` | `number` | Places |   |   | How many people the event holds across all its ticket types. Empty: no limit beyond each ticket type's own. |
| `mostEach` | `number` | Most for one person |   | default `1`; min 1; max 100 | Places one person may have. Empty: no limit. |
| `mostFamily` | `number` | Most on one booking |   | default `6`; min 1; max 100 | Everybody a person books for, themselves included. Empty: no limit. |
| `mostGuests` | `number` | Guests one person may bring |   | default `5`; min 0; max 100 | People who aren't their children. 0: nobody. Empty: no limit. |
| `moneyDays` | `number` | Money back until, days before |   | default `7`; min 0; max 365 | For someone who gives their place up. Empty: no money back. |
| `moneyPart` | `number` | How much money back, % |   | min 0; max 100 | Empty: all of it. |
| `creditHours` | `number` | Credit until, hours before |   | default `48`; min 0; max 8760 | After the money back ends. Empty: no credit. |
| `creditPart` | `number` | How much credit, % |   | min 0; max 100 | Empty: all of it. |
| `friend` | `boolean` | A place can go to a friend |   | default `false` | Tells people to message you to give their place to somebody else. |
| `cause` | `text` | Raising money for |   |   | Who gifts go to. With it, anybody booking may give something on top, on its own line. |
| `message` | `text` | Last message to everyone going |   | read-only |   |
| `messageAt` | `datetime` | Last message sent |   | read-only |   |
| `offReason` | `text` | Why it was called off |   | read-only |   |
| `offRefunds` | `boolean` | Money goes back |   | read-only | Set by calling the event off: everything paid goes back. |
| `goodToKnow` | `document` | Good to know |   |   | Short lines people read before they book and in their reminder. A line may have a time: No shaving in the 12 hours before, Arrive 10 minutes early. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New event",
    "fields": [
      "name",
      "timezone",
      "startsAt",
      "endsAt",
      "venue"
    ]
  },
  "needs": {
    "field": "needs"
  },
  "bring": {
    "know": "goodToKnow"
  },
  "states": {
    "field": "status",
    "initial": "draft",
    "moves": [
      {
        "from": "draft",
        "to": "on_sale",
        "by": [
          "staff"
        ]
      },
      {
        "from": "on_sale",
        "to": "draft",
        "by": [
          "staff"
        ]
      },
      {
        "from": "on_sale",
        "to": "ended",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": [
          "draft",
          "on_sale"
        ],
        "to": "cancelled",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "capacity": {
    "places": "places"
  },
  "public": {
    "read": [
      "name",
      "startsAt",
      "endsAt",
      "timezone",
      "venue",
      "description",
      "image",
      "status",
      "mostEach",
      "mostFamily",
      "mostGuests",
      "friend",
      "cause",
      "goodToKnow"
    ],
    "when": {
      "field": "status",
      "in": [
        "on_sale"
      ]
    }
  },
  "customerVia": {
    "from": "ticketing.ticket",
    "field": "event",
    "read": [
      "name",
      "startsAt",
      "endsAt",
      "timezone",
      "venue",
      "description",
      "image",
      "status",
      "friend",
      "goodToKnow"
    ]
  }
}
```

</details>

## Ticket type (`ticketing.tickettype`)

One kind of ticket for an event, with its own price and places: a package, a room type. One ticket is one person.

|  |  |
| --- | --- |
| Plural | Ticket types |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `events` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`whoCan`](/reference/behaviours/#whocan), [`ages`](/reference/behaviours/#ages), [`needs`](/reference/behaviours/#needs), [`capacity`](/reference/behaviours/#capacity), [`agreements`](/reference/behaviours/#agreements), [`sellable`](/reference/behaviours/#sellable), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `event` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `event` | `relation` | Event | yes | to `ticketing.event` |   |
| `name` | `text` | Name | yes |   |   |
| `description` | `longText` | Description |   |   |   |
| `price` | `currency` | Price | yes | min 0 | What everybody pays. 0 is free. |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0 | What someone on a plan pays. 0 is free for them. Empty: the same price. |
| `payWhat` | `boolean` | Pay what you like |   | default `false` | The buyer says what they pay. People on a plan still get their own price. |
| `payLeast` | `currency` | The least they pay |   | min 0 | For pay what you like. Empty: nothing at all is fine. |
| `paySuggested` | `currency` | Suggested |   | min 0 | What pay what you like starts at. Empty: the price. |
| `places` | `number` | Places |   |   | How many of this ticket type there are. Empty: only the event's limit. |
| `membersFrom` | `datetime` | On sale to people on a plan from |   |   | Before everybody else. Empty: when it goes on sale to everybody. |
| `onSaleFrom` | `datetime` | On sale from |   |   |   |
| `onSaleUntil` | `datetime` | On sale until |   |   |   |
| `maxPerOrder` | `number` | Most per order |   |   | The most one order may hold. Empty: 10. |
| `depositAmount` | `currency` | Deposit |   |   | Set with a balance due date to let buyers pay a deposit now. |
| `balanceDue` | `date` | Balance due |   |   |   |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `adultUnder` | `number` | An adult with them under |   | min 0; max 18; a person's to change | Under this age an adult must be with them. 0: nobody needs one. Empty: the organisation's setting (Settings, Ages and families). |
| `adultMost` | `number` | Children for each adult |   | min 1; max 20; a person's to change | The most children one adult can bring. Empty: the organisation's setting. |
| `adultPlace` | `select` | The adult |   | one of `stays`, `place`; a person's to change | Whether the adult takes a place of their own. Empty: the organisation's setting. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members`; a person's to change | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120; a person's to change | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   | a person's to change | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many; a person's to change | For People with proof: any one of these. Empty: any kind. |

### Relations

- `event` → `ticketing.event`
- `whoProofs` → `proof` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New ticket type",
    "fields": [
      "event",
      "name",
      "price",
      "places"
    ]
  },
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs"
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn",
    "adult": {
      "under": "adultUnder",
      "most": "adultMost",
      "place": "adultPlace"
    }
  },
  "needs": {
    "field": "needs",
    "via": "event"
  },
  "capacity": {
    "places": "places",
    "pool": "event",
    "show": "low",
    "lowAt": 10
  },
  "agreements": {
    "point": "event",
    "label": "Buying a ticket",
    "suggests": [
      "waiver"
    ],
    "inlineStep": true
  },
  "sellable": {
    "price": "price",
    "usedIn": "in_person",
    "saleWindow": {
      "from": "onSaleFrom",
      "until": "onSaleUntil",
      "membersFrom": "membersFrom"
    },
    "memberPrice": {
      "price": "memberPrice",
      "plans": "memberPlans"
    },
    "mayBeFree": true,
    "payWhatYouLike": {
      "on": "payWhat",
      "least": "payLeast",
      "suggested": "paySuggested",
      "cause": "event.cause"
    },
    "people": {
      "of": "event",
      "each": "event.mostEach",
      "family": "event.mostFamily",
      "others": "event.mostGuests"
    },
    "pullOut": {
      "at": "event.startsAt",
      "moneyDays": "event.moneyDays",
      "moneyPart": "event.moneyPart",
      "creditHours": "event.creditHours",
      "creditPart": "event.creditPart"
    },
    "maxPerOrder": "maxPerOrder",
    "deposit": {
      "amount": "depositAmount",
      "balanceDue": "balanceDue"
    },
    "grants": {
      "object": "ticket",
      "set": {
        "name": "line.title",
        "tickettype": "item",
        "event": "item.event",
        "holder": "order.person",
        "order": "order",
        "code": "code"
      },
      "void": "void"
    },
    "tax": {
      "code": "txcd_50010001",
      "place": {
        "via": "event",
        "country": "taxCountry",
        "region": "taxRegion",
        "postcode": "taxPostcode",
        "city": "taxCity",
        "line1": "taxAddress"
      }
    },
    "finance": {
      "category": {
        "key": "tickets",
        "label": "Tickets"
      },
      "earned": "at_date",
      "at": "event.startsAt"
    }
  },
  "public": {
    "read": [
      "event",
      "name",
      "description",
      "price",
      "payWhat",
      "payLeast",
      "paySuggested",
      "membersFrom",
      "onSaleFrom",
      "onSaleUntil",
      "maxPerOrder",
      "depositAmount",
      "balanceDue"
    ],
    "when": {
      "via": "event",
      "field": "status",
      "in": [
        "on_sale"
      ]
    }
  },
  "customerVia": {
    "from": "ticketing.ticket",
    "field": "tickettype",
    "read": [
      "name"
    ]
  }
}
```

</details>

## Told when there's a ticket (`ticketing.ask`)

Somebody who asked to be told when a ticket can be had. It keeps no place.

|  |  |
| --- | --- |
| Plural | Told when there's a ticket |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `events` |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, state`; `state`; `event, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `event` | `relation` | Event | yes | to `ticketing.event` |   |
| `tickettype` | `relation` | Ticket type | yes | to `ticketing.tickettype` |   |
| `state` | `select` | State |   | one of `waiting`, `soon`, `sooner`, `told`, `stopped` |   |

### Relations

- `person` → `person`
- `event` → `ticketing.event`
- `tickettype` → `ticketing.tickettype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "waiting",
    "create": {
      "in": {
        "soon": [
          "customer"
        ],
        "sooner": [
          "customer"
        ]
      }
    },
    "moves": [
      {
        "from": [
          "waiting",
          "soon",
          "sooner"
        ],
        "to": "told",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": [
          "waiting",
          "soon",
          "sooner"
        ],
        "to": "stopped",
        "by": [
          "staff",
          "customer",
          "host"
        ],
        "final": true
      }
    ],
    "after": [
      {
        "from": "waiting",
        "to": "told",
        "ifFree": {
          "of": "tickettype"
        }
      },
      {
        "from": "soon",
        "to": "told",
        "at": "tickettype.onSaleFrom"
      },
      {
        "from": "sooner",
        "to": "told",
        "at": "tickettype.membersFrom"
      }
    ],
    "follows": {
      "relation": "event",
      "when": {
        "ended": "stopped",
        "cancelled": "stopped"
      },
      "from": [
        "waiting",
        "soon",
        "sooner"
      ]
    }
  },
  "unique": [
    {
      "fields": [
        "person",
        "tickettype"
      ],
      "states": [
        "waiting",
        "soon",
        "sooner"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "event",
      "tickettype",
      "state"
    ],
    "write": [
      "event",
      "tickettype",
      "state"
    ],
    "createOnly": [
      "event",
      "tickettype"
    ]
  }
}
```

</details>

## Ticket (`ticketing.ticket`)

One person's ticket, granted by the host when its order was paid, with a code that is checked at the door.

|  |  |
| --- | --- |
| Plural | Tickets |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `events`, position 11 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`states`](/reference/behaviours/#states), [`agreements`](/reference/behaviours/#agreements), [`customer`](/reference/behaviours/#customer), [`calendarEntry`](/reference/behaviours/#calendarentry) |
| Indexes | `code`; `event, state`; `holder`; `order` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `code` | `text` | Code |   | read-only | Made by the host when the ticket is granted. The QR code carries only this. |
| `tickettype` | `relation` | Ticket type | yes | to `ticketing.tickettype` |   |
| `event` | `relation` | Event | yes | to `ticketing.event` |   |
| `holder` | `relation` | Holder |   | to `person` |   |
| `order` | `text` | Order |   | read-only | The order that granted this ticket, set by the host. |
| `state` | `select` | State |   | one of `valid`, `used`, `void` |   |
| `usedAt` | `datetime` | Checked in at |   |   |   |
| `usedBy` | `user` | Checked in by |   |   |   |
| `usedByName` | `text` | Checked in by |   |   | The name of whoever checked the ticket in, as it was then. |

### Relations

- `tickettype` → `ticketing.tickettype`
- `event` → `ticketing.event`
- `holder` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "Give a ticket",
    "help": "A complimentary ticket, given by hand. Its holder is asked to agree to the event's terms, as a buyer is.",
    "fields": [
      "event",
      "tickettype",
      "holder"
    ],
    "narrow": {
      "tickettype": {
        "event": "event"
      }
    }
  },
  "states": {
    "field": "state",
    "initial": "valid",
    "moves": [
      {
        "from": "valid",
        "to": "used",
        "by": [
          "staff"
        ]
      },
      {
        "from": "used",
        "to": "valid",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "valid",
          "used"
        ],
        "to": "void",
        "by": [
          "staff",
          "host"
        ],
        "final": true
      }
    ]
  },
  "agreements": {
    "point": "event",
    "label": "Buying a ticket",
    "suggests": [
      "waiver"
    ],
    "enter": [
      "valid"
    ],
    "keeps": [
      "valid",
      "used"
    ],
    "person": "holder",
    "inlineStep": true
  },
  "customer": {
    "field": "holder",
    "read": [
      "event",
      "tickettype",
      "holder",
      "code",
      "state"
    ],
    "write": [],
    "guardians": {}
  },
  "calendarEntry": {
    "starts": "event.startsAt",
    "ends": "event.endsAt",
    "title": "event.name",
    "place": "event.venue",
    "live": [
      "valid",
      "used"
    ],
    "zone": "event.timezone",
    "says": {
      "used": "came",
      "void": "called_off"
    }
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `onSale` | `ticketing.event` | On sale |
| `thisWeek` | `ticketing.event` | This week's events |
| `unusedTickets` | `ticketing.ticket` | Unused tickets |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `personTickets` | `person` | `bookings` | Tickets |
