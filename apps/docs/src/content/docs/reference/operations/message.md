---
title: "message.* operations"
description: "The core operations named message.*"
sidebar:
  label: "message"
editUrl: false
---

## message.note

Write a staff note on a conversation: staff only, never sent to the person and never shown to them. mentions names staff (usr_…) who are told in the app; on a private conversation only admins and whoever has it can be mentioned. Returns the note's id.

|  |  |
| --- | --- |
| Permission | `inbox:work` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^cnv_.*` | Conversation id (cnv_…) |
| `body` | string | yes | min length 1, max length 10000 | The note, in plain words |
| `mentions` | array of string (starts_with) |   | at most 20, default `[]` | Staff to tell (usr_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `conversationId` | string | yes |   |   |

## message.send

Answers someone in the inbox's chat, as the business: it shows in their app under your first name, and their phone is told that there is a message. A person only. An email conversation is not answered here yet.

|  |  |
| --- | --- |
| Permission | `inbox:work` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^cnv_.*` | Conversation id (cnv_…) |
| `key` | string | yes | pattern `^[A-Za-z0-9_-]{8,64}$` | The app's own name for this message: the same one sent again is kept once |
| `words` | string | yes | min length 1, max length 4000 | The reply, in plain words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
