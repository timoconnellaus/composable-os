---
title: "Shop: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Item (`shop.item`)

A thing in the shop (a club hoodie, a protein bar), with its pictures and where it is sold. What is bought and counted is its variants: an item with one version has one.

|  |  |
| --- | --- |
| Plural | Items |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `shop`, position 10 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`publishable`](/reference/behaviours/#publishable), [`public`](/reference/behaviours/#public) |
| Indexes | `category`; `whereSold` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `slug` | `slug` | Address |   |   |   |
| `description` | `richText` | Description |   |   |   |
| `image` | `image` | Picture |   |   |   |
| `image2` | `image` | Second picture |   |   |   |
| `image3` | `image` | Third picture |   |   |   |
| `category` | `text` | Category |   |   | Drinks, clothing, supplements: how the shop and the stock list group it. |
| `whereSold` | `select` | Where sold | yes | one of `both`, `online`, `in_person`; default `"both"`; a person's to change | Online (posted or collected), in person (bought at the business with Take it now), or both. A fridge drink is in person only. |
| `option1Name` | `text` | First option |   |   | What the variants' first option is called, e.g. Size. |
| `option2Name` | `text` | Second option |   |   | e.g. Colour. |
| `option3Name` | `text` | Third option |   |   | e.g. Flavour. |
| `weight` | `number` | Weight (grams) |   | min 0 | Each variant's weight unless it has its own. Not used for postage yet. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New item",
    "fields": [
      "name",
      "category",
      "whereSold"
    ]
  },
  "publishable": {
    "content": [
      "name",
      "description",
      "image",
      "image2",
      "image3",
      "category",
      "option1Name",
      "option2Name",
      "option3Name"
    ],
    "slug": "slug"
  },
  "public": {
    "read": [
      "name",
      "slug",
      "description",
      "image",
      "image2",
      "image3",
      "category",
      "whereSold",
      "option1Name",
      "option2Name",
      "option3Name",
      "publishedAt"
    ]
  }
}
```

</details>

## Variant (`shop.variant`)

One version of an item that is bought and counted (large, black), with its price, stock, reorder level and usual supplier.

|  |  |
| --- | --- |
| Plural | Variants |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `shop`, position 11 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`states`](/reference/behaviours/#states), [`sellable`](/reference/behaviours/#sellable), [`stock`](/reference/behaviours/#stock), [`agreements`](/reference/behaviours/#agreements), [`public`](/reference/behaviours/#public) |
| Indexes | `item`; `sku`; `barcode`; `supplier`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `item` | `relation` | Item | yes | to `shop.item`; a person's to change |   |
| `name` | `text` | Name | yes |   | As the buyer's order shows it, e.g. Club hoodie, Large / Black. |
| `option1` | `text` | First option value |   |   | e.g. Large. |
| `option2` | `text` | Second option value |   |   | e.g. Black. |
| `option3` | `text` | Third option value |   |   |   |
| `sku` | `text` | SKU |   |   |   |
| `barcode` | `text` | Barcode |   |   |   |
| `price` | `currency` | Price | yes | a person's to change | Including tax. An AI's change of it waits for a person. |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0 | What someone on a plan pays. 0 is free for them. Empty: the same price. |
| `costPrice` | `currency` | Cost price |   | read-only | What one cost when it was last received from a supplier. |
| `maxPerOrder` | `number` | Most per order |   | min 1 | The most one order may hold. Empty: 10. |
| `weight` | `number` | Weight (grams) |   | min 0 | Overrides the item's weight. |
| `reorderAt` | `number` | Tell us at |   | default `3`; min 0 | With this many left, staff are told once. Only while it is counted. |
| `reorderQty` | `number` | Reorder quantity |   | min 1 | How many to order when it is low. |
| `supplier` | `relation` | Usual supplier |   | to `organisation` |   |
| `state` | `select` | State |   | one of `active`, `retired` |   |

### Relations

- `item` → `shop.item`
- `supplier` → `organisation`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New variant",
    "fields": [
      "item",
      "name",
      "price"
    ]
  },
  "states": {
    "field": "state",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "retired",
        "by": [
          "staff"
        ]
      },
      {
        "from": "retired",
        "to": "active",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "sellable": {
    "price": "price",
    "usedIn": "in_person",
    "maxPerOrder": "maxPerOrder",
    "goods": {
      "soldIn": "item.whereSold"
    },
    "memberPrice": {
      "price": "memberPrice",
      "plans": "memberPlans"
    },
    "mayBeFree": "members",
    "tax": {
      "code": "txcd_99999999"
    },
    "finance": {
      "category": {
        "key": "shop",
        "label": "Shop"
      },
      "earned": "at_sale"
    }
  },
  "stock": {
    "startsOff": true,
    "reorderAt": "reorderAt",
    "reorderQty": "reorderQty",
    "notify": "shop:stock"
  },
  "agreements": {
    "point": "buy",
    "label": "Buying from the shop",
    "inlineStep": true
  },
  "public": {
    "read": [
      "item",
      "name",
      "option1",
      "option2",
      "option3",
      "price",
      "maxPerOrder"
    ],
    "when": [
      {
        "field": "state",
        "in": [
          "active"
        ]
      },
      {
        "via": "item"
      }
    ]
  }
}
```

