---
title: "Invoicing"
description: "The staff screens over the host's invoices, what is to send, unpaid and paid, with one invoice open as its sheet and a payment recorded when money arrives another way."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

The staff screens over the host's invoices, what is to send, unpaid and paid, with one invoice open as its sheet and a payment recorded when money arrives another way.


## What it is for

Invoicing is where staff work through the business's invoices. The Invoices screen has three
tabs: **To send** (drafts), **Unpaid** (issued, sent or part paid, with what is overdue first) and
**Paid**. Opening an invoice shows it as the sheet the customer gets. A draft is sent from there,
and an invoice that is owed takes a payment that arrived by bank transfer, cash, cheque or a card
machine.

It requires no other pack and names no kind of business: a gym and a trades business list the same
pack. Where its screen sits in a product's menu is the product's choice.

## Concepts

- **Invoice**: a core record of the host, not an object of this pack. A draft has no number;
  issuing gives it the next number of the series and starts its order.
- **Sheet**: one invoice as it prints: the business's details, whom it bills, its lines, the tax
  by rate, the total, and once issued what is paid and what is owed.
- **Recorded payment**: money received another way than the payment page, entered by a person
  who may record invoice payments. The host names that person on it.

## How the pieces fit

- The two tools, `invoices` and `invoice`, are reads. Each gathers what the screen shows from the
  host's `invoice.list`, `invoice.get` and `invoice.settings.get`, with the names of the people and
  organisations billed, as the staff account at the screen may read them.
- The writes are the host's own operations, called by the screen as the person at it:
  `invoice.issue`, `invoice.send` and `invoice.recordPayment`. Each has its own permission, and
  the screen shows the host's refusal to someone who may read an invoice and not send it.
- The screen offers "Send invoice to" a customer when the host has `invoice.send`, which issues a
  draft and emails it with its PDF. On a host without it the button issues the draft.
- Which unpaid invoices are overdue is worked out for the grouping from each due date and today's
  date. What is owed is always the host's figure.

## Main flows

- **Send a draft.** Open it on To send, read the sheet, press the Send button. The host numbers
  it, emails it, and the screen says what happened to the email.
- **Record a payment.** Open an invoice on Unpaid and press "Record a payment". The amount starts
  at what is owed; a smaller amount leaves the rest owed. The host refuses more than is owed, a day
  in the future, and an invoice that changed since it was read.
- **Find a paid invoice.** The Paid tab lists them, the latest first.

## What is built

- The Invoices screen (`invoicing-invoices`), for desks and phones: on a phone the open invoice is
  the page, with a way back to the list.
- The tools `x.invoicing.invoices` and `x.invoicing.invoice`.
- Not built here: the price list, the editor for a draft, quotes, credit notes and the dashboards.


## Reference

Generated from the code:

- [Data model](/packs/invoicing/data-model/)
- [Operations and tools](/packs/invoicing/tools/)
- [Permissions and roles](/packs/invoicing/permissions/)
- [Screens](/packs/invoicing/screens/)
- [Messages](/packs/invoicing/messages/)
- [Settings](/packs/invoicing/settings/)
- [Decisions](/packs/invoicing/decisions/)

The specification is stage 35's, [35-invoices-quotes.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/35-invoices-quotes.md).

This page is [invoicing/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/invoicing/docs/overview.md), written by hand beside the code.
