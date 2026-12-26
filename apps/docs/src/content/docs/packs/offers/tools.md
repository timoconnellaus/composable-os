---
title: "Offers: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.offers.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### discounts

The business's offers (promo codes, members' prices, offers on memberships and passes): their terms, who can have each, state (draft, active = live, paused, ended), how often each was used, what it took off and what the people who used it have paid since (in minor units, cents). Use state to narrow it ('which codes are live?'). Never shows single-use codes (they are kept as their hash). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"draft"`, `"active"`, `"paused"`, `"ended"` |   |   |   |
| `automatic` | boolean |   |   | Only prices that apply by themselves, or not |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discounts` | array of object | yes |   |   |
| `discounts[].id` | string | yes |   |   |
| `discounts[].name` | string or null | yes |   |   |
| `discounts[].state` | string or null | yes |   |   |
| `discounts[].kind` | string or null | yes |   |   |
| `discounts[].percent` | number or null | yes |   |   |
| `discounts[].amount` | number or null | yes |   |   |
| `discounts[].automatic` | boolean | yes |   |   |
| `discounts[].code` | string or null | yes |   | The shared promo code, if it has one |
| `discounts[].who` | string or null | yes |   |   |
| `discounts[].appliesTo` | array of string | yes |   |   |
| `discounts[].from` | string or null | yes |   |   |
| `discounts[].until` | string or null | yes |   |   |
| `discounts[].totalUses` | number or null | yes |   |   |
| `discounts[].perPerson` | number or null | yes |   |   |
| `discounts[].minSpend` | number or null | yes |   |   |
| `discounts[].note` | string or null | yes |   |   |
| `discounts[].organisations` | array of string | yes |   |   |
| `discounts[].tag` | string or null | yes |   |   |
| `discounts[].payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `discounts[].second` | number or null | yes |   |   |
| `discounts[].third` | number or null | yes |   |   |
| `discounts[].later` | number or null | yes |   |   |
| `discounts[].gift` | string or null | yes |   |   |
| `discounts[].giftPass` | string or null | yes |   |   |
| `discounts[].plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `discounts[].whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `discounts[].whoAway` | number or null | yes |   |   |
| `discounts[].whoPostcodes` | string or null | yes |   |   |
| `discounts[].whoProofs` | array of string | yes |   |   |
| `discounts[].whoPlans` | array of string | yes |   |   |
| `discounts[].agesFrom` | number or null | yes |   |   |
| `discounts[].agesTo` | number or null | yes |   |   |
| `discounts[].agesIn` | `"years"`, `"months"` | yes |   |   |
| `discounts[].used` | number | yes |   | Orders and memberships paid with it |
| `discounts[].held` | number | yes |   | Unpaid ones holding a use of it |
| `discounts[].given` | number | yes |   | Money it took off what was paid, in the currency's minor unit |
| `discounts[].paidAfter` | number | yes |   | What the people who used it have paid since, beside that purchase, less refunds, in the minor unit |
| `truncated` | boolean | yes |   |   |
| `currency` | string or null | yes |   | What the amounts are in; null: not chosen yet |
| `sold` | array of `"bookings.booking"`, `"ticketing.tickettype"`, `"memberships.plan"`, `"memberships.passtype"`, `"courses.course"`, `"courses.bundle"`, `"shop.variant"` | yes |   | What this business has for an offer to be on |

### codeBatches

The batches of single-use codes made for one discount: how many were made, how many still work and how many were used, who made them and when. Never the codes themselves, which were shown once to the person who made them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `batches` | array of object | yes |   |   |
| `batches[].batch` | string or null | yes |   |   |
| `batches[].made` | number | yes |   |   |
| `batches[].working` | number | yes |   | Codes not voided |
| `batches[].used` | number | yes |   | Codes used on at least one paid order |
| `batches[].usesPerCode` | number or null | yes |   |   |
| `batches[].madeBy` | string or null | yes |   |   |
| `batches[].madeAt` | string or null | yes |   |   |

### draftDiscount

Draft an offer: a promo code for a campaign (code = a word such as JANUARY26), a member's price (automatic = true, who = members, kind = price or percent, appliesTo = what it covers), an offer on memberships (appliesTo memberships.plan, or plans, with payments for the first few), a family discount (whoCan families, with second, third and later), something free with a purchase (kind free), a customer rate (automatic, who = organisation with organisations) or one for single-use codes (no code; a person then makes a batch). whoCan says who can have it. It is made as a draft and applies to nobody until a person makes it live with activateDiscount. The host refuses a code shorter than 6 characters or one another discount has. Returns the draft.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `offers:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 120 |   |
| `kind` | `"percent"`, `"amount"`, `"price"`, `"free"` | yes |   | percent: a percentage off; amount: money off the order, or off each payment of a membership; price: a set price each; free: something given with it (gift, giftPass) |
| `percent` | number |   | ≥ 1, ≤ 100 | For percent: 1 to 100 |
| `amount` | number |   | ≥ 0 | For amount: the money off, in the currency's major unit; for price: what each costs |
| `automatic` | boolean |   |   | True: applies by itself with no code (a member's price, a customer rate) |
| `code` | string |   | max length 64 | A shared promo code anyone may type, at least 6 letters or digits (the host keeps it in capitals without spaces and refuses one another discount has) |
| `who` | `"anyone"`, `"signed_in"`, `"members"`, `"new_customers"`, `"organisation"`, `"tag"` |   |   | Who it is for. Anything but anyone needs a signed-in buyer |
| `organisations` | array of string |   | at most 50 | Organisation ids, for who = organisation |
| `tag` | string |   | max length 80 | The tag, for who = tag |
| `appliesTo` | array of `"bookings.booking"`, `"ticketing.tickettype"`, `"memberships.plan"`, `"memberships.passtype"`, `"courses.course"`, `"courses.bundle"`, `"shop.variant"` |   | at most 7 | What it covers (drop-ins, tickets, passes, courses, goods). Empty: everything |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | First day it applies, in the business's time zone |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Last day it applies, in the business's time zone |
| `totalUses` | integer |   | ≥ 1, ≤ 9007199254740991 | Most orders in total |
| `perPerson` | integer |   | ≥ 1, ≤ 9007199254740991 | Most orders per person |
| `minSpend` | number |   | ≥ 0 | Least the covered lines must cost |
| `note` | string |   | max length 2000 | Why it exists, for staff |
| `payments` | integer |   | ≥ 1, ≤ 12 | On a membership: the first so many payments. Left out: every payment, for as long as it is theirs; with a code, the first |
| `second` | number |   | ≥ 1, ≤ 100 | For families: % off the second child's plan |
| `third` | number |   | ≥ 1, ≤ 100 | % off the third child's; left out: the second's |
| `later` | number |   | ≥ 1, ≤ 100 | % off every later child's; left out: the third's |
| `gift` | string |   | max length 120 | For free: what they get, as they read it |
| `giftPass` | string |   | min length 1, max length 64 | For free: the pass type they are given when they pay (Memberships) |
| `plans` | array of string |   | at most 50 | Only these membership plans; leave memberships.plan out of appliesTo with it |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` |   | at most 6 | Who can have it, more than one: new (never a plan, a pass or a class), returning (away whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). Empty: anyone |
| `whoAway` | integer |   | ≥ 1, ≤ 120 | For returning: months away |
| `whoPostcodes` | string |   | max length 2000 | For locals: postcodes with commas between |
| `whoProofs` | array of string |   | at most 50 | For proof: the kinds taken. Empty: any |
| `whoPlans` | array of string |   | at most 50 | For members: on these plans. Empty: any |
| `agesFrom` | integer |   | ≥ 0, ≤ 120 | The youngest it is for |
| `agesTo` | integer |   | ≥ 0, ≤ 120 | The oldest it is for, included |
| `agesIn` | `"years"`, `"months"` |   |   | What the ages are in |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |
| `open` | object | yes |   |   |
| `open.object` | string | yes |   |   |
| `open.id` | string | yes |   |   |

### changeDiscount

Change a discount's terms: what is off, what it covers, who it is for, its dates, limits or its shared promo code (null clears one). Not its state: use activateDiscount, pauseDiscount or endDiscount. A change to a live discount changes what buyers are charged from the next order, so a person makes it: the assistant's call waits for a person. Orders already started keep the deal they were priced with. Returns the discount.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |
| `name` | string |   | min length 1, max length 120 |   |
| `kind` | `"percent"`, `"amount"`, `"price"`, `"free"` |   |   | percent: a percentage off; amount: money off the order, or off each payment of a membership; price: a set price each; free: something given with it (gift, giftPass) |
| `automatic` | boolean |   |   | True: applies by itself with no code (a member's price, a customer rate) |
| `who` | `"anyone"`, `"signed_in"`, `"members"`, `"new_customers"`, `"organisation"`, `"tag"` |   |   | Who it is for. Anything but anyone needs a signed-in buyer |
| `percent` | number or null |   |   |   |
| `amount` | number or null |   |   |   |
| `code` | string or null |   |   |   |
| `organisations` | array of string or null |   |   |   |
| `tag` | string or null |   |   |   |
| `appliesTo` | array of `"bookings.booking"`, `"ticketing.tickettype"`, `"memberships.plan"`, `"memberships.passtype"`, `"courses.course"`, `"courses.bundle"`, `"shop.variant"` or null |   |   |   |
| `from` | string or null |   |   |   |
| `until` | string or null |   |   |   |
| `totalUses` | integer or null |   |   |   |
| `perPerson` | integer or null |   |   |   |
| `minSpend` | number or null |   |   |   |
| `note` | string or null |   |   |   |
| `payments` | integer or null |   |   |   |
| `second` | number or null |   |   |   |
| `third` | number or null |   |   |   |
| `later` | number or null |   |   |   |
| `gift` | string or null |   |   |   |
| `giftPass` | string or null |   |   |   |
| `plans` | array of string or null |   |   |   |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` or null |   |   |   |
| `whoAway` | integer or null |   |   |   |
| `whoPostcodes` | string or null |   |   |   |
| `whoProofs` | array of string or null |   |   |   |
| `whoPlans` | array of string or null |   |   |   |
| `agesFrom` | integer or null |   |   |   |
| `agesTo` | integer or null |   |   |   |
| `agesIn` | `"years"`, `"months"` or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |

### saveOffer

Save a whole offer from the offer editor, a new one or one there is: what they get, on what, who can have it, when, and how it is taken. A term left out is emptied; who it was for under the older `who` stays unless given. `live` true puts it on sale, or keeps it on sale; false leaves its state as it is (a new one is a draft). An offer that could never apply is not put on sale, and the answer says what it lacks. What people already bought stays as it was. For a person with offers:manage; the assistant's call waits for one. Returns the offer.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offerId` | string |   | min length 1, max length 64 | The offer to change; left out, a new one |
| `name` | string | yes | min length 1, max length 120 |   |
| `kind` | `"percent"`, `"amount"`, `"price"`, `"free"` | yes |   | percent: a percentage off; amount: money off the order, or off each payment of a membership; price: a set price each; free: something given with it (gift, giftPass) |
| `automatic` | boolean |   | default `true` | True: applies by itself with no code (a member's price, a customer rate) |
| `who` | `"anyone"`, `"signed_in"`, `"members"`, `"new_customers"`, `"organisation"`, `"tag"` |   |   | Who it is for. Anything but anyone needs a signed-in buyer |
| `percent` | number or null |   |   |   |
| `amount` | number or null |   |   |   |
| `code` | string or null |   |   |   |
| `organisations` | array of string or null |   |   |   |
| `tag` | string or null |   |   |   |
| `appliesTo` | array of `"bookings.booking"`, `"ticketing.tickettype"`, `"memberships.plan"`, `"memberships.passtype"`, `"courses.course"`, `"courses.bundle"`, `"shop.variant"` or null |   |   |   |
| `from` | string or null |   |   |   |
| `until` | string or null |   |   |   |
| `totalUses` | integer or null |   |   |   |
| `perPerson` | integer or null |   |   |   |
| `minSpend` | number or null |   |   |   |
| `note` | string or null |   |   |   |
| `payments` | integer or null |   |   |   |
| `second` | number or null |   |   |   |
| `third` | number or null |   |   |   |
| `later` | number or null |   |   |   |
| `gift` | string or null |   |   |   |
| `giftPass` | string or null |   |   |   |
| `plans` | array of string or null |   |   |   |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` or null |   |   |   |
| `whoAway` | integer or null |   |   |   |
| `whoPostcodes` | string or null |   |   |   |
| `whoProofs` | array of string or null |   |   |   |
| `whoPlans` | array of string or null |   |   |   |
| `agesFrom` | integer or null |   |   |   |
| `agesTo` | integer or null |   |   |   |
| `agesIn` | `"years"`, `"months"` or null |   |   |   |
| `live` | boolean |   | default `false` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |

### activateDiscount

Make a draft or paused discount live: from now on the host applies it to every order it covers (by its code, or by itself for a member's price). A person's decision with offers:manage: the assistant may ask, and its call waits for a person to approve. Check the terms first with discounts. Returns the discount.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |
| Button on | `offers.discount` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |

### pauseDiscount

Pause a live discount: it applies to no new order until it is made live again. Orders already started keep their deal. A person's decision with offers:manage (the assistant's call waits for a person). Returns the discount.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |
| Button on | `offers.discount` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |

### endDiscount

End a discount for good: it applies to no new order and cannot be made live again (draft a new one instead). Orders already started keep their deal; its codes stop working. A person's decision with offers:manage (the assistant's call waits for a person). Returns the discount.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |
| Button on | `offers.discount` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string or null | yes |   |   |
| `state` | string or null | yes |   |   |
| `kind` | string or null | yes |   |   |
| `percent` | number or null | yes |   |   |
| `amount` | number or null | yes |   |   |
| `automatic` | boolean | yes |   |   |
| `code` | string or null | yes |   | The shared promo code, if it has one |
| `who` | string or null | yes |   |   |
| `appliesTo` | array of string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `totalUses` | number or null | yes |   |   |
| `perPerson` | number or null | yes |   |   |
| `minSpend` | number or null | yes |   |   |
| `note` | string or null | yes |   |   |
| `organisations` | array of string | yes |   |   |
| `tag` | string or null | yes |   |   |
| `payments` | number or null | yes |   | Of a membership's first payments; null: every one |
| `second` | number or null | yes |   |   |
| `third` | number or null | yes |   |   |
| `later` | number or null | yes |   |   |
| `gift` | string or null | yes |   |   |
| `giftPass` | string or null | yes |   |   |
| `plans` | array of string | yes |   | Only these membership plans; empty: as appliesTo says |
| `whoCan` | array of string | yes |   | Who can have it; empty: anyone |
| `whoAway` | number or null | yes |   |   |
| `whoPostcodes` | string or null | yes |   |   |
| `whoProofs` | array of string | yes |   |   |
| `whoPlans` | array of string | yes |   |   |
| `agesFrom` | number or null | yes |   |   |
| `agesTo` | number or null | yes |   |   |
| `agesIn` | `"years"`, `"months"` | yes |   |   |

### generateCodes

Make a batch of up to 500 random single-use codes for a discount, each good for usesPerCode orders (1 by default), and show them once, in this answer, to export or send. The host keeps only each code's hash, so they cannot be shown again: keep the list. A person only, with offers:manage, at the discount's page; the assistant cannot make codes. Not for an ended discount. The discount still applies only once it is live. If the batch stops part way, the answer says so and holds every code that was made.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Who may call it | a person only (`humanOnly`) |
| Button on | `offers.discount` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |
| `count` | integer |   | ≥ 1, ≤ 500, default `50` |   |
| `usesPerCode` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `batch` | string |   | min length 1, max length 60 | A name for the batch |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes |   |   |
| `batch` | string | yes |   |   |
| `made` | number | yes |   |   |
| `complete` | boolean | yes |   | False: the batch stopped part way; see problem |
| `problem` | string or null | yes |   |   |
| `codes` | array of string | yes |   | The codes, shown once: the host keeps only their hash |

### voidBatch

Stop a whole batch of single-use codes working, by its name; at most 200 a call (call again while remaining is more than 0). Orders already started keep their deal. A person's decision with offers:manage (the assistant's call waits for a person). Returns how many were voided.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |
| `batch` | string | yes | min length 1, max length 60 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `voided` | number | yes |   |   |
| `remaining` | number | yes |   |   |

### voidCodes

Stop single-use codes working, typed as they were given out (a code that leaked). A person only, with offers:manage, at the screen: the codes are never kept, in the audit log or in a request waiting for approval, so the assistant cannot ask for this (it may ask to void the whole batch with voidBatch). Returns how many were voided.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `offers:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `codes` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `discountId` | string | yes | min length 1, max length 64 |   |
| `codes` | array of string | yes | at least 1, at most 50 | Codes as typed |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `voided` | number | yes |   |   |
| `remaining` | number | yes |   |   |

## Automations

None.

## Offers on memberships and passes

An offer can be on chosen membership plans, give a pass free, and be for people on chosen plans. On only while [memberships](/packs/memberships/) is installed and on.

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `offersOverview` |   | 6 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`query.sql`](/reference/operations/query/#querysql)
- [`order.settings.get`](/reference/operations/order/#ordersettingsget)
- [`schema.objects`](/reference/operations/schema/#schemaobjects)

Host modules it asks for: `ops`.
