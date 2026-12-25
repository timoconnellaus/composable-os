---
title: "capacity.* operations"
description: "The core operations named capacity.*"
sidebar:
  label: "capacity"
editUrl: false
---

## capacity.get

How many places a record of an object with a capacity has left (a ticket type, a class). Staff get places, held (while someone pays), taken (paid), available, and the pool's numbers when the record draws on a parent's places. Customers and the public get only what the object shows: the number left, a low-stock warning, or available / sold out. A record something can wait for (a class) also says how many wait, never who, and when its waitlist stops moving people in, and until when a place taken now may be cancelled in time. With show exact, outsiders are also told how many places it has. Read-only; claims nothing.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares a capacity |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `status` | `"available"`, `"low"`, `"sold_out"` | yes |   | `low` only when the object shows a low-stock warning and few are left |
| `available` | number or null |   |   | Places left; null when unlimited. Shown to outsiders only when `show` allows |
| `places` | number or null |   |   |   |
| `held` | number |   |   |   |
| `taken` | number |   |   |   |
| `show` | `"exact"`, `"low"`, `"availability"` |   |   |   |
| `lowAt` | number or null |   |   |   |
| `pool` | object or null |   |   |   |
| `pool.object` | string | yes |   |   |
| `pool.id` | string | yes |   |   |
| `pool.places` | number or null | yes |   |   |
| `pool.held` | number | yes |   |   |
| `pool.taken` | number | yes |   |   |
| `pool.available` | number or null | yes |   |   |
| `waitlist` | object |   |   | Only on a record something can wait for (a class whose bookings have a waitlist) |
| `waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when it cannot be worked out |
| `requests` | map of string or null |   |   | Only when what takes the places declares requests (a booking's cancel): until when each, made by one holding a place, enters its first state (cancelled in time), ISO 8601; null when that has no end or cannot be worked out |
| `gives` | map of object |   |   | Only when one holding a place is given something on the day (a class's online link): when it opens and closes (ISO 8601), never what it is (my.given answers whom it is for) |
