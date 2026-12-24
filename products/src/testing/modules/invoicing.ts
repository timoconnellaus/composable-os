import { expect } from "vitest";
import { type Journey, person } from "./journey.ts";

/** An invoice is written, and waits to be sent. */
export const invoicing: Journey = async ({ admin }) => {
  await admin.call("order.settings.update", { currency: "AUD" });
  const invoice = await admin.call<{ id: string }>("invoice.create", {
    billTo: { personId: await person(admin, "Ines") },
    lines: [{ description: "Call-out", quantity: 1, unitPrice: 12000 }],
  });
  const waiting = await admin.call("x.invoicing.invoices", { tab: "toSend" });
  expect(JSON.stringify(waiting)).toContain(invoice.id);
  expect(JSON.stringify(await admin.call("x.invoicing.invoice", { id: invoice.id }))).toContain(
    "Call-out",
  );
};
