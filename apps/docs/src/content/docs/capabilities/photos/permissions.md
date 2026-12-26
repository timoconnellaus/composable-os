---
title: "Members' photos: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`photo.checkUpload`](/reference/operations/photo/#photocheckupload), [`photo.open`](/reference/operations/photo/#photoopen), [`photo.serve`](/reference/operations/photo/#photoserve), [`photo.takeDown`](/reference/operations/photo/#phototakedown), [`photo.profile.get`](/reference/operations/photo/#photoprofileget) | `photo.checkUpload`, `photo.open`, `photo.serve`, `photo.takeDown`, `photo.profile.get` |
| `records:write` | [`photo.upload`](/reference/operations/photo/#photoupload), [`photo.delete`](/reference/operations/photo/#photodelete), [`photo.profile.remove`](/reference/operations/photo/#photoprofileremove) | `photo.upload`, `photo.delete`, `photo.profile.remove` |
| `photos:check` | [`photo.toCheck`](/reference/operations/photo/#phototocheck), [`photo.putBack`](/reference/operations/photo/#photoputback), [`photo.remove`](/reference/operations/photo/#photoremove) | `photo.toCheck`, `photo.putBack`, `photo.remove` |
| `settings:manage` | [`photo.settings.get`](/reference/operations/photo/#photosettingsget), [`photo.settings.set`](/reference/operations/photo/#photosettingsset) | `photo.settings.get`, `photo.settings.set` |
