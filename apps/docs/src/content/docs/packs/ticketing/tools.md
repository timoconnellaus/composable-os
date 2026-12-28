---
title: "Ticketing: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.ticketing.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### eventsOnSale

The events on sale now, soonest first, each with its ticket types (name, price and its currency, sale window, most per order, deposit) and whether places are left. Prices and deposits are in the major unit of `currency` (45.5 is 45.50). For an event page or a list of events. Each ticket type says who it is for (`who`) and the offer on it, whose amounts are in the minor unit. Only what the public may read: an event that is not on sale is not here. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `event` | string |   | min length 1, max length 64 | Only this event |
| `limit` | integer |   | ≥ 1, ≤ 50, default `20` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `events` | array of object | yes |   |   |
| `events[].id` | string | yes |   |   |
| `events[].name` | string or null | yes |   |   |
| `events[].startsAt` | string or null | yes |   | When it starts (ISO 8601, UTC) |
| `events[].endsAt` | string or null | yes |   |   |
| `events[].timeZone` | string or null | yes |   | The event's IANA time zone, e.g. Asia/Bangkok: show its start and end, and count its days, in this zone. Null only for an event made before events had one. |
| `events[].venue` | string or null | yes |   |   |
| `events[].description` | string or null | yes |   |   |
| `events[].image` | string or null | yes |   |   |
| `events[].know` | array of string | yes |   | Good to know before it, each a line as people read it (Bring water and a towel) |
| `events[].availability` | object | yes |   |   |
| `events[].availability.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `events[].availability.available` | number or null |   |   | Places left, when the type says so |
| `events[].most` | object | yes |   | Places for one person, on one booking, and guests brought; null: no limit |
| `events[].most.each` | number or null | yes |   |   |
| `events[].most.booking` | number or null | yes |   |   |
| `events[].most.guests` | number or null | yes |   |   |
| `events[].friend` | boolean | yes |   | A place can go to a friend: message the business |
| `events[].cause` | string or null | yes |   | Who a gift on top goes to; null: none is asked |
| `events[].ticketTypes` | array of object | yes |   |   |
| `events[].ticketTypes[].id` | string | yes |   |   |
| `events[].ticketTypes[].name` | string or null | yes |   |   |
| `events[].ticketTypes[].description` | string or null | yes |   |   |
| `events[].ticketTypes[].price` | number or null | yes |   |   |
| `events[].ticketTypes[].currency` | string or null | yes |   | The currency the prices are in (ISO 4217): the deployment's one currency, from the host. Null until an admin sets it, and until then nothing can be bought. |
| `events[].ticketTypes[].onSaleFrom` | string or null | yes |   |   |
| `events[].ticketTypes[].onSaleUntil` | string or null | yes |   |   |
| `events[].ticketTypes[].maxPerOrder` | number or null | yes |   |   |
| `events[].ticketTypes[].deposit` | number or null | yes |   |   |
| `events[].ticketTypes[].balanceDue` | string or null | yes |   |   |
| `events[].ticketTypes[].availability` | object | yes |   |   |
| `events[].ticketTypes[].availability.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `events[].ticketTypes[].availability.available` | number or null |   |   | Places left, when the type says so |
| `events[].ticketTypes[].members` | number or null | yes |   | What people on a plan pay, in the MINOR unit; null: the same as everybody |
| `events[].ticketTypes[].somePlans` | boolean | yes |   | Only some plans get that price |
| `events[].ticketTypes[].yours` | number or null | yes |   | What this caller pays for one of their own, in the MINOR unit |
| `events[].ticketTypes[].opensAt` | string or null | yes |   | When this caller may buy it, if not yet |
| `events[].ticketTypes[].over` | boolean | yes |   | Its sale is over |
| `events[].ticketTypes[].pullOut` | array of object or null | yes |   | What giving a ticket up gives back, first step first |
| `events[].ticketTypes[].pullOut.gives` | `"money"`, `"credit"`, `"nothing"` | yes |   |   |
| `events[].ticketTypes[].pullOut.part` | number | yes |   | Of what was paid, as a percent |
| `events[].ticketTypes[].pullOut.until` | string | yes |   |   |
| `events[].ticketTypes[].payWhat` | object or null | yes |   | The buyer says what they pay: the least and what to suggest, major unit |
| `events[].ticketTypes[].payWhat.least` | number or null | yes |   |   |
| `events[].ticketTypes[].payWhat.suggested` | number or null | yes |   |   |
| `events[].ticketTypes[].asked` | boolean | yes |   | This caller asked to be told when they can have one |
| `events[].ticketTypes[].who` | object | yes |   |   |
| `events[].ticketTypes[].who.words` | string or null | yes |   | Who it is for: "new people", "people with proof (Senior)"; null: anyone |
| `events[].ticketTypes[].who.fits` | boolean | yes |   | Whether it is for the person asked about; a visitor signs in first |
| `events[].ticketTypes[].who.needs` | `"sign_in"`, `"proof"`, `"proof_waiting"`, `"postcode"` or null | yes |   | When it does not fit, what would open it: sign_in, proof (send it), proof_waiting (being checked), postcode; null: it is for other people |
| `events[].ticketTypes[].who.proofs` | array of object | yes |   | The kinds of proof it takes |
| `events[].ticketTypes[].who.proofs[].id` | string | yes |   |   |
| `events[].ticketTypes[].who.proofs[].name` | string | yes |   |   |
| `events[].ticketTypes[].offer` | object or null | yes |   | The offer that applies by itself, if there is one. What is charged is the quote's |
| `events[].ticketTypes[].offer.title` | string | yes |   |   |
| `events[].ticketTypes[].offer.usual` | number | yes |   | Without it, in the minor unit |
| `events[].ticketTypes[].offer.amount` | number | yes |   | With it, in the minor unit |
| `events[].ticketTypes[].offer.payments` | number or null | yes |   | Of a plan's first payments, then `usual`; null: every one, while it is theirs |
| `events[].ticketTypes[].offer.gift` | string or null | yes |   | What is given free with it |

