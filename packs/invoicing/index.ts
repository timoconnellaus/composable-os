// Invoicing (stage 35 step 10): the staff screens over the host's invoices. A quote, an invoice
// and a credit note are core records with their own operations (ADR 0730); a screen in the admin
// is a shipped pack's (stage 47, ADR 0660). So this pack is the Invoices screen and the two reads
// it shows, and adds no rule and no object.
//
// Everything that is a rule is the host's (ADRs 0404, 0730 to 0735): a draft has no number, issuing
// numbers it and starts its order, an issued invoice never changes, tax is worked out on the
// document, and a payment taken another way is a person's own act with `invoices:payments`. The
// screen shows the host's answers and its refusals.
//
// Any product may list it: it names no kind of business, and it requires no other pack. Where its
// screen sits in a product's menu is the product's choice (the place key `money` is a suggestion).
//
// Not in this step, and named in docs/stages/35-invoices-quotes.md: the price list
// (`invoicing.item`), the editor, quotes, credit notes, the overdue list and the dashboards.
import { defineExtension } from "@composable-os/sdk";
import { invoice, invoices } from "./tools.ts";

export default defineExtension({
  id: "invoicing",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Invoicing",
  description:
    "Invoices to send, unpaid and paid: each opened as its sheet, issued or sent to the " +
    "customer, and marked paid when money arrives by transfer, cash, cheque or a card machine.",
  permissions: {
    operations: [
      "invoice.list",
      "invoice.get",
      "invoice.settings.get",
      "person.list",
      "organisation.list",
    ],
    modules: ["ops"],
  },
  objects: {},
  tools: { invoices, invoice },
  // The staff screen in the product's admin (stage 47, ADR 0660), for whoever may read records.
  // Its writes are the host's own operations, each held by its own permission: the screen shows
  // the host's refusal to someone who may read an invoice but not send it or record a payment.
  screens: {
    invoices: {
      label: "Invoices",
      block: "invoicing-invoices",
      export: "Invoices",
      width: "wide",
      skeleton: "table",
      place: { key: "money", order: 20 },
      opens: ["invoices", "invoice"],
    },
  },
});
