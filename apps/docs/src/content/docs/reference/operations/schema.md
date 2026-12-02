---
title: "schema.* operations"
description: "The core operations named schema.*"
sidebar:
  label: "schema"
editUrl: false
---

## schema.objects

List every object in the field registry (core objects and extension objects) with their fields: name, label, type, filterability, sortability, whether computed, and type options (select choices, relation target, formula expression). Each extension object has a role (ADR 1080): sold (made and changed in its sell editor), scheduled (it happens at a time: a class, an appointment; shown on a week calendar), work (a queue: its queue names the states that wait, act the actions taken on a row), library, setup (a list in settings) or log (made by what creates it, a sale or a booking, and shown on its parent and the person). A log with heldBy is a thing a person holds (a membership, a pass): it lives on that person's page, and its queue, if any, names the states that mean trouble. Never offer to make a log with record.create: offer its byHand words from the record named by byHand.on ('Add a guest' on an event, not 'New ticket'), or say what makes it. A partOf object is changed only inside its parent. Use it before record.* and list filters. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string |   | min length 1, max length 80, pattern `^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)?$` | Object: an extension object (`<extension>.<object>`) or a core object |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `objects` | array of object | yes |   |   |
| `objects[].name` | string | yes |   |   |
| `objects[].label` | string | yes |   |   |
| `objects[].plural` | string or null | yes |   |   |
| `objects[].icon` | string or null | yes |   |   |
| `objects[].titleField` | string or null | yes |   |   |
| `objects[].extension` | string or null | yes |   |   |
| `objects[].description` | string or null | yes |   |   |
| `objects[].view` | string | yes |   |   |
| `objects[].role` | `"sold"`, `"scheduled"`, `"work"`, `"library"`, `"setup"`, `"log"` or null | yes |   |   |
| `objects[].partOf` | string or null | yes |   |   |
| `objects[].heldBy` | string or null | yes |   |   |
| `objects[].queue` | object or null | yes |   |   |
| `objects[].queue.waiting` | array of string | yes |   |   |
| `objects[].queue.field` | string or null | yes |   |   |
| `objects[].queue.order` | object | yes |   |   |
| `objects[].queue.order.field` | string | yes |   |   |
| `objects[].queue.order.direction` | `"asc"`, `"desc"` | yes |   |   |
| `objects[].act` | map of any or null | yes |   |   |
| `objects[].fields` | array of object | yes |   |   |
| `objects[].fields[].name` | string | yes |   |   |
| `objects[].fields[].label` | string | yes |   |   |
| `objects[].fields[].type` | string | yes |   |   |
| `objects[].fields[].fieldType` | string or null | yes |   |   |
| `objects[].fields[].enumValues` | array of string or null | yes |   |   |
| `objects[].fields[].multi` | boolean | yes |   |   |
| `objects[].fields[].filterable` | boolean | yes |   |   |
| `objects[].fields[].sortable` | boolean | yes |   |   |
| `objects[].fields[].readOnly` | boolean | yes |   |   |
| `objects[].fields[].internal` | boolean | yes |   |   |
| `objects[].fields[].required` | boolean | yes |   |   |
| `objects[].fields[].track` | boolean | yes |   |   |
| `objects[].fields[].extension` | string or null | yes |   |   |
| `objects[].fields[].description` | string or null | yes |   |   |
| `objects[].fields[].options` | map of any or null | yes |   |   |
| `objects[].place` | object or null | yes |   |   |
| `objects[].place.key` | string | yes |   |   |
| `objects[].place.order` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `objects[].navigation` | `"main"`, `"settings"`, `"none"` | yes |   |   |
| `objects[].stages` | map of any or null | yes |   |   |
| `objects[].capacity` | object or null | yes |   |   |
| `objects[].capacity.places` | string | yes |   |   |
| `objects[].capacity.pool` | object or null | yes |   |   |
| `objects[].capacity.pool.field` | string | yes |   |   |
| `objects[].capacity.pool.object` | string | yes |   |   |
| `objects[].capacity.show` | `"exact"`, `"low"`, `"availability"` | yes |   |   |
| `objects[].capacity.lowAt` | number or null | yes |   |   |
| `objects[].capacity.releaseOnRefund` | boolean | yes |   |   |
| `objects[].sellable` | map of any or null | yes |   |   |
| `objects[].states` | map of any or null | yes |   |   |
| `objects[].publishable` | object or null | yes |   |   |
| `objects[].publishable.content` | array of string | yes |   |   |
| `objects[].publishable.slug` | string or null | yes |   |   |
| `objects[].publishable.date` | string or null | yes |   |   |
| `objects[].publishable.public` | boolean | yes |   |   |
| `objects[].publishable.acknowledged` | boolean | yes |   |   |
| `objects[].timelineLinks` | array of string | yes |   |   |
| `objects[].ownerField` | string or null | yes |   |   |
| `objects[].navigationOrder` | number | yes |   |   |
| `objects[].titleDefaultFrom` | array of string | yes |   |   |
| `objects[].layouts` | object | yes |   |   |
| `objects[].layouts.board` | array of string | yes |   |   |
| `objects[].layouts.calendar` | object or null | yes |   |   |
| `objects[].layouts.calendar.date` | string | yes |   |   |
| `objects[].layouts.calendar.end` | string or null | yes |   |   |
| `objects[].layouts.gallery` | array of string | yes |   |   |
| `objects[].byHand` | object or null | yes |   |   |
| `objects[].byHand.label` | string | yes |   |   |
| `objects[].byHand.help` | string or null | yes |   |   |
| `objects[].byHand.fields` | array of string | yes |   |   |
| `objects[].byHand.on` | string or null | yes |   |   |
| `objects[].byHand.narrow` | map of map of string | yes |   |   |
| `objects[].byHand.set` | map of string or number or boolean | yes |   |   |
| `objects[].byHand.tool` | object or null | yes |   |   |
| `objects[].byHand.tool.operation` | string | yes |   |   |
| `objects[].byHand.tool.input` | map of string | yes |   |   |
| `objects[].byHand.tool.made` | string | yes |   |   |
