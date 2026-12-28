---
title: "Memberships: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.memberships.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### plans

The membership plans on sale, in the business's order: each plan's title, group, a line on what it gives, description, its prices (how much, in the major unit of `currency`, how often it is paid, how long its contract is and the price it moves to after), classes per week or month (null: unlimited), the class types, days and times it allows, and the days of its free trial. Each says who it is for by age, and whether it is for the signed-in customer, or the child of theirs named by personId; a plan and each price say who else they are for (`who`: new people, people with proof), and a price the offer on it. A plan with no price here has one only the business can give: say to contact them. What a price comes to for one person, today and after, is subscription.quote's; whether they get the trial is the host's, when they subscribe (subscription.start). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Whose ages to go by: a child linked to them; left out, the signed-in customer's own |
| `location` | string |   | min length 1, max length 64 | The location to price it at; left out, their home location, else the main one |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plans` | array of object | yes |   |   |
| `plans[].classTypes` | array of string | yes |   | Class type ids; empty: every class type |
| `plans[].weekdays` | array of string | yes |   | 1 Monday to 7 Sunday; empty: every day |
| `plans[].fromMinute` | number or null | yes |   | Classes starting at or after, minutes after midnight |
| `plans[].untilMinute` | number or null | yes |   | Classes starting before, minutes after midnight |
| `plans[].worksAt` | `"every"`, `"home"`, `"chosen"` | yes |   | Where it works: every location, the member's home, or the ones in `locations` |
| `plans[].locations` | array of string | yes |   | With `chosen`: location ids |
| `plans[].id` | string | yes |   |   |
| `plans[].title` | string or null | yes |   |   |
| `plans[].summary` | string or null | yes |   |   |
| `plans[].description` | string or null | yes |   |   |
| `plans[].group` | string or null | yes |   | The heading it stands under |
| `plans[].covers` | array of string | yes |   | classes, sessions; empty: classes |
| `plans[].uses` | number or null | yes |   | Classes per period; null: unlimited |
| `plans[].per` | `"week"`, `"month"` or null | yes |   |   |
| `plans[].trialDays` | number or null | yes |   |   |
| `plans[].includesOnline` | boolean | yes |   | Gives the online courses too, so it is bought on the website, not in the app |
| `plans[].comesWith` | string or null | yes |   | What a new member is given free with it, in words; null: nothing |
| `plans[].showAs` | `"weeks"`, `"always"`, `"never"` | yes |   | When to show a price as a week's worth |
| `plans[].prices` | array of object | yes |   | Empty: contact the business for the price |
| `plans[].prices[].amount` | number | yes |   | In the major unit of `currency` |
| `plans[].prices[].unit` | `"week"`, `"month"`, `"year"`, `"once"` | yes |   | Paid by the week, month or year; `once`: paid upfront |
| `plans[].prices[].count` | number | yes |   | Paid every this many of `unit`: 2 with week is every 2 weeks |
| `plans[].prices[].lengthUnit` | `"none"`, `"weeks"`, `"months"`, `"payments"` | yes |   | What its length is counted in; `none`: no contract |
| `plans[].prices[].length` | number or null | yes |   | How long it lasts, in `lengthUnit` |
| `plans[].prices[].id` | string | yes |   |   |
| `plans[].prices[].contract` | boolean | yes |   | With a price it moves to: its length is a contract, not a short price to begin with |
| `plans[].prices[].stops` | boolean | yes |   | It stops by itself when its length is over |
| `plans[].prices[].next` | object or null | yes |   | The price it moves to by itself after its length; null: it keeps going at this one |
| `plans[].prices[].next.amount` | number | yes |   | In the major unit of `currency` |
| `plans[].prices[].next.unit` | `"week"`, `"month"`, `"year"`, `"once"` | yes |   | Paid by the week, month or year; `once`: paid upfront |
| `plans[].prices[].next.count` | number | yes |   | Paid every this many of `unit`: 2 with week is every 2 weeks |
| `plans[].prices[].next.lengthUnit` | `"none"`, `"weeks"`, `"months"`, `"payments"` | yes |   | What its length is counted in; `none`: no contract |
| `plans[].prices[].next.length` | number or null | yes |   | How long it lasts, in `lengthUnit` |
| `plans[].prices[].who` | object | yes |   | Who this price is for, beside who the plan is for |
| `plans[].prices[].who.words` | string or null | yes |   | Who it is for: "new people", "people with proof (Senior)"; null: anyone |
| `plans[].prices[].who.fits` | boolean | yes |   | Whether it is for the person asked about; a visitor signs in first |
| `plans[].prices[].who.needs` | `"sign_in"`, `"proof"`, `"proof_waiting"`, `"postcode"` or null | yes |   | When it does not fit, what would open it: sign_in, proof (send it), proof_waiting (being checked), postcode; null: it is for other people |
| `plans[].prices[].who.proofs` | array of object | yes |   | The kinds of proof it takes |
| `plans[].prices[].who.proofs[].id` | string | yes |   |   |
| `plans[].prices[].who.proofs[].name` | string | yes |   |   |
| `plans[].prices[].offer` | object or null | yes |   | The offer that applies by itself, if there is one. What is charged is the quote's |
| `plans[].prices[].offer.title` | string | yes |   |   |
| `plans[].prices[].offer.usual` | number | yes |   | Without it, in the minor unit |
| `plans[].prices[].offer.amount` | number | yes |   | With it, in the minor unit |
| `plans[].prices[].offer.payments` | number or null | yes |   | Of a plan's first payments, then `usual`; null: every one, while it is theirs |
| `plans[].prices[].offer.gift` | string or null | yes |   | What is given free with it |
| `plans[].ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "18 and over"; null when for everyone |
| `plans[].fits` | boolean or null | yes |   | Whether it is for the person asked about by age; null when that is not known |
| `plans[].needs` | object or null | yes |   | A level or a skill somebody has before they can have it; null when nothing |
| `plans[].needs.words` | string | yes |   | What it needs first: "Needs Induction" |
| `plans[].needs.met` | boolean or null | yes |   | Whether they have it; null when that is not known |
| `plans[].needs.message` | string or null | yes |   | When they do not: why, in words |
| `plans[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `plans[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `plans[].needs.from[].id` | string | yes |   |   |
| `plans[].needs.from[].title` | string | yes |   |   |
| `plans[].locationNames` | array of string or null | yes |   | The names of the `locations` it works at (empty unless `chosen`); null while the business has one location, when where it works is not worth saying |
| `plans[].who` | object | yes |   |   |
| `plans[].who.words` | string or null | yes |   | Who it is for: "new people", "people with proof (Senior)"; null: anyone |
| `plans[].who.fits` | boolean | yes |   | Whether it is for the person asked about; a visitor signs in first |
| `plans[].who.needs` | `"sign_in"`, `"proof"`, `"proof_waiting"`, `"postcode"` or null | yes |   | When it does not fit, what would open it: sign_in, proof (send it), proof_waiting (being checked), postcode; null: it is for other people |
| `plans[].who.proofs` | array of object | yes |   | The kinds of proof it takes |
| `plans[].who.proofs[].id` | string | yes |   |   |
| `plans[].who.proofs[].name` | string | yes |   |   |
| `for` | object or null | yes |   | Who `fits` is about; null for a visitor |
| `for.personId` | string | yes |   |   |
| `for.name` | string | yes |   |   |
| `for.self` | boolean | yes |   |   |
| `for.age` | number or null | yes |   | Today, in whole years; null: no date of birth held |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217), the deployment's one; null until it is set |

