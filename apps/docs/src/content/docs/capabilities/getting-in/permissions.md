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
| `records:read` | [`visit.stopped`](/reference/operations/visit/#visitstopped), [`door.settings.get`](/reference/operations/door/#doorsettingsget), [`door.may`](/reference/operations/door/#doormay), [`door.log`](/reference/operations/door/#doorlog), [`visit.list`](/reference/operations/visit/#visitlist), [`me.getIn`](/reference/operations/me/#megetin), [`me.getIn.code`](/reference/operations/me/#megetincode), [`visit.arrive`](/reference/operations/visit/#visitarrive), [`door.linked.list`](/reference/operations/door/#doorlinkedlist), [`door.linked.events`](/reference/operations/door/#doorlinkedevents), [`door.key.list`](/reference/operations/door/#doorkeylist), [`me.door.open`](/reference/operations/me/#medooropen), [`me.door.code`](/reference/operations/me/#medoorcode), [`door.list.changes`](/reference/operations/door/#doorlistchanges), [`door.list.work`](/reference/operations/door/#doorlistwork) | `door.linked.list`, `door.linked.events`, `door.key.list` |
| `settings:manage` | [`door.settings.update`](/reference/operations/door/#doorsettingsupdate), [`door.code.get`](/reference/operations/door/#doorcodeget), [`door.code.set`](/reference/operations/door/#doorcodeset), [`door.linked.find`](/reference/operations/door/#doorlinkedfind), [`door.linked.update`](/reference/operations/door/#doorlinkedupdate) | `door.code.get`, `door.code.set`, `door.linked.find`, `door.linked.update` |
| `records:write` | [`visit.checkIn`](/reference/operations/visit/#visitcheckin), [`visit.undo`](/reference/operations/visit/#visitundo), [`door.linked.looked`](/reference/operations/door/#doorlinkedlooked), [`door.open`](/reference/operations/door/#dooropen), [`door.events.take`](/reference/operations/door/#dooreventstake) | `visit.checkIn`, `visit.undo`, `door.linked.looked`, `door.open` |
| `people:cards` | [`door.key.give`](/reference/operations/door/#doorkeygive), [`door.key.stop`](/reference/operations/door/#doorkeystop) | `door.key.give`, `door.key.stop` |
