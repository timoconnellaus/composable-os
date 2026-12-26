---
title: "On hold: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `person.may`, `person.hold.`, `person.limit.`, `me.may`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`person.may`](/reference/operations/person/#personmay) | Whether these people may book, and come in, right now: a hold staff set, or a reason the host works out (money owed), stops them until it ends. Says that someone is on hold and until when. Why is said only to a person on the staff with people:hold, never to an AI, and nobody is given the private note here. Read-only. | `staff` | `read` | `records:read` |
| [`person.hold.preview`](/reference/operations/person/#personholdpreview) | What putting this person on hold would do, before it does: the bookings they have in that time, who would be told, and the message, which may be changed. Changes nothing. | `staff` | `read` | `people:hold` |
| [`person.hold.start`](/reference/operations/person/#personholdstart) | Put a person on hold from now: they cannot book, or come in, or both, until a day or until staff end it. They can still open their account, pay and read messages. With cancelBookings, the bookings the preview listed are cancelled as the business's, what they used given back. With message, they (a child's parents or guardians) are emailed it, and told when it is over. Only a person on the staff with people:hold can do this. Audited, without the words or note. | `staff` | `write` | `people:hold` |
| [`person.hold.end`](/reference/operations/person/#personholdend) | End a hold on a person now: they can book and come in again, unless something else stops them. If they were told of it, they are told it is over. Bookings it cancelled stay cancelled. Only a person on the staff with people:hold can do this. Audited. | `staff` | `write` | `people:hold` |
| [`person.hold.list`](/reference/operations/person/#personholdlist) | A person's holds, the live ones first, with what they read, the private note, who set each and until when, and (with ended) those that are over. For a person on the staff with people:hold only. Read-only. | `staff` | `read` | `people:hold` |
| [`person.limit.get`](/reference/operations/person/#personlimitget) | What this one person can book, when it is limited: only some things, only some hours, until when, and what there is to choose from. For a person on the staff with people:hold. Read-only. | `staff` | `read` | `people:hold` |
| [`person.limit.set`](/reference/operations/person/#personlimitset) | Limit what one person can book, without changing their membership or what they pay: only the things listed, or only at some hours, until a day or until staff clear it. Bookings they already have stay. Replaces the limit they had. Staff may still book them anyway, with a reason. Only a person on the staff with people:hold can do this. Audited. | `staff` | `write` | `people:hold` |
| [`person.limit.clear`](/reference/operations/person/#personlimitclear) | Clear the limit on what one person can book: they can book anything again. Only a person on the staff with people:hold can do this. Audited. | `staff` | `write` | `people:hold` |
| [`person.hold.settings.get`](/reference/operations/person/#personholdsettingsget) | Whether money owed stops bookings, after how many days, and whether it also holds the children of whoever owes it and stops them getting in. Read-only. | `staff` | `read` | `records:read` |
| [`person.hold.settings.update`](/reference/operations/person/#personholdsettingsupdate) | Set how many days money may be owed before it stops bookings (0 for at once, null for never), whether the children of whoever owes it are held too, and whether it also stops them getting in. It counts from the moment it is asked, and is over as soon as it is paid. Bookings already made stay. Admins only, and only a human can call it. | `staff` | `write` | `settings:manage` |
| [`me.may`](/reference/operations/me/#memay) | Whether you may book and come in right now, as a signed-in customer, or a child linked to you may (forPersonId): when your bookings are on hold, until when, why and what to do. Your account, what you owe and your messages stay open either way. Read-only. | `customer` | `read` | `records:read` |
