---
title: "Memberships: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

Requires [bookings](/packs/bookings/): the host refuses to install it while one is missing.

## Membership plan (`memberships.plan`)

A membership: unlimited classes, or a number a week or a month, of the class types and times it allows. What it costs is its prices. One free trial per person per plan.

|  |  |
| --- | --- |
| Plural | Membership plans |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 30 |
| Behaviours | [`ages`](/reference/behaviours/#ages), [`whoCan`](/reference/behaviours/#whocan), [`needs`](/reference/behaviours/#needs), [`worksAt`](/reference/behaviours/#worksat), [`public`](/reference/behaviours/#public), [`sellable`](/reference/behaviours/#sellable), [`agreements`](/reference/behaviours/#agreements) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `summary` | `text` | What it gives, in a line |   |   | Shown with the plan: "3 classes a week, off-peak". |
| `description` | `text` | Description |   |   |   |
| `price` | `currency` | Price per month, before prices |   | read-only |   |
| `group` | `text` | Group |   |   | The heading it stands under in the list of plans: "Adults", "Juniors". |
| `position` | `number` | Order |   | min 0; max 1000 | Plans are listed in this order. Empty: after the others, by name. |
| `uses` | `number` | Classes per period |   | min 1; max 1000 | Empty: unlimited. |
| `per` | `select` | Per | yes | one of `week`, `month`; default `"week"` |   |
| `covers` | `multiSelect` | Pays for |   | one of `classes`, `sessions` | Classes, one-to-one sessions (Bookings' appointments), or both. Empty: classes only. |
| `services` | `relation` | Services |   | to `bookings.service`, many | The one-to-one sessions it pays for, when it pays for sessions. Empty: every one. |
| `classTypes` | `relation` | Class types |   | to `bookings.classtype`, many | Empty: every class type. |
| `weekdays` | `multiSelect` | Days |   | one of `1`, `2`, `3`, `4`, `5`, `6`, `7` | Empty: every day. |
| `fromMinute` | `number` | Classes from |   | min 0; max 1440 | A class must start at or after this time of day (minutes after local midnight: 540 is 09:00). Empty: any. |
| `untilMinute` | `number` | Classes before |   | min 1; max 1440 | A class must start before this time of day (minutes after local midnight: 960 is 16:00, 1440 the end of the day). Empty: any. |
| `sessionUses` | `number` | A one to one takes |   | min 1; max 100 | How many of its classes one one-to-one session takes: 2, and two classes a week is two classes or one session. Empty: as many as the service says. |
| `makeUps` | `boolean` | Missed classes can be made up |   | a person's to change | Where the Class settings give make-ups. Off: customers on it never get one. Empty: they do. |
| `worksAt` | `select` | Where it works |   | one of `every`, `home`, `chosen`; a person's to change | Every location, the location the person calls home, or the ones chosen. Empty: every location. |
| `locations` | `relation` | Locations |   | to `location`, many; a person's to change | The locations it works at, when they are chosen. |
| `opensDays` | `number` | Booking opens (days before) |   | min 0; max 56; a person's to change | People on it may book this many days before a class. Empty: the usual number. Someone holding more than one gets the longest. |
| `closesMinutes` | `number` | Booking closes (minutes before) |   | min 0; max 10080; a person's to change | People on it may book until this many minutes before a class (0: until it starts). Empty: the usual time. |
| `repeatsClasses` | `boolean` | Can repeat a class every week |   | a person's to change | Asked only when the Class settings let chosen plans repeat a class. Then people on it can have the same class booked for them every week. |
| `rooms` | `relation` | Rooms it includes |   | to `bookings.room`, many; a person's to change | Rooms customers on this plan book at no extra cost. Empty: none. A change reaches everyone on the plan at once. |
| `roomUses` | `number` | Room bookings a week |   | min 1; max 100; a person's to change | All its rooms together. Empty: as often as each room allows. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members`; a person's to change | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120; a person's to change | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   | a person's to change | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many; a person's to change | For People with proof: any one of these. Empty: any kind. |
| `whoPlans` | `relation` | On these plans |   | to `memberships.plan`, many; a person's to change | For People on a plan. Empty: any plan. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `trialDays` | `number` | Free trial (days) |   | min 0; max 90 | Empty or 0: charged from the start. A person gets one trial on any plan. |
| `includesOnline` | `boolean` | Includes online courses |   |   | Members on this plan get every online course, online programs included, at no extra cost. |
| `comesWith` | `relation` | Comes with |   | to `memberships.passtype`, many | Passes given free as they join, each once for a person: a first one to one, a guest pass. |
| `comesWithThing` | `text` | And something handed over |   |   | A T-shirt, a pair of gloves: staff get a task to hand it over. |
| `comesWithWords` | `text` | What comes with it, as customers read it |   | read-only | Written when the plan is saved, from the two above. |
| `pauseMinDays` | `number` | Shortest pause (days) |   | min 1; max 366 | Where the plan says nothing of who pauses, staff do, for at least this long. Empty: 1 day. |
| `pauseMaxDays` | `number` | Longest pause (days) |   | min 1; max 366 | And at most this long. Empty: a year. |
| `pauseWho` | `select` | Who starts a pause |   | one of `members`, `ask`, `special`; a person's to change | Empty: only staff. |
| `pauseUnit` | `select` | Pauses are counted in |   | one of `weeks`, `months`; a person's to change |   |
| `pauseMin` | `number` | Shortest pause |   | min 1; max 52; a person's to change | In weeks or months, as counted. |
| `pauseMax` | `number` | Longest pause |   | min 1; max 52; a person's to change |   |
| `pauseStep` | `number` | In steps of |   | min 1; max 52; a person's to change | Empty: any length between the two. |
| `pauseMostIn` | `select` | The most in |   | one of `year`, `rolling`; a person's to change |   |
| `pauseMost` | `number` | The most in all |   | min 1; max 52; a person's to change | Empty: no limit. |
| `pauseTimes` | `number` | How many pauses |   | min 1; max 52; a person's to change | Empty: any number. |
| `pauseNotice` | `number` | Notice for a pause (days) |   | min 0; max 90; a person's to change |   |
| `pauseFee` | `select` | A pause costs |   | one of `free`, `once`, `week`, `month`, `share`; a person's to change |   |
| `pauseFeeAmount` | `currency` | Pause fee |   | min 0; a person's to change | A price can have its own. |
| `pauseFeeShare` | `number` | Share of the price (%) |   | min 1; max 100; a person's to change |   |
| `pauseStarts` | `select` | Pauses start and end on |   | one of `any`, `payment`; a person's to change |   |
| `pauseFirstUnit` | `select` | No pause during |   | one of `weeks`, `months`, `contract`; a person's to change |   |
| `pauseFirst` | `number` | For how many |   | min 1; max 104; a person's to change |   |
| `pauseAdds` | `boolean` | Added to the end of the contract |   | a person's to change |   |
| `payDay` | `select` | Payment day |   | one of `joined`, `shared` | Empty: as the Memberships settings say. |
| `payWeekday` | `select` | Weekday, for prices paid by the week |   | one of `1`, `2`, `3`, `4`, `5`, `6`, `7` |   |
| `payDate` | `number` | Date, for prices paid by the month or year |   | min 1; max 28 |   |
| `payFirst` | `select` | The first payment is |   | one of `days`, `full` |   |
| `tooOld` | `select` | When someone is too old for it |   | one of `move`, `end`, `ask` | Empty: as Settings, Ages and families, says. |
| `tooOldPlan` | `relation` | The plan they move to |   | to `memberships.plan` |   |
| `tooOldPrice` | `relation` | At this price |   | to `memberships.price` |   |
| `showAs` | `select` | Show its prices as |   | one of `weeks`, `always`, `never` |   |
| `noticeCount` | `number` | Notice |   | min 0; max 366; a person's to change | How much notice customers give before they leave. Empty or 0: none. |
| `noticeUnit` | `select` | Notice is counted in |   | one of `days`, `weeks`, `months`, `payments`; a person's to change |   |
| `leaveEarly` | `select` | Leaving during a contract |   | one of `staff`, `amount`, `share`, `free`; a person's to change | Never more than what is left to pay. Empty: nothing is asked. |
| `leaveAmount` | `currency` | Leaving fee |   | min 0; a person's to change | With a set amount. A price can have its own. |
| `leaveShare` | `number` | Share of what is left (%) |   | min 1; max 100; a person's to change |   |
| `leaveReasons` | `text` | Free with proof for |   | a person's to change | Reasons that make leaving free, with commas between. Staff say yes or no. |
| `status` | `select` | Status |   | one of `draft`, `on_sale`, `retired`; default `"draft"` |   |

### Relations

- `services` → `bookings.service` (many)
- `classTypes` → `bookings.classtype` (many)
- `locations` → `location` (many)
- `rooms` → `bookings.room` (many)
- `whoProofs` → `proof` (many)
- `whoPlans` → `memberships.plan` (many)
- `comesWith` → `memberships.passtype` (many)
- `tooOldPlan` → `memberships.plan`
- `tooOldPrice` → `memberships.price`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn"
  },
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs",
    "plans": "whoPlans"
  },
  "needs": {
    "field": "needs"
  },
  "worksAt": {
    "field": "worksAt",
    "locations": "locations"
  },
  "public": {
    "read": [
      "title",
      "summary",
      "description",
      "group",
      "position",
      "showAs",
      "covers",
      "uses",
      "per",
      "classTypes",
      "weekdays",
      "fromMinute",
      "untilMinute",
      "worksAt",
      "locations",
      "agesFrom",
      "agesTo",
      "agesIn",
      "needs",
      "rooms",
      "roomUses",
      "trialDays",
      "includesOnline",
      "comesWithWords",
      "opensDays",
      "closesMinutes"
    ],
    "when": {
      "field": "status",
      "in": [
        "on_sale"
      ]
    }
  },
  "sellable": {
    "price": "price",
    "usedIn": {
      "online": [
        {
          "first": [
            "includesOnline"
          ],
          "in": [
            true
          ]
        }
      ]
    },
    "tax": {
      "code": "txcd_50021001"
    },
    "finance": {
      "category": {
        "key": "memberships",
        "label": "Memberships"
      },
      "earned": "over_period"
    },
    "recurring": {
      "interval": "month",
      "prices": {
        "object": "price",
        "plan": "plan",
        "amount": "amount",
        "unit": "unit",
        "count": "count",
        "lengthUnit": "lengthUnit",
        "length": "length",
        "next": "next",
        "shown": "shown",
        "after": "whoAfter",
        "order": "position",
        "saleWindow": {
          "from": "saleFrom",
          "until": "saleTo"
        },
        "contract": "contract",
        "stops": "stops",
        "leaveAmount": "leaveAmount",
        "pause": {
          "rule": "pauseRule",
          "max": "pauseMax",
          "most": "pauseMost",
          "amount": "pauseFeeAmount"
        }
      },
      "leaving": {
        "settings": {
          "on": "leavingOn",
          "tellDays": "contractTellDays",
          "startWithin": "startWithin"
        },
        "plan": {
          "noticeCount": "noticeCount",
          "noticeUnit": "noticeUnit",
          "early": "leaveEarly",
          "amount": "leaveAmount",
          "share": "leaveShare",
          "reasons": "leaveReasons"
        }
      },
      "payDay": {
        "settings": {
          "day": "payDay",
          "weekday": "payWeekday",
          "date": "payDate",
          "first": "payFirst"
        },
        "plan": {
          "day": "payDay",
          "weekday": "payWeekday",
          "date": "payDate",
          "first": "payFirst"
        }
      },
      "tooOld": {
        "what": "tooOld",
        "plan": "tooOldPlan",
        "price": "tooOldPrice"
      },
      "joiningFees": {
        "object": "fee",
        "plan": "plan",
        "price": "price",
        "name": "name",
        "amount": "amount",
        "order": "position",
        "kept": "kept"
      },
      "trialDays": "trialDays",
      "pause": {
        "minDays": "pauseMinDays",
        "maxDays": "pauseMaxDays"
      },
      "pausing": {
        "plan": {
          "who": "pauseWho",
          "unit": "pauseUnit",
          "min": "pauseMin",
          "max": "pauseMax",
          "step": "pauseStep",
          "mostIn": "pauseMostIn",
          "most": "pauseMost",
          "times": "pauseTimes",
          "notice": "pauseNotice",
          "fee": "pauseFee",
          "amount": "pauseFeeAmount",
          "share": "pauseFeeShare",
          "starts": "pauseStarts",
          "firstUnit": "pauseFirstUnit",
          "first": "pauseFirst",
          "adds": "pauseAdds"
        },
        "reasons": {
          "object": "pausereason",
          "name": "name",
          "longest": "longest",
          "unit": "unit",
          "free": "free",
          "proof": "proof",
          "order": "position"
        }
      },
      "coolingOff": {
        "setting": "coolingOffDays"
      },
      "grants": {
        "object": "membership",
        "set": {
          "person": "subscription.holder",
          "payer": "subscription.payer",
          "plan": "item",
          "subscription": "subscription",
          "title": "item.title",
          "uses": "item.uses",
          "sessionUses": "item.sessionUses",
          "per": "item.per",
          "covers": "item.covers",
          "services": "item.services",
          "classTypes": "item.classTypes",
          "weekdays": "item.weekdays",
          "fromMinute": "item.fromMinute",
          "untilMinute": "item.untilMinute",
          "worksAt": "item.worksAt",
          "locations": "item.locations"
        },
        "from": "from",
        "until": "until",
        "also": "comesWith",
        "states": {
          "trialing": "trialing",
          "active": "active",
          "past_due": "past_due",
          "unpaid": "unpaid",
          "paused": "paused",
          "ended": "ended"
        }
      }
    }
  },
  "agreements": {
    "point": "membership",
    "label": "Buying a membership or a pass",
    "suggests": [
      "terms",
      "waiver",
      "health",
      "guardian"
    ],
    "inlineStep": true
  }
}
```

</details>

## Plan price (`memberships.price`)

One price of a membership plan: how much, how often it is paid, how long it lasts and the price it moves to after. A plan can have several, for the customer to choose from.

|  |  |
| --- | --- |
| Plural | Plan prices |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`whoCan`](/reference/behaviours/#whocan), [`public`](/reference/behaviours/#public) |
| Indexes | `plan` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Price |   | read-only | Written when the plan is saved: $64 every 2 weeks, 12 months. |
| `plan` | `relation` | Plan | yes | to `memberships.plan` |   |
| `amount` | `currency` | Amount | yes | min 0 |   |
| `unit` | `select` | Paid by the | yes | one of `week`, `month`, `year`, `once`; default `"week"` |   |
| `count` | `number` | Every how many |   | min 1; max 52 | 2 with Week: every 2 weeks. Empty: 1. |
| `lengthUnit` | `select` | Lasts for a number of |   | one of `none`, `weeks`, `months`, `payments`; default `"none"` |   |
| `length` | `number` | How many |   | min 1; max 520 |   |
| `next` | `relation` | Then moves to |   | to `memberships.price` | The price it moves to by itself when its length is over. Empty: it keeps going at the same price. |
| `contract` | `boolean` | They agree to stay that long |   | a person's to change | For a price that moves to another: on, its length is a contract; off, a short price to begin with. |
| `stops` | `boolean` | Stops when its length is over |   | a person's to change | Off: it keeps going at the same price, or moves to another. |
| `leaveAmount` | `currency` | Its own leaving fee |   | min 0; a person's to change | Empty: the plan's. |
| `pauseRule` | `select` | Pausing |   | one of `same`, `own`, `none`; a person's to change |   |
| `pauseMax` | `number` | Its own longest pause |   | min 1; max 52; a person's to change | Empty: the plan's. |
| `pauseMost` | `number` | Its own most in all |   | min 1; max 52; a person's to change | Empty: the plan's. |
| `pauseFeeAmount` | `currency` | Its own pause fee |   | min 0; a person's to change | Empty: the plan's. 0: free. |
| `position` | `number` | Order |   | min 0; max 1000 |   |
| `shown` | `select` | Shown on the list of plans |   | one of `shown`, `hidden`; default `"shown"` |   |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members`; a person's to change | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120; a person's to change | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   | a person's to change | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many; a person's to change | For People with proof: any one of these. Empty: any kind. |
| `whoPlans` | `relation` | On these plans |   | to `memberships.plan`, many; a person's to change | For People on a plan. Empty: any plan. |
| `whoAfter` | `relation` | If it stops being theirs |   | to `memberships.price` | The price they move to when their proof ends, or they stop being who it is for; they are told first. Empty: the plan's usual one. |
| `saleFrom` | `datetime` | On sale from |   |   |   |
| `saleTo` | `datetime` | On sale until |   |   |   |

