---
title: "guest.* operations"
description: "The core operations named guest.*"
sidebar:
  label: "guest"
editUrl: false
---

## guest.sign

Sign what the business asks of you, from the link to the place somebody booked for you: say you are 18 or over, and agree to each document the page showed (agreements, one for each). Nobody under 18 signs for themselves: their parent or guardian books them.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The place's id (opn_…), from the link |
| `token` | string | yes | min length 1, max length 128 | The token from the link |
| `adult` | `true` | yes |   | They said they are 18 or over |
| `agreements` | array of object | yes | at least 1, at most 20 |   |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version read (agv_…) |
| `agreements[].typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `signed` | `true` | yes |   |   |

## guest.view

See the place somebody booked for you, from the link you were given: what it is at, who booked it, and the documents the business asks you to sign. The link opens this one page, until the place is given up or 60 days are over. A wrong id, a wrong token and an old link are all not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The place's id (opn_…), from the link |
| `token` | string | yes | min length 1, max length 128 | The token from the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `business` | string | yes |   |   |
| `name` | string | yes |   | The name the buyer gave |
| `bookedBy` | string or null | yes |   | The first name of who booked it |
| `title` | string or null | yes |   | What the place is at |
| `signed` | boolean | yes |   | You signed from this link |
| `documents` | array of object | yes |   | What is still to sign |
| `documents[].id` | string | yes |   |   |
| `documents[].documentId` | string | yes |   |   |
| `documents[].number` | number | yes |   |   |
| `documents[].kind` | string | yes |   |   |
| `documents[].title` | string | yes |   |   |
| `documents[].body` | any | yes |   |   |
| `documents[].tickLabel` | string | yes |   |   |
| `documents[].childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `documents[].questions` | array of object or null | yes |   |   |
| `documents[].questions.key` | string | yes |   |   |
| `documents[].questions.text` | string | yes |   |   |
| `documents[].questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `documents[].questions.noteOnYes` | boolean | yes |   |   |
| `documents[].how` | `"typed"`, `"drawn"` | yes |   |   |
| `documents[].effectiveFrom` | string | yes |   |   |
| `documents[].hash` | string | yes |   |   |
