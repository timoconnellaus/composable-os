---
title: "care.* operations"
description: "The core operations named care.*"
sidebar:
  label: "care"
editUrl: false
---

## care.listMarks

For a list a pack declares (healthNotes on its object: a class's bookings): marks for each person on that list's own record. Whether photos of them may be used, whether something is still to sign or to witness, and whether there is an emergency contact or a child's care details to open (person.careOnList), never what they say; who brings a guest, and whose ID to check for want of a photo. Pack code inside a tool a person called themselves only; every call is audited. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `extension` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `records` | string | yes | min length 1, max length 80 | The calling pack's object that declares healthNotes (bookings.booking) |
| `value` | string | yes | min length 1, max length 64 | The list's own record (the class's id) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `marks` | array of object | yes |   |   |
| `marks[].personId` | string | yes |   |   |
| `marks[].photos` | object or null | yes |   | Null when the business does not ask |
| `marks[].photos.app` | boolean or null | yes |   | Photos in the business's app; null: not asked yet |
| `marks[].photos.ads` | boolean or null | yes |   | Photos in ads and social media; null: not asked yet |
| `marks[].sign` | `"due"`, `"witness"` or null | yes |   | What a signature still waits for |
| `marks[].contact` | boolean | yes |   | There is someone to call |
| `marks[].details` | boolean | yes |   | There are care details for this child |
| `marks[].guestOf` | string or null | yes |   | Who brings them, for somebody's guest |
| `marks[].checkId` | boolean | yes |   | No photo is held of a guest, or of who said no to one |

## care.settings

What the business asks people beside its agreements: whether photos of them may be used, whom to call in an emergency (off, asked or needed), the kind of note an accident is written as, and whether documents may add words by location. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `photos` | boolean | yes |   | People are asked whether photos of them may be used |
| `emergency` | `"off"`, `"asked"`, `"needed"` | yes |   | Whom to call: off, asked, or needed before someone books or buys for themselves |
| `accidentKind` | string or null | yes |   | The kind of note (note.kinds.list) an accident or a near miss is written as |
| `places` | boolean | yes |   | A document may be signed with another, or asked at some locations only |

## care.updateSettings

Change what the business asks about photos, emergencies and accidents (care.settings), those named only. Turning a question off hides it and keeps what was answered. Admins, and only a person: never the assistant, an MCP client or code.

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
| `photos` | boolean |   |   | People are asked whether photos of them may be used |
| `emergency` | `"off"`, `"asked"`, `"needed"` |   |   | Whom to call: off, asked, or needed before someone books or buys for themselves |
| `accidentKind` | string or null |   |   | The kind of note (note.kinds.list) an accident or a near miss is written as |
| `places` | boolean |   |   | A document may be signed with another, or asked at some locations only |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `photos` | boolean | yes |   | People are asked whether photos of them may be used |
| `emergency` | `"off"`, `"asked"`, `"needed"` | yes |   | Whom to call: off, asked, or needed before someone books or buys for themselves |
| `accidentKind` | string or null | yes |   | The kind of note (note.kinds.list) an accident or a near miss is written as |
| `places` | boolean | yes |   | A document may be signed with another, or asked at some locations only |