</details>

## Delivery option (`shop.delivery`)

A way an order's goods reach the buyer: posted, collected, or taken now at the business. Its price is the host's postage; a paid post or collect order gets a shipment to pack.

|  |  |
| --- | --- |
| Plural | Delivery options |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `shop` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`sellable`](/reference/behaviours/#sellable), [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `kind` | `select` | Kind | yes | one of `post`, `collect`, `here`; a person's to change | Post (an address in its countries), collect (no address), or take it now (bought in person: nothing to pack). |
| `price` | `currency` | Price |   | a person's to change | Postage, including tax. 0 is free. A post option without one cannot be chosen. |
| `freeOver` | `currency` | Free over |   | a person's to change | No postage when the order's goods come to at least this. Empty: never free. |
| `countries` | `text` | Countries |   | a person's to change | Post only: two-letter codes separated by spaces (AU NZ), or * for everywhere no other post option names. Empty: it posts nowhere. |
| `collectAt` | `text` | Where to collect |   |   | Collect only: where the buyer picks it up, e.g. the front desk. |
| `active` | `boolean` | Active |   | default `true`; a person's to change | Off: buyers cannot choose it. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New delivery option",
    "fields": [
      "name",
      "kind",
      "price"
    ]
  },
  "sellable": {
    "price": "price",
    "usedIn": "in_person",
    "delivery": {
      "kind": "kind",
      "freeOver": "freeOver",
      "countries": "countries",
      "active": "active"
    },
    "tax": {
      "code": "txcd_92010001"
    },
    "grants": {
      "object": "shipment",
      "set": {
        "name": "line.title",
        "order": "order",
        "buyer": "order.person",
        "option": "item",
        "kind": "item.kind",
        "collectAt": "item.collectAt"
      },
      "void": "void"
    },
    "finance": {
      "category": {
        "key": "postage",
        "label": "Postage"
      },
      "earned": "at_sale"
    }
  },
  "public": {
    "read": [
      "name",
      "kind",
      "price",
      "freeOver",
      "countries",
      "collectAt",
      "active"
    ]
  }
}
```

</details>

## Shipment (`shop.shipment`)

What a paid order to post or collect gives staff to do: pack it, then send it or have it ready to collect. Made by the host when the order is paid; the buyer sees their own.

|  |  |
| --- | --- |
| Plural | Shipments |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `shop`, position 12 |
| Behaviours | [`states`](/reference/behaviours/#states), [`customer`](/reference/behaviours/#customer) |
| Indexes | `state`; `order`; `buyer` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `order` | `text` | Order |   | read-only | The order that granted it, set by the host. |
| `buyer` | `relation` | Buyer |   | to `person`; read-only |   |
| `option` | `relation` | Delivery option |   | to `shop.delivery`; read-only |   |
| `kind` | `select` | Kind |   | one of `post`, `collect`; read-only |   |
| `collectAt` | `text` | Where to collect |   | read-only |   |
| `tracking` | `text` | Tracking reference |   |   |   |
| `state` | `select` | State |   | one of `to_pack`, `packed`, `sent`, `ready`, `collected`, `void` |   |
| `packedAt` | `datetime` | Packed at |   | read-only |   |
| `sentAt` | `datetime` | Sent at |   | read-only |   |
| `readyAt` | `datetime` | Ready at |   | read-only |   |
| `collectedAt` | `datetime` | Collected at |   | read-only |   |

### Relations

- `buyer` → `person`
- `option` → `shop.delivery`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "to_pack",
    "moves": [
      {
        "from": "to_pack",
        "to": "packed",
        "by": [
          "staff"
        ]
      },
      {
        "from": "packed",
        "to": "to_pack",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "to_pack",
          "packed"
        ],
        "to": "sent",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": [
          "to_pack",
          "packed"
        ],
        "to": "ready",
        "by": [
          "staff"
        ]
      },
      {
        "from": "ready",
        "to": "collected",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": [
          "to_pack",
          "packed",
          "ready"
        ],
        "to": "void",
        "by": [
          "host"
        ],
        "final": true
      }
    ]
  },
  "customer": {
    "field": "buyer",
    "read": [
      "name",
      "order",
      "option",
      "kind",
      "collectAt",
      "tracking",
      "state",
      "sentAt",
      "readyAt",
      "collectedAt"
    ],
    "write": []
  }
}
```

