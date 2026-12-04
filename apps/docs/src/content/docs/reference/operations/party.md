---
title: "party.* operations"
description: "The core operations named party.*"
sidebar:
  label: "party"
editUrl: false
---

## party.add

Put a person or an organisation on a record in a role its object declares (a job's tenant, a deal's decision maker): give personId or organisationId, one of the two. The roles an object takes are in schema.objects (parties.roles); a role it does not declare, an object with no parties, and the same person or organisation twice in one role are refused. Needs the same rights as changing the record. Being a party gives no access to the record.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | max length 64, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9]*)?$` | Object type: person, organisation, task or an extension object (&lt;ext&gt;.&lt;object&gt;) |
| `recordId` | string | yes | min length 1, max length 64 | Record id, e.g. per_… |
| `personId` | string (starts_with) |   | max length 64, pattern `^per_.*` | Person id (per_…) |
| `organisationId` | string (starts_with) |   | max length 64, pattern `^org_.*` | Organisation id (org_…) |
| `role` | string | yes | min length 1, max length 40 | A role's value from the object's parties.roles |
| `note` | string |   | max length 1000 | Why they are on it, in a few words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `object` | string | yes |   | The object of the record the party is on |
| `recordId` | string | yes |   |   |
| `recordTitle` | string or null | yes |   |   |
| `personId` | string or null | yes |   |   |
| `organisationId` | string or null | yes |   |   |
| `name` | string or null | yes |   |   |
| `role` | string | yes |   |   |
| `roleLabel` | string | yes |   |   |
| `note` | string or null | yes |   |   |
| `addedBy` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |

## party.list

The parties on a record (object and recordId), in the order they were added; or everything a person (personId) or an organisation (organisationId) is on, across every object, newest first, only on records the caller may read. Each with its role's words and its note. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string |   | max length 64, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9]*)?$` | Object type: person, organisation, task or an extension object (&lt;ext&gt;.&lt;object&gt;) |
| `recordId` | string |   | min length 1, max length 64 | Record id, e.g. per_… |
| `personId` | string (starts_with) |   | max length 64, pattern `^per_.*` | Person id (per_…) |
| `organisationId` | string (starts_with) |   | max length 64, pattern `^org_.*` | Organisation id (org_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].object` | string | yes |   | The object of the record the party is on |
| `items[].recordId` | string | yes |   |   |
| `items[].recordTitle` | string or null | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].organisationId` | string or null | yes |   |   |
| `items[].name` | string or null | yes |   |   |
| `items[].role` | string | yes |   |   |
| `items[].roleLabel` | string | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].addedBy` | string or null | yes |   |   |
| `items[].createdAt` | string | yes |   |   |

## party.remove

Take a party off its record (party.list gives its id). The person or organisation and the record stay as they are. Needs the same rights as changing the record.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^pty_.*` | Party id (pty_…) |
| `object` | string |   | max length 64, pattern `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9]*)?$` | The record's object, when known: refused if the party is on another |
| `recordId` | string |   | min length 1, max length 64 | Record id, e.g. per_… |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `removed` | `true` | yes |   |   |
