---
title: "places.* operations"
description: "The core operations named places.*"
sidebar:
  label: "places"
editUrl: false
---

## places.mine

The signed-in person's menu in the admin: Today, the slices of the business their role sees (each with its home, its places and its settings) and the places across every slice, in the business's order and words, each place with its tabs (a pack screen, a list or a core page, with its route); each object's slice; the product's glossary and words; and Settings → Your business grouped by slice. Only what is installed and the person may open is listed. Empty for anyone but a person. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `preset` | string or null | yes |   |   |
| `role` | string | yes |   |   |
| `places` | array of object | yes |   |   |
| `places[].key` | string | yes |   |   |
| `places[].label` | string | yes |   |   |
| `places[].icon` | string or null | yes |   |   |
| `places[].group` | string or null | yes |   |   |
| `places[].tabs` | array of object | yes |   |   |
| `places[].tabs[].key` | string | yes |   |   |
| `places[].tabs[].label` | string | yes |   |   |
| `places[].tabs[].parts` | array of object | yes | at least 1 |   |
| `places[].tabs[].parts[].kind` | `"screen"`, `"list"`, `"core"` | yes |   |   |
| `places[].tabs[].parts[].ref` | string | yes |   |   |
| `places[].tabs[].parts[].label` | string | yes |   |   |
| `places[].tabs[].parts[].route` | string | yes |   |   |
| `places[].tabs[].keywords` | array of string | yes |   |   |
| `landing` | object or null | yes |   |   |
| `landing.key` | string | yes |   |   |
| `landing.label` | string | yes |   |   |
| `landing.icon` | string or null | yes |   |   |
| `landing.group` | string or null | yes |   |   |
| `landing.tabs` | array of object | yes |   |   |
| `landing.tabs[].key` | string | yes |   |   |
| `landing.tabs[].label` | string | yes |   |   |
| `landing.tabs[].parts` | array of object | yes | at least 1 |   |
| `landing.tabs[].parts[].kind` | `"screen"`, `"list"`, `"core"` | yes |   |   |
| `landing.tabs[].parts[].ref` | string | yes |   |   |
| `landing.tabs[].parts[].label` | string | yes |   |   |
| `landing.tabs[].parts[].route` | string | yes |   |   |
| `landing.tabs[].keywords` | array of string | yes |   |   |
| `slices` | array of object | yes |   |   |
| `slices[].key` | string | yes |   |   |
| `slices[].label` | string | yes |   |   |
| `slices[].icon` | string or null | yes |   |   |
| `slices[].home` | object | yes |   |   |
| `slices[].home.route` | string | yes |   |   |
| `slices[].home.numbers` | array of string | yes |   |   |
| `slices[].home.queue` | string or null | yes |   |   |
| `slices[].home.screen` | string or null | yes |   |   |
| `slices[].places` | array of object | yes |   |   |
| `slices[].places[].key` | string | yes |   |   |
| `slices[].places[].label` | string | yes |   |   |
| `slices[].places[].icon` | string or null | yes |   |   |
| `slices[].places[].group` | string or null | yes |   |   |
| `slices[].places[].tabs` | array of object | yes |   |   |
| `slices[].places[].tabs[].key` | string | yes |   |   |
| `slices[].places[].tabs[].label` | string | yes |   |   |
| `slices[].places[].tabs[].parts` | array of object | yes | at least 1 |   |
| `slices[].places[].tabs[].parts[].kind` | `"screen"`, `"list"`, `"core"` | yes |   |   |
| `slices[].places[].tabs[].parts[].ref` | string | yes |   |   |
| `slices[].places[].tabs[].parts[].label` | string | yes |   |   |
| `slices[].places[].tabs[].parts[].route` | string | yes |   |   |
| `slices[].places[].tabs[].keywords` | array of string | yes |   |   |
| `slices[].settingsRoute` | string or null | yes |   |   |
| `across` | array of object | yes |   |   |
| `across[].key` | string | yes |   |   |
| `across[].label` | string | yes |   |   |
| `across[].icon` | string or null | yes |   |   |
| `across[].group` | string or null | yes |   |   |
| `across[].tabs` | array of object | yes |   |   |
| `across[].tabs[].key` | string | yes |   |   |
| `across[].tabs[].label` | string | yes |   |   |
| `across[].tabs[].parts` | array of object | yes | at least 1 |   |
| `across[].tabs[].parts[].kind` | `"screen"`, `"list"`, `"core"` | yes |   |   |
| `across[].tabs[].parts[].ref` | string | yes |   |   |
| `across[].tabs[].parts[].label` | string | yes |   |   |
| `across[].tabs[].parts[].route` | string | yes |   |   |
| `across[].tabs[].keywords` | array of string | yes |   |   |
| `objectSlices` | map of string | yes |   |   |
| `glossary` | map of object | yes |   |   |
| `messages` | map of string | yes |   |   |
| `settings` | array of object | yes |   |   |
| `settings[].place` | string | yes |   |   |
| `settings[].label` | string | yes |   |   |
| `settings[].entries` | array of object | yes |   |   |
| `settings[].entries[].kind` | `"packSettings"`, `"list"`, `"core"`, `"screen"` | yes |   |   |
| `settings[].entries[].ref` | string | yes |   |   |
| `settings[].entries[].label` | string | yes |   |   |
| `settings[].entries[].route` | string | yes |   |   |
| `settings[].entries[].mayChange` | boolean | yes |   |   |