### passTypes

The passes on sale, bought once: class packs, drop-ins and intro offers. Each one's title, a line on what it gives, description, price (in the major unit of `currency`), its classes, how many days it is valid for (null: it does not expire) and when they start, the class types, days and times it allows, and whether it is an intro offer (one per person, bought signed in; the host refuses a second). Each says who it is for by age, and whether it is for the signed-in customer, or the child of theirs named by personId, who else it is for (`who`) and the offer on it. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Whose ages to go by: a child linked to them; left out, the signed-in customer's own |
| `location` | string |   | min length 1, max length 64 | The location to price it at; left out, their home location, else the main one |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passTypes` | array of object | yes |   |   |
| `passTypes[].classTypes` | array of string | yes |   | Class type ids; empty: every class type |
| `passTypes[].weekdays` | array of string | yes |   | 1 Monday to 7 Sunday; empty: every day |
| `passTypes[].fromMinute` | number or null | yes |   | Classes starting at or after, minutes after midnight |
| `passTypes[].untilMinute` | number or null | yes |   | Classes starting before, minutes after midnight |
| `passTypes[].worksAt` | `"every"`, `"home"`, `"chosen"` | yes |   | Where it works: every location, the member's home, or the ones in `locations` |
| `passTypes[].locations` | array of string | yes |   | With `chosen`: location ids |
| `passTypes[].id` | string | yes |   |   |
| `passTypes[].title` | string or null | yes |   |   |
| `passTypes[].summary` | string or null | yes |   |   |
| `passTypes[].description` | string or null | yes |   |   |
| `passTypes[].price` | number or null | yes |   |   |
| `passTypes[].covers` | array of string | yes |   | classes, sessions, rooms; empty: classes |
| `passTypes[].uses` | number or null | yes |   | Null: as many as they like, for its days |
| `passTypes[].sessionUses` | number or null | yes |   | How many of them a one to one takes |
| `passTypes[].validDays` | number or null | yes |   |   |
| `passTypes[].starts` | `"bought"`, `"booking"`, `"visit"`, `"staff"` or null | yes |   | What starts its days: bought (or the first day they pick), their first booking, their first visit, or staff; null: the minute it is bought |
| `passTypes[].startWithinMonths` | number or null | yes |   | It must start by then; null: no limit |
| `passTypes[].firstDayAhead` | number or null | yes |   | They pick the first day, up to so many days ahead; null: they do not |
| `passTypes[].onePerPerson` | boolean | yes |   |   |
| `passTypes[].onceEveryMonths` | number or null | yes |   | With onePerPerson: another after so many months; null: once, for good |
| `passTypes[].ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "18 and over"; null when for everyone |
| `passTypes[].fits` | boolean or null | yes |   | Whether it is for the person asked about by age; null when that is not known |
| `passTypes[].needs` | object or null | yes |   | A level or a skill somebody has before they can have it; null when nothing |
| `passTypes[].needs.words` | string | yes |   | What it needs first: "Needs Induction" |
| `passTypes[].needs.met` | boolean or null | yes |   | Whether they have it; null when that is not known |
| `passTypes[].needs.message` | string or null | yes |   | When they do not: why, in words |
| `passTypes[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `passTypes[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `passTypes[].needs.from[].id` | string | yes |   |   |
| `passTypes[].needs.from[].title` | string | yes |   |   |
| `passTypes[].locationNames` | array of string or null | yes |   | The names of the `locations` it works at (empty unless `chosen`); null while the business has one location, when where it works is not worth saying |
| `passTypes[].who` | object | yes |   |   |
| `passTypes[].who.words` | string or null | yes |   | Who it is for: "new people", "people with proof (Senior)"; null: anyone |
| `passTypes[].who.fits` | boolean | yes |   | Whether it is for the person asked about; a visitor signs in first |
| `passTypes[].who.needs` | `"sign_in"`, `"proof"`, `"proof_waiting"`, `"postcode"` or null | yes |   | When it does not fit, what would open it: sign_in, proof (send it), proof_waiting (being checked), postcode; null: it is for other people |
| `passTypes[].who.proofs` | array of object | yes |   | The kinds of proof it takes |
| `passTypes[].who.proofs[].id` | string | yes |   |   |
| `passTypes[].who.proofs[].name` | string | yes |   |   |
| `passTypes[].offer` | object or null | yes |   | The offer that applies by itself, if there is one. What is charged is the quote's |
| `passTypes[].offer.title` | string | yes |   |   |
| `passTypes[].offer.usual` | number | yes |   | Without it, in the minor unit |
| `passTypes[].offer.amount` | number | yes |   | With it, in the minor unit |
| `passTypes[].offer.payments` | number or null | yes |   | Of a plan's first payments, then `usual`; null: every one, while it is theirs |
| `passTypes[].offer.gift` | string or null | yes |   | What is given free with it |
| `for` | object or null | yes |   | Who `fits` is about; null for a visitor |
| `for.personId` | string | yes |   |   |
| `for.name` | string | yes |   |   |
| `for.self` | boolean | yes |   |   |
| `for.age` | number or null | yes |   | Today, in whole years; null: no date of birth held |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217), the deployment's one; null until it is set |

### buy

