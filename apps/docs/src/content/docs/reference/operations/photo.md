---
title: "photo.* operations"
description: "The core operations named photo.*"
sidebar:
  label: "photo"
editUrl: false
---

## photo.checkUpload

Whether a photo or private file of this size may be added now: whose it is, whether you may share pictures, 30 a day and 500 MB for each customer, and the business's storage. The upload route asks it before reading the file. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `use` | `"shared"`, `"private"`, `"profile"` | yes |   | `shared`: for a record others read (a post, a chat). `private`: for the person it belongs to and the staff named, never shared. `profile`: the person's own picture, a square |
| `person` | string (starts_with) |   | max length 64, pattern `^per_.*` | Whose it is, when it is not yours: a child linked to you |
| `bytes` | integer | yes | ≥ 0, ≤ 9007199254740991 | The size the upload says it is |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

## photo.delete

Delete one of your own photos or private files for good, both its sizes, wherever you added it. What it was on stays, without it. Returns its id.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^mfl_.*` | The photo or file (mfl_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## photo.open

The addresses of photos and private files you may see now (at most 50): for you alone, and only for a few minutes. One you may not see, one taken down and one that does not exist are left out, all the same. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string (starts_with) | yes | at least 1, at most 50 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].type` | `"image/jpeg"`, `"application/pdf"` | yes |   |   |
| `items[].width` | integer or null | yes |   |   |
| `items[].height` | integer or null | yes |   |   |
| `items[].url` | string | yes |   | Its address on the host, for you alone and only until `until` |
| `items[].smallUrl` | string or null | yes |   | The small size's, at most 400 wide; null for a PDF |
| `items[].until` | string | yes |   | When the addresses stop working: ask again for new ones |

## photo.profile.get

The profile pictures of these people (at most 50), as addresses for you alone: your own and a linked child's, or, for staff, anyone's they may read (a role held to today: whoever is on one of today's lists). Someone with none, or whose picture you may not see, is left out. Without people, your own. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of string (starts_with) |   | at least 1, at most 50 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].type` | `"image/jpeg"`, `"application/pdf"` | yes |   |   |
| `items[].width` | integer or null | yes |   |   |
| `items[].height` | integer or null | yes |   |   |
| `items[].url` | string | yes |   | Its address on the host, for you alone and only until `until` |
| `items[].smallUrl` | string or null | yes |   | The small size's, at most 400 wide; null for a PDF |
| `items[].until` | string | yes |   | When the addresses stop working: ask again for new ones |
| `items[].person` | string | yes |   |   |

## photo.profile.remove

Delete a profile picture for good, both its sizes: your own or a linked child's, or, for staff, one of a person they may read. Returns whose it was.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `person` | string (starts_with) |   | max length 64, pattern `^per_.*` | Whose, when it is not yours |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `person` | string | yes |   |   |

## photo.putBack

Show a photo again that someone asked to be taken down, once you have looked at it. A later ask is listed to be checked but no longer hides it. A person only. Returns its id.

|  |  |
| --- | --- |
| Permission | `photos:check` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^mfl_.*` | The photo or file (mfl_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## photo.remove

Delete a shared photo for good, both its sizes: one someone asked to be taken down, or any other that should not be there. What it was on stays, without it. It does not go to the Trash. A person only. Returns its id.

|  |  |
| --- | --- |
| Permission | `photos:check` |
| Risk | `destructive` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^mfl_.*` | The photo or file (mfl_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## photo.serve

Whether you may be sent one photo or private file now, from an address photo.open gave you: the address is yours and has not lapsed, and you may still see the record it is on. Anything else is not found. Every opening of a private file is recorded. The photo route (`/api/v1/photos/<id>`) streams it. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^mfl_.*` | The photo or file (mfl_…) |
| `size` | `"large"`, `"small"` | yes |   |   |
| `until` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `signature` | string | yes | max length 200 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes |   |   |
| `type` | `"image/jpeg"`, `"application/pdf"` | yes |   |   |

## photo.settings.get

Whether children's accounts may share photos (off until a person turns it on), and the warning shown beside the switch. Read-only.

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
| `childrenMayShare` | boolean | yes |   | Whether a child's own account may share photos in posts and chats |
| `warning` | string | yes |   | Shown beside the switch, always |

## photo.settings.set

Turn on or off whether children's accounts may share photos in posts and chats. Off until a human admin turns it on: ask a lawyer first. A child's private files and profile picture, which only their parent and staff see, are not changed by it.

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
| `childrenMayShare` | boolean | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `childrenMayShare` | boolean | yes |   | Whether a child's own account may share photos in posts and chats |
| `warning` | string | yes |   | Shown beside the switch, always |

## photo.takeDown

Say you are in a shared photo you can see and want it taken down. It is hidden from everyone at once, addresses already given out included, and staff are asked to check it. If staff have already checked it and put it back, it is listed to be checked again and stays up until they have. Nobody is told who asked, but the staff who check it.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^mfl_.*` | The photo or file (mfl_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `hidden` | boolean | yes |   | Whether it is hidden now |

## photo.toCheck

The photos someone in them asked to be taken down and nobody has checked yet, the oldest first (at most 50): which record each is on, who added it, when and by whom it was asked, whether it is hidden, and addresses to look at it by. Read-only.

|  |  |
| --- | --- |
| Permission | `photos:check` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].type` | `"image/jpeg"`, `"application/pdf"` | yes |   |   |
| `items[].width` | integer or null | yes |   |   |
| `items[].height` | integer or null | yes |   |   |
| `items[].url` | string | yes |   | Its address on the host, for you alone and only until `until` |
| `items[].smallUrl` | string or null | yes |   | The small size's, at most 400 wide; null for a PDF |
| `items[].until` | string | yes |   | When the addresses stop working: ask again for new ones |
| `items[].object` | string | yes |   |   |
| `items[].record` | string | yes |   |   |
| `items[].askedAt` | string | yes |   |   |
| `items[].askedBy` | string or null | yes |   | Who asked: a person (per_…) or a staff account |
| `items[].askedByName` | string or null | yes |   | Their name; null when they are gone |
| `items[].addedBy` | object or null | yes |   | The person who added it, with no name when they are in the Trash; null for one the business added |
| `items[].addedBy.id` | string | yes |   |   |
| `items[].addedBy.name` | string or null | yes |   |   |
| `items[].hidden` | boolean | yes |   |   |

## photo.upload

Add a photo from a phone (JPEG, PNG, WebP or HEIC, at most 15 MB) or, for a private file, a PDF (at most 10 MB). A photo is made again in two sizes from its pixels, so the place, the camera and everything else in it are gone before it is kept. A shared or private one waits for the record whose file field is then set to its id, and is deleted if nothing takes it within a day; a profile picture takes the place of the last one at once. The file comes from the upload route (POST /api/v1/photos), not from this input. A person only.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `use` | `"shared"`, `"private"`, `"profile"` | yes |   | `shared`: for a record others read (a post, a chat). `private`: for the person it belongs to and the staff named, never shared. `profile`: the person's own picture, a square |
| `person` | string (starts_with) |   | max length 64, pattern `^per_.*` | Whose it is, when it is not yours: a child linked to you |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `use` | `"shared"`, `"private"`, `"profile"` | yes |   |   |
| `type` | `"image/jpeg"`, `"application/pdf"` | yes |   |   |
| `width` | integer or null | yes |   |   |
| `height` | integer or null | yes |   |   |
