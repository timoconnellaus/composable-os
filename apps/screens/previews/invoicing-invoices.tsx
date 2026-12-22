import {
  createInvoicingHooks,
  INVOICING_HOOKS_CALL,
  type InvoicingOperations,
} from "@composable-os/pack-invoicing/client";
import { Invoices } from "../../../packs/invoicing/blocks/invoicing-invoices/invoices.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { draft, toSend } from "./data/invoicing.ts";

const invoicing = createInvoicingHooks(
  react,
  fakeClient<InvoicingOperations>(INVOICING_HOOKS_CALL, {
    "x.invoicing.invoices": { items: toSend, nextCursor: null },
    "x.invoicing.invoice": draft,
  }),
);

export const width = 1024;

export default function Preview() {
  return <Invoices invoicing={invoicing} locale="en-GB" today="2026-12-08" />;
}
