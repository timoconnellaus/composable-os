---
title: "Guests: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`guest.view`](/reference/operations/guest/#guestview), [`guest.settings`](/reference/operations/guest/#guestsettings), [`guest.list`](/reference/operations/guest/#guestlist), [`guest.check`](/reference/operations/guest/#guestcheck), [`me.guests`](/reference/operations/me/#meguests), [`me.guests.check`](/reference/operations/me/#meguestscheck), [`guest.options`](/reference/operations/guest/#guestoptions), [`guest.visit`](/reference/operations/guest/#guestvisit), [`guest.visit.code`](/reference/operations/guest/#guestvisitcode) | `guest.view`, `guest.visit`, `guest.visit.code` |
| `records:write` | [`guest.sign`](/reference/operations/guest/#guestsign), [`guest.bring`](/reference/operations/guest/#guestbring), [`guest.cancel`](/reference/operations/guest/#guestcancel), [`me.guests.bring`](/reference/operations/me/#meguestsbring), [`me.guests.cancel`](/reference/operations/me/#meguestscancel), [`me.guests.link`](/reference/operations/me/#meguestslink), [`guest.visit.confirm`](/reference/operations/guest/#guestvisitconfirm), [`guest.settle`](/reference/operations/guest/#guestsettle) | `guest.sign`, `guest.bring`, `guest.visit.confirm` |
| `settings:manage` | [`guest.updateSettings`](/reference/operations/guest/#guestupdatesettings) | `guest.updateSettings` |
