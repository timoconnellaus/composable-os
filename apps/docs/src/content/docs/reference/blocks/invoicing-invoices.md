---
title: "invoicing-invoices"
description: "The Invoices screen (stage 35 step 10), for staff: what is to send, unpaid and paid, one invoice open as its sheet beside the list (on a phone the open invoice is the page, with a way back), \"Send invoice to …\" on a draft and \"Record a payment\" on one that is owed."
editUrl: false
---

The Invoices screen (stage 35 step 10), for staff: what is to send, unpaid and paid, one invoice open as its sheet beside the list (on a phone the open invoice is the page, with a way back), "Send invoice to …" on a draft and "Record a payment" on one that is owed. It follows the mockups in .kim/mockups/quotes-and-invoices (final-invoice-to-send): a queue grouped by what holds each invoice up, and the sheet a customer gets. Every number on it is the host's. A write the viewer may not make is refused by the host, and the screen says so.

<img class="cos-screen" src="/screens/invoicing-invoices.png" alt="invoicing-invoices, drawn with dummy data" width="1024" height="997" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [invoicing](/packs/invoicing/screens/) |
| Add it | `cos add invoicing-invoices` |
| Files | `invoices.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-paper](/reference/blocks/ui-paper/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-tabs](/reference/blocks/ui-tabs/) |
| Packages | `@composable-os/pack-invoicing` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.invoicing.invoices`](/packs/invoicing/tools/#invoices)
- [`x.invoicing.invoice`](/packs/invoicing/tools/#invoice)
- [`invoice.issue`](/reference/operations/invoice/#invoiceissue)
- [`invoice.recordPayment`](/reference/operations/invoice/#invoicerecordpayment)

Source: [packs/invoicing/blocks/invoicing-invoices](https://github.com/timoconnellaus/composable-os/tree/main/packs/invoicing/blocks/invoicing-invoices).