### orderStart

Start an order for tickets: one or more ticket types and how many of each, paid in full or by deposit when every ticket type offers one. A signed-in customer buys as themselves; a guest gives their email address. The host prices the order from the ticket types, refuses a ticket type outside its sale window, over its most per order or without enough places left (with details naming the rule), and holds the places while the order is unpaid. Nothing is paid here: the buyer then calls order.checkout with the order's id (and a guest's token) to pay on the provider's page. Amounts are in the minor unit.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lines` | array of object | yes | at least 1, at most 20 |   |
| `lines[].ticketTypeId` | string | yes | min length 1, max length 64 | The ticket type (its record id) |
| `lines[].quantity` | integer |   | ≥ 1, ≤ 100, default `1` |   |
| `lines[].people` | array of object |   | at least 1, at most 100 | Who each ticket is for, instead of a quantity: {} the buyer, { personId } a child of theirs, { name, email? } a guest. Each gets a ticket of their own, and a guest their own link to sign what is due |
| `lines[].people[].personId` | string |   | min length 1, max length 64 |   |
| `lines[].people[].name` | string |   | min length 1, max length 80 |   |
| `lines[].people[].email` | string |   | max length 320 |   |
| `lines[].amount` | integer |   | ≥ 0, ≤ 9007199254740991 | What they pay for each, minor unit: only where the type is pay what you like |
| `lines[].gift` | integer |   | ≥ 1, ≤ 9007199254740991 | Something on top for the event's cause, minor unit |
| `pay` | `"full"`, `"deposit"` |   | default `"full"` |   |
| `email` | string |   | max length 320 | A guest's email address. A signed-in customer passes none. |
| `agreements` | array of map of any |   | at most 20 | A guest only: their acceptances of what is due, passed on to the host as they are (each { versionId, typedName, signature?, answers? }); the host checks and records them. A signed-in customer agrees first. |
| `code` | string |   | min length 1, max length 64 | A promo code, as the buyer typed it |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   | In the currency's minor unit (cents) |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `pay` | string | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].ticketTypeId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `token` | string or null | yes |   | A guest's key to this order, shown once (order.checkout and order.view take it) |