### Relations

- `plan` → `memberships.plan`
- `next` → `memberships.price`
- `whoProofs` → `proof` (many)
- `whoPlans` → `memberships.plan` (many)
- `whoAfter` → `memberships.price`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs",
    "plans": "whoPlans"
  },
  "public": {
    "read": [
      "title",
      "plan",
      "amount",
      "unit",
      "count",
      "lengthUnit",
      "length",
      "next",
      "contract",
      "stops",
      "position",
      "saleFrom",
      "saleTo"
    ],
    "when": [
      {
        "field": "shown",
        "in": [
          "shown"
        ]
      },
      {
        "via": "plan"
      }
    ]
  }
}
```

</details>

## Joining fee (`memberships.fee`)

A fee taken once, with the first payment on a membership plan. A customer who moves between plans without a break is not charged it again.

|  |  |
| --- | --- |
| Plural | Joining fees |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Indexes | `plan` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `plan` | `relation` | Plan | yes | to `memberships.plan` |   |
| `price` | `relation` | Only with this price |   | to `memberships.price` | Empty: with every price of the plan. |
| `amount` | `currency` | Amount | yes | min 0 |   |
| `kept` | `boolean` | Kept when they leave in the cooling-off days |   | a person's to change |   |
| `position` | `number` | Order |   | min 0; max 1000 |   |

### Relations

- `plan` → `memberships.plan`
- `price` → `memberships.price`

## Special reason to pause (`memberships.pausereason`)

Reasons customers can ask to pause for that are outside the yearly limit: an illness, a pregnancy. Staff say yes or no.

|  |  |
| --- | --- |
| Plural | Special reasons to pause |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Reason | yes | a person's to change | The name customers choose it by: Illness or injury. |
| `longest` | `number` | Longest |   | min 1; max 52; a person's to change | Empty: until staff or the customer end it. |
| `unit` | `select` | Counted in |   | one of `weeks`, `months`; default `"months"`; a person's to change |   |
| `free` | `boolean` | No fee |   | default `true`; a person's to change |   |
| `proof` | `boolean` | Ask for a photo of proof |   | default `false`; a person's to change |   |
| `position` | `number` | Order |   | min 0; max 1000 |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New reason",
    "fields": [
      "name",
      "longest",
      "unit",
      "free",
      "proof"
    ]
  }
}
```

