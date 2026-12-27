---
title: "places.* operations"
description: "The core operations named places.*"
sidebar:
  label: "places"
editUrl: false
---

## places.mine

The signed-in person's menu in the admin: the places their role sees, in the business's order and words, each with its tabs (a pack screen, a list or a core page, with its route), how they group into the business's slices (each slice's places, its settings link and its packs; the landing place; the places across every slice), the side menu made of them, Settings → Your business grouped by the same places, and for an admin the pages of Settings → Platform the product shows, with the addresses of the host's own pages the product leaves out. Only what is installed and the person may open is listed. Empty for anyone but a person. Read-only.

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
| `glossary` | map of object | yes |   |   |
| `landing` | string or null | yes |   |   |
| `slices` | array of object | yes |   |   |
| `slices[].key` | string | yes |   |   |
| `slices[].label` | string | yes |   |   |
| `slices[].icon` | string or null | yes |   |   |
| `slices[].places` | array of string | yes | at least 1 |   |
| `slices[].settingsRoute` | string or null | yes |   |   |
| `slices[].settingsLabel` | string | yes |   |   |
| `slices[].packs` | array of string | yes |   |   |
| `across` | array of string | yes |   |   |
| `settings` | array of object | yes |   |   |
| `settings[].place` | string | yes |   |   |
| `settings[].label` | string | yes |   |   |
| `settings[].entries` | array of object | yes |   |   |
| `settings[].entries[].kind` | `"packSettings"`, `"list"`, `"screen"`, `"core"` | yes |   |   |
| `settings[].entries[].ref` | string | yes |   |   |
| `settings[].entries[].label` | string | yes |   |   |
| `settings[].entries[].route` | string | yes |   |   |
| `settings[].entries[].mayChange` | boolean | yes |   |   |
| `platform` | array of object | yes |   |   |
| `platform[].id` | string | yes |   |   |
| `platform[].label` | string | yes |   |   |
| `platform[].description` | string | yes |   |   |
| `platform[].icon` | string | yes |   |   |
| `platform[].route` | string | yes |   |   |
| `leftOut` | array of string | yes |   |   |
| `side` | object |   |   |   |
| `side.areas` | array of object | yes |   |   |
| `side.areas[].key` | string | yes |   |   |
| `side.areas[].label` | string | yes |   |   |
| `side.areas[].icon` | string or null | yes |   |   |
| `side.areas[].line` | boolean | yes |   |   |
| `side.areas[].pages` | array of object | yes | at least 1 |   |
| `side.areas[].pages[].key` | string | yes |   |   |
| `side.areas[].pages[].label` | string | yes |   |   |
| `side.areas[].pages[].icon` | string or null | yes |   |   |
| `side.areas[].pages[].group` | string or null | yes |   |   |
| `side.areas[].pages[].tabs` | array of object | yes |   |   |
| `side.areas[].pages[].tabs[].key` | string | yes |   |   |
| `side.areas[].pages[].tabs[].label` | string | yes |   |   |
| `side.areas[].pages[].tabs[].parts` | array of object | yes | at least 1 |   |
| `side.areas[].pages[].tabs[].parts[].kind` | `"screen"`, `"list"`, `"core"` | yes |   |   |
| `side.areas[].pages[].tabs[].parts[].ref` | string | yes |   |   |
| `side.areas[].pages[].tabs[].parts[].label` | string | yes |   |   |
| `side.areas[].pages[].tabs[].parts[].route` | string | yes |   |   |
| `side.areas[].pages[].tabs[].keywords` | array of string | yes |   |   |
| `side.areas[].pages[].tabs[].view` | object or null | yes |   |   |
| `side.areas[].pages[].tabs[].view.shown` | `"always"`, `"any"`, `"search"` | yes |   |   |
| `side.areas[].pages[].tabs[].view.count` | boolean | yes |   |   |
| `side.areas[].pages[].tabs[].view.reads` | object or null | yes |   |   |
| `side.areas[].pages[].tabs[].view.core` | `"owing"`, `"inbox"` or null | yes |   |   |
| `side.areas[].pages[].tabs[].view.row` | object or null | yes |   |   |
| `side.areas[].pages[].words` | array of string | yes |   |   |
| `side.areas[].pages[].views` | boolean | yes |   |   |
| `side.areas[].pages[].columns` | array of object or null | yes |   |   |
| `side.areas[].pages[].columns.key` | string | yes |   |   |
| `side.areas[].pages[].columns.label` | string | yes |   |   |
| `side.areas[].pages[].add` | string or null | yes |   |   |
| `side.areas[].pages[].oldest` | boolean | yes |   |   |
| `side.areas[].settings` | object or null | yes |   |   |
| `side.areas[].settings.label` | string | yes |   |   |
| `side.areas[].settings.route` | string | yes |   |   |
| `side.areas[].packs` | array of string | yes |   |   |
| `side.add` | array of object | yes |   |   |
| `side.add[].key` | string | yes |   |   |
| `side.add[].label` | string | yes |   |   |
| `side.add[].icon` | string | yes |   |   |
| `side.add[].create` | `"person"`, `"organisation"`, `"task"` or null | yes |   |   |
| `side.add[].route` | string or null | yes |   |   |
| `side.add[].form` | boolean | yes |   |   |
| `side.bar` | array of string | yes |   |   |
| `side.more` | boolean | yes |   |   |
| `side.settings` | object or null | yes |   |   |
| `side.settings.route` | string | yes |   |   |
| `side.settings.back` | string | yes |   |   |
| `side.settings.groups` | array of object | yes |   |   |
| `side.settings.groups[].label` | string | yes |   |   |
| `side.settings.groups[].entries` | array of object | yes |   |   |
| `side.settings.groups[].entries[].label` | string | yes |   |   |
| `side.settings.groups[].entries[].route` | string | yes |   |   |
| `side.settings.groups[].entries[].words` | array of string | yes |   |   |
| `side.settings.groups[].entries[].under` | array of object | yes |   |   |
| `side.settings.groups[].entries[].under[].label` | string | yes |   |   |
| `side.settings.groups[].entries[].under[].route` | string | yes |   |   |