### myTickets

The signed-in customer's own tickets: each with its event (id, name, start, end, venue and state, as they are now, whether or not the event is still on sale), its ticket type (id and name), its code and its state (valid, used or void). Only the caller's tickets exist here; a code that is not theirs finds nothing. Filter by event or by code. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `event` | string |   | min length 1, max length 64 | Only tickets for this event |
| `code` | string |   | min length 1, max length 64 | Only the ticket with this code |
| `id` | string |   | min length 1, max length 64 | Only this ticket |
| `state` | `"valid"`, `"used"`, `"void"` |   |   |   |
| `cursor` | string |   | max length 1000 |   |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].event` | string or null | yes |   |   |
| `items[].ticketType` | string or null | yes |   |   |
| `items[].code` | string or null | yes |   |   |
| `items[].state` | string or null | yes |   |   |
| `items[].eventName` | string or null | yes |   |   |
| `items[].startsAt` | string or null | yes |   | When the event starts (ISO 8601, UTC) |
| `items[].endsAt` | string or null | yes |   |   |
| `items[].timeZone` | string or null | yes |   | The event's IANA time zone, e.g. Asia/Bangkok: show its start and end, and count its days, in this zone. Null only for an event made before events had one. |
| `items[].venue` | string or null | yes |   |   |
| `items[].image` | string or null | yes |   | The event's picture |
| `items[].friend` | boolean | yes |   | The place can go to a friend: message the business |
| `items[].eventStatus` | string or null | yes |   | The event's state now: draft, on_sale, ended or cancelled |
| `items[].ticketTypeName` | string or null | yes |   |   |
| `items[].know` | array of string | yes |   | Good to know before it, each a line as people read it (Bring water and a towel) |
| `nextCursor` | string or null | yes |   |   |

### tellMe

Ask to be told once when a ticket can be had: when a place comes free, or when it goes on sale. It keeps no place. `on` false takes it back. For the signed-in customer.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ticketTypeId` | string | yes | min length 1, max length 64 |   |
| `on` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asked` | boolean | yes |   |   |

### salesSummary

How one event is selling, per ticket type: places sold (taken), held by orders being paid, remaining (null when unlimited), and revenue (the line totals of orders paid in full or by deposit, in the currency's minor unit), with the event's totals and the currency. Prices are in the major unit. For the dashboard and for questions such as 'how are sales going'. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `event` | object | yes |   |   |
| `event.id` | string | yes |   |   |
| `event.name` | string or null | yes |   |   |
| `event.status` | string or null | yes |   |   |
| `currency` | string or null | yes |   | The currency the prices are in (ISO 4217): the deployment's one currency, from the host. Null until an admin sets it, and until then nothing can be bought. |
| `ticketTypes` | array of object | yes |   |   |
| `ticketTypes[].id` | string | yes |   |   |
| `ticketTypes[].name` | string or null | yes |   |   |
| `ticketTypes[].price` | number or null | yes |   |   |
| `ticketTypes[].sold` | number | yes |   |   |
| `ticketTypes[].held` | number | yes |   |   |
| `ticketTypes[].remaining` | number or null | yes |   |   |
| `ticketTypes[].revenue` | number | yes |   |   |
| `totals` | object | yes |   |   |
| `totals.sold` | number | yes |   |   |
| `totals.held` | number | yes |   |   |
| `totals.remaining` | number or null | yes |   |   |
| `totals.revenue` | number | yes |   |   |

### whoIsComing

Everybody with a ticket to one event, by name: which ticket, whether they are ticked in, and for a guest somebody booked for, whether they have signed. For the list at the door and for 'who is coming'. Tickets given up or cancelled are counted, not listed. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `event` | object | yes |   |   |
| `event.id` | string | yes |   |   |
| `event.name` | string or null | yes |   |   |
| `event.startsAt` | string or null | yes |   |   |
| `event.endsAt` | string or null | yes |   |   |
| `event.timeZone` | string or null | yes |   |   |
| `event.venue` | string or null | yes |   |   |
| `event.status` | string or null | yes |   |   |
| `event.places` | number or null | yes |   |   |
| `event.message` | string or null | yes |   | What everyone going was last told |
| `event.messageAt` | string or null | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].ticketId` | string | yes |   |   |
| `people[].personId` | string or null | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].ticketType` | string or null | yes |   |   |
| `people[].kind` | `"self"`, `"child"`, `"guest"` or null | yes |   | Null: not booked by name |
| `people[].toSign` | boolean | yes |   | A guest who has not signed from their link yet |
| `people[].cameAt` | string or null | yes |   | When they were ticked in |
| `waiting` | number | yes |   | People who asked to be told |
| `more` | boolean | yes |   | There are more than the list shows |

### checkIn

Check a ticket in at the door by its code, or by its id from the list of who is coming. A valid ticket is marked used and accepted; a used one is refused with who checked it in and when; a void (cancelled or refunded) one and an unknown code are refused with their own reasons. A ticket whose order still has a balance owing is accepted, and the result says how much. Safe to call twice: the second scan reports the first. Two scanners at once: one is accepted, the other told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `ticketing:checkin` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string |   | min length 1, max length 64 | The code on the ticket, as scanned |
| `ticketId` | string |   | min length 1, max length 64 | The ticket, for somebody ticked in from the list of who is coming |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"accepted"`, `"already_used"`, `"void"`, `"unknown"` | yes |   | accepted: let them in. already_used: this code was checked in before (see usedAt and usedBy). void: the ticket was cancelled or refunded. unknown: no ticket has this code. |
| `accepted` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `ticket` | object or null | yes |   |   |
| `ticket.id` | string | yes |   |   |
| `ticket.name` | string or null | yes |   |   |
| `ticket.event` | string or null | yes |   |   |
| `ticket.ticketType` | string or null | yes |   |   |
| `ticket.holder` | object or null | yes |   |   |
| `ticket.holder.id` | string | yes |   |   |
| `ticket.holder.name` | string or null | yes |   |   |
| `ticket.state` | string or null | yes |   |   |
| `ticket.usedAt` | string or null | yes |   |   |
| `ticket.usedBy` | object or null | yes |   |   |
| `ticket.usedBy.id` | string | yes |   |   |
| `ticket.usedBy.name` | string or null | yes |   |   |
| `balanceOwing` | object or null | yes |   | Set when the ticket's order still has a balance to pay. It does not refuse entry. The amount is only here: `message` says a balance is owing, not how much. |
| `balanceOwing.amount` | number | yes |   | In the currency's minor unit |
| `balanceOwing.currency` | string | yes |   |   |
| `balanceOwing.dueAt` | string or null | yes |   |   |

