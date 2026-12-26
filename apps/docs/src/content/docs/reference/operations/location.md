---
title: "location.* operations"
description: "The core operations named location.*"
sidebar:
  label: "location"
editUrl: false
---

## location.close

Close a location: it takes no new classes, appointments or shifts. Classes already made there are not cancelled (cancel them with the closure or cancel tools, which tell customers). The last open location cannot be closed. A person only, never an AI. Returns the location.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `destructive` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | A location's id (loc_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `public` | boolean | yes |   | Shown on the website and in the app while open |
| `dropInPrice` | integer or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `notes` | string or null | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |

## location.create

Add a place the business works from (a second studio, a branch), open from now. Its time zone defaults to the organisation's. Its name is unique among locations. `copyFrom` sets it up like another one: its rooms, its week, and whatever is different there; never people, bookings or payments. Every plan and pass that works at every location or at chosen ones (location.plans) needs an answer in `plans`: whether it works here too, for the people who have it as well. Refused with rule location_plans and what is missing. A request from an AI always waits for a person to apply it. Returns the location and what was copied.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 120 | The location's name, e.g. City studio |
| `shortName` | string |   | min length 1, max length 16 | A short name for a badge, at most 16 characters, e.g. "City" |
| `address` | string |   | min length 1, max length 500 | The location's address, one line per line of the address |
| `timezone` | string |   | max length 64 | The IANA time zone the location works in, e.g. Europe/London |
| `public` | boolean |   | default `true` | Show it on the website and in the app |
| `dropInPrice` | integer |   | ≥ 0, ≤ 100000000 | A drop-in's price at this location, in minor units of the deployment's currency (cents). Read by a product's own app; what a visit costs at a location is set with location.values.set |
| `notes` | string |   | max length 5000 | Notes for staff; never shown to the public |
| `phone` | string |   | min length 3, max length 40 | Its phone number, as people read it |
| `mapUrl` | string (uri) |   | max length 2000 | A link that opens it on a map (https) |
| `photo` | string |   | max length 200000, pattern `^data:image\/(png\|jpeg\|gif\|webp\|svg\+xml);base64,[A-Za-z0-9+/=]+$` | A small photo of it as a data: URL |
| `gettingThere` | string |   | min length 1, max length 2000 | Parking and how to get there, as customers read it |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` |   | at most 7 | What it has, shown on its page |
| `copyFrom` | string |   | min length 1, max length 64 | Set it up like this location |
| `plans` | array of object |   | at most 500, default `[]` | The answers for the plans and passes of location.plans |
| `plans[].object` | string | yes | min length 1, max length 81 |   |
| `plans[].id` | string | yes | min length 1, max length 64 |   |
| `plans[].works` | boolean | yes |   | Whether it works at the new location |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `public` | boolean | yes |   | Shown on the website and in the app while open |
| `dropInPrice` | integer or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `notes` | string or null | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `copied` | array of object | yes |   |   |
| `copied[].object` | string | yes |   |   |
| `copied[].count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## location.get

One place the business works from. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | A location's id (loc_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `public` | boolean | yes |   | Shown on the website and in the app while open |
| `dropInPrice` | integer or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `notes` | string or null | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |

## location.list

Every place the business works from (a studio, a branch), the main location first: each one's name, short name, address, time zone, whether the public is shown it, its drop-in price, and whether it is open or closed. Read-only.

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
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].shortName` | string or null | yes |   |   |
| `items[].address` | string or null | yes |   |   |
| `items[].timezone` | string | yes |   |   |
| `items[].public` | boolean | yes |   | Shown on the website and in the app while open |
| `items[].dropInPrice` | integer or null | yes |   |   |
| `items[].state` | `"open"`, `"closed"` | yes |   |   |
| `items[].notes` | string or null | yes |   |   |
| `items[].phone` | string or null | yes |   |   |
| `items[].mapUrl` | string or null | yes |   |   |
| `items[].gettingThere` | string or null | yes |   |   |
| `items[].has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `items[].hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `items[].main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `items[].createdAt` | string | yes |   |   |
| `items[].updatedAt` | string | yes |   |   |

## location.page

