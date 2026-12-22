---
title: "residency.* operations"
description: "The core operations named residency.*"
sidebar:
  label: "residency"
editUrl: false
---

## residency.get

Where this business's data is (admins): everything the host stores is kept in Sydney, and the outside services that are on are named, each with where it runs, what passes through it and why it is on (a model role on Bedrock's US profile, a model provider whose key the operator set, AssemblyAI for voice, the judge, Turnstile on public forms, Stream for video). Read-only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `storedIn` | string | yes |   |   |
| `outside` | array of object | yes |   |   |
| `outside[].service` | string | yes |   |   |
| `outside[].where` | string | yes |   |   |
| `outside[].carries` | string | yes |   |   |
| `outside[].because` | string | yes |   |   |
