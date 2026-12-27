---
title: "phone.* operations"
description: "The core operations named phone.*"
sidebar:
  label: "phone"
editUrl: false
---

## phone.alerts

Whether alerts on phones are set up here, and whether they can reach the phone this call was made from. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `available` | boolean | yes |   | The business has set up alerts on its app |
| `registered` | boolean | yes |   | Alerts can reach the phone this call was made from |

## phone.register

Turns on your notifications for the phone your app is on. Called by the app itself, once you have allowed alerts. Which kinds reach your phone is in notification.setPreferences. Signing out turns them off for that phone.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `platform` | `"ios"`, `"android"` | yes |   |   |
| `token` | string | yes | min length 20, max length 4096, pattern `^[A-Za-z0-9_:-]+$` | The token the phone platform gave the app |
| `appVersion` | string |   | min length 1, max length 40 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `registered` | `true` | yes |   |   |

## phone.remove

Turns off your notifications for the phone your app is on. Your other phones keep theirs.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |
