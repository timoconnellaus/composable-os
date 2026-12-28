---
title: "guest.* operations"
description: "The core operations named guest.*"
sidebar:
  label: "guest"
editUrl: false
---

## guest.bring

Book somebody as a customer's guest: to a class or a room the customer has booked, or for a visit on a day. Their link is emailed, or given back to pass on. Refused with the rule that stops it; a person on the staff may book them anyway, with a reason that is kept. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `memberId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `to` | object | yes |   | What to bring them to |
| `guest` | object | yes |   | Who to bring |
| `anyway` | object |   |   | Book them although a rule stops it. Kept with the visit |
| `anyway.rules` | array of `"guest_plan"`, `"guest_thing"`, `"guest_age"`, `"guest_needs"`, `"guest_times"`, `"guest_at_once"`, `"guest_cost"` | yes | at least 1, at most 7 | What you were shown |
| `anyway.reason` | string | yes | min length 1, max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   | Their first name |
| `title` | string | yes |   |   |
| `startsAt` | string | yes |   |   |
| `bookedBoth` | boolean | yes |   | The customer's own place was booked with it |
| `cost` | object | yes |   |   |
| `cost.pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `cost.amount` | number or null | yes |   | Minor units, for price |
| `cost.currency` | string or null | yes |   |   |
| `cost.free` | object or null | yes |   | With this one used |
| `cost.free.left` | number | yes |   |   |
| `cost.free.of` | number | yes |   |   |
| `cost.free.per` | `"month"`, `"year"` | yes |   |   |
| `cost.pass` | object or null | yes |   |   |
| `cost.pass.title` | string | yes |   |   |
| `cost.pass.left` | number or null | yes |   |   |
| `link` | object | yes |   |   |
| `link.sent` | `"email"`, `"member"`, `"none"` | yes |   | email: it was emailed to them; none: they give their details at the desk; else pass url on to them yourself |
| `link.url` | string or null | yes |   | Their page, when it is yours to pass on. Shown once |

## guest.cancel

Take back a guest's visit that is still to come. Their place is free again, a free guest visit or a pass's visit comes back, and both are told by email. The customer keeps their own place.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The guest's visit (gvi_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## guest.check

What it would cost a customer to bring somebody to a class, a room they have booked, or for a visit on a day; refused with the rule that stops it. guest by an earlier visit also checks that person. Read-only: nothing is booked.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `memberId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `to` | object | yes |   | What to bring them to |
| `guest` | object |   |   | Who to bring |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `title` | string | yes |   |   |
| `startsAt` | string | yes |   |   |
| `cost` | object | yes |   |   |
| `cost.pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `cost.amount` | number or null | yes |   | Minor units, for price |
| `cost.currency` | string or null | yes |   |   |
| `cost.free` | object or null | yes |   | With this one used |
| `cost.free.left` | number | yes |   |   |
| `cost.free.of` | number | yes |   |   |
| `cost.free.per` | `"month"`, `"year"` | yes |   |   |
| `cost.pass` | object or null | yes |   |   |
| `cost.pass.title` | string | yes |   |   |
| `cost.pass.left` | number or null | yes |   |   |

## guest.list

Guests customers bring, soonest first: each with who brings them, whether they have signed and whether there is a photo of them. By day at a location (left out, today at the main one), by what they come to (record), or everyone one person brought or who came as that person (personId, the newest first). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `day` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `location` | string |   | min length 1, max length 64 |   |
| `record` | object |   |   |   |
| `record.object` | string | yes | max length 81 |   |
| `record.id` | string | yes | max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | The person (per_…) |
| `limit` | integer |   | ≥ 1, ≤ 100, default `100` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].member` | object or null | yes |   | Who brings them |
| `items[].member.id` | string | yes |   |   |
| `items[].member.name` | string | yes |   |   |
| `items[].state` | `"coming"`, `"came"`, `"missed"`, `"cancelled"` | yes |   |   |
| `items[].title` | string or null | yes |   | The class type or the room; null: a visit |
| `items[].startsAt` | string | yes |   |   |
| `items[].endsAt` | string | yes |   |   |
| `items[].allDay` | boolean | yes |   | A visit, with a day and no time |
| `items[].record` | object or null | yes |   | What they come to: the class, or the customer's room booking |
| `items[].record.object` | string | yes |   |   |
| `items[].record.id` | string | yes |   |   |
| `items[].booking` | string or null | yes |   | Their own booking |
| `items[].ready` | boolean | yes |   | They said on their link that they are coming |
| `items[].signed` | boolean | yes |   | Nothing is left for them to sign |
| `items[].parentSigns` | boolean | yes |   | A parent or guardian signs for them |
| `items[].photo` | boolean | yes |   | There is a photo of them; without one, check their ID |
| `items[].pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `items[].amount` | number or null | yes |   |   |
| `items[].currency` | string or null | yes |   |   |
| `items[].passed` | array of string | yes |   | The rules staff let past |
| `items[].reason` | string or null | yes |   | Why; null for an AI |

## guest.options

What a customer could bring somebody to: the classes and rooms they have booked, whether a visit with nothing booked is allowed, and who they brought before. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `memberId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `visits` | boolean | yes |   |   |
| `to` | array of object | yes |   | Classes and rooms booked that somebody could be brought to, soonest first |
| `to[].to` | object | yes |   |   |
| `to[].to.object` | string | yes |   |   |
| `to[].to.id` | string | yes |   |   |
| `to[].title` | string | yes |   |   |
| `to[].startsAt` | string | yes |   |   |
| `to[].timezone` | string | yes |   |   |
| `before` | array of object | yes |   | Each person brought before, once, the newest first |
| `before[].visitId` | string | yes |   |   |
| `before[].name` | string | yes |   |   |

