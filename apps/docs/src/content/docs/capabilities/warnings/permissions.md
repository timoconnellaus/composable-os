---
title: "Warnings, suspensions and set fees: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`warning.settings.get`](/reference/operations/warning/#warningsettingsget), [`me.warnings`](/reference/operations/me/#mewarnings) |   |
| `settings:manage` | [`warning.settings.update`](/reference/operations/warning/#warningsettingsupdate) | `warning.settings.update` |
| `people:hold` | [`warning.rules`](/reference/operations/warning/#warningrules), [`warning.preview`](/reference/operations/warning/#warningpreview), [`warning.list`](/reference/operations/warning/#warninglist), [`warning.reply`](/reference/operations/warning/#warningreply), [`warning.give`](/reference/operations/warning/#warninggive), [`warning.takeBack`](/reference/operations/warning/#warningtakeback), [`warning.giveBack`](/reference/operations/warning/#warninggiveback), [`warning.end`](/reference/operations/warning/#warningend), [`warning.letBack`](/reference/operations/warning/#warningletback), [`warning.sweep`](/reference/operations/warning/#warningsweep) | `warning.rules`, `warning.preview`, `warning.list`, `warning.reply`, `warning.give`, `warning.takeBack`, `warning.giveBack`, `warning.end`, `warning.letBack` |
| `records:write` | [`me.warning.answer`](/reference/operations/me/#mewarninganswer) | `me.warning.answer` |
