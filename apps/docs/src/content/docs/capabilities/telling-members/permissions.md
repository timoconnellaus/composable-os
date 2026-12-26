---
title: "Telling members about a change: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`notice.settings.get`](/reference/operations/notice/#noticesettingsget), [`me.notices.list`](/reference/operations/me/#menoticeslist), [`me.notices.open`](/reference/operations/me/#menoticesopen) |   |
| `settings:manage` | [`notice.settings.update`](/reference/operations/notice/#noticesettingsupdate) | `notice.settings.update` |
| `notices:send` | [`notice.options`](/reference/operations/notice/#noticeoptions), [`notice.check`](/reference/operations/notice/#noticecheck), [`notice.test`](/reference/operations/notice/#noticetest), [`notice.send`](/reference/operations/notice/#noticesend), [`notice.list`](/reference/operations/notice/#noticelist), [`notice.get`](/reference/operations/notice/#noticeget), [`notice.again`](/reference/operations/notice/#noticeagain), [`notice.keepPrice`](/reference/operations/notice/#noticekeepprice), [`notice.stop`](/reference/operations/notice/#noticestop), [`notice.start`](/reference/operations/notice/#noticestart), [`notice.follow`](/reference/operations/notice/#noticefollow) | `notice.test`, `notice.send`, `notice.again`, `notice.keepPrice`, `notice.stop` |