</details>

## Membership (`memberships.membership`)

A member's membership: granted by the host when their subscription to a plan starts, and moved with it (on trial, active, past due, paused, ended). What it allows is the plan's as it was at the start.

|  |  |
| --- | --- |
| Plural | Memberships |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 31 |
| Behaviours | [`worksAt`](/reference/behaviours/#worksat), [`states`](/reference/behaviours/#states), [`joined`](/reference/behaviours/#joined), [`customer`](/reference/behaviours/#customer), [`allowance`](/reference/behaviours/#allowance) |
| Indexes | `person`; `plan`; `subscription`; `status` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Plan |   | read-only |   |
| `person` | `relation` | Customer |   | to `person`; read-only |   |
| `payer` | `relation` | Paid by |   | to `person`; read-only | Who pays: the customer, or someone paying for them (a parent). |
| `plan` | `relation` | Plan |   | to `memberships.plan`; read-only |   |
| `subscription` | `text` | Subscription |   | read-only |   |
| `uses` | `number` | Classes per period |   | read-only |   |
| `per` | `select` | Per |   | one of `week`, `month`; read-only |   |
| `covers` | `multiSelect` | Pays for |   | one of `classes`, `sessions`; read-only | Classes, one-to-one sessions (Bookings' appointments), or both. Empty: classes only. |
| `services` | `relation` | Services |   | to `bookings.service`, many; read-only | The one-to-one sessions it pays for, when it pays for sessions. Empty: every one. |
| `classTypes` | `relation` | Class types |   | to `bookings.classtype`, many; read-only | Empty: every class type. |
| `weekdays` | `multiSelect` | Days |   | one of `1`, `2`, `3`, `4`, `5`, `6`, `7`; read-only | Empty: every day. |
| `fromMinute` | `number` | Classes from |   | min 0; max 1440; read-only | A class must start at or after this time of day (minutes after local midnight: 540 is 09:00). Empty: any. |
| `untilMinute` | `number` | Classes before |   | min 0; max 1440; read-only | A class must start before this time of day (minutes after local midnight: 960 is 16:00, 1440 the end of the day). Empty: any. |
| `sessionUses` | `number` | A one to one takes |   | min 1; max 100; read-only | How many of its classes one one-to-one session takes: 2, and two classes a week is two classes or one session. Empty: as many as the service says. |
| `worksAt` | `select` | Where it works |   | one of `every`, `home`, `chosen`; read-only | Every location, the location the person calls home, or the ones chosen. Empty: every location. |
| `locations` | `relation` | Locations |   | to `location`, many; read-only | The locations it works at, when they are chosen. |
| `from` | `datetime` | From |   | read-only |   |
| `until` | `datetime` | Until |   | read-only | When it stops: set when it is ending, has ended, or a payment is failing. |
| `status` | `select` | Status |   | one of `trialing`, `active`, `past_due`, `unpaid`, `paused`, `ended` |   |

### Relations

- `person` → `person`
- `payer` → `person`
- `plan` → `memberships.plan`
- `services` → `bookings.service` (many)
- `classTypes` → `bookings.classtype` (many)
- `locations` → `location` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "worksAt": {
    "field": "worksAt",
    "locations": "locations",
    "follows": "plan"
  },
  "states": {
    "field": "status",
    "initial": "active",
    "moves": [
      {
        "from": [
          "active",
          "past_due",
          "unpaid",
          "paused"
        ],
        "to": "trialing",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "trialing",
          "past_due",
          "unpaid",
          "paused"
        ],
        "to": "active",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "trialing",
          "active",
          "unpaid",
          "paused"
        ],
        "to": "past_due",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "trialing",
          "active",
          "past_due",
          "paused"
        ],
        "to": "unpaid",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "trialing",
          "active",
          "past_due",
          "unpaid"
        ],
        "to": "paused",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "trialing",
          "active",
          "past_due",
          "unpaid",
          "paused"
        ],
        "to": "ended",
        "by": [
          "host"
        ],
        "final": true
      }
    ]
  },
  "joined": {
    "person": "person",
    "live": [
      "trialing",
      "active",
      "past_due",
      "unpaid",
      "paused"
    ],
    "until": "until",
    "plan": "plan"
  },
  "customer": {
    "field": "person",
    "guardians": {},
    "read": [
      "person",
      "title",
      "plan",
      "uses",
      "per",
      "classTypes",
      "weekdays",
      "fromMinute",
      "untilMinute",
      "worksAt",
      "locations",
      "from",
      "until",
      "status"
    ],
    "write": []
  },
  "allowance": {
    "holds": {
      "person": "person",
      "uses": "uses",
      "per": {
        "field": "per"
      },
      "from": "from",
      "until": "until",
      "live": [
        "trialing",
        "active",
        "past_due"
      ],
      "emptyIsUnlimited": true,
      "spendsOn": [
        {
          "object": "bookings.booking",
          "when": [
            {
              "value": "classes",
              "in": "covers"
            },
            {
              "field": "location",
              "worksAt": true
            },
            {
              "field": "classType",
              "in": "classTypes"
            },
            {
              "field": "weekday",
              "in": "weekdays"
            },
            {
              "field": "minute",
              "atLeast": "fromMinute"
            },
            {
              "field": "minute",
              "below": "untilMinute"
            }
          ]
        },
        {
          "object": "bookings.appointment",
          "takes": "sessionUses",
          "when": [
            {
              "value": "sessions",
              "in": "covers",
              "empty": "none"
            },
            {
              "field": "placeId",
              "worksAt": true
            },
            {
              "field": "serviceId",
              "in": "services"
            },
            {
              "field": "weekday",
              "in": "weekdays"
            },
            {
              "field": "minute",
              "atLeast": "fromMinute"
            },
            {
              "field": "minute",
              "below": "untilMinute"
            }
          ]
        },
        {
          "object": "bookings.roombooking",
          "when": [
            {
              "field": "roomId",
              "in": "plan.rooms",
              "empty": "none"
            },
            {
              "field": "placeId",
              "worksAt": true
            }
          ],
          "apart": {
            "uses": "plan.roomUses",
            "per": "week"
          }
        }
      ],
      "windows": {
        "opensDays": "plan.opensDays",
        "closesMinutes": "plan.closesMinutes",
        "repeats": "plan.repeatsClasses",
        "makeUps": "plan.makeUps"
      }
    }
  }
}
```

</details>

## Pass type (`memberships.passtype`)

A pass bought once: a class pack of N that expires, a day pass for so many days in a row, a drop-in (a pass of one), or an intro offer, one per person.

|  |  |
| --- | --- |
| Plural | Pass types |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 32 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`ages`](/reference/behaviours/#ages), [`whoCan`](/reference/behaviours/#whocan), [`needs`](/reference/behaviours/#needs), [`worksAt`](/reference/behaviours/#worksat), [`public`](/reference/behaviours/#public), [`sellable`](/reference/behaviours/#sellable), [`agreements`](/reference/behaviours/#agreements) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `summary` | `text` | What it gives, in a line |   |   |   |
| `description` | `text` | Description |   |   |   |
| `price` | `currency` | Price | yes |   |   |
| `uses` | `number` | Classes |   | min 1; max 1000 | Empty: as many as they like, for its days. |
| `validDays` | `number` | Valid for (days) |   | min 1; max 3650 | Counted from when its days start. Empty: it does not expire. |
| `startsOn` | `select` | Its days start |   | one of `bought`, `booking`, `visit`, `staff` | The day it's bought, or picked; the first booking; the first visit; or the day staff start it. It ends at the end of its last day. Empty: from the minute it is bought. |
| `startWithinMonths` | `number` | Must start within (months) |   | min 1; max 60 | When its days start later than the day it's bought. Empty: no limit. |
| `firstDayAhead` | `number` | They pick the first day, up to (days ahead) |   | min 0; max 365 | When its days start the day it's bought. Empty: it starts that day. |
| `covers` | `multiSelect` | Pays for |   | one of `classes`, `sessions`, `rooms` | Classes, one-to-one sessions (Bookings' appointments), or both. Empty: classes only. |
| `services` | `relation` | Services |   | to `bookings.service`, many | The one-to-one sessions it pays for, when it pays for sessions. Empty: every one. |
| `classTypes` | `relation` | Class types |   | to `bookings.classtype`, many | Empty: every class type. |
| `weekdays` | `multiSelect` | Days |   | one of `1`, `2`, `3`, `4`, `5`, `6`, `7` | Empty: every day. |
| `fromMinute` | `number` | Classes from |   | min 0; max 1440 | A class must start at or after this time of day (minutes after local midnight: 540 is 09:00). Empty: any. |
| `untilMinute` | `number` | Classes before |   | min 1; max 1440 | A class must start before this time of day (minutes after local midnight: 960 is 16:00, 1440 the end of the day). Empty: any. |
| `rooms` | `relation` | Rooms |   | to `bookings.room`, many | The rooms it pays for, when it pays for rooms. Empty: every one. |
| `worksAt` | `select` | Where it works |   | one of `every`, `home`, `chosen`; a person's to change | Every location, the location the person calls home, or the ones chosen. Empty: every location. |
| `locations` | `relation` | Locations |   | to `location`, many; a person's to change | The locations it works at, when they are chosen. |
| `sessionUses` | `number` | A one to one takes |   | min 1; max 100 | How many of its classes one one-to-one session takes: 2, and two classes a week is two classes or one session. Empty: as many as the service says. |
| `makeUps` | `boolean` | Missed classes can be made up |   | a person's to change | Where the Class settings give make-ups. Off: customers on it never get one. Empty: they do. |
| `opensDays` | `number` | Booking opens (days before) |   | min 0; max 56; a person's to change | People on it may book this many days before a class. Empty: the usual number. Someone holding more than one gets the longest. |
| `closesMinutes` | `number` | Booking closes (minutes before) |   | min 0; max 10080; a person's to change | People on it may book until this many minutes before a class (0: until it starts). Empty: the usual time. |
| `repeatsClasses` | `boolean` | Can repeat a class every week |   | a person's to change | Asked only when the Class settings let chosen plans repeat a class. Then people on it can have the same class booked for them every week. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members`; a person's to change | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120; a person's to change | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   | a person's to change | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many; a person's to change | For People with proof: any one of these. Empty: any kind. |
| `whoPlans` | `relation` | On these plans |   | to `memberships.plan`, many; a person's to change | For People on a plan. Empty: any plan. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `onePerPerson` | `boolean` | Intro offer: one per person |   |   | A person buys one of these once, across every pass type marked so, signed in. |
| `onceEveryMonths` | `number` | They may have another after (months) |   | min 1; max 120 | For an intro offer, counted from when they had one. Empty: once, for good. |
| `suggestPlan` | `relation` | Plan to suggest before it ends |   | to `memberships.plan` | Three days before the pass ends, its customer is emailed this plan, once. Empty: nothing is sent. |
| `status` | `select` | Status |   | one of `draft`, `on_sale`, `retired`; default `"draft"` |   |

