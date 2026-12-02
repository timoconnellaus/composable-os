---
title: "The builder: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `extensions:manage` | [`build.draft`](/reference/operations/build/#builddraft), [`build.change`](/reference/operations/build/#buildchange), [`build.undo`](/reference/operations/build/#buildundo), [`build.discard`](/reference/operations/build/#builddiscard), [`build.lock`](/reference/operations/build/#buildlock), [`build.publish`](/reference/operations/build/#buildpublish), [`build.check`](/reference/operations/build/#buildcheck), [`build.history`](/reference/operations/build/#buildhistory), [`build.goBack`](/reference/operations/build/#buildgoback), [`build.refresh`](/reference/operations/build/#buildrefresh), [`build.preview`](/reference/operations/build/#buildpreview), [`build.sample`](/reference/operations/build/#buildsample), [`build.wouldHaveSent`](/reference/operations/build/#buildwouldhavesent), [`build.extension`](/reference/operations/build/#buildextension), [`build.usage`](/reference/operations/build/#buildusage) | `build.undo`, `build.discard`, `build.lock`, `build.publish`, `build.check`, `build.goBack`, `build.refresh`, `build.preview` |
