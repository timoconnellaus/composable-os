---
title: "bring.* operations"
description: "The core operations named bring.*"
sidebar:
  label: "bring"
editUrl: false
---

## bring.options

Tool-only (a pack's tool): what to bring to something, for one person. `values` is what it would be made with (a class); or `id`, one already booked. The gear, must-haves first, each with the ways to have it (their own, borrow, buy) and what each costs this person, free with a plan they hold included; what they said, or said last time; and the good to know lines. Staff any person; a signed-in customer themselves or a child linked to them; a visitor nobody. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | An extension object that keeps what was said |
| `values` | map of string or null |   | default `{}` |   |
| `id` | string |   | min length 1, max length 64 | One already booked |
| `personId` | string |   | min length 1, max length 64 | Left out: the caller |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gear` | array of object | yes |   |   |
| `gear[].id` | string | yes |   |   |
| `gear[].name` | string | yes |   |   |
| `gear[].must` | boolean | yes |   | Nobody books without an answer; `own` is always enough |
| `gear[].ways` | array of object | yes |   |   |
| `gear[].ways[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own, borrow, buy, or none: they go without |
| `gear[].ways[].price` | number | yes |   | In the currency's major unit |
| `gear[].ways[].free` | boolean | yes |   | Free with a plan they hold |
| `gear[].gone` | array of `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | Ways usually offered that none are left for: say so, never offer them |
| `gear[].said` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   | What was said on this booking; null before one is made |
| `gear[].start` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   | What to start from: last time's answer, else the usual |
| `gear[].last` | boolean | yes |   | The start is what they said last time |
| `know` | array of string | yes |   | Good to know, each a line as people read it |
| `currency` | string or null | yes |   |   |
| `due` | number or null | yes |   | What a booking's gear comes to; 0 before one is made. Null: a pack role alone is told no money |
| `paid` | `"with_booking"`, `"at_desk"` or null | yes |   | How it was paid; null while it is not, or as due |