### Relations

- `services` → `bookings.service` (many)
- `classTypes` → `bookings.classtype` (many)
- `rooms` → `bookings.room` (many)
- `locations` → `location` (many)
- `whoProofs` → `proof` (many)
- `whoPlans` → `memberships.plan` (many)
- `suggestPlan` → `memberships.plan`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New pass type",
    "fields": [
      "title",
      "price",
      "uses",
      "validDays"
    ]
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn"
  },
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs",
    "plans": "whoPlans"
  },
  "needs": {
    "field": "needs"
  },
  "worksAt": {
    "field": "worksAt",
    "locations": "locations"
  },
  "public": {
    "read": [
      "title",
      "summary",
      "description",
      "price",
      "uses",
      "validDays",
      "startsOn",
      "startWithinMonths",
      "firstDayAhead",
      "covers",
      "sessionUses",
      "classTypes",
      "weekdays",
      "fromMinute",
      "untilMinute",
      "worksAt",
      "locations",
      "agesFrom",
      "agesTo",
      "agesIn",
      "needs",
      "onePerPerson",
      "onceEveryMonths",
      "opensDays",
      "closesMinutes"
    ],
    "when": {
      "field": "status",
      "in": [
        "on_sale"
      ]
    }
  },
  "sellable": {
    "price": "price",
    "usedIn": "in_person",
    "tax": {
      "code": "txcd_50021001"
    },
    "grants": {
      "object": "pass",
      "set": {
        "person": "order.person",
        "passtype": "item",
        "title": "line.title",
        "order": "order",
        "uses": "item.uses",
        "covers": "item.covers",
        "services": "item.services",
        "classTypes": "item.classTypes",
        "weekdays": "item.weekdays",
        "fromMinute": "item.fromMinute",
        "untilMinute": "item.untilMinute",
        "sessionUses": "item.sessionUses",
        "starts": "item.startsOn",
        "days": "item.validDays",
        "worksAt": "item.worksAt",
        "locations": "item.locations",
        "free": "free"
      },
      "void": "void",
      "valid": {
        "from": "from",
        "until": "until",
        "days": "item.validDays",
        "starts": "item.startsOn",
        "startWithin": "item.startWithinMonths",
        "firstDay": "item.firstDayAhead"
      }
    },
    "onePerPerson": "onePerPerson",
    "onceEvery": "onceEveryMonths",
    "finance": {
      "category": {
        "key": "passes",
        "label": "Class passes"
      },
      "earned": "per_use"
    }
  },
  "agreements": {
    "point": "membership",
    "label": "Buying a membership or a pass",
    "suggests": [
      "terms",
      "waiver",
      "health",
      "guardian"
    ],
    "inlineStep": true
  }
}
```

</details>

## Pass (`memberships.pass`)

A customer's pass: granted by a paid order (or given by staff), with its classes and its expiry. Voided when its order is refunded in full; classes already taken stay taken.

|  |  |
| --- | --- |
| Plural | Passes |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `people`, position 33 |
| Behaviours | [`worksAt`](/reference/behaviours/#worksat), [`states`](/reference/behaviours/#states), [`joined`](/reference/behaviours/#joined), [`agesOf`](/reference/behaviours/#agesof), [`agreements`](/reference/behaviours/#agreements), [`customer`](/reference/behaviours/#customer), [`allowance`](/reference/behaviours/#allowance) |
| Indexes | `person`; `passtype`; `order`; `status` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Pass |   | read-only |   |
| `person` | `relation` | Customer |   | to `person`; read-only |   |
| `passtype` | `relation` | Pass type |   | to `memberships.passtype`; read-only |   |
| `order` | `text` | Order |   | read-only |   |
| `uses` | `number` | Classes |   | read-only |   |
| `covers` | `multiSelect` | Pays for |   | one of `classes`, `sessions`, `rooms`; read-only | Classes, one-to-one sessions (Bookings' appointments), or both. Empty: classes only. |
| `services` | `relation` | Services |   | to `bookings.service`, many; read-only | The one-to-one sessions it pays for, when it pays for sessions. Empty: every one. |
| `classTypes` | `relation` | Class types |   | to `bookings.classtype`, many; read-only | Empty: every class type. |
| `weekdays` | `multiSelect` | Days |   | one of `1`, `2`, `3`, `4`, `5`, `6`, `7`; read-only | Empty: every day. |
| `fromMinute` | `number` | Classes from |   | min 0; max 1440; read-only | A class must start at or after this time of day (minutes after local midnight: 540 is 09:00). Empty: any. |
| `untilMinute` | `number` | Classes before |   | min 0; max 1440; read-only | A class must start before this time of day (minutes after local midnight: 960 is 16:00, 1440 the end of the day). Empty: any. |
| `worksAt` | `select` | Where it works |   | one of `every`, `home`, `chosen`; read-only | Every location, the location the person calls home, or the ones chosen. Empty: every location. |
| `locations` | `relation` | Locations |   | to `location`, many; read-only | The locations it works at, when they are chosen. |
| `sessionUses` | `number` | A one to one takes |   | min 1; max 100; read-only | How many of its classes one one-to-one session takes: 2, and two classes a week is two classes or one session. Empty: as many as the service says. |
| `starts` | `select` | Its days start |   | one of `bought`, `booking`, `visit`, `staff`; read-only |   |
| `days` | `number` | Days |   | read-only |   |
| `from` | `datetime` | From |   | read-only | Empty until its days start. |
| `until` | `datetime` | Expires |   | read-only | Its last day. Before its days start: the last day they can. |
| `movedReason` | `text` | Why its days were moved |   | read-only |   |
| `source` | `select` | Where it came from |   | one of `purchase`, `staff`; default `"purchase"`; read-only |   |
| `free` | `boolean` | Free |   | read-only |   |
| `reason` | `text` | Why it was given or voided |   | read-only |   |
| `anywayRules` | `multiSelect` | Let past |   | one of `ages`, `birth_date_needed`, `adult_needed`, `adult_full`, `adult_place`, `tick_needed`, `needs`, `person_on_hold`, `person_limited`, `who_can`, `not_open`, `closed`, `overlap`, `in_row`, …; read-only | What staff let them past when they were booked. |
| `anywayReason` | `text` | Why they were let past |   | read-only | The reason given, if any. |
| `status` | `select` | Status |   | one of `active`, `void` |   |

### Relations

- `person` → `person`
- `passtype` → `memberships.passtype`
- `services` → `bookings.service` (many)
- `classTypes` → `bookings.classtype` (many)
- `locations` → `location` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "worksAt": {
    "field": "worksAt",
    "locations": "locations",
    "follows": "passtype"
  },
  "states": {
    "field": "status",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "void",
        "by": [
          "host"
        ],
        "tools": [
          "voidPass"
        ],
        "final": true
      }
    ]
  },
  "joined": {
    "person": "person",
    "states": [
      "active"
    ],
    "live": [
      "active"
    ],
    "until": "until",
    "unless": "free"
  },
  "agesOf": {
    "person": "person",
    "of": "passtype",
    "enter": [
      "active"
    ],
    "anyway": "anywayRules"
  },
  "agreements": {
    "point": "membership",
    "label": "Buying a membership or a pass",
    "suggests": [
      "terms",
      "waiver",
      "health",
      "guardian"
    ],
    "enter": [
      "active"
    ],
    "person": "person",
    "inlineStep": true
  },
  "customer": {
    "field": "person",
    "guardians": {},
    "read": [
      "person",
      "title",
      "passtype",
      "uses",
      "classTypes",
      "weekdays",
      "fromMinute",
      "untilMinute",
      "covers",
      "sessionUses",
      "starts",
      "days",
      "worksAt",
      "locations",
      "from",
      "until",
      "source",
      "status"
    ],
    "write": []
  },
  "allowance": {
    "holds": {
      "person": "person",
      "uses": "uses",
      "per": "total",
      "from": "from",
      "until": "until",
      "live": [
        "active"
      ],
      "emptyIsUnlimited": true,
      "starts": {
        "on": "starts",
        "days": "days"
      },
      "spendsOn": [
        {
          "object": "bookings.booking",
          "when": [
            {
              "value": "classes",
              "in": "covers"
            },
            {
              "field": "location",
              "worksAt": true
            },
            {
              "field": "classType",
              "in": "classTypes"
            },
            {
              "field": "weekday",
              "in": "weekdays"
            },
            {
              "field": "minute",
              "atLeast": "fromMinute"
            },
            {
              "field": "minute",
              "below": "untilMinute"
            }
          ]
        },
        {
          "object": "bookings.appointment",
          "takes": "sessionUses",
          "when": [
            {
              "value": "sessions",
              "in": "covers",
              "empty": "none"
            },
            {
              "field": "placeId",
              "worksAt": true
            },
            {
              "field": "serviceId",
              "in": "services"
            },
            {
              "field": "weekday",
              "in": "weekdays"
            },
            {
              "field": "minute",
              "atLeast": "fromMinute"
            },
            {
              "field": "minute",
              "below": "untilMinute"
            }
          ]
        },
        {
          "object": "bookings.roombooking",
          "when": [
            {
              "value": "rooms",
              "in": "covers",
              "empty": "none"
            },
            {
              "field": "roomId",
              "in": "passtype.rooms"
            }
          ]
        }
      ],
      "windows": {
        "opensDays": "passtype.opensDays",
        "closesMinutes": "passtype.closesMinutes",
        "repeats": "passtype.repeatsClasses",
        "makeUps": "passtype.makeUps"
      }
    }
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `activeMembers` | `memberships.membership` | Active members |
| `onTrial` | `memberships.membership` | On trial |
| `pastDue` | `memberships.membership` | Past due |
| `paused` | `memberships.membership` | Paused |
| `endingThisMonth` | `memberships.membership` | Ending this month |
| `passesExpiringThisWeek` | `memberships.pass` | Passes expiring this week |
| `passesExpiringThisMonth` | `memberships.pass` | Passes expiring this month |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `personMemberships` | `person` | `payments` | Memberships |
| tab | `personPasses` | `person` | `payments` | Passes |
