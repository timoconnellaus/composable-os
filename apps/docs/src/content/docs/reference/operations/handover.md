---
title: "handover.* operations"
description: "The core operations named handover.*"
sidebar:
  label: "handover"
editUrl: false
---

## handover.accept

On the business's phone, in an open page: the customer (or, for a sign-off, someone present for them) accepts exactly what handover.show answered, with a typed name or a drawn signature as the business's wording asks. Refused when anything shown changed since (`changed`); recorded with the fingerprint and the snapshot, the record's facts set in the same write, and the copy emailed to the customer. The page then ends.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `fingerprint` | string | yes | pattern `^[0-9a-f]{64}$` |   |
| `confirmed` | boolean |   |   | Where only the customer may agree: they said this is them |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `signature.width` | `1000` | yes |   |   |
| `signature.height` | `400` | yes |   |   |
| `signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `acceptanceId` | string | yes |   |   |
| `decision` | `"accepted"`, `"declined"` | yes |   |   |
| `fingerprint` | string | yes |   |   |
| `acceptedAt` | string | yes |   |   |

## handover.decline

On the business's phone, in an open page asking the customer to approve a change: they decline it, with a reason if they give one. Recorded as their decision with what they were shown; the page then ends.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `fingerprint` | string | yes | pattern `^[0-9a-f]{64}$` |   |
| `confirmed` | boolean |   |   |   |
| `reason` | string |   | min length 1, max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `acceptanceId` | string | yes |   |   |
| `decision` | `"accepted"`, `"declined"` | yes |   |   |
| `fingerprint` | string | yes |   |   |
| `acceptedAt` | string | yes |   |   |

## handover.open

On the business's phone: opens the page started for one record with the token from its URL, once, within 15 minutes. Sets the page's cookie (never in the answer). A second open, a late one or a wrong token is not found.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `token` | string | yes | min length 16, max length 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `opened` | boolean | yes |   |   |

## handover.show

On the business's phone, in an open page: the business's name, what is asked (approving a change, signing off work), the record's title, exactly what the customer is shown (and its fingerprint, sent back to accept), the business's wording, who must agree when only the customer may, and where the copy goes, masked. Nothing else of anyone's record.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `business` | string | yes |   |   |
| `act` | `"approve"`, `"signOff"` | yes |   |   |
| `label` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `snapshot` | object | yes |   |   |
| `snapshot.point` | string | yes |   |   |
| `snapshot.object` | string | yes |   |   |
| `snapshot.record` | string | yes |   |   |
| `snapshot.label` | string | yes |   |   |
| `snapshot.title` | string or null | yes |   |   |
| `snapshot.currency` | string | yes |   |   |
| `snapshot.fields` | array of object | yes |   |   |
| `snapshot.fields[].name` | string | yes |   |   |
| `snapshot.fields[].label` | string | yes |   |   |
| `snapshot.fields[].type` | string | yes |   |   |
| `snapshot.fields[].value` | string or number or boolean or null | yes |   |   |
| `snapshot.fields[].text` | string |   |   |   |
| `snapshot.from` | array of object | yes |   |   |
| `snapshot.from[].relation` | string | yes |   |   |
| `snapshot.from[].label` | string | yes |   |   |
| `snapshot.from[].fields` | array of object | yes |   |   |
| `snapshot.from[].fields[].name` | string | yes |   |   |
| `snapshot.from[].fields[].label` | string | yes |   |   |
| `snapshot.from[].fields[].type` | string | yes |   |   |
| `snapshot.from[].fields[].value` | string or number or boolean or null | yes |   |   |
| `snapshot.from[].fields[].text` | string |   |   |   |
| `snapshot.lists` | array of object | yes |   |   |
| `snapshot.lists[].name` | string | yes |   |   |
| `snapshot.lists[].label` | string | yes |   |   |
| `snapshot.lists[].items` | array of object | yes |   |   |
| `snapshot.lists[].items[].id` | string | yes |   |   |
| `snapshot.lists[].items[].fields` | array of object | yes |   |   |
| `snapshot.lists[].items[].fields[].name` | string | yes |   |   |
| `snapshot.lists[].items[].fields[].label` | string | yes |   |   |
| `snapshot.lists[].items[].fields[].type` | string | yes |   |   |
| `snapshot.lists[].items[].fields[].value` | string or number or boolean or null | yes |   |   |
| `snapshot.lists[].items[].fields[].text` | string |   |   |   |
| `snapshot.lists[].total` | object |   |   |   |
| `snapshot.lists[].total.currency` | string | yes |   |   |
| `snapshot.lists[].total.minor` | number or null | yes |   |   |
| `fingerprint` | string | yes |   |   |
| `wording` | object | yes |   |   |
| `wording.id` | string | yes |   |   |
| `wording.documentId` | string | yes |   |   |
| `wording.number` | number | yes |   |   |
| `wording.kind` | string | yes |   |   |
| `wording.title` | string | yes |   |   |
| `wording.body` | any | yes |   |   |
| `wording.tickLabel` | string | yes |   |   |
| `wording.childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `wording.questions` | array of object or null | yes |   |   |
| `wording.questions.key` | string | yes |   |   |
| `wording.questions.text` | string | yes |   |   |
| `wording.questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `wording.questions.noteOnYes` | boolean | yes |   |   |
| `wording.how` | `"typed"`, `"drawn"` | yes |   |   |
| `wording.effectiveFrom` | string | yes |   |   |
| `wording.hash` | string | yes |   |   |
| `customerName` | string or null | yes |   | Only the record's customer may agree: the page asks whether this is them |
| `startedBy` | string | yes |   |   |
| `copyTo` | string or null | yes |   |   |
| `endsAt` | string | yes |   |   |