</details>

## Thing to hire (`shop.hire`)

Something people bring back, such as belts, shoes or lockers: how long it is lent for, and what it costs. Set up on its own screen.

|  |  |
| --- | --- |
| Plural | Things to hire |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`public`](/reference/behaviours/#public) |
| Indexes | `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `description` | `longText` | Description |   |   |   |
| `picture` | `image` | Picture |   |   |   |
| `kind` | `select` | What it is | yes | one of `gear`, `locker`; default `"gear"` | A locker is emptied before the next person has it. |
| `length` | `number` | For |   | min 1; max 365 | How long one is lent for. Empty: until the end of the day. |
| `lengthUnit` | `select` | Counted in |   | one of `visit`, `hours`, `days`, `weeks`; default `"visit"` |   |
| `price` | `currency` | Price |   | a person's to change | What one costs each time. Empty: free, or not lent this way when kept. |
| `weekPrice` | `currency` | Price each week |   | a person's to change | What keeping one costs each week, until it is given up. Empty: not by the week. |
| `monthPrice` | `currency` | Price each month |   | a person's to change | What keeping one costs each month, until it is given up. Empty: not by the month. |
| `open` | `boolean` | People can take one in the app |   | default `false`; a person's to change |   |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0 | What someone on a plan pays. 0 is free for them. Empty: the same price. |
| `notBack` | `currency` | Not brought back |   | min 0; a person's to change | What staff can charge when it isn't brought back. Nothing is charged by itself. Empty: nothing. |
| `state` | `select` | State |   | one of `active`, `retired` |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "retired",
        "by": [
          "staff"
        ]
      },
      {
        "from": "retired",
        "to": "active",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "public": {
    "read": [
      "name",
      "description",
      "picture",
      "kind"
    ],
    "when": [
      {
        "field": "state",
        "in": [
          "active"
        ]
      }
    ]
  }
}
```

</details>

## Hire number (`shop.hireunit`)

One numbered thing to hire (Locker 12), or a pile of several alike.

|  |  |
| --- | --- |
| Plural | Hire numbers |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`public`](/reference/behaviours/#public) |
| Indexes | `hire, state`; `location` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `hire` | `relation` | Of | yes | to `shop.hire` |   |
| `size` | `text` | Size |   |   |   |
| `location` | `relation` | Location |   | to `location` | Where it is kept. Empty: anywhere. |
| `shared` | `boolean` | Several alike |   |   | Counted, with no numbers on them. |
| `most` | `number` | How many |   | min 0; max 10000 |   |
| `order` | `number` | Order |   | min 0 |   |
| `state` | `select` | State |   | one of `active`, `retired` |   |

### Relations

- `hire` → `shop.hire`
- `location` → `location`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "retired",
        "by": [
          "staff"
        ]
      },
      {
        "from": "retired",
        "to": "active",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "public": {
    "read": [
      "name",
      "hire",
      "size"
    ],
    "when": [
      {
        "field": "state",
        "in": [
          "active"
        ]
      },
      {
        "via": "hire"
      }
    ]
  }
}
```

</details>

## Hire (`shop.loan`)

One thing somebody has, or will have: since when, when it is due back and what it cost.

|  |  |
| --- | --- |
| Plural | Hires |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`occupies`](/reference/behaviours/#occupies), [`lends`](/reference/behaviours/#lends), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `state, due`; `person`; `hire, state`; `source` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   |   |   |
| `hire` | `relation` | What | yes | to `shop.hire` |   |
| `unit` | `relation` | Which one | yes | to `shop.hireunit` |   |
| `person` | `relation` | Who has it | yes | to `person` |   |
| `many` | `number` | How many |   | read-only |   |
| `outAt` | `datetime` | Out | yes |   |   |
| `due` | `datetime` | Due back | yes |   |   |
| `each` | `select` | Paid |   | one of `once`, `week`, `month`; default `"once"` | Once, or each week or month until it is given up. |
| `price` | `currency` | Price |   | read-only | What it costs, worked out by the host. |
| `paidTo` | `datetime` | Paid to |   | read-only | A kept one: when the next week or month is charged. |
| `source` | `text` | Lent with |   | read-only | The booking it was borrowed with. |
| `given` | `boolean` | Given by staff |   | read-only | Lent at the desk or with a booking. Empty: they took it themselves. |
| `pooled` | `boolean` | One of several |   | read-only |   |
| `stopped` | `boolean` | Given up |   |   | A kept one that is charged no more. It is out until it is brought back. |
| `backAt` | `datetime` | Given back |   | read-only |   |
| `charged` | `currency` | Charged for not bringing it back |   | read-only |   |
| `toldAt` | `datetime` | Told it is late |   | read-only |   |
| `state` | `select` | State |   | one of `booked`, `out`, `late`, `back`, `cancelled` |   |

### Relations

- `hire` → `shop.hire`
- `unit` → `shop.hireunit`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "out",
    "moves": [
      {
        "from": "out",
        "to": "booked",
        "by": [
          "host"
        ]
      },
      {
        "from": "booked",
        "to": "out",
        "by": [
          "staff"
        ]
      },
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "staff",
          "host"
        ],
        "final": true
      },
      {
        "from": [
          "out",
          "late"
        ],
        "to": "back",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": "back",
        "to": "out",
        "by": [
          "staff"
        ]
      },
      {
        "from": "out",
        "to": "late",
        "by": [
          "host"
        ]
      },
      {
        "from": "late",
        "to": "out",
        "by": [
          "staff"
        ]
      }
    ],
    "after": [
      {
        "from": "out",
        "to": "late",
        "at": "due",
        "minutesAfter": 60
      },
      {
        "from": "booked",
        "to": "cancelled",
        "at": "due"
      }
    ]
  },
  "occupies": {
    "thing": "unit",
    "starts": "outAt",
    "ends": "due",
    "live": [
      "booked",
      "out",
      "late"
    ],
    "people": {
      "field": "many",
      "most": "most",
      "shared": "shared"
    }
  },
  "lends": {
    "of": "hire",
    "person": "person",
    "each": "each",
    "price": "price",
    "paidTo": "paidTo",
    "source": "source",
    "given": "given",
    "pooled": "pooled",
    "charged": "charged",
    "terms": {
      "length": "length",
      "lengthUnit": "lengthUnit",
      "price": "price",
      "weekPrice": "weekPrice",
      "monthPrice": "monthPrice",
      "open": "open",
      "memberPrice": "memberPrice",
      "memberPlans": "memberPlans",
      "notBack": "notBack"
    },
    "unit": {
      "of": "hire",
      "live": [
        "active"
      ],
      "location": "location"
    },
    "giveUp": {
      "stopped": "stopped",
      "atOnce": {
        "field": "kind",
        "in": [
          "locker"
        ]
      }
    },
    "notify": "shop:lend",
    "states": {
      "booked": "booked",
      "out": "out",
      "late": "late",
      "back": "back",
      "cancelled": "cancelled"
    }
  },
  "unique": [
    {
      "fields": [
        "unit"
      ],
      "states": [
        "out",
        "late"
      ],
      "whenEmpty": "pooled"
    },
    {
      "fields": [
        "hire",
        "person"
      ],
      "states": [
        "out",
        "late"
      ],
      "whenEmpty": "given"
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "name",
      "hire",
      "unit",
      "outAt",
      "due",
      "each",
      "price",
      "paidTo",
      "state",
      "backAt",
      "stopped"
    ],
    "write": [
      "hire",
      "unit",
      "each",
      "state",
      "stopped"
    ],
    "createOnly": [
      "hire",
      "unit",
      "each"
    ]
  }
}
```