Start an order for one pass (a class pack, a drop-in or an intro offer). A signed-in customer buys as themselves; a guest gives their email address, and may not buy an intro offer (the host refuses it: one per person, signed in). The host prices it from the pass type, refuses one not on sale, and refuses a second intro offer for the same person. Nothing is paid here: the buyer then calls order.checkout with the order's id (and a guest's token) to pay on the provider's page; the pass is granted when the provider confirms the payment. Amounts in the minor unit.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passTypeId` | string | yes | min length 1, max length 64 |   |
| `firstDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Its first day, where they pick it (YYYY-MM-DD); left out: today |
| `code` | string |   | min length 1, max length 64 | A promo code, as the buyer typed it |
| `email` | string |   | max length 320 | A guest's email address |
| `forPersonId` | string |   | min length 1, max length 64 | The child it is for, linked to the signed-in parent buying it: the parent pays |
| `agreements` | array of map of any |   | at most 20 | A guest only: their acceptances of what is due, passed on to the host as they are (each { versionId, typedName, signature?, answers? }); the host checks and records them. A signed-in customer agrees first. |
| `location` | string |   | min length 1, max length 64 | The home location of a buyer who has none yet: whose price they pay |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `token` | string or null | yes |   | A guest's key to this order, shown once |

### buyPlan

Start an order for a membership plan at a price paid once, upfront (a price whose unit is `once`): it gives the membership from today for the price's length and then ends by itself, with nothing charged again. Not for a price paid by the week, month or year: that is subscription.start. A signed-in customer buys as themselves; a guest gives their email address. Nothing is paid here: the buyer then calls order.checkout with the order's id (and a guest's token). Amounts in the minor unit.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `planId` | string | yes | min length 1, max length 64 |   |
| `priceId` | string | yes | min length 1, max length 64 |   |
| `code` | string |   | min length 1, max length 64 | A promo code, as the buyer typed it |
| `email` | string |   | max length 320 | A guest's email address |
| `forPersonId` | string |   | min length 1, max length 64 | The child it is for, linked to the signed-in parent buying it: the parent pays |
| `agreements` | array of map of any |   | at most 20 | A guest only: their acceptances of what is due, passed on to the host as they are |
| `location` | string |   | min length 1, max length 64 | The home location of a buyer who has none yet: whose price they pay |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `token` | string or null | yes |   | A guest's key to this order, shown once |

### takePass

Take a pass that costs nothing (a free first visit, a free trial), for the signed-in customer or a child linked to them. Only a pass type that is one for each person. No card is asked for. The host asks everything buying one would (age, who it is for, what they have first, what they agree to), and refuses a second, saying when they can have another if they can. Returns the pass they now hold.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passTypeId` | string | yes | min length 1, max length 64 |   |
| `firstDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Its first day, where they pick it (YYYY-MM-DD); left out: today |
| `forPersonId` | string |   | min length 1, max length 64 | The child it is for, linked to the signed-in parent |
| `location` | string |   | min length 1, max length 64 | The home location of someone who has none yet |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes |   |   |
| `title` | string | yes |   |   |

### mine

The signed-in customer's own memberships and passes: each one's title, state, what it allows (classes per week or month, or in all; class types, days and times), when it started and when it stops or expires, and the host's count for now: classes used and left this week, this month or in all (left null: unlimited). With personId, a child's the business linked to them instead (their parent or guardian reads what the child has left). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child linked to them; left out, their own |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `holdings` | array of object | yes |   |   |
| `holdings[].classTypes` | array of string | yes |   | Class type ids; empty: every class type |
| `holdings[].weekdays` | array of string | yes |   | 1 Monday to 7 Sunday; empty: every day |
| `holdings[].fromMinute` | number or null | yes |   | Classes starting at or after, minutes after midnight |
| `holdings[].untilMinute` | number or null | yes |   | Classes starting before, minutes after midnight |
| `holdings[].worksAt` | `"every"`, `"home"`, `"chosen"` | yes |   | Where it works: every location, the member's home, or the ones in `locations` |
| `holdings[].locations` | array of string | yes |   | With `chosen`: location ids |
| `holdings[].locationNames` | array of string or null | yes |   | The names of the `locations` it works at (empty unless `chosen`); null while the business has one location, when where it works is not worth saying |
| `holdings[].id` | string | yes |   |   |
| `holdings[].kind` | `"membership"`, `"pass"` | yes |   |   |
| `holdings[].title` | string or null | yes |   |   |
| `holdings[].status` | string | yes |   | The record's own state, as the host keeps it |
| `holdings[].uses` | number or null | yes |   | Per period for a membership, in all for a pass; null: unlimited |
| `holdings[].per` | `"total"`, `"week"`, `"month"` | yes |   |   |
| `holdings[].from` | string or null | yes |   |   |
| `holdings[].until` | string or null | yes |   | When it stops or expires; null until its days start |
| `holdings[].covers` | array of string | yes |   | classes, sessions, rooms; empty: classes |
| `holdings[].sessionUses` | number or null | yes |   | How many of its classes a one to one takes |
| `holdings[].days` | number or null | yes |   | A pass: how many days in a row it lasts, when it has any |
| `holdings[].waits` | `"booking"`, `"visit"`, `"staff"` or null | yes |   | Its days have not started: what starts them; null once they have |
| `holdings[].startBy` | string or null | yes |   | The last day they can start, while they wait |
| `holdings[].live` | boolean | yes |   | It can pay for a class now (the host's answer) |
| `holdings[].period` | object or null | yes |   | This week, this month or in all, as the host counts it |
| `holdings[].period.key` | string | yes |   |   |
| `holdings[].period.startsAt` | string | yes |   |   |
| `holdings[].period.endsAt` | string | yes |   |   |
| `holdings[].period.used` | number | yes |   |   |
| `holdings[].period.left` | number or null | yes |   | Null: unlimited |

### holdings

For staff: one person's memberships and passes, with their state, what each allows, when it stops or expires, and the classes used and left now, as the host counts them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `holdings` | array of object | yes |   |   |
| `holdings[].classTypes` | array of string | yes |   | Class type ids; empty: every class type |
| `holdings[].weekdays` | array of string | yes |   | 1 Monday to 7 Sunday; empty: every day |
| `holdings[].fromMinute` | number or null | yes |   | Classes starting at or after, minutes after midnight |
| `holdings[].untilMinute` | number or null | yes |   | Classes starting before, minutes after midnight |
| `holdings[].worksAt` | `"every"`, `"home"`, `"chosen"` | yes |   | Where it works: every location, the member's home, or the ones in `locations` |
| `holdings[].locations` | array of string | yes |   | With `chosen`: location ids |
| `holdings[].locationNames` | array of string or null | yes |   | The names of the `locations` it works at (empty unless `chosen`); null while the business has one location, when where it works is not worth saying |
| `holdings[].id` | string | yes |   |   |
| `holdings[].kind` | `"membership"`, `"pass"` | yes |   |   |
| `holdings[].title` | string or null | yes |   |   |
| `holdings[].status` | string | yes |   | The record's own state, as the host keeps it |
| `holdings[].uses` | number or null | yes |   | Per period for a membership, in all for a pass; null: unlimited |
| `holdings[].per` | `"total"`, `"week"`, `"month"` | yes |   |   |
| `holdings[].from` | string or null | yes |   |   |
| `holdings[].until` | string or null | yes |   | When it stops or expires; null until its days start |
| `holdings[].covers` | array of string | yes |   | classes, sessions, rooms; empty: classes |
| `holdings[].sessionUses` | number or null | yes |   | How many of its classes a one to one takes |
| `holdings[].days` | number or null | yes |   | A pass: how many days in a row it lasts, when it has any |
| `holdings[].waits` | `"booking"`, `"visit"`, `"staff"` or null | yes |   | Its days have not started: what starts them; null once they have |
| `holdings[].startBy` | string or null | yes |   | The last day they can start, while they wait |
| `holdings[].live` | boolean | yes |   | It can pay for a class now (the host's answer) |
| `holdings[].period` | object or null | yes |   | This week, this month or in all, as the host counts it |
| `holdings[].period.key` | string | yes |   |   |
| `holdings[].period.startsAt` | string | yes |   |   |
| `holdings[].period.endsAt` | string | yes |   |   |
| `holdings[].period.used` | number | yes |   |   |
| `holdings[].period.left` | number or null | yes |   | Null: unlimited |

### givePass

Give a person a pass by hand, free, with the reason: a pass type's classes, or fewer if given (never more), valid from now for the type's days, as the host works them out for a pass bought. An intro offer given this way is the person's one: refused if they have had it. Recorded as given by staff, with who gave it and why. A person on the staff only (never the assistant or an automation), with the memberships:passes permission. Refused for someone outside the pass type's ages or without what it needs first, unless `anyway` lets them past. With `after`, a pass of theirs, its days start the day after that one's last. Returns the pass.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:passes` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `passTypeId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 500 |   |
| `uses` | integer |   | ≥ 1, ≤ 1000 | Fewer classes than the pass type gives; default: the type's |
| `after` | string |   | min length 1, max length 64 | A pass of theirs it starts straight after |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes |   |   |
| `status` | string | yes |   |   |
| `source` | string | yes |   |   |

### voidPass

Void a pass by hand, with the reason: it pays for no more classes; classes already booked with it stay booked. For a pass bought, refund its order instead (a full refund voids it). A person on the staff only, with the memberships:passes permission. Returns the pass.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:passes` |
| Who may call it | a person only (`humanOnly`) |
| Button on | `memberships.pass` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes |   |   |
| `status` | string | yes |   |   |
| `source` | string | yes |   |   |

