---
title: "Getting in: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`door.settings.get`](/reference/operations/door/#doorsettingsget), [`door.may`](/reference/operations/door/#doormay), [`door.log`](/reference/operations/door/#doorlog), [`visit.list`](/reference/operations/visit/#visitlist), [`me.getIn`](/reference/operations/me/#megetin), [`me.getIn.code`](/reference/operations/me/#megetincode), [`visit.arrive`](/reference/operations/visit/#visitarrive), [`visit.stopped`](/reference/operations/visit/#visitstopped) |   |
| `settings:manage` | [`door.settings.update`](/reference/operations/door/#doorsettingsupdate), [`door.code.get`](/reference/operations/door/#doorcodeget), [`door.code.set`](/reference/operations/door/#doorcodeset) | `door.code.get`, `door.code.set` |
| `records:write` | [`visit.checkIn`](/reference/operations/visit/#visitcheckin), [`visit.undo`](/reference/operations/visit/#visitundo) | `visit.checkIn`, `visit.undo` |
