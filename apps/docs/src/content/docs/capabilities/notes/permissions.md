---
title: "Client notes: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`note.open`](/reference/operations/note/#noteopen), [`note.kinds.list`](/reference/operations/note/#notekindslist), [`file.checkUpload`](/reference/operations/file/#filecheckupload), [`file.serve`](/reference/operations/file/#fileserve), [`file.read`](/reference/operations/file/#fileread), [`carer.list`](/reference/operations/carer/#carerlist) | `note.open`, `file.checkUpload`, `file.serve` |
| `records:write` | [`note.share`](/reference/operations/note/#noteshare), [`note.unshare`](/reference/operations/note/#noteunshare), [`file.upload`](/reference/operations/file/#fileupload), [`file.delete`](/reference/operations/file/#filedelete) | `note.share`, `note.unshare`, `file.upload`, `file.delete` |
| `notes:manage` | [`note.kinds.save`](/reference/operations/note/#notekindssave), [`note.kinds.retire`](/reference/operations/note/#notekindsretire) | `note.kinds.retire` |
| `settings:manage` | [`file.storage.get`](/reference/operations/file/#filestorageget), [`file.storage.setCap`](/reference/operations/file/#filestoragesetcap) | `file.storage.get`, `file.storage.setCap` |
| `people:link` | [`carer.set`](/reference/operations/carer/#carerset), [`carer.end`](/reference/operations/carer/#carerend) | `carer.set`, `carer.end` |