### savePassType

For staff: save a pass type, a new one or one there is. Give the whole of it: a field left out is emptied, but `needs` and where it works, which stay. A pass has a number of classes (`uses`), days it lasts (`validDays`), or both: with days alone it is a day pass, as many as they like for so many days in a row. `startsOn` says what starts its days: bought (or, with `firstDayAhead`, the day the buyer picks), the first booking, the first visit, or the day staff start it, by `startWithinMonths` from buying it. Changing one changes nothing for passes already held but the rooms it pays for and whether their classes can be made up. `status` on_sale sells it, draft keeps it to staff, retired stops selling it. For a person with the memberships:plans permission; anyone else's waits for a person to approve. Returns the pass type's id.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:plans` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passTypeId` | string |   | min length 1, max length 64 | The pass type to change; left out, a new one |
| `title` | string | yes | min length 1, max length 200 |   |
| `summary` | string or null |   | default `null` |   |
| `description` | string or null |   | default `null` |   |
| `price` | number | yes | ≥ 0, ≤ 1000000 | In the major unit; 0 is a price |
| `uses` | integer or null |   | default `null` | Classes in all; null: as many as they like, for its days |
| `validDays` | integer or null |   | default `null` | Days it lasts; null: until it is used |
| `startsOn` | `"bought"`, `"booking"`, `"visit"`, `"staff"` or null |   | default `"bought"` | Null, for one from before: from the minute it is bought to that time of day |
| `startWithinMonths` | integer or null |   | default `null` | With another start than bought; null: no limit |
| `firstDayAhead` | integer or null |   | default `null` | With bought: the buyer picks the first day, up to so many days ahead |
| `covers` | array of `"classes"`, `"sessions"`, `"rooms"` |   | at most 3, default `[]` | What it pays for; empty: classes |
| `classTypes` | array of string |   | at most 200, default `[]` | Class type ids; empty: every class type |
| `services` | array of string |   | at most 200, default `[]` | One-to-one services; empty: every one |
| `rooms` | array of string |   | at most 200, default `[]` | Room ids, when it pays for rooms; empty: every room |
| `sessionUses` | integer or null |   | default `null` | How many of its classes one one-to-one session takes |
| `weekdays` | array of `"1"`, `"2"`, `"3"`, `"4"`, `"5"`, `"6"`, `"7"` |   | at most 7, default `[]` | 1 Monday to 7 Sunday; empty: every day |
| `fromMinute` | integer or null |   | default `null` | For what starts at or after, minutes after midnight |
| `untilMinute` | integer or null |   | default `null` | For what starts before, minutes after midnight |
| `makeUps` | boolean |   | default `true` | Its missed classes can be made up |
| `onePerPerson` | boolean |   | default `false` | An intro offer: one per person |
| `onceEveryMonths` | integer or null |   | default `null` | With onePerPerson: they may have another so many months after the last; null: once, for good |
| `suggestPlan` | string or null |   | default `null` | The plan to suggest before it ends |
| `agesFrom` | integer or null |   | default `null` |   |
| `agesTo` | integer or null |   | default `null` |   |
| `agesIn` | `"years"`, `"months"` |   | default `"years"` |   |
| `worksAt` | `"every"`, `"home"`, `"chosen"` |   |   | Where it works; left out, as it is (a new one: every location) |
| `locations` | array of string |   | at most 100 | With `chosen`: the locations it works at |
| `needs` | object or null |   |   | A level or a skill somebody has first; null: nothing. Left out, it stays |
| `needs.match` | `"all"`, `"any"` |   | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null |   | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` |   | at most 6, default `[]` | Who can have it, more than one: new (never a plan, a pass or a class), returning (away whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). Empty: anyone |
| `whoAway` | integer or null |   | default `null` |   |
| `whoPostcodes` | string or null |   | default `null` |   |
| `whoProofs` | array of string |   | at most 50, default `[]` | The kinds of proof taken; empty: any |
| `whoPlans` | array of string |   | at most 50, default `[]` | On these plans; empty: any |
| `status` | `"draft"`, `"on_sale"`, `"retired"` |   | default `"draft"` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passTypeId` | string | yes |   |   |
| `status` | `"draft"`, `"on_sale"`, `"retired"` | yes |   |   |

