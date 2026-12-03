---
title: "party.* operations"
description: "The core operations named party.*"
sidebar:
  label: "party"
editUrl: false
---

## party.add

Put a person or an organisation on a record, in one of the roles its object declares (schema.objects lists each object's `parties.roles`): an agency, a landlord or a tenant on a job; a decision maker on a deal. Needs the caller to be able to change records of the object. Refused for an object that declares no parties and for a role it does not declare. Someone already on the record in that role is not added again: the existing party is returned with created false. Being a party gives no access to the record. Returns the party.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | max length 81, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-zA-Z0-9]*)?$` | The record's object (`jobs.job`); for party.list also `person` or `organisation`: what they are on |
| `id` | string | yes | min length 1, max length 64 | The record's id |
| `who` | object | yes |   | Who is on the record: a person or an organisation |
| `who.object` | `"person"`, `"organisation"` | yes |   |   |
| `who.id` | string | yes | min length 1, max length 64 | per_… or org_… |
| `role` | string | yes | min length 1, max length 40 | One of the object's declared role values |
| `note` | string |   | max length 500 | A few words about them on this record ("has the keys") |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   | The party's id (pty_…) |
| `object` | string | yes |   | The record's object |
| `recordId` | string | yes |   |   |
| `recordTitle` | string or null | yes |   | The record's title |
| `who` | object | yes |   |   |
| `who.object` | `"person"`, `"organisation"` | yes |   |   |
| `who.id` | string | yes |   |   |
| `who.name` | string or null | yes |   |   |
| `role` | string | yes |   |   |
| `roleLabel` | string | yes |   | The role's words, from the object's declaration |
| `note` | string or null | yes |   |   |
| `addedBy` | string | yes |   |   |
| `createdAt` | string | yes |   |   |
| `created` | boolean | yes |   |   |

## party.list

List parties. With a record (`object` an object declaring parties, `id` its record): the people and organisations on it, each with their role and note, oldest first. With `object` person or organisation and their `id`: every record they are on, across objects, and as what (the person page's "On these records"), newest first. Records and people in the Trash, and records the caller cannot read, are left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | max length 81, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-zA-Z0-9]*)?$` | The record's object (`jobs.job`); for party.list also `person` or `organisation`: what they are on |
| `id` | string | yes | min length 1, max length 64 | The record's id |
| `limit` | integer |   | ≥ 1, ≤ 100, default `100` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   | The party's id (pty_…) |
| `items[].object` | string | yes |   | The record's object |
| `items[].recordId` | string | yes |   |   |
| `items[].recordTitle` | string or null | yes |   | The record's title |
| `items[].who` | object | yes |   |   |
| `items[].who.object` | `"person"`, `"organisation"` | yes |   |   |
| `items[].who.id` | string | yes |   |   |
| `items[].who.name` | string or null | yes |   |   |
| `items[].role` | string | yes |   |   |
| `items[].roleLabel` | string | yes |   | The role's words, from the object's declaration |
| `items[].note` | string or null | yes |   |   |
| `items[].addedBy` | string | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `more` | boolean | yes |   | True when they are on more records than limit |

## party.remove

Take one of a record's parties off it (party.list gives each party's id). Needs the caller to be able to change records of the object. The person or organisation itself is not changed. Returns the id removed.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | max length 81, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-zA-Z0-9]*)?$` | The record's object (`jobs.job`); for party.list also `person` or `organisation`: what they are on |
| `id` | string | yes | min length 1, max length 64 | The record's id |
| `partyId` | string | yes | min length 1, max length 64 | The party's id (pty_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
