---
title: "inbox.* operations"
description: "The core operations named inbox.*"
sidebar:
  label: "inbox"
editUrl: false
---

## inbox.categories

The categories an admin set for the shared inbox, in the order they are offered: what conversation.setCategory accepts and what inbox.list filters by. Read-only.

|  |  |
| --- | --- |
| Permission | `inbox:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `categories` | array of string | yes |   |   |

## inbox.list

The shared inbox: conversations with people by email and chat, most recent first, one page at a time. view: 'mine' (yours), 'unassigned' (nobody has it) or 'all'. Filter by status (default open and waiting), channel, category or a person. Each item says who it is with (or the unknown sender's address), who has it, its status and times. Private conversations are listed only for admins and whoever has them. Pass nextCursor back as cursor for the next page. Read-only.

|  |  |
| --- | --- |
| Permission | `inbox:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `view` | `"mine"`, `"unassigned"`, `"all"` |   | default `"all"` |   |
| `status` | array of `"open"`, `"waiting"`, `"closed"` |   | at least 1, at most 3, default `["open","waiting"]` | Which statuses to list (default open and waiting) |
| `channel` | `"email"`, `"chat"` |   |   |   |
| `category` | string |   | min length 1, max length 80 |   |
| `personId` | string (starts_with) |   | max length 64, pattern `^per_.*` | One person's |
| `cursor` | string |   | max length 1000 |   |
| `limit` | integer |   | ≥ 1, ≤ 100, default `25` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].channel` | `"email"`, `"chat"` | yes |   |   |
| `items[].app` | boolean | yes |   | Their chat from the app: message.send answers it |
| `items[].subject` | string or null | yes |   |   |
| `items[].status` | `"open"`, `"waiting"`, `"closed"` | yes |   |   |
| `items[].person` | object or null | yes |   | The Person it is with; null while the sender is unknown |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string or null | yes |   |   |
| `items[].unknownSender` | string or null | yes |   | An unknown sender's address (null once linked to a Person) |
| `items[].senderUnverified` | boolean | yes |   | The sender check failed on a message |
| `items[].assignee` | object or null | yes |   | Who has it; null: unassigned |
| `items[].assignee.id` | string | yes |   |   |
| `items[].assignee.name` | string or null | yes |   |   |
| `items[].category` | string or null | yes |   |   |
| `items[].about` | object or null | yes |   | The record it is about |
| `items[].about.object` | string | yes |   |   |
| `items[].about.id` | string | yes |   |   |
| `items[].about.title` | string or null |   |   |   |
| `items[].private` | boolean | yes |   | Only admins and whoever has it see it |
| `items[].privateAt` | string or null | yes |   |   |
| `items[].privateBy` | string or null | yes |   |   |
| `items[].openedAt` | string | yes |   |   |
| `items[].lastInboundAt` | string or null | yes |   |   |
| `items[].lastReplyAt` | string or null | yes |   |   |
| `items[].firstReplyAt` | string or null | yes |   |   |
| `items[].replyDueAt` | string or null | yes |   |   |
| `items[].snoozedUntil` | string or null | yes |   |   |
| `items[].closedAt` | string or null | yes |   |   |
| `items[].closedBy` | string or null | yes |   |   |
| `items[].updatedAt` | string | yes |   |   |
| `items[].version` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Pass back to a write to refuse it if this changed since |
| `nextCursor` | string or null | yes |   |   |

## inbox.settings.get

Read the shared inbox's settings: the categories conversations are filed under, in the order they are offered, and whether people message the business and the staff who look after them from the app. A human admin in the app only.

|  |  |
| --- | --- |
| Permission | `inbox:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `categories` | array of string | yes |   | The categories offered, in order |
| `messageUs` | boolean | yes | default `true` |   |
| `coachChats` | boolean | yes | default `true` |   |

## inbox.settings.update

Change the shared inbox's settings: the categories conversations are filed under (the whole list, in order, at most 50; a name given twice is kept once). A conversation filed under a category taken off the list keeps it until someone changes it. Only what you pass changes. A human admin in the app only: AI assistants, MCP clients, automations and extensions are refused.

|  |  |
| --- | --- |
| Permission | `inbox:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `categories` | array of string |   | at most 50 |   |
| `messageUs` | boolean |   |   | People message the business from the app |
| `coachChats` | boolean |   |   | People and the staff who look after them have private chats in the app |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `categories` | array of string | yes |   | The categories offered, in order |
| `messageUs` | boolean | yes | default `true` |   |
| `coachChats` | boolean | yes | default `true` |   |
| `previous` | object | yes |   |   |
| `previous.categories` | array of string | yes |   | The categories offered, in order |
| `previous.messageUs` | boolean | yes | default `true` |   |
| `previous.coachChats` | boolean | yes | default `true` |   |