### movePass

Start a person's pass, or move its days, with the reason (they were sick, they were signed off). With `firstDay`, its days start then: a pass that has a number of days lasts them from that day, unless `lastDay` says another end. With `lastDay` alone, it ends at the end of that day; for one whose days have not started, that is the last day they can. Classes already booked with it stay booked. A person on the staff only, with the memberships:passes permission. Returns its days.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:passes` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes | min length 1, max length 64 |   |
| `firstDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | YYYY-MM-DD |
| `lastDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | YYYY-MM-DD, that day included |
| `reason` | string | yes | min length 3, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `passId` | string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |

### staffPlans

For staff: every membership plan, on sale, draft or no longer sold, in the business's order, with what it includes, its payment day, every price (hidden ones too), its joining fees, what leaving takes (counted only while `leaving.on`, for people who join then) and how many people hold it now. Prices are in the major unit of `currency`. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plans` | array of object | yes |   |   |
| `plans[].id` | string | yes |   |   |
| `plans[].status` | `"draft"`, `"on_sale"`, `"retired"` | yes |   |   |
| `plans[].members` | number | yes |   | Memberships to it that have not ended |
| `plans[].title` | string | yes |   |   |
| `plans[].summary` | string or null | yes |   |   |
| `plans[].description` | string or null | yes |   |   |
| `plans[].group` | string or null | yes |   |   |
| `plans[].covers` | array of string | yes |   |   |
| `plans[].uses` | number or null | yes |   |   |
| `plans[].per` | `"week"`, `"month"` | yes |   |   |
| `plans[].classTypes` | array of string | yes |   |   |
| `plans[].services` | array of string | yes |   |   |
| `plans[].sessionUses` | number or null | yes |   |   |
| `plans[].makeUps` | boolean | yes |   |   |
| `plans[].includesOnline` | boolean | yes |   |   |
| `plans[].comesWith` | array of string | yes |   | Pass type ids given free to a new member |
| `plans[].comesWithThing` | string or null | yes |   | Something staff hand to a new member |
| `plans[].trialDays` | number or null | yes |   |   |
| `plans[].payDay` | `"joined"`, `"shared"` or null | yes |   |   |
| `plans[].payWeekday` | string or null | yes |   |   |
| `plans[].payDate` | number or null | yes |   |   |
| `plans[].payFirst` | `"days"`, `"full"` or null | yes |   |   |
| `plans[].showAs` | `"weeks"`, `"always"`, `"never"` | yes |   |   |
| `plans[].agesFrom` | number or null | yes |   |   |
| `plans[].agesTo` | number or null | yes |   |   |
| `plans[].agesIn` | `"years"`, `"months"` | yes |   |   |
| `plans[].noticeCount` | number or null | yes |   |   |
| `plans[].noticeUnit` | `"days"`, `"weeks"`, `"months"`, `"payments"` or null | yes |   |   |
| `plans[].leaveEarly` | `"staff"`, `"amount"`, `"share"`, `"free"` or null | yes |   |   |
| `plans[].leaveAmount` | number or null | yes |   |   |
| `plans[].leaveShare` | number or null | yes |   |   |
| `plans[].leaveReasons` | array of string | yes |   |   |
| `plans[].pausing` | object or null | yes |   | What pausing takes; null: only staff pause it |
| `plans[].pausing.who` | `"members"`, `"ask"`, `"special"` | yes |   | Who starts one: members in the app, ask: staff once a member asks, special: only for one of the business's special reasons |
| `plans[].pausing.unit` | `"weeks"`, `"months"` | yes | default `"weeks"` | What every length here is counted in |
| `plans[].pausing.min` | integer | yes | ≥ 1, ≤ 52, default `1` | The shortest |
| `plans[].pausing.max` | integer | yes | ≥ 1, ≤ 52, default `8` | The longest |
| `plans[].pausing.step` | integer or null | yes | default `null` | 2 with min 2: 2, 4, 6. Null: any length |
| `plans[].pausing.mostIn` | `"year"`, `"rolling"` | yes | default `"year"` | A calendar year, or any 12 months |
| `plans[].pausing.most` | integer or null | yes | default `null` | The longest in one of them; null: no limit |
| `plans[].pausing.times` | integer or null | yes | default `null` | How many in one of them; null: no limit |
| `plans[].pausing.notice` | integer | yes | ≥ 0, ≤ 90, default `0` | Days |
| `plans[].pausing.fee` | `"free"`, `"once"`, `"week"`, `"month"`, `"share"` | yes | default `"free"` | once, or for each week or month it touches |
| `plans[].pausing.feeAmount` | number or null | yes | default `null` | In the major unit |
| `plans[].pausing.feeShare` | integer or null | yes | default `null` | With share: percent of the price |
| `plans[].pausing.starts` | `"any"`, `"payment"` | yes | default `"any"` | payment: on payment days only |
| `plans[].pausing.firstUnit` | `"weeks"`, `"months"`, `"contract"` or null | yes | default `null` | No pause in the first weeks or months, or while a contract runs |
| `plans[].pausing.first` | integer or null | yes | default `null` |   |
| `plans[].pausing.adds` | boolean | yes | default `false` | The days paused are added to the contract |
| `plans[].worksAt` | `"every"`, `"home"`, `"chosen"` | yes |   |   |
| `plans[].locations` | array of string | yes |   |   |
| `plans[].whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` | yes |   |   |
| `plans[].whoAway` | number or null | yes |   |   |
| `plans[].whoPostcodes` | string or null | yes |   |   |
| `plans[].whoProofs` | array of string | yes |   |   |
| `plans[].whoPlans` | array of string | yes |   |   |
| `plans[].tooOld` | `"move"`, `"end"`, `"ask"` or null | yes |   |   |
| `plans[].tooOldPlan` | string or null | yes |   |   |
| `plans[].tooOldPrice` | string or null | yes |   |   |
| `plans[].needs` | object or null | yes |   | A level or a skill somebody has first; null: nothing |
| `plans[].needs.match` | `"all"`, `"any"` | yes |   |   |
| `plans[].needs.under` | number or null | yes |   |   |
| `plans[].needs.items` | array of object | yes |   |   |
| `plans[].needs.items[].of` | string | yes |   |   |
| `plans[].needs.items[].id` | string | yes |   |   |
| `plans[].needs.items[].upTo` | string |   |   |   |
| `plans[].prices` | array of object | yes |   |   |
| `plans[].prices[].amount` | number | yes |   | In the major unit of `currency` |
| `plans[].prices[].unit` | `"week"`, `"month"`, `"year"`, `"once"` | yes |   | Paid by the week, month or year; `once`: paid upfront |
| `plans[].prices[].count` | number | yes |   | Paid every this many of `unit`: 2 with week is every 2 weeks |
| `plans[].prices[].lengthUnit` | `"none"`, `"weeks"`, `"months"`, `"payments"` | yes |   | What its length is counted in; `none`: no contract |
| `plans[].prices[].length` | number or null | yes |   | How long it lasts, in `lengthUnit` |
| `plans[].prices[].id` | string | yes |   |   |
| `plans[].prices[].at` | array of object | yes |   | The locations where it is not the usual amount |
| `plans[].prices[].at[].location` | string | yes | min length 1, max length 64 |   |
| `plans[].prices[].at[].amount` | number | yes | ≥ 0, ≤ 1000000 | In the major unit |
| `plans[].prices[].nextId` | string or null | yes |   | The plan's price it moves to after its length |
| `plans[].prices[].contract` | boolean | yes |   | With a price it moves to: its length is a contract, not a short price to begin with |
| `plans[].prices[].stops` | boolean | yes |   | It stops by itself when its length is over |
| `plans[].prices[].leaveAmount` | number or null | yes |   | Its own leaving fee; null: the plan's |
| `plans[].prices[].pausing` | object | yes |   |   |
| `plans[].prices[].pausing.rule` | `"same"`, `"own"`, `"none"` | yes | default `"same"` | As the plan says, its own, or no pausing |
| `plans[].prices[].pausing.max` | integer or null | yes | default `null` | With own: the longest; null: the plan's |
| `plans[].prices[].pausing.most` | integer or null | yes | default `null` | With own: the most a year; null: the plan's |
| `plans[].prices[].pausing.feeAmount` | number or null | yes | default `null` | With own: its fee, 0 for free; null: the plan's |
| `plans[].prices[].shown` | boolean | yes |   | Members see it; false: only staff |
| `plans[].prices[].whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` | yes |   |   |
| `plans[].prices[].whoAway` | number or null | yes |   |   |
| `plans[].prices[].whoPostcodes` | string or null | yes |   |   |
| `plans[].prices[].whoProofs` | array of string | yes |   |   |
| `plans[].prices[].whoPlans` | array of string | yes |   |   |
| `plans[].prices[].whoAfterId` | string or null | yes |   | The plan's price they move to once it is not theirs; null: the usual one |
| `plans[].prices[].saleFrom` | string or null | yes |   |   |
| `plans[].prices[].saleTo` | string or null | yes |   |   |
| `plans[].fees` | array of object | yes |   | Taken once, with the first payment |
| `plans[].fees[].id` | string | yes |   |   |
| `plans[].fees[].name` | string | yes |   |   |
| `plans[].fees[].amount` | number | yes |   | In the major unit of `currency` |
| `plans[].fees[].at` | array of object | yes |   | The locations where it is not the usual amount |
| `plans[].fees[].at[].location` | string | yes | min length 1, max length 64 |   |
| `plans[].fees[].at[].amount` | number | yes | ≥ 0, ≤ 1000000 | In the major unit |
| `plans[].fees[].priceId` | string or null | yes |   | The one price it is charged with; null: every price |
| `plans[].fees[].kept` | boolean | yes |   | Not given back when a member leaves in the cooling-off days |
| `locations` | array of object | yes |   | Where a plan can work; empty while the business has one location |
| `locations[].id` | string | yes |   |   |
| `locations[].name` | string | yes |   |   |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217), the deployment's one; null until it is set |
| `leaving` | object | yes |   |   |
| `leaving.on` | boolean | yes |   | Notice and leaving fees are switched on in the settings |
| `leaving.coolingOffDays` | number | yes |   |   |
| `pauseReasons` | array of string | yes |   | The special reasons to pause for, outside any plan's limits |