## guest.settings

The rules for bringing a guest: whether customers can, how many at a time, how often the same person may come (a month, a year, ever), whether who brings them has to be there, the youngest, what it costs, the free ones each plan gives, and class types and rooms that differ. choices names the plans, passes, class types and rooms there are. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   | Customers can bring a guest |
| `atOnce` | integer | yes | ≥ 1, ≤ 20 | How many one customer may bring at a time |
| `same` | object | yes |   | How often the same person can be brought, whoever brings them |
| `same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `same.ever` | integer or null | yes |   | Times ever; null: no limit |
| `memberThere` | boolean | yes |   | A guest gets in only while who brought them is there |
| `price` | `"casual"`, `"amount"`, `"none"`, `"no"` | yes |   | What a guest costs once the free ones are used: casual, what anyone pays for one; amount; none, nothing; no, a guest can't come |
| `amount` | integer or null | yes |   | For amount, and for a visit with no class, which has no casual price: minor units |
| `passes` | array of string | yes | at most 200 | The passes a visit can be taken from to pay for a guest (object:id) |
| `youngest` | integer or null | yes |   | The youngest guest; null: any |
| `visits` | boolean | yes |   | A guest may come for a visit, with no class or room booked |
| `plans` | array of object | yes | at most 500 | Plans and passes that differ; any other may bring somebody, with no free ones |
| `plans[].plan` | string | yes | min length 3, max length 200 | The plan or pass (object:id) |
| `plans[].may` | boolean | yes |   | Whoever has it may bring somebody |
| `plans[].free` | integer | yes | ≥ 0, ≤ 100 | Free ones it gives; 0: none |
| `plans[].per` | `"month"`, `"year"` | yes |   | A calendar month or year; they don't add up |
| `plans[].atOnce` | integer or null | yes |   | At a time, for this plan; null: as for everyone |
| `things` | array of object | yes | at most 500 | Class types and rooms that differ; guests may come to any other |
| `things[].object` | string | yes | min length 1, max length 80 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].may` | boolean | yes |   | Guests may come to it |
| `things[].same` | object or null | yes |   | How often the same person may come to this one, as well as `same` |
| `things[].same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `things[].same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `things[].same.ever` | integer or null | yes |   | Times ever; null: no limit |
| `currency` | string or null | yes |   |   |
| `choices` | object | yes |   |   |
| `choices.plans` | array of object | yes |   |   |
| `choices.plans[].name` | string | yes |   |   |
| `choices.plans[].kind` | string | yes |   | Its kind's word |
| `choices.plans[].plan` | string | yes |   | object:id |
| `choices.plans[].pass` | boolean | yes |   | A pass, which has visits a guest can take |
| `choices.things` | array of object | yes |   |   |
| `choices.things[].name` | string | yes |   |   |
| `choices.things[].kind` | string | yes |   | Its kind's word |
| `choices.things[].object` | string | yes |   |   |
| `choices.things[].id` | string | yes |   |   |

