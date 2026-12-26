---
title: "settings.* operations"
description: "The core operations named settings.*"
sidebar:
  label: "settings"
editUrl: false
---

## settings.get

Get the org's general settings: the base currency every currency field (deal values, budgets) is shown in, the organisation's name, logo, timezone and country, the assistant's name and whether the customers' app is light or dark. Read-only.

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
| `baseCurrency` | string | yes | pattern `^[A-Z]{3}$` | ISO 4217 code of the deployment's one currency, e.g. USD, EUR, AUD |
| `orgName` | string or null | yes |   | The organisation's name |
| `logo` | string or null | yes |   | A small logo image as a data: URL (PNG, JPEG, GIF, WebP or SVG), or null |
| `timezone` | string | yes | max length 64 | IANA timezone the organisation works in, e.g. Europe/London |
| `country` | string or null | yes |   | The country the business is in, as its ISO 3166-1 alpha-2 code (e.g. AU), or null. A new record's country fields (an event's country for tax) start with it. |
| `assistantName` | string | yes | min length 1, max length 40 | The in-app assistant's display name, shown in the UI (default "Assistant") |
| `memberApp` | `"light"`, `"dark"` or null | yes |   | Whether the phone app the business's customers use is light or dark, or null: never chosen, so the app keeps the look it was built with |

## settings.helpLine

The free crisis line for the country the business is in: its name, number, website and the country's emergency number; a directory of every country's lines when there is none here or no country is set. For a screen to show to somebody who may not be OK. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `country` | string or null | yes |   | ISO 3166-1 alpha-2; null for the directory |
| `name` | string | yes |   |   |
| `phone` | string or null | yes |   | As people read it; null when there is no one number |
| `dial` | string or null | yes |   | The digits to dial |
| `emergency` | string or null | yes |   | The country's emergency number |
| `url` | string | yes |   |   |

## settings.memberApp

Get whether the phone app the business's customers use is light or dark. mode is null when nobody chose, and the app then keeps the look it was built with. offered says whether this kind of business has such an app. Nothing else from the settings. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mode` | `"light"`, `"dark"` or null | yes |   | The look chosen; null when none was |
| `offered` | boolean | yes |   | Whether this kind of business has an app for its customers |

## settings.timezone

Get the organisation's time zone (IANA, e.g. Australia/Sydney), the zone its days and weeks are counted in, and whether one was chosen: an organisation that never chose one counts in UTC. Nothing else from the settings. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `timezone` | string | yes |   | The organisation's IANA time zone; UTC when none was chosen |
| `chosen` | boolean | yes |   | Whether the organisation chose its time zone |

## settings.update

Change the org's general settings (admins). baseCurrency is the ISO 4217 code currency fields display in; changing it relabels amounts and does not convert them. orgName, logo (a data: URL), timezone and country describe the organisation; assistantName renames the in-app assistant. memberApp makes the customers' phone app light or dark: a phone shows it from the second time it opens the app after the change. AI models are chosen in Settings → AI, not here.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `baseCurrency` | string |   | pattern `^[A-Z]{3}$` | ISO 4217 code of the deployment's one currency, e.g. USD, EUR, AUD |
| `orgName` | string or null |   |   | The organisation's name |
| `logo` | string or null |   |   | A small logo image as a data: URL (PNG, JPEG, GIF, WebP or SVG), or null |
| `timezone` | string |   | max length 64 | IANA timezone the organisation works in, e.g. Europe/London |
| `country` | string or null |   |   | The country the business is in, as its ISO 3166-1 alpha-2 code (e.g. AU), or null. A new record's country fields (an event's country for tax) start with it. |
| `assistantName` | string |   | min length 1, max length 40 | The in-app assistant's display name, shown in the UI (default "Assistant") |
| `memberApp` | `"light"`, `"dark"` or null |   |   | Whether the phone app the business's customers use is light or dark, or null: never chosen, so the app keeps the look it was built with |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `baseCurrency` | string | yes | pattern `^[A-Z]{3}$` | ISO 4217 code of the deployment's one currency, e.g. USD, EUR, AUD |
| `orgName` | string or null | yes |   | The organisation's name |
| `logo` | string or null | yes |   | A small logo image as a data: URL (PNG, JPEG, GIF, WebP or SVG), or null |
| `timezone` | string | yes | max length 64 | IANA timezone the organisation works in, e.g. Europe/London |
| `country` | string or null | yes |   | The country the business is in, as its ISO 3166-1 alpha-2 code (e.g. AU), or null. A new record's country fields (an event's country for tax) start with it. |
| `assistantName` | string | yes | min length 1, max length 40 | The in-app assistant's display name, shown in the UI (default "Assistant") |
| `memberApp` | `"light"`, `"dark"` or null | yes |   | Whether the phone app the business's customers use is light or dark, or null: never chosen, so the app keeps the look it was built with |
