---
title: "Joining fees and late payments: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `owing.`, `charge.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`owing.settings.get`](/reference/operations/owing/#owingsettingsget) | What happens when a payment fails: the fee added to the next payment, and after how many days staff are told. When it stops bookings is person.hold.settings.get. Read-only. | `staff` | `read` | `records:read` |
| [`owing.settings.update`](/reference/operations/owing/#owingsettingsupdate) | Set the fee added to someone's next payment when one fails (null for none), and after how many days owed staff are told (null for never). A fee is for payments that fail from now on. Admins only, and only a human can call it. | `staff` | `write` | `settings:manage` |
| [`owing.get`](/reference/operations/owing/#owingget) | What someone owes now, and their next payments with every amount that waits for each, so nothing on a payment is a surprise. A signed-in customer reads their own; staff with subscriptions:manage give personId. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`owing.list`](/reference/operations/owing/#owinglist) | Everyone who owes money, the longest owed first: how much, since when, how often their card was tried, and the last message sent about it. Read-only. | `staff` | `read` | `subscriptions:manage` |
| [`owing.message`](/reference/operations/owing/#owingmessage) | The words of a message to someone who owes money, to start from and change. Read-only. | `staff` | `read` | `subscriptions:manage` |
| [`owing.send`](/reference/operations/owing/#owingsend) | Email someone who owes money, in your own words. A link to pay a failed payment is added after them. It goes within a minute, and not at all if they pay first. | `staff` | `write` | `subscriptions:manage` |
| [`owing.writeOff`](/reference/operations/owing/#owingwriteoff) | Stop asking for a payment that failed, with a reason: nothing is owed for it any more, so it stops nobody booking. The payment provider may still try the card until the plan ends there; if it is paid it is recorded as usual. An order is cancelled with order.cancel instead. | `staff` | `write` | `subscriptions:manage` |
| [`charge.add`](/reference/operations/charge/#chargeadd) | Add an amount to someone's next payment, as its own line: a late cancel, a lost key. They see it in their account before it is taken, and it can be taken off until then. Someone with no payment coming gets an order to pay instead. Give `occasion` when a rule adds it: the same occasion is never charged twice. | `staff` | `write` | `subscriptions:manage` |
| [`charge.remove`](/reference/operations/charge/#chargeremove) | Take an amount off someone's next payment before it is taken. Once it is on a payment it can't be: refund that payment's order instead. | `staff` | `write` | `subscriptions:manage` |
| [`charge.sweep`](/reference/operations/charge/#chargesweep) | The host's hourly step for amounts whose plan has ended: each moves to the person's next payment, or becomes an order to pay. The host's own cron only. | `staff` | `write` | `subscriptions:manage` |