What a location's own page says: its name, address, phone, map link, photo, how to get there and what it has (step-free, showers, lockers…). Whether it is open is openingHours.now. Customers and the public read one that is open and shown to the public. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | A location's id (loc_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `photo` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of object | yes |   |   |
| `has[].id` | `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `has[].label` | string | yes |   |   |

## location.plans

The plans and passes a new location must be answered for (location.create's `plans`): each one on sale, or held by somebody, that works at every location or at chosen ones now, and how many people have it. One that works at a person's home location needs no answer. Read-only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].now` | `"every"`, `"chosen"` | yes |   | Where it works now |
| `items[].holders` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many people have it |

## location.prices

Every price a location can have its own of (a plan's, a pass's, a drop-in's), with the usual price and this location's own (null: the same). Amounts in the major unit of `currency`. Change one with location.values.set. People pay the price of their home location; what is paid by the visit is the price of where the visit is. Read-only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].field` | string | yes |   |   |
| `items[].group` | string | yes |   | What it is a price of, as its list is called: Plans, Passes |
| `items[].title` | string | yes |   |   |
| `items[].detail` | string or null | yes |   | Which of a plan's prices it is |
| `items[].usual` | number | yes |   |   |
| `items[].here` | number or null | yes |   | This location's own; null: the usual one |

## location.relocate

Move a located record (a room) to another location together with every record that uses it (its classes and series, past and future, in the Trash too, and what uses those in turn, such as bookings with a location of their own, up to three levels), in one change: the way to correct a record filed at the wrong location, since a used room's location never changes on its own. Times and zones are kept. A request from an AI always waits for a person to apply it. Returns how many records of each object moved.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The record's object, e.g. bookings.room |
| `id` | string | yes | min length 1, max length 64 | The record's id |
| `location` | string | yes | min length 1, max length 64 | The location to move it to |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `location` | string | yes |   |   |
| `moved` | array of object | yes |   |   |
| `moved[].object` | string | yes |   |   |
| `moved[].count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## location.reopen

Open a closed location again: it takes new classes, appointments and shifts. A person only, never an AI. Returns the location.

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
| `id` | string | yes | min length 1, max length 64 | A location's id (loc_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `public` | boolean | yes |   | Shown on the website and in the app while open |
| `dropInPrice` | integer or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `notes` | string or null | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |

## location.settings.get

What the business chose about home locations: whether customers change theirs, how long they wait, and when they start paying the new location's price. Read-only.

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
| `membersCanMove` | boolean | yes |   | Customers change their home location themselves |
| `firstAfterDays` | integer | yes | ≥ 0, ≤ 365 | Days after joining before a customer first moves it; 0: at once |
| `weeksBetween` | integer | yes | ≥ 0, ≤ 104 | Weeks a customer waits after moving it before they move it again; 0: none |
| `priceStarts` | `"next_payment"`, `"payment_after"`, `"keep"` | yes |   | When someone who moves pays the new location's price: from the next payment, from the one after it, or never (they keep the price they have) |

## location.settings.set

Change what the business lets customers do with their home location: change it themselves or not, days after joining before the first time, weeks between changes, and which payment starts the new location's price. Left out: as it is. An AI's request waits for a person.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `membersCanMove` | boolean |   |   | Customers change their home location themselves |
| `firstAfterDays` | integer |   | ≥ 0, ≤ 365 | Days after joining before a customer first moves it; 0: at once |
| `weeksBetween` | integer |   | ≥ 0, ≤ 104 | Weeks a customer waits after moving it before they move it again; 0: none |
| `priceStarts` | `"next_payment"`, `"payment_after"`, `"keep"` |   |   | When someone who moves pays the new location's price: from the next payment, from the one after it, or never (they keep the price they have) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `membersCanMove` | boolean | yes |   | Customers change their home location themselves |
| `firstAfterDays` | integer | yes | ≥ 0, ≤ 365 | Days after joining before a customer first moves it; 0: at once |
| `weeksBetween` | integer | yes | ≥ 0, ≤ 104 | Weeks a customer waits after moving it before they move it again; 0: none |
| `priceStarts` | `"next_payment"`, `"payment_after"`, `"keep"` | yes |   | When someone who moves pays the new location's price: from the next payment, from the one after it, or never (they keep the price they have) |

## location.shown

The locations to choose between: those open and shown to the public (staff: every open one), the main one first, each with its name, address and time zone, and which is the signed-in customer's home. With one there is nothing to choose, and nothing says so. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].shortName` | string or null | yes |   |   |
| `items[].address` | string or null | yes |   |   |
| `items[].timezone` | string | yes |   |   |
| `home` | string or null | yes |   | A signed-in customer's home location; null otherwise |

## location.update

Change a location's name, short name, address, phone, map link, photo, how to get there, what it has, time zone, whether the public is shown it, its drop-in price or its notes; null clears an optional one. The main location's zone is the organisation's, changed in Settings → General (settings.update), not here. Records already made keep their own zone. A request from an AI always waits for a person to apply it. Returns the location.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | A location's id (loc_…) |
| `name` | string |   | min length 1, max length 120 | The location's name, e.g. City studio |
| `shortName` | string or null |   |   |   |
| `address` | string or null |   |   |   |
| `timezone` | string |   | max length 64 | The IANA time zone the location works in, e.g. Europe/London |
| `public` | boolean |   |   | Show it on the website and in the app |
| `dropInPrice` | integer or null |   |   |   |
| `notes` | string or null |   |   |   |
| `phone` | string or null |   |   |   |
| `mapUrl` | string (uri) or null |   |   |   |
| `photo` | string or null |   |   |   |
| `gettingThere` | string or null |   |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` |   | at most 7 | What it has, shown on its page |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `shortName` | string or null | yes |   |   |
| `address` | string or null | yes |   |   |
| `timezone` | string | yes |   |   |
| `public` | boolean | yes |   | Shown on the website and in the app while open |
| `dropInPrice` | integer or null | yes |   |   |
| `state` | `"open"`, `"closed"` | yes |   |   |
| `notes` | string or null | yes |   |   |
| `phone` | string or null | yes |   |   |
| `mapUrl` | string or null | yes |   |   |
| `gettingThere` | string or null | yes |   |   |
| `has` | array of `"step_free"`, `"lift"`, `"accessible_toilet"`, `"hearing_loop"`, `"showers"`, `"lockers"`, `"parking"` | yes |   |   |
| `hasPhoto` | boolean | yes |   | Whether it has a photo (location.page gives it) |
| `main` | boolean | yes |   | The main location: the first, whose zone is the organisation's (pay and the books) |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |

## location.values.at

What some records of one object have of their own at a location, in place of what they say themselves: a plan's price or a class type's ages there. A signed-in customer who names no location is told about their home (or that of someone they act for). Only records and fields the caller may read; one with nothing of its own there is left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `ids` | array of string | yes | at most 500 |   |
| `location` | string |   | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Someone the customer acts for |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string or null | yes |   | The location it is about |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].values` | map of string or number or boolean | yes |   |   |

## location.values.list

What is different at a location: every setting and record field a location has its own value of, in place of the usual one. Narrow it to one extension's settings, one record or one location. Nothing listed is the same at every location. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | object |   |   | Whose value: an extension's setting, or a field of one record |
| `location` | string |   | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].of` | object | yes |   | Whose value: an extension's setting, or a field of one record |
| `items[].title` | string | yes |   | The record's title, or the extension's name |
| `items[].field` | string | yes |   | The setting's or the field's name |
| `items[].label` | string | yes |   |   |
| `items[].location` | string | yes |   |   |
| `items[].value` | string or number or boolean | yes |   |   |

## location.values.set

Make one setting or record field different at one location (the cancel notice at Harbour Road, a plan's price there), or with null put it back to the usual value. Only what its extension says can differ. Every rule reads the location's value from then on. An AI's request waits for a person to apply it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | object | yes |   | Whose value: an extension's setting, or a field of one record |
| `field` | string | yes | min length 1, max length 81 | The setting's or the field's name |
| `location` | string | yes | min length 1, max length 64 | The location (loc_…) |
| `value` | string or number or boolean or null | yes |   | Its value there; null: the same as everywhere |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | object | yes |   | Whose value: an extension's setting, or a field of one record |
| `field` | string | yes |   |   |
| `location` | string | yes |   |   |
| `value` | string or number or boolean or null | yes |   |   |
