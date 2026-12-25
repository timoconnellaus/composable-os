---
title: "On hold: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`person.may`](/reference/operations/person/#personmay), [`person.hold.settings.get`](/reference/operations/person/#personholdsettingsget), [`me.may`](/reference/operations/me/#memay) |   |
| `people:hold` | [`person.hold.preview`](/reference/operations/person/#personholdpreview), [`person.hold.start`](/reference/operations/person/#personholdstart), [`person.hold.end`](/reference/operations/person/#personholdend), [`person.hold.list`](/reference/operations/person/#personholdlist), [`person.limit.get`](/reference/operations/person/#personlimitget), [`person.limit.set`](/reference/operations/person/#personlimitset), [`person.limit.clear`](/reference/operations/person/#personlimitclear) | `person.hold.preview`, `person.hold.start`, `person.hold.end`, `person.hold.list`, `person.limit.get`, `person.limit.set`, `person.limit.clear` |
| `settings:manage` | [`person.hold.settings.update`](/reference/operations/person/#personholdsettingsupdate) | `person.hold.settings.update` |
