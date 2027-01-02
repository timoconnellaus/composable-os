---
title: "friend.* operations"
description: "The core operations named friend.*"
sidebar:
  label: "friend"
editUrl: false
---

## friend.join

Leave your first name and email from a customer's link, so that joining later counts for you both. The answer is the same for everybody: an email to that address says what is true.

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
| `code` | string | yes | min length 1, max length 40 | The code in the link |
| `firstName` | string | yes | min length 1, max length 60 |   |
| `email` | string | yes | min length 3, max length 200 |   |
| `mobile` | string or null |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | `true` | yes |   |   |

## friend.page

The page a friend opens from a customer's link: the first name of who sent it, the business, and what it gives. Either for joining, or a free visit of their own. A wrong code is not found. Read-only.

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
| `code` | string | yes | min length 1, max length 40 | The code in the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `business` | string | yes |   |   |
| `member` | string or null | yes |   | The first name of who sent it |
| `join` | object or null | yes |   | What joining through it gives; null when that is off |
| `join.words` | string | yes |   | You both get $30.00 off your next payment. |
| `join.stay` | object | yes |   |   |
| `join.stay.unit` | `"days"`, `"payments"` | yes |   |   |
| `join.stay.count` | number | yes |   |   |
| `join.joinWithin` | number | yes |   | Days to join after using the link |
| `visit` | object or null | yes |   |   |
| `visit.title` | string | yes |   |   |
| `visit.until` | string | yes |   |   |
| `visit.state` | `"open"`, `"used"`, `"over"` | yes |   |   |

## friend.visit

Take the free visit a customer's link gives, for somebody who has not been before: it goes on a record of your own, and an email says how to use it. Under 18, a parent or guardian arranges it at the desk.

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
| `code` | string | yes | min length 1, max length 40 | The code in the link |
| `firstName` | string | yes | min length 1, max length 60 |   |
| `lastName` | string | yes | min length 1, max length 60 |   |
| `email` | string | yes | min length 3, max length 200 |   |
| `mobile` | string | yes | max length 40, pattern `^\+?[\d\s().-]{6,}$` |   |
| `birthDate` | string | yes |   | A date of birth, YYYY-MM-DD |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `given` | `true` | yes |   |   |