### savePlan

For staff: save a membership plan with all of its prices and joining fees, a new one or one there is. Give the whole plan: a field left out is emptied, and a price or a fee left out is removed. A joining fee is taken once, with the first payment, and never from someone moving between plans; one with `price` goes with that price only. Changing or removing a price changes nothing for people who joined at it: they keep what they agreed to. Each price says how much, how often (every 2 weeks: week and 2; once: paid upfront for its length), its contract (12 months; none), and, by its place in the list, the price it moves to by itself after. `status` on_sale puts the plan on sale, last, once every price is saved; draft keeps it to staff; retired stops selling it. A price that is not shown is sold by staff only, and a plan showing none says to contact the business. Notice and what leaving during a contract costs are asked only of people who join while the business has them switched on; then a plan with a contract needs `leaveEarly` to go on sale. `pausing` says who pauses a membership and what it takes, for people who join from now on. For a person with the memberships:plans permission; anyone else's waits for a person to approve. Returns the plan's id.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:plans` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `planId` | string |   | min length 1, max length 64 | The plan to change; left out, a new plan |
| `title` | string | yes | min length 1, max length 200 |   |
| `summary` | string or null |   | default `null` | What it gives, in a line |
| `description` | string or null |   | default `null` |   |
| `group` | string or null |   | default `null` | The heading it stands under |
| `covers` | array of `"classes"`, `"sessions"` |   | at most 2, default `[]` | What it pays for: classes, one-to-one sessions; empty: classes |
| `uses` | integer or null |   | default `null` | Classes per period; null: unlimited |
| `per` | `"week"`, `"month"` |   | default `"week"` |   |
| `classTypes` | array of string |   | at most 200, default `[]` | Class type ids; empty: every class type |
| `services` | array of string |   | at most 200, default `[]` | One-to-one services; empty: every one |
| `sessionUses` | integer or null |   | default `null` | How many of its classes one one-to-one session takes; null: as the service says |
| `makeUps` | boolean |   | default `true` | Its missed classes can be made up, where given |
| `includesOnline` | boolean |   | default `false` | Gives every online course too |
| `comesWith` | array of string |   | at most 10, default `[]` | Pass type ids given free to a new member as they join, each once for a person |
| `comesWithThing` | string or null |   | default `null` | Something handed to a new member (a T-shirt): staff get a task to do it |
| `trialDays` | integer or null |   | default `null` |   |
| `payDay` | `"joined"`, `"shared"` or null |   | default `null` | Its own payment day; null: the business's |
| `payWeekday` | `"1"`, `"2"`, `"3"`, `"4"`, `"5"`, `"6"`, `"7"` or null |   | default `null` | With payDay shared: 1 Monday to 7 Sunday, for prices paid by the week |
| `payDate` | integer or null |   | default `null` | With payDay shared: the date, for prices paid by the month or year |
| `payFirst` | `"days"`, `"full"` or null |   | default `null` |   |
| `showAs` | `"weeks"`, `"always"`, `"never"` |   | default `"weeks"` | When members see a price as a week's worth |
| `agesFrom` | integer or null |   | default `null` | The youngest it is for; null: no youngest |
| `agesTo` | integer or null |   | default `null` | The oldest it is for, included; null: no oldest |
| `agesIn` | `"years"`, `"months"` |   | default `"years"` | What both ages are in; months for little ones |
| `noticeCount` | integer or null |   | default `null` | How much notice a member gives, in `noticeUnit`; null or 0: none |
| `noticeUnit` | `"days"`, `"weeks"`, `"months"`, `"payments"` or null |   | default `null` | payments: that many more payments after they say so |
| `leaveEarly` | `"staff"`, `"amount"`, `"share"`, `"free"` or null |   | default `null` | Leaving during a contract: staff (only staff can end it), amount (a set fee), share (a percentage of what is left to pay), free. Null: nothing is asked |
| `leaveAmount` | number or null |   | default `null` | With amount, in the major unit, for every price without its own |
| `leaveShare` | integer or null |   | default `null` | In percent |
| `leaveReasons` | array of string |   | at most 10, default `[]` | Reasons that make leaving free once staff agree: Medical, Moving away |
| `pausing` | object or null |   | default `null` | What pausing takes, for people who join from now on. Null: only staff pause it |
| `pausing.who` | `"members"`, `"ask"`, `"special"` | yes |   | Who starts one: members in the app, ask: staff once a member asks, special: only for one of the business's special reasons |
| `pausing.unit` | `"weeks"`, `"months"` |   | default `"weeks"` | What every length here is counted in |
| `pausing.min` | integer |   | ≥ 1, ≤ 52, default `1` | The shortest |
| `pausing.max` | integer |   | ≥ 1, ≤ 52, default `8` | The longest |
| `pausing.step` | integer or null |   | default `null` | 2 with min 2: 2, 4, 6. Null: any length |
| `pausing.mostIn` | `"year"`, `"rolling"` |   | default `"year"` | A calendar year, or any 12 months |
| `pausing.most` | integer or null |   | default `null` | The longest in one of them; null: no limit |
| `pausing.times` | integer or null |   | default `null` | How many in one of them; null: no limit |
| `pausing.notice` | integer |   | ≥ 0, ≤ 90, default `0` | Days |
| `pausing.fee` | `"free"`, `"once"`, `"week"`, `"month"`, `"share"` |   | default `"free"` | once, or for each week or month it touches |
| `pausing.feeAmount` | number or null |   | default `null` | In the major unit |
| `pausing.feeShare` | integer or null |   | default `null` | With share: percent of the price |
| `pausing.starts` | `"any"`, `"payment"` |   | default `"any"` | payment: on payment days only |
| `pausing.firstUnit` | `"weeks"`, `"months"`, `"contract"` or null |   | default `null` | No pause in the first weeks or months, or while a contract runs |
| `pausing.first` | integer or null |   | default `null` |   |
| `pausing.adds` | boolean |   | default `false` | The days paused are added to the contract |
| `worksAt` | `"every"`, `"home"`, `"chosen"` |   |   | Where it works; left out, as it is (a new plan: every location) |
| `locations` | array of string |   | at most 100 | With `chosen`: the locations it works at |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` |   | at most 6, default `[]` | Who can have it, more than one: new (never a plan, a pass or a class), returning (away whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). Empty: anyone |
| `whoAway` | integer or null |   | default `null` |   |
| `whoPostcodes` | string or null |   | default `null` |   |
| `whoProofs` | array of string |   | at most 50, default `[]` | The kinds of proof taken; empty: any |
| `whoPlans` | array of string |   | at most 50, default `[]` | On these plans; empty: any |
| `tooOld` | `"move"`, `"end"`, `"ask"` or null |   | default `null` | On the birthday that makes someone too old for it: move them to tooOldPlan at tooOldPrice, end it, or ask the family; null: as Settings, Ages and families, says |
| `tooOldPlan` | string or null |   | default `null` | With move: the plan they move to |
| `tooOldPrice` | string or null |   | default `null` | With move: that plan's price |
| `needs` | object or null |   |   | A level or a skill somebody has first; null: nothing. Left out, it stays |
| `needs.match` | `"all"`, `"any"` |   | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null |   | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `status` | `"draft"`, `"on_sale"`, `"retired"` |   | default `"draft"` |   |
| `prices` | array of object | yes | at most 12 |   |
| `prices[].id` | string |   | min length 1, max length 64 | One of the plan's prices to change; left out, a new price |
| `prices[].amount` | number | yes | ≥ 0, ≤ 1000000 | In the major unit; 0 is a price |
| `prices[].unit` | `"week"`, `"month"`, `"year"`, `"once"` | yes |   |   |
| `prices[].count` | integer |   | ≥ 1, ≤ 52, default `1` |   |
| `prices[].lengthUnit` | `"none"`, `"weeks"`, `"months"`, `"payments"` |   | default `"none"` |   |
| `prices[].length` | integer or null |   | default `null` |   |
| `prices[].next` | integer or null |   | default `null` | The place in this list (from 0) of the price it moves to; null: none |
| `prices[].contract` | boolean |   | default `false` | With `next`: members agree to stay its length. Without: they always do |
| `prices[].stops` | boolean |   | default `false` | It stops by itself when its length is over |
| `prices[].leaveAmount` | number or null |   | default `null` | Its own leaving fee, with leaveEarly amount; null: the plan's |
| `prices[].pausing` | object |   |   | Left out: as the plan says |
| `prices[].pausing.rule` | `"same"`, `"own"`, `"none"` |   | default `"same"` | As the plan says, its own, or no pausing |
| `prices[].pausing.max` | integer or null |   | default `null` | With own: the longest; null: the plan's |
| `prices[].pausing.most` | integer or null |   | default `null` | With own: the most a year; null: the plan's |
| `prices[].pausing.feeAmount` | number or null |   | default `null` | With own: its fee, 0 for free; null: the plan's |
| `prices[].shown` | boolean |   | default `true` |   |
| `prices[].at` | array of object |   | at most 100 | The locations where it is another amount; left out, those stay as they are. People pay the price of their home location |
| `prices[].at[].location` | string | yes | min length 1, max length 64 |   |
| `prices[].at[].amount` | number | yes | ≥ 0, ≤ 1000000 | In the major unit |
| `prices[].whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` |   | at most 6, default `[]` | Who can have it, more than one: new (never a plan, a pass or a class), returning (away whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). Empty: anyone |
| `prices[].whoAway` | integer or null |   | default `null` |   |
| `prices[].whoPostcodes` | string or null |   | default `null` |   |
| `prices[].whoProofs` | array of string |   | at most 50, default `[]` | The kinds of proof taken; empty: any |
| `prices[].whoPlans` | array of string |   | at most 50, default `[]` | On these plans; empty: any |
| `prices[].whoAfter` | integer or null |   | default `null` | The place in this list of the price they move to once this one is not theirs; null: the plan's usual one |
| `fees` | array of object |   | at most 10, default `[]` | Joining fees, in the order members see them |
| `fees[].id` | string |   | min length 1, max length 64 | One of the plan's fees to change; left out, a new fee |
| `fees[].name` | string | yes | min length 1, max length 60 | What members see: Joining fee, Key |
| `fees[].amount` | number | yes | &gt; 0, ≤ 100000 | In the major unit |
| `fees[].at` | array of object |   | at most 100 | Every location with an amount of its own; left out, they stay as they are |
| `fees[].at[].location` | string | yes | min length 1, max length 64 |   |
| `fees[].at[].amount` | number | yes | &gt; 0, ≤ 100000 |   |
| `fees[].price` | integer or null |   | default `null` | The place in `prices` (from 0) of the only price it goes with; null: all |
| `fees[].kept` | boolean |   | default `false` | Not given back when a member leaves in the cooling-off days |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `planId` | string | yes |   |   |
| `status` | `"draft"`, `"on_sale"`, `"retired"` | yes |   |   |
| `priceIds` | array of string | yes |   |   |