## guest.settle

Platform use only (the minute cron, as the host): settle one guest's visit that is over, or cancel one whose class or booking is gone. Each is settled once.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The guest's visit (gvi_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## guest.sign

Sign what the business asks of you, from the link to the place somebody booked for you: say you are 18 or over, and agree to each document the page showed (agreements, one for each). Nobody under 18 signs for themselves: their parent or guardian books them.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The place's id (opn_…), from the link |
| `token` | string | yes | max length 128 | The token in the link |
| `adult` | `true` | yes |   | They said they are 18 or over |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements` | array of object | yes | at least 1, at most 20 |   |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version read (agv_…) |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `signed` | `true` | yes |   |   |

## guest.updateSettings

Change the rules for bringing a guest (guest.settings), those named only; plans and things are each given whole. It applies to the next guest: a visit booked already stands, but is judged by the limits again at the door. Admins, and only a person: never the assistant, an MCP client or code.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean |   |   | Customers can bring a guest |
| `atOnce` | integer |   | ≥ 1, ≤ 20 | How many one customer may bring at a time |
| `same` | object |   |   | How often the same person can be brought, whoever brings them |
| `same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `same.ever` | integer or null | yes |   | Times ever; null: no limit |
| `memberThere` | boolean |   |   | A guest gets in only while who brought them is there |
| `price` | `"casual"`, `"amount"`, `"none"`, `"no"` |   |   | What a guest costs once the free ones are used: casual, what anyone pays for one; amount; none, nothing; no, a guest can't come |
| `amount` | integer or null |   |   | For amount, and for a visit with no class, which has no casual price: minor units |
| `passes` | array of string |   | at most 200 | The passes a visit can be taken from to pay for a guest (object:id) |
| `youngest` | integer or null |   |   | The youngest guest; null: any |
| `visits` | boolean |   |   | A guest may come for a visit, with no class or room booked |
| `plans` | array of object |   | at most 500 | Plans and passes that differ; any other may bring somebody, with no free ones |
| `plans[].plan` | string | yes | min length 3, max length 200 | The plan or pass (object:id) |
| `plans[].may` | boolean | yes |   | Whoever has it may bring somebody |
| `plans[].free` | integer | yes | ≥ 0, ≤ 100 | Free ones it gives; 0: none |
| `plans[].per` | `"month"`, `"year"` | yes |   | A calendar month or year; they don't add up |
| `plans[].atOnce` | integer or null | yes |   | At a time, for this plan; null: as for everyone |
| `things` | array of object |   | at most 500 | Class types and rooms that differ; guests may come to any other |
| `things[].object` | string | yes | min length 1, max length 80 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].may` | boolean | yes |   | Guests may come to it |
| `things[].same` | object or null | yes |   | How often the same person may come to this one, as well as `same` |
| `things[].same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `things[].same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `things[].same.ever` | integer or null | yes |   | Times ever; null: no limit |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   | Customers can bring a guest |
| `atOnce` | integer | yes | ≥ 1, ≤ 20 | How many one customer may bring at a time |
| `same` | object | yes |   | How often the same person can be brought, whoever brings them |
| `same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `same.ever` | integer or null | yes |   | Times ever; null: no limit |
| `memberThere` | boolean | yes |   | A guest gets in only while who brought them is there |
| `price` | `"casual"`, `"amount"`, `"none"`, `"no"` | yes |   | What a guest costs once the free ones are used: casual, what anyone pays for one; amount; none, nothing; no, a guest can't come |
| `amount` | integer or null | yes |   | For amount, and for a visit with no class, which has no casual price: minor units |
| `passes` | array of string | yes | at most 200 | The passes a visit can be taken from to pay for a guest (object:id) |
| `youngest` | integer or null | yes |   | The youngest guest; null: any |
| `visits` | boolean | yes |   | A guest may come for a visit, with no class or room booked |
| `plans` | array of object | yes | at most 500 | Plans and passes that differ; any other may bring somebody, with no free ones |
| `plans[].plan` | string | yes | min length 3, max length 200 | The plan or pass (object:id) |
| `plans[].may` | boolean | yes |   | Whoever has it may bring somebody |
| `plans[].free` | integer | yes | ≥ 0, ≤ 100 | Free ones it gives; 0: none |
| `plans[].per` | `"month"`, `"year"` | yes |   | A calendar month or year; they don't add up |
| `plans[].atOnce` | integer or null | yes |   | At a time, for this plan; null: as for everyone |
| `things` | array of object | yes | at most 500 | Class types and rooms that differ; guests may come to any other |
| `things[].object` | string | yes | min length 1, max length 80 |   |
| `things[].id` | string | yes | min length 1, max length 64 |   |
| `things[].may` | boolean | yes |   | Guests may come to it |
| `things[].same` | object or null | yes |   | How often the same person may come to this one, as well as `same` |
| `things[].same.month` | integer or null | yes |   | Times in one calendar month; null: no limit |
| `things[].same.year` | integer or null | yes |   | Times in any 12 months; null: no limit |
| `things[].same.ever` | integer or null | yes |   | Times ever; null: no limit |