### undoCheckIn

Undo a check-in made by mistake: a used ticket becomes valid again and its check-in time and person are cleared. A ticket that is not used is left as it is and the result says why.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `ticketing:checkin` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ticketId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `undone` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `ticket` | object | yes |   |   |
| `ticket.id` | string | yes |   |   |
| `ticket.name` | string or null | yes |   |   |
| `ticket.event` | string or null | yes |   |   |
| `ticket.ticketType` | string or null | yes |   |   |
| `ticket.holder` | object or null | yes |   |   |
| `ticket.holder.id` | string | yes |   |   |
| `ticket.holder.name` | string or null | yes |   |   |
| `ticket.state` | string or null | yes |   |   |
| `ticket.usedAt` | string or null | yes |   |   |
| `ticket.usedBy` | object or null | yes |   |   |
| `ticket.usedBy.id` | string | yes |   |   |
| `ticket.usedBy.name` | string or null | yes |   |   |

### messageEveryone

Tell everybody going to one event something: a gate that moved, what to bring. One short line in your words, with the event's name and time around it, by email, text or app alert as each person has them. To everybody with a ticket that is still good.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |
| `message` | string | yes | min length 1, max length 300 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | `true` | yes |   |   |

### callOff

Call an event off. Everybody with a ticket is told why, their tickets stop working, and all that was paid goes back to who paid it, whatever the event's own steps say. Card refunds wait for a person's approval, as every refund does. It can't be undone.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `eventId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 1, max length 300 | Why, in words the people going read |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `calledOff` | `true` | yes |   |   |

