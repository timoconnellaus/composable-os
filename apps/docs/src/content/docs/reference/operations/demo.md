---
title: "demo.* operations"
description: "The core operations named demo.*"
sidebar:
  label: "demo"
editUrl: false
---

## demo.clear

Remove a demo dataset: every record it made (and nothing else), newest first, through the host's own deletes, a part at a time; call again until it says none. Human admins only.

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
| `dataset` | string | yes | pattern `^[a-z][a-z0-9-]{0,39}$` | The dataset: the id of the product it is the demo of (`gym`) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `dataset` | string | yes |   |   |
| `label` | string | yes |   |   |
| `summary` | string | yes |   |   |
| `state` | `"none"`, `"loading"`, `"loaded"` | yes |   |   |
| `done` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `records` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `error` | string or null | yes |   |   |
| `gaps` | array of string | yes |   |   |
| `waiting` | boolean | yes | default `false` |   |
| `failed` | array of string | yes |   |   |
| `kept` | array of string | yes |   |   |

## demo.records

Platform use only: make or change many records of one extension object at once for a demo's history, as the host, by the object's own rules. One its rules refuse is left out and said. Refused on a live client.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 |   |
| `create` | array of object |   | at most 50, default `[]` |   |
| `create[].key` | string | yes | max length 200 |   |
| `create[].values` | map of any | yes |   |   |
| `update` | array of object |   | at most 50, default `[]` |   |
| `update[].id` | string | yes | max length 64 |   |
| `update[].values` | map of any | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `results` | array of object | yes |   |   |
| `results[].key` | string | yes |   |   |
| `results[].id` | string | yes |   |   |
| `refused` | array of string | yes |   |   |

## demo.status

The demo dataset this client can load (its product's demo business; none for a product without one) and how far it has got: none, loading (steps done of the total) or loaded, with how many records it made, and any other product's demo still loaded here (to clear). Also whether this client may load one: never on a live client, and only with confirm on a client that already holds more than a handful of people, and whether a load's paid parts go through a pretend payment provider (connected by the demo when none is and the host has one) or are skipped (a real one is connected, or the host has no pretend one). Read-only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `datasets` | array of object | yes |   |   |
| `datasets[].dataset` | string | yes |   |   |
| `datasets[].label` | string | yes |   |   |
| `datasets[].summary` | string | yes |   |   |
| `datasets[].state` | `"none"`, `"loading"`, `"loaded"` | yes |   |   |
| `datasets[].done` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `datasets[].total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `datasets[].records` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `datasets[].error` | string or null | yes |   |   |
| `datasets[].gaps` | array of string | yes |   |   |
| `datasets[].waiting` | boolean | yes | default `false` |   |
| `refused` | `"live"` or null | yes |   |   |
| `people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `busyAt` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `payments` | `"none"`, `"pretend"`, `"real"` | yes |   |   |

## demo.step

Load this client's product's demo dataset (its demo business) a part at a time, on top of the product's setup: runs its next steps through the host's own operations, as you, for up to about 15 seconds, and says how far it has got; call again until it says loaded. Every record it makes is kept so Clear removes exactly those. Refused on a live client, and on a client already holding more than a handful of people unless confirm. Human admins only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `dataset` | string | yes | pattern `^[a-z][a-z0-9-]{0,39}$` | The dataset: the id of the product it is the demo of (`gym`) |
| `confirm` | boolean |   | default `false` | This client already holds people: load the demo beside them anyway |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `dataset` | string | yes |   |   |
| `label` | string | yes |   |   |
| `summary` | string | yes |   |   |
| `state` | `"none"`, `"loading"`, `"loaded"` | yes |   |   |
| `done` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `records` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `error` | string or null | yes |   |   |
| `gaps` | array of string | yes |   |   |
| `waiting` | boolean | yes | default `false` |   |