## guest.view

See the place somebody booked for you, from the link you were given: what it is at, who booked it, and the documents the business asks you to sign. The link opens this one page, until the place is given up or 60 days are over. A wrong id, a wrong token and an old link are all not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The place's id (opn_…), from the link |
| `token` | string | yes | max length 128 | The token in the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `business` | string | yes |   |   |
| `name` | string | yes |   | The name the buyer gave |
| `bookedBy` | string or null | yes |   | The first name of who booked it |
| `title` | string or null | yes |   | What the place is at |
| `signed` | boolean | yes |   | You signed from this link |
| `documents` | array of object | yes |   | What is still to sign |
| `documents[].id` | string | yes |   |   |
| `documents[].documentId` | string | yes |   |   |
| `documents[].number` | number | yes |   |   |
| `documents[].kind` | string | yes |   |   |
| `documents[].title` | string | yes |   |   |
| `documents[].body` | any | yes |   |   |
| `documents[].tickLabel` | string | yes |   |   |
| `documents[].childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `documents[].questions` | array of object or null | yes |   |   |
| `documents[].questions.key` | string | yes |   |   |
| `documents[].questions.text` | string | yes |   |   |
| `documents[].questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `documents[].questions.noteOnYes` | boolean | yes |   |   |
| `documents[].how` | `"typed"`, `"drawn"` | yes |   |   |
| `documents[].effectiveFrom` | string | yes |   |   |
| `documents[].hash` | string | yes |   |   |

## guest.visit

