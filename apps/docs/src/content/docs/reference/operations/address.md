---
title: "address.* operations"
description: "The core operations named address.*"
sidebar:
  label: "address"
editUrl: false
---

## address.pick

The parts of an address a person picked from address.suggest: its lines, city, region, postcode and country, in the shape every address is stored in. Give the same session as the suggest calls. A null address with a status other than ok means the parts are typed by hand. Read-only: it saves nothing.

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
| `id` | string | yes | pattern `^[A-Za-z0-9_-]{8,300}$` | A suggestion's id |
| `session` | string | yes | max length 64, pattern `^[A-Za-z0-9_-]{8,300}$` | A random id for this one address (a version 4 UUID), made where it is typed: the same for every suggest call and the pick that ends them, and a new one for the next address. |
| `language` | string |   | pattern `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$` | The language for a suggestion's words (BCP-47): en-AU |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"ok"`, `"off"`, `"limited"`, `"unavailable"` | yes |   | ok: the provider answered. off: this host has no address lookup. limited: too many lookups for now. unavailable: the provider could not answer. For all but ok, type the address. |
| `address` | object or null | yes |   |   |
| `address.line1` | string or null | yes |   |   |
| `address.line2` | string or null | yes |   |   |
| `address.city` | string or null | yes |   |   |
| `address.region` | string or null | yes |   | The region's code where the host has the country's list (NSW), else its name |
| `address.postalCode` | string or null | yes |   |   |
| `address.country` | string or null | yes |   | ISO 3166-1 alpha-2: AU |

## address.suggest

Addresses that match what a person has typed so far, for an address field: up to five, each with an id to give address.pick. An empty list with a status other than ok means the address is typed by hand (no lookup on this host, too many lookups for now, or the provider could not answer); it is never an error. Suggestions are for showing while the person types and are not to be kept. Read-only.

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
| `input` | string | yes | min length 3, max length 200 | What is typed so far |
| `session` | string | yes | max length 64, pattern `^[A-Za-z0-9_-]{8,300}$` | A random id for this one address (a version 4 UUID), made where it is typed: the same for every suggest call and the pick that ends them, and a new one for the next address. |
| `countries` | array of string |   | at most 5 | Look only in these countries (ISO codes): the business's own, or a delivery's |
| `language` | string |   | pattern `^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$` | The language for a suggestion's words (BCP-47): en-AU |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"ok"`, `"off"`, `"limited"`, `"unavailable"` | yes |   | ok: the provider answered. off: this host has no address lookup. limited: too many lookups for now. unavailable: the provider could not answer. For all but ok, type the address. |
| `suggestions` | array of object | yes |   |   |
| `suggestions[].id` | string | yes |   |   |
| `suggestions[].main` | string | yes |   | 12 Smith Street |
| `suggestions[].detail` | string | yes |   | Richmond VIC, Australia |
| `attribution` | string or null | yes |   | Whose suggestions these are, shown with the list as it is: Google Maps |
