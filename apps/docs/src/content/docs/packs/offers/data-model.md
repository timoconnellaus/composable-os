---
title: "Offers: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Offer (`offers.discount`)

Money off or something free: on what it covers, for whom, when and how often. Taken by itself or with a promo code. Made as a draft and made live by a person.

|  |  |
| --- | --- |
| Plural | Offers |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `payments`, position 30 |
| Behaviours | [`states`](/reference/behaviours/#states), [`discount`](/reference/behaviours/#discount), [`whoCan`](/reference/behaviours/#whocan), [`ages`](/reference/behaviours/#ages) |
| Indexes | `state`; `automatic, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | What staff and the buyer's order call it (January sale, Members' drop-in). |
| `note` | `longText` | Note |   |   | Why it exists, for staff. |
| `kind` | `select` | What is off | yes | one of `percent`, `amount`, `price`, `free`; default `"percent"` |   |
| `percent` | `number` | Percentage off |   | min 1; max 100 | For a percentage: 1 to 100. Rounded down on each line by the host. |
| `amount` | `currency` | Amount |   | min 0 | For an amount off: the money off the order, spread over what it covers, or off each payment of a membership. For a set price: what each one costs (never more than its own price). |
| `payments` | `number` | First payments |   | min 1; max 12 | On a membership: it is off this many first payments, then the usual price. Empty: every payment, for as long as it is theirs; with a code, the first. |
| `second` | `number` | Second child, % off |   | min 1; max 100 | For families: worked out again when a child joins or leaves. |
| `third` | `number` | Third child, % off |   | min 1; max 100 | Empty: as the second. |
| `later` | `number` | Each child after, % off |   | min 1; max 100 | Empty: as the third. |
| `gift` | `text` | What they get free |   |   | As they read it: A water bottle. Staff hand it over at the desk. |
| `automatic` | `boolean` | Applies by itself |   | default `false` | On: it applies with no code to everyone it is for (a member's price, a customer rate). Off: only with a code. |
| `code` | `text` | Promo code |   |   | One word anyone may type (JANUARY26), at least 6 letters or digits. Kept in capitals without spaces; no two discounts share one. For single-use codes, make a batch. |
| `who` | `select` | Who it is for, more |   | one of `anyone`, `signed_in`, `members`, `new_customers`, `organisation`, `tag`; default `"anyone"` | Anyone includes a guest. Every other choice needs a buyer who signed in (or staff buying for a person): a guest never gets it. |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members` | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120 | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   |   | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many | For People with proof: any one of these. Empty: any kind. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120 | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120 | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months` | Years, or months for little ones. Empty: years. |
| `organisations` | `relation` | Organisations |   | to `organisation`, many | For an organisation's people: a customer rate. |
| `tag` | `text` | Tag |   |   | For people with this tag. |
| `appliesTo` | `multiSelect` | Applies to |   | one of `bookings.booking`, `ticketing.tickettype`, `memberships.plan`, `memberships.passtype`, `courses.course`, `courses.bundle`, `shop.variant` | What it takes money off. Empty: everything but postage. |
| `from` | `date` | From |   |   | From the start of this day, in the business's time zone. |
| `until` | `date` | Until |   |   | To the end of this day, in the business's time zone. |
| `totalUses` | `number` | Uses in total |   | min 1 | The most orders it may be used on, across everyone. Empty: no limit. |
| `perPerson` | `number` | Uses per person |   | min 1 | The most times one person may use it: the same address, mobile, or name and birthday is one person. A guest never gets an offer with this limit. Empty: no limit. |
| `minSpend` | `currency` | Minimum spend |   | min 0 | The least what it covers must cost on the order. Empty: none. |
| `state` | `select` | State |   | one of `draft`, `active`, `paused`, `ended`; default `"draft"` |   |

### Relations

- `whoProofs` → `proof` (many)
- `organisations` → `organisation` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "draft",
    "moves": [
      {
        "from": [
          "draft",
          "paused"
        ],
        "to": "active",
        "by": [
          "host"
        ],
        "tools": [
          "activateDiscount",
          "saveOffer"
        ]
      },
      {
        "from": "active",
        "to": "paused",
        "by": [
          "host"
        ],
        "tools": [
          "pauseDiscount"
        ]
      },
      {
        "from": [
          "draft",
          "active",
          "paused"
        ],
        "to": "ended",
        "by": [
          "host"
        ],
        "tools": [
          "endDiscount"
        ],
        "final": true
      }
    ]
  },
  "discount": {
    "kind": "kind",
    "percent": "percent",
    "amount": "amount",
    "live": [
      "active"
    ],
    "automatic": "automatic",
    "code": "code",
    "codes": {
      "object": "code",
      "discount": "discount",
      "word": "word",
      "uses": "uses",
      "active": "active",
      "hashed": true
    },
    "who": "who",
    "organisations": "organisations",
    "tag": "tag",
    "objects": "appliesTo",
    "from": "from",
    "until": "until",
    "totalUses": "totalUses",
    "perPerson": "perPerson",
    "minSpend": "minSpend",
    "payments": "payments",
    "steps": {
      "second": "second",
      "third": "third",
      "later": "later"
    },
    "gift": "gift",
    "giftRecord": "giftPass",
    "records": [
      "plans"
    ]
  },
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs",
    "plans": "whoPlans"
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn"
  }
}
```

</details>

## Single-use code (`offers.code`)

One of a batch of codes made for an offer, each good for a set number of orders (one, by default). Kept as its hash: the codes are shown once, to the person who makes them.

|  |  |
| --- | --- |
| Plural | Single-use codes |
| Title field | `label` |
| Listed in | no menu: reached by links and search |
| Indexes | `discount, batch` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `label` | `text` | Label |   | read-only | The batch and the code's number in it. |
| `discount` | `relation` | Offer |   | to `offers.discount`; read-only |   |
| `batch` | `text` | Batch |   | read-only |   |
| `word` | `text` | Code (its hash) |   | read-only | What the host keeps of the code: its hash, never the code. |
| `uses` | `number` | Orders per code |   | min 1; read-only | The most orders this code may be used on. |
| `active` | `boolean` | Works |   | default `true` | Off: the code is void. Switched off by voidBatch, voidCodes or a person. |
| `madeBy` | `text` | Made by |   | read-only |   |

### Relations

- `discount` → `offers.discount`

## Views

| View | Object | Label |
| --- | --- | --- |
| `liveDiscounts` | `offers.discount` | Live |
| `draftDiscounts` | `offers.discount` | Drafts |
| `memberPrices` | `offers.discount` | Members' prices and customer rates |
| `promoCodes` | `offers.discount` | Promo codes |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `discountCodes` | `offers.discount` | `singleUseCodes` | Single-use codes |