### roomPlans

Which membership plans include which rooms, for the Rooms set-up screen: each plan with the rooms its members book at no extra cost, and how many bookings a week. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `memberships:plans` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plans` | array of object | yes |   |   |
| `plans[].id` | string | yes |   |   |
| `plans[].title` | string | yes |   |   |
| `plans[].onSale` | boolean | yes |   |   |
| `plans[].roomIds` | array of string | yes |   | The rooms it includes |
| `plans[].uses` | number or null | yes |   | Room bookings a week, all its rooms together; null: any number |

### roomPlansSave

Say which membership plans include a room, and how many room bookings a week each of them gives (all its rooms together). Every plan left out no longer includes it. It reaches everyone on the plan at once; what is booked already stays. A person at the screen only: what a plan gives is never set by the assistant or other code.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `memberships:plans` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `plans` | array of object | yes | at most 100 |   |
| `plans[].id` | string | yes | min length 1, max length 64 |   |
| `plans[].uses` | integer or null |   | default `null` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"` | yes |   |   |
| `plans` | array of object | yes |   |   |
| `plans[].id` | string | yes |   |   |
| `plans[].title` | string | yes |   |   |
| `plans[].onSale` | boolean | yes |   |   |
| `plans[].roomIds` | array of string | yes |   | The rooms it includes |
| `plans[].uses` | number or null | yes |   | Room bookings a week, all its rooms together; null: any number |

