---
title: "intake.* operations"
description: "The core operations named intake.*"
sidebar:
  label: "intake"
editUrl: false
---

## intake.account

From a pack's tool: its forms listed in Account that the signed-in customer may answer now, each by its address and title. A form that is a draft, closed, not published, out of its dates or not open to customers is left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The form object, e.g. forms.form |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].slug` | string | yes |   |   |
| `items[].title` | string | yes |   |   |

## intake.firstBook

From a pack's tool: books somebody who has never been one of its records free, once (the public-write door, ADR 2470). A visitor gives their name, email, mobile and date of birth and passes the same checks as a form (Turnstile, the shown time, the hidden field); a signed-in customer books as themselves. Refused (rule free_first) when anyone with the same address, the same mobile, or the same name and date of birth has been before or had one; a visitor is told only that it is for a first visit. No card is asked for and nothing is owed.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The form object, e.g. forms.form |
| `id` | string | yes | min length 1, max length 64 | What is booked, e.g. the class |
| `name` | string |   | max length 200 |   |
| `email` | string |   | max length 320 |   |
| `mobile` | string |   | max length 50 |   |
| `birthDate` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` |   |
| `postcode` | string |   | max length 20 |   |
| `offers` | boolean |   |   | Their yes or no to offers by text; left out, not asked |
| `turnstileToken` | string |   | max length 4096 | A visitor's Turnstile token |
| `shown` | string |   | max length 200 | intake.firstOpen's shown token |
| `honeypot` | string |   | max length 1000 | The hidden field a person leaves empty |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `booked` | `true` | yes |   |   |

## intake.firstOpen

From a pack's tool: whether somebody new may book one of its records free (stage 187, ADR 2470), and which of `ids` still have a free one to give. `on` is whether the business offers it, `mine` whether a signed-in customer can still have theirs, `postcode` whether the form asks for one (it is for people nearby), `offers` the words of the question about offers. For a caller who is not signed in, `shown` is what intake.firstBook needs. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The form object, e.g. forms.form |
| `ids` | array of string | yes | at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `mine` | boolean | yes |   |   |
| `ids` | array of string | yes |   |   |
| `postcode` | boolean | yes |   |   |
| `birthDate` | boolean | yes |   | Whether the form asks for a date of birth |
| `offers` | string | yes |   |   |
| `turnstile` | boolean | yes |   |   |
| `shown` | string or null | yes |   |   |

## intake.open

From a pack's tool: one of its forms as the caller may answer it now (published, open, within its dates and open to them; otherwise not found, whatever the reason). Returns the published version's number and content (its questions, title and thank-you words) and, for a caller who is not signed in, `shown`: the host's token of when the form was shown, which intake.submit needs to tell a person from a script. Give the form's id, or its address (`slug`) when the form object has one: a link or a QR code names a form by its address. Or give a personal link (`link`, its token, or `linkId` for a signed-in customer's own): the form it is for, if it is live; one answer whatever is wrong with it, and opening it uses nothing. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The form object, e.g. forms.form |
| `id` | string |   | min length 1, max length 64 |   |
| `slug` | string |   | min length 1, max length 200 | The form's address, instead of id |
| `link` | string |   | min length 1, max length 200 | A personal link's token, instead of id (ADR 0723) |
| `linkId` | string |   | min length 1, max length 64 | A signed-in customer's own personal link, by its id, instead of id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `version` | number | yes |   |   |
| `content` | map of any | yes |   |   |
| `anonymous` | boolean | yes |   |   |
| `turnstile` | boolean | yes |   | Whether the caller must pass a Turnstile token to intake.submit |
| `shown` | string or null | yes |   |   |

## intake.submit

From a pack's tool: send answers to one of its forms (the public-write door, ADR 0720). The host checks the form takes answers from the caller now, a visitor's Turnstile token and shown time, the caps and the answers against the published version; then keeps one submission, matching or making the submitter's Person by the address answered (only empty fields of a Person are filled), and any destination record the form names, in one batch, and tells staff. Answers that break the version are refused naming the question's key, never the value. A submission kept as spam, or dropped by the honeypot or the fill time, is answered exactly as a kept one: { received: true }. With a personal link (`link` or `linkId`, ADR 0723) the answers are the link's Person's (certainty link), to the link's own form, once: a used, expired, unknown or wrong link is one refusal, and of two answers at once by one link the database keeps one.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The form object, e.g. forms.form |
| `id` | string | yes | min length 1, max length 64 |   |
| `answers` | map of any | yes |   | The answers by question key, as the client sends them |
| `via` | `"site"`, `"app"`, `"page"`, `"link"`, `"staff"` |   |   | Which way in: site, app or page |
| `version` | integer |   | &gt; 0, ≤ 9007199254740991 | The version intake.open showed: refused when another has been published since |
| `turnstileToken` | string |   | max length 4096 | A visitor's Turnstile token |
| `shown` | string |   | max length 200 | intake.open's shown token |
| `honeypot` | string |   | max length 1000 | The hidden field a person leaves empty |
| `link` | string |   | min length 1, max length 200 | A personal link's token (ADR 0723): the answers are the link's Person's, once; no Turnstile token or shown time is needed |
| `linkId` | string |   | min length 1, max length 64 | A signed-in customer's own personal link (or a child's), by its id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `received` | `true` | yes |   |   |
