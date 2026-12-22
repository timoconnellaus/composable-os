---
title: "Invoicing: decisions"
sidebar:
  label: "Decisions"
  order: 90
editUrl: false
---

The decisions this pack rests on, as recorded in the repository's ADRs.

| ADR | Decision |
| --- | --- |
| [ADR 0660](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0660-pack-screens-in-the-admin.md) | Pack screens in the admin |
| [ADR 0730](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0730-quotes-invoices-and-credit-notes-as-core-records.md) | Quotes, invoices and credit notes as core records: numbering, immutability, retention, the document event log |
| [ADR 0731](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0731-an-invoice-is-an-order.md) | An invoice is an order: due, not expiring; its own adjustments; moved only through the invoice |
| [ADR 0733](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0733-recording-a-payment-on-an-invoice.md) | Recording a payment on an invoice: `invoices:payments`, restricted, human only, on the shared step |

The specification is stage 35's, [35-invoices-quotes.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/35-invoices-quotes.md).