A guest's own page, from the link they were sent: who is bringing them, to what, when and where, what to bring, and what is still asked of them before they come. The link is for that one visit and ends with it. A wrong id, a wrong token and an old link are all not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The visit's id (gvi_…) |
| `token` | string | yes | max length 128 | The token in the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ready` | boolean | yes |   | They have said they are coming |
| `firstName` | string | yes |   |   |
| `lastName` | string or null | yes |   |   |
| `member` | string or null | yes |   | The first name of who brings them |
| `business` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `startsAt` | string | yes |   |   |
| `endsAt` | string | yes |   |   |
| `allDay` | boolean | yes |   |   |
| `timezone` | string | yes |   |   |
| `location` | object | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.address` | string or null | yes |   |   |
| `bring` | array of string | yes |   |   |
| `youngest` | number or null | yes |   |   |
| `memberThere` | boolean | yes |   | They get in once who brings them has checked in |
| `asks` | object | yes |   |   |
| `asks.email` | boolean | yes |   |   |
| `asks.birthDate` | boolean | yes |   |   |
| `asks.news` | boolean | yes |   |   |
| `asks.contact` | `"asked"`, `"needed"` or null | yes |   | Whom to call in an emergency; null when it is not asked for, or is known |
| `parentSigns` | boolean | yes |   |   |
| `signingAge` | number | yes |   | Younger than this, a parent or guardian signs at the desk |
| `documents` | array of object | yes |   | What to read and agree to, in order |
| `documents[].id` | string | yes |   |   |
| `documents[].documentId` | string | yes |   |   |
| `documents[].number` | number | yes |   |   |
| `documents[].kind` | string | yes |   |   |
| `documents[].title` | string | yes |   |   |
| `documents[].body` | any | yes |   |   |
| `documents[].tickLabel` | string | yes |   |   |
| `documents[].childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `documents[].questions` | array of object or null | yes |   |   |
| `documents[].questions.key` | string | yes |   |   |
| `documents[].questions.text` | string | yes |   |   |
| `documents[].questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `documents[].questions.noteOnYes` | boolean | yes |   |   |
| `documents[].how` | `"typed"`, `"drawn"` | yes |   |   |
| `documents[].effectiveFrom` | string | yes |   |   |
| `documents[].hash` | string | yes |   |   |
| `code` | boolean | yes |   | There is a door code here, which guest.visit.code gives |

## guest.visit.code

The door code, for a guest who may come in right now, from their own link; otherwise why not. Judged afresh on every call: show the code only for showFor seconds, and ask again. Each showing is recorded, and counts as coming in.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The visit's id (gvi_…) |
| `token` | string | yes | max length 128 | The token in the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string or null | yes |   |   |
| `showFor` | number or null | yes |   | Seconds |
| `reason` | string or null | yes |   | Why not, in words |

## guest.visit.confirm

Say you are coming, from a guest's own link: your name, your email, date of birth and whom to call in an emergency when they are asked for, whether you want news and offers by text, and each document the page showed (typedName and agreements). Refused when you are too young, or have come as a guest as often as the business lets you. A parent or guardian signs for a child, at the desk.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The visit's id (gvi_…) |
| `token` | string | yes | max length 128 | The token in the link |
| `firstName` | string | yes | min length 1, max length 60 |   |
| `lastName` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `birthDate` | string or null |   |   |   |
| `contact` | object or null |   |   | Whom to call for you in an emergency |
| `contact.firstName` | string | yes | min length 1, max length 100 |   |
| `contact.lastName` | string |   | max length 100, default `""` | Empty when they gave none |
| `contact.relation` | string | yes | min length 1, max length 80 | What they are to the person: Mother, Partner, Friend |
| `contact.phone` | string | yes | min length 1, max length 40 |   |
| `news` | object |   |   | News and offers by text, with the words you were asked in |
| `news.yes` | boolean | yes |   |   |
| `news.wording` | string | yes | min length 1, max length 300 |   |
| `typedName` | string |   | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements` | array of object |   | at least 1, at most 20 |   |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version read (agv_…) |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ready` | `true` | yes |   |   |
| `firstName` | string | yes |   |   |
| `parentSigns` | boolean | yes |   |   |