## Automations

### ticketsByEmail

**Tickets by email.** When an order is first paid (in full, or its deposit), emails the buyer their tickets: one line per ticket with its code, and the page where they can show them. Routine email: Tickets by email.

|  |  |
| --- | --- |
| Trigger | fieldChanged on order, field state |
| Steps | `findTickets` Find the order's tickets; `sendTickets` Email the buyer their tickets |
| Gatekeepers | `email-send` |

### eventReminder

**Event reminder.** The day before an event on sale starts, counted in the event's own time zone, emails each holder of a valid ticket a reminder with the time (in that zone) and the venue. Routine email: Event reminders.

|  |  |
| --- | --- |
| Trigger | dateRelative on ticketing.event, field startsAt |
| Steps | `findHolders` Find the holders of valid tickets; `sendReminders` Email each holder |
| Gatekeepers | `email-send` |

### canBookNow

**Tickets to be had.** When somebody who asked to be told can have a ticket, because a place came free or it went on sale, tells them once. Routine message: Tickets to be had.

|  |  |
| --- | --- |
| Trigger | fieldChanged on ticketing.ask, field state |
| Steps | `tell` Tell them there are places |
| Gatekeepers | `email-send` |

### eventMessage

**Message to everyone going.** When staff write to everyone going to an event, sends their words to each person with a ticket that is still good, once each. Routine message: Messages to everyone going.

|  |  |
| --- | --- |
| Trigger | fieldChanged on ticketing.event, field messageAt |
| Steps | `findPeople` Find everyone going; `send` Send it to each person |
| Gatekeepers | `email-send` |

### eventCalledOff

**Event called off.** When staff call an event off, tells everyone with a ticket, cancels each ticket and gives back what was paid for it. Looks again two hours later, for a payment that was on its way. Card refunds wait for a person's yes. Routine message: Events called off.

|  |  |
| --- | --- |
| Trigger | fieldChanged on ticketing.event, field status |
| Steps | `findPeople` Find everyone with a ticket; `tell` Tell each person; `giveBack` Cancel each ticket and give back what was paid; `wait` ; `late` Tell and pay back anybody whose payment came late; `left` Tell admins of any that need a person |
| Gatekeepers | `email-send` |

### eventEnded

**Event ended.** The day after an event on sale ends, counted in the event's own time zone, moves it to ended.

|  |  |
| --- | --- |
| Trigger | dateRelative on ticketing.event, field endsAt |
| Steps | `markEnded` Move the event to ended |

### balanceReminders

**Balance reminders.** Every morning, emails the buyer of a part-paid ticket order whose balance is due in a week or tomorrow: how much is owed, when, and the link to pay. Routine email: Balance reminders.

|  |  |
| --- | --- |
| Trigger | schedule, 0 9 * * * |
| Steps | `findDue` Find part-paid orders due in a week or tomorrow; `sendReminders` Email each buyer the balance and the link to pay |
| Gatekeepers | `email-send` |

## Which plans get the lower price

Says which plans a ticket type's price for people on a plan is for. On only while [memberships](/packs/memberships/) is installed and on.

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `ticketSales` |   | 6 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`order.start`](/reference/operations/order/#orderstart)
- [`order.get`](/reference/operations/order/#orderget)
- [`query.sql`](/reference/operations/query/#querysql)
- [`public.list`](/reference/operations/public/#publiclist)
- [`capacity.get`](/reference/operations/capacity/#capacityget)
- [`person.whoFits`](/reference/operations/person/#personwhofits)
- [`discount.onSale`](/reference/operations/discount/#discountonsale)
- [`order.prices`](/reference/operations/order/#orderprices)
- [`order.people`](/reference/operations/order/#orderpeople)
- [`order.pullOut`](/reference/operations/order/#orderpullout)
- [`notification.send`](/reference/operations/notification/#notificationsend)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`order.settings.get`](/reference/operations/order/#ordersettingsget)
- [`wording.numbers`](/reference/operations/wording/#wordingnumbers)

Host modules it asks for: `ops`, `routine-mail`, `email-send`.
