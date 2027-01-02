---
title: "setup.* operations"
description: "The core operations named setup.*"
sidebar:
  label: "setup"
editUrl: false
---

## setup.dismissGetStarted

Take the Get started list off Today for good (setup.status `getStarted`). Nothing it listed is done or undone. Human admins only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"pending"`, `"in_progress"`, `"completed"`, `"skipped"` | yes |   |   |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any | yes |   |   |
| `open` | boolean | yes |   |   |
| `sampleRecords` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Records 'Install sample data' created that still exist |
| `needs` | array of `"timezone"`, `"name"` | yes |   | What the product requires the owner to choose before setup closes and is not chosen yet (timezone: the organisation's time zone; name: its name); setup.finish is refused until it is empty |
| `screen` | object or null | yes |   | The product's own setup screen, one screen in place of the wizard's steps: its heading, the label of the business's name and what that field says when empty. Null: the wizard |
| `screen.title` | string | yes |   |   |
| `screen.nameLabel` | string | yes |   |   |
| `screen.nameMissing` | string | yes |   |   |
| `screen.starts` | object or null | yes |   | The ways a new business can start (setup.finish `start`). Null: no choice |
| `screen.starts.label` | string | yes |   |   |
| `screen.starts.choices` | array of object | yes |   |   |
| `screen.starts.choices[].key` | string | yes |   |   |
| `screen.starts.choices[].label` | string | yes |   |   |
| `screen.starts.choices[].line` | string | yes |   |   |
| `getStarted` | array of object | yes |   | Today's Get started list for an admin after a first setup on the product's own screen, until dismissed: what to do, where the menu has it, and the page it opens. Else empty |
| `getStarted[].key` | string | yes |   |   |
| `getStarted[].label` | string | yes |   |   |
| `getStarted[].in` | string | yes |   |   |
| `getStarted[].route` | string | yes |   |   |

## setup.finish

Close the setup wizard: completed (every step done) or skipped (the admin chose to set up later; Settings → General can reopen it). Refused while the product requires something not chosen yet (setup.status `needs`: the time zone, the name). `start` is the way a new business starts (setup.status `screen.starts`): its settings are set and its records made, on a first setup only. Human admins only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `outcome` | `"completed"`, `"skipped"` | yes |   |   |
| `start` | string |   | max length 60 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"pending"`, `"in_progress"`, `"completed"`, `"skipped"` | yes |   |   |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any | yes |   |   |
| `open` | boolean | yes |   |   |
| `sampleRecords` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Records 'Install sample data' created that still exist |
| `needs` | array of `"timezone"`, `"name"` | yes |   | What the product requires the owner to choose before setup closes and is not chosen yet (timezone: the organisation's time zone; name: its name); setup.finish is refused until it is empty |
| `screen` | object or null | yes |   | The product's own setup screen, one screen in place of the wizard's steps: its heading, the label of the business's name and what that field says when empty. Null: the wizard |
| `screen.title` | string | yes |   |   |
| `screen.nameLabel` | string | yes |   |   |
| `screen.nameMissing` | string | yes |   |   |
| `screen.starts` | object or null | yes |   | The ways a new business can start (setup.finish `start`). Null: no choice |
| `screen.starts.label` | string | yes |   |   |
| `screen.starts.choices` | array of object | yes |   |   |
| `screen.starts.choices[].key` | string | yes |   |   |
| `screen.starts.choices[].label` | string | yes |   |   |
| `screen.starts.choices[].line` | string | yes |   |   |
| `getStarted` | array of object | yes |   | Today's Get started list for an admin after a first setup on the product's own screen, until dismissed: what to do, where the menu has it, and the page it opens. Else empty |
| `getStarted[].key` | string | yes |   |   |
| `getStarted[].label` | string | yes |   |   |
| `getStarted[].in` | string | yes |   |   |
| `getStarted[].route` | string | yes |   |   |

## setup.restart

Open the setup wizard again from the first step, keeping earlier answers. Human admins only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"pending"`, `"in_progress"`, `"completed"`, `"skipped"` | yes |   |   |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any | yes |   |   |
| `open` | boolean | yes |   |   |
| `sampleRecords` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Records 'Install sample data' created that still exist |
| `needs` | array of `"timezone"`, `"name"` | yes |   | What the product requires the owner to choose before setup closes and is not chosen yet (timezone: the organisation's time zone; name: its name); setup.finish is refused until it is empty |
| `screen` | object or null | yes |   | The product's own setup screen, one screen in place of the wizard's steps: its heading, the label of the business's name and what that field says when empty. Null: the wizard |
| `screen.title` | string | yes |   |   |
| `screen.nameLabel` | string | yes |   |   |
| `screen.nameMissing` | string | yes |   |   |
| `screen.starts` | object or null | yes |   | The ways a new business can start (setup.finish `start`). Null: no choice |
| `screen.starts.label` | string | yes |   |   |
| `screen.starts.choices` | array of object | yes |   |   |
| `screen.starts.choices[].key` | string | yes |   |   |
| `screen.starts.choices[].label` | string | yes |   |   |
| `screen.starts.choices[].line` | string | yes |   |   |
| `getStarted` | array of object | yes |   | Today's Get started list for an admin after a first setup on the product's own screen, until dismissed: what to do, where the menu has it, and the page it opens. Else empty |
| `getStarted[].key` | string | yes |   |   |
| `getStarted[].label` | string | yes |   |   |
| `getStarted[].in` | string | yes |   |   |
| `getStarted[].route` | string | yes |   |   |

## setup.save

Record the wizard's progress: the step reached and non-secret answers so far, so it can be resumed later. Human admins only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"pending"`, `"in_progress"`, `"completed"`, `"skipped"` | yes |   |   |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any | yes |   |   |
| `open` | boolean | yes |   |   |
| `sampleRecords` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Records 'Install sample data' created that still exist |
| `needs` | array of `"timezone"`, `"name"` | yes |   | What the product requires the owner to choose before setup closes and is not chosen yet (timezone: the organisation's time zone; name: its name); setup.finish is refused until it is empty |
| `screen` | object or null | yes |   | The product's own setup screen, one screen in place of the wizard's steps: its heading, the label of the business's name and what that field says when empty. Null: the wizard |
| `screen.title` | string | yes |   |   |
| `screen.nameLabel` | string | yes |   |   |
| `screen.nameMissing` | string | yes |   |   |
| `screen.starts` | object or null | yes |   | The ways a new business can start (setup.finish `start`). Null: no choice |
| `screen.starts.label` | string | yes |   |   |
| `screen.starts.choices` | array of object | yes |   |   |
| `screen.starts.choices[].key` | string | yes |   |   |
| `screen.starts.choices[].label` | string | yes |   |   |
| `screen.starts.choices[].line` | string | yes |   |   |
| `getStarted` | array of object | yes |   | Today's Get started list for an admin after a first setup on the product's own screen, until dismissed: what to do, where the menu has it, and the page it opens. Else empty |
| `getStarted[].key` | string | yes |   |   |
| `getStarted[].label` | string | yes |   |   |
| `getStarted[].in` | string | yes |   |   |
| `getStarted[].route` | string | yes |   |   |

## setup.status

The first-run setup wizard's progress: pending, in progress (with the step reached), completed or skipped, and how many sample records are installed; the product's own setup screen when it has one, and Today's Get started list while it is open. Read-only.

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
| `status` | `"pending"`, `"in_progress"`, `"completed"`, `"skipped"` | yes |   |   |
| `step` | `"admin"`, `"organisation"`, `"ai"`, `"policy"`, `"connect"`, `"sample"` | yes |   |   |
| `data` | map of any | yes |   |   |
| `open` | boolean | yes |   |   |
| `sampleRecords` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Records 'Install sample data' created that still exist |
| `needs` | array of `"timezone"`, `"name"` | yes |   | What the product requires the owner to choose before setup closes and is not chosen yet (timezone: the organisation's time zone; name: its name); setup.finish is refused until it is empty |
| `screen` | object or null | yes |   | The product's own setup screen, one screen in place of the wizard's steps: its heading, the label of the business's name and what that field says when empty. Null: the wizard |
| `screen.title` | string | yes |   |   |
| `screen.nameLabel` | string | yes |   |   |
| `screen.nameMissing` | string | yes |   |   |
| `screen.starts` | object or null | yes |   | The ways a new business can start (setup.finish `start`). Null: no choice |
| `screen.starts.label` | string | yes |   |   |
| `screen.starts.choices` | array of object | yes |   |   |
| `screen.starts.choices[].key` | string | yes |   |   |
| `screen.starts.choices[].label` | string | yes |   |   |
| `screen.starts.choices[].line` | string | yes |   |   |
| `getStarted` | array of object | yes |   | Today's Get started list for an admin after a first setup on the product's own screen, until dismissed: what to do, where the menu has it, and the page it opens. Else empty |
| `getStarted[].key` | string | yes |   |   |
| `getStarted[].label` | string | yes |   |   |
| `getStarted[].in` | string | yes |   |   |
| `getStarted[].route` | string | yes |   |   |
