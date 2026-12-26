---
title: "Telling members about a change: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `notice.`, `me.notices.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`notice.settings.get`](/reference/operations/notice/#noticesettingsget) | How a new price is told to people who have already joined: days of notice, days they can leave with no fee, whether people in a contract keep theirs until it ends, and whether it can be done at all. Read-only. | `staff` | `read` | `records:read` |
| [`notice.settings.update`](/reference/operations/notice/#noticesettingsupdate) | Change how a new price is told to people who have already joined, or turn it on. A notice already sent keeps what it was sent with. Admins only, and only a human can call it. | `staff` | `write` | `settings:manage` |
| [`notice.options`](/reference/operations/notice/#noticeoptions) | What a notice to customers can be about and who it can go to: the prices paid each period, the booking rules that can change on a day, plans, locations and coming classes, and which ways of sending are set up. Read-only. | `staff` | `read` | `notices:send` |
| [`notice.check`](/reference/operations/notice/#noticecheck) | Who a notice would reach and what it would say, before it is sent: how many people and their names, who is told later or left out and why, and for a new price the soonest day it can start. Read-only: nothing is sent. | `staff` | `read` | `notices:send` |
| [`notice.test`](/reference/operations/notice/#noticetest) | Email yourself what a notice would say, with your own name in it, before sending it. For a new price the amounts are the plan's and the day is the one picked. | `staff` | `write` | `notices:send` |
| [`notice.send`](/reference/operations/notice/#noticesend) | Tell people about a change, now or at a time you pick: new hours, a rule, a class, or a new price for people who have already joined. It is not marketing, so someone who turned off news and offers still hears; never put an offer in it. A new price needs the business's days of notice, and each person's own first payment at it is worked out and told. A person sends it. | `staff` | `write` | `notices:send` |
| [`notice.list`](/reference/operations/notice/#noticelist) | What customers were told, the newest first: when, how, how many heard and how many opened it. Read-only. | `staff` | `read` | `notices:send` |
| [`notice.get`](/reference/operations/notice/#noticeget) | One notice with everyone it is for: who was told and opened it, who is told later or left out and why, and for a new price each person's first payment at it and whether it has changed. Read-only. | `staff` | `read` | `notices:send` |
| [`notice.again`](/reference/operations/notice/#noticeagain) | Send a notice again to the people who have not opened it, the same way as before, at most once a day. Someone no way reached is tried again; for a new price they get the whole notice from then. | `staff` | `write` | `notices:send` |
| [`notice.keepPrice`](/reference/operations/notice/#noticekeepprice) | Let one person keep the price they pay, though they were or would be told of a new one, with a reason that is recorded. Someone already told gets a message that theirs stays. Not once they have paid the new price. | `staff` | `write` | `notices:send` |
| [`notice.stop`](/reference/operations/notice/#noticestop) | Stop a notice that has not been sent, or a new price or rule before its day. Everyone keeps the price they pay, and people already told of a new one get a message that it stays. | `staff` | `write` | `notices:send` |
| [`notice.start`](/reference/operations/notice/#noticestart) | Send the notices whose time has come, and change the rules whose day it is. The host's own cron; never called by an account. | `staff` | `write` | `notices:send` |
| [`notice.follow`](/reference/operations/notice/#noticefollow) | Record who a notice reached, write the new price of those who were told, and look again at those told later. The host's own cron; never called by an account. | `staff` | `write` | `notices:send` |
| [`me.notices.list`](/reference/operations/me/#menoticeslist) | What the business told you has changed in the last year, the newest first: hours, rules, your price. Read-only. | `customer` | `read` | `records:read` |
| [`me.notices.open`](/reference/operations/me/#menoticesopen) | Read one thing the business told you has changed. Opening it is remembered, so the business does not send it to you again. | `customer` | `write` | `records:read` |
