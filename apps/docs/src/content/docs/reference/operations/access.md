---
title: "access.* operations"
description: "The core operations named access.*"
sidebar:
  label: "access"
editUrl: false
---

## access.check

From a tool: which of these records (of an object that declares who holds access to it, such as a course) the caller holds access to now. Staff hold every one; the public none; a customer those a live source gives them (an enrolment, a bundle). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `ids` | array of string | yes | at least 1, at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `held` | array of string | yes |   |   |

## access.mine

What the signed-in person may do, for a screen to offer only that: which of the named pack tools (`x.<pack>.<tool>`) they may call, and for each named object whether they may add a record and which of the given records they may change and publish. Decided as their own calls would be. Also whether AI is on for this deployment. Empty for anyone but a person on the staff. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `operations` | array of string |   | at most 50, default `[]` |   |
| `records` | array of object |   | at most 10, default `[]` |   |
| `records[].object` | string | yes | min length 1, max length 81 |   |
| `records[].ids` | array of string |   | at most 200, default `[]` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `operations` | array of string | yes |   |   |
| `ai` | boolean | yes |   |   |
| `records` | array of object | yes |   |   |
| `records[].object` | string | yes |   |   |
| `records[].create` | boolean | yes |   |   |
| `records[].change` | array of string | yes |   |   |
| `records[].publish` | array of string | yes |   |   |