</details>

## Told when it's back (`shop.wanted`)

Somebody who asked to be told when something sold out is back.

|  |  |
| --- | --- |
| Plural | Told when it's back |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `variant, state`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `person` | `relation` | Who | yes | to `person` |   |
| `variant` | `relation` | What | yes | to `shop.variant` |   |
| `state` | `select` | State |   | one of `waiting`, `told`, `stopped` |   |

### Relations

- `person` → `person`
- `variant` → `shop.variant`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "waiting",
    "moves": [
      {
        "from": "waiting",
        "to": "stopped",
        "by": [
          "customer",
          "staff"
        ],
        "final": true
      },
      {
        "from": "waiting",
        "to": "told",
        "by": [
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
          "of": "variant",
          "in": [
            "active"
          ]
        }
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "variant"
      ],
      "states": [
        "waiting"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "variant",
      "state"
    ],
    "write": [
      "variant",
      "state"
    ]
  }
}
```

</details>

## Fields on other objects

### On `organisation`

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `supplier` | `boolean` | Supplier |   |   | We buy stock from this organisation. |
| `supplierAccount` | `text` | Our account number with them |   |   |   |
| `supplierEmail` | `email` | Email for orders |   |   | Where purchase orders to this supplier are sent. |
| `supplierLeadDays` | `number` | Lead time (days) |   | min 0 | How many days an order from this supplier usually takes to arrive. |
| `supplierNotes` | `longText` | Supplier notes |   |   |   |

## Views

| View | Object | Label |
| --- | --- | --- |
| `onlineShop` | `shop.item` | Sold online |
| `inPerson` | `shop.item` | Sold in person |
| `stock` | `shop.variant` | Stock |
| `toPack` | `shop.shipment` | To pack and send |
| `readyToCollect` | `shop.shipment` | Ready to collect |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `itemVariants` | `shop.item` | `variants` | Variants |
| tab | `personShipments` | `person` | `payments` | Shipments |
| tab | `supplierVariants` | `organisation` | `supplies` | Supplies |
