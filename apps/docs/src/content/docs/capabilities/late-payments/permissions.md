---
title: "Joining fees and late payments: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`owing.settings.get`](/reference/operations/owing/#owingsettingsget), [`owing.get`](/reference/operations/owing/#owingget) |   |
| `settings:manage` | [`owing.settings.update`](/reference/operations/owing/#owingsettingsupdate) | `owing.settings.update` |
| `subscriptions:manage` | [`owing.list`](/reference/operations/owing/#owinglist), [`owing.message`](/reference/operations/owing/#owingmessage), [`owing.send`](/reference/operations/owing/#owingsend), [`owing.writeOff`](/reference/operations/owing/#owingwriteoff), [`charge.add`](/reference/operations/charge/#chargeadd), [`charge.remove`](/reference/operations/charge/#chargeremove), [`charge.sweep`](/reference/operations/charge/#chargesweep) | `owing.send`, `owing.writeOff` |
