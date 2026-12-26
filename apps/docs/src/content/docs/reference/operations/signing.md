---
title: "signing.* operations"
description: "The core operations named signing.*"
sidebar:
  label: "signing"
editUrl: false
---

## signing.sign

Sign for a child from the emailed link, as their parent or guardian: type your name, say what you are to them, and agree to each document the page showed (agreements, one for each). It is done once. The child is emailed that they can join, when they have an address, and nothing is booked or paid by it.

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
| `id` | string | yes | min length 1, max length 64 | The signing's id (gsg_…), from the link |
| `token` | string | yes | min length 1, max length 128 | The token from the link in the email |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `relationship` | string | yes | min length 1, max length 60 | What they are to the child, in their own words: mother, father, legal guardian |
| `agreements` | array of object |   | at most 20, default `[]` |   |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version read (agv_…) |
| `agreements[].typedName` | string |   | min length 1, max length 200 | The name typed under it |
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
| `state` | `"signed"` | yes |   |   |
| `childName` | string | yes |   |   |

## signing.view

See what a parent or guardian is asked to sign, from the link a child had emailed to them: the child's first name, the business, the sentence to sign and the documents due for the child. The link opens this one page, for two weeks. A wrong id, a wrong token and an old link are all not found. Read-only.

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
| `id` | string | yes | min length 1, max length 64 | The signing's id (gsg_…), from the link |
| `token` | string | yes | min length 1, max length 128 | The token from the link in the email |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"waiting"`, `"signed"` | yes |   |   |
| `childName` | string | yes |   | The child's first name |
| `business` | string | yes |   |   |
| `signerName` | string | yes |   | The name the child gave |
| `statement` | string | yes |   |   |
| `documents` | array of object | yes |   | The business's own documents due for the child, to agree to in the same step |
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
| `childEmailed` | boolean | yes |   | Signed, and an email goes to the child to say so; false: they have no address |
