---
title: "fieldOptions.* operations"
description: "The core operations named fieldOptions.*"
sidebar:
  label: "fieldOptions"
editUrl: false
---

## fieldOptions.add

Add one option to an editable select field (admins), from the field's picker: give its label; its value is made from the label as Settings makes it. Appends to the stored list, so others' edits stay. If an option with that value or label is there already, nothing is written and that option is returned (added false). Pick it on the record with record.update.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 |   |
| `field` | string | yes | min length 1, max length 80 |   |
| `label` | string | yes | min length 1, max length 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `objectLabel` | string | yes |   |   |
| `field` | string | yes |   |   |
| `label` | string | yes |   |   |
| `extension` | string or null | yes |   |   |
| `options` | array of object | yes |   |   |
| `options[].value` | string | yes | min length 1, max length 100 |   |
| `options[].label` | string | yes | min length 1, max length 100 |   |
| `options[].color` | string |   | max length 20 |   |
| `options[].fixed` | boolean | yes |   |   |
| `defaults` | array of object | yes |   |   |
| `defaults[].value` | string | yes | min length 1, max length 100 |   |
| `defaults[].label` | string | yes | min length 1, max length 100 |   |
| `defaults[].color` | string |   | max length 20 |   |
| `defaults[].fixed` | boolean | yes |   |   |
| `edited` | boolean | yes |   |   |
| `option` | object | yes |   |   |
| `option.value` | string | yes | min length 1, max length 100 |   |
| `option.label` | string | yes | min length 1, max length 100 |   |
| `option.color` | string |   | max length 20 |   |
| `option.fixed` | boolean | yes |   |   |
| `added` | boolean | yes |   |   |

## fieldOptions.carry

Carry a text field's values into an editable select field of the same object (admins), once: a text field cannot become a select in place (a lossy type change, refused by the schema check), so a pack adds the select and this copies the old values across. Each different text, its spaces trimmed and its case not counted, becomes one option, named as most records wrote it; an option already there with that value or name is used, not made again. Every record whose select is empty is given its text's option; a record whose select is set is left as it is, so running it again changes nothing. Used by a product's setup as an upgrade entry (Equipment's Place to Location).

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 |   |
| `from` | string | yes | min length 1, max length 80 | The text field the values are in |
| `to` | string | yes | min length 1, max length 80 | The select field with editable options they go to |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `copied` | number | yes |   | Records given an option by this call |
| `options` | array of object | yes |   |   |
| `options[].value` | string | yes | min length 1, max length 100 |   |
| `options[].label` | string | yes | min length 1, max length 100 |   |
| `options[].color` | string |   | max length 20 |   |
| `options[].fixed` | boolean | yes |   |   |
| `options[].added` | boolean | yes |   | Made by this call; false when the option was there already |
| `options[].records` | number | yes |   | Records given this option by this call |
| `skipped` | array of object | yes |   | Texts that could not be an option (too long, or the list full), left as they are |
| `skipped[].text` | string | yes |   |   |
| `skipped[].records` | number | yes |   |   |
| `skipped[].why` | string | yes |   |   |

## fieldOptions.list

List the select fields whose options admins can edit (declared by extensions with editableOptions, such as a lead's status and source): the options in use and the declared defaults. Fixed options cannot be removed. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string |   | max length 80 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].objectLabel` | string | yes |   |   |
| `items[].field` | string | yes |   |   |
| `items[].label` | string | yes |   |   |
| `items[].extension` | string or null | yes |   |   |
| `items[].options` | array of object | yes |   |   |
| `items[].options[].value` | string | yes | min length 1, max length 100 |   |
| `items[].options[].label` | string | yes | min length 1, max length 100 |   |
| `items[].options[].color` | string |   | max length 20 |   |
| `items[].options[].fixed` | boolean | yes |   |   |
| `items[].defaults` | array of object | yes |   |   |
| `items[].defaults[].value` | string | yes | min length 1, max length 100 |   |
| `items[].defaults[].label` | string | yes | min length 1, max length 100 |   |
| `items[].defaults[].color` | string |   | max length 20 |   |
| `items[].defaults[].fixed` | boolean | yes |   |   |
| `items[].edited` | boolean | yes |   |   |

## fieldOptions.update

Set the options of an editable select field (admins): the full list in order, each { value, label, color? }. New values become choices; fixed options must stay. Records holding a removed option keep their value. Pass options null to go back to the defaults.

|  |  |
| --- | --- |
| Permission | `extensions:manage` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 |   |
| `field` | string | yes | min length 1, max length 80 |   |
| `options` | array of object or null | yes |   |   |
| `options.value` | string | yes | min length 1, max length 100 |   |
| `options.label` | string | yes | min length 1, max length 100 |   |
| `options.color` | string |   | max length 20 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `objectLabel` | string | yes |   |   |
| `field` | string | yes |   |   |
| `label` | string | yes |   |   |
| `extension` | string or null | yes |   |   |
| `options` | array of object | yes |   |   |
| `options[].value` | string | yes | min length 1, max length 100 |   |
| `options[].label` | string | yes | min length 1, max length 100 |   |
| `options[].color` | string |   | max length 20 |   |
| `options[].fixed` | boolean | yes |   |   |
| `defaults` | array of object | yes |   |   |
| `defaults[].value` | string | yes | min length 1, max length 100 |   |
| `defaults[].label` | string | yes | min length 1, max length 100 |   |
| `defaults[].color` | string |   | max length 20 |   |
| `defaults[].fixed` | boolean | yes |   |   |
| `edited` | boolean | yes |   |   |