## Automations

### passEnding

**Tell people their pass is running out.** Every morning, emails each customer whose pass ends in 14 days or in 3, with a link to book. With 3 days left, when the pass type says which plan to suggest, it suggests that plan instead. Not when the pass is used up or was never that long, nor when they have a membership or a pass that goes on longer. Routine email: A pass running out, and What comes after an intro.

|  |  |
| --- | --- |
| Trigger | schedule, 0 9 * * * |
| Steps | `decide` Find the passes ending in 14 days or 3, and what to say; `send` Email each customer (and their guardians) |
| Gatekeepers | `email-send` |

### handOver

**Give new customers what comes with their plan.** When someone joins a plan that comes with something you hand over (a T-shirt), makes a task to give it to them. Not when they have been on that plan before.

|  |  |
| --- | --- |
| Trigger | record on memberships.membership (created) |
| Steps | `give` Make a task to hand it over |

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `memberships` |   | 12 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`public.list`](/reference/operations/public/#publiclist)
- [`order.settings.get`](/reference/operations/order/#ordersettingsget)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`allowance.list`](/reference/operations/allowance/#allowancelist)
- [`person.agesFit`](/reference/operations/person/#personagesfit)
- [`location.values.at`](/reference/operations/location/#locationvaluesat)
- [`location.shown`](/reference/operations/location/#locationshown)
- [`location.values.list`](/reference/operations/location/#locationvalueslist)
- [`location.values.set`](/reference/operations/location/#locationvaluesset)
- [`person.whoFits`](/reference/operations/person/#personwhofits)
- [`discount.onSale`](/reference/operations/discount/#discountonsale)
- [`needs.check`](/reference/operations/needs/#needscheck)
- [`needs.choices`](/reference/operations/needs/#needschoices)
- [`order.start`](/reference/operations/order/#orderstart)
- [`order.takeFree`](/reference/operations/order/#ordertakefree)
- [`me.family`](/reference/operations/me/#mefamily)

Host modules it asks for: `ops`, `routine-mail`, `email-send`.
