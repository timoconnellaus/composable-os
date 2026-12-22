// A quote and an invoice by email (stage 35 step 7, ADR 1630) through the real integration host
// and the fake provider's outbox, which decides it with the email-send gatekeeper's own rule:
//
// - `quote.send` and `invoice.send` write one email to the bill-to, applied at once as the
//   system's (no AI reads it: the outbound check never sees it), carrying the document;
// - every other caller with an `invoice` (a person, the assistant, MCP, an automation, the
//   host's orders mail) is refused, and nothing is queued.
// All text here is fixture text. Nothing here reaches a real address: the fake outbox keeps it.

import {
  type ActingUser,
  type InvocationContext,
  invokeByName,
  resolveChannelTarget,
  SYSTEM_USER,
} from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { fakeProviderStub } from "../src/connections/modules/fake.ts";
import { blobStore, integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { connectFake } from "./fake-connection.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";

const integrations = integrationRuntime(env);

function op<T>(
  user: ActingUser,
  name: string,
  input: unknown,
  extra: Partial<InvocationContext> = {},
) {
  const ctx: InvocationContext = {
    actor: "human",
    user,
    origin: { surface: "ui" },
    db,
    integrations,
    blobs: blobStore(env),
    extensionHost: host,
    ...extra,
  };
  return invokeByName(name, input, ctx) as Promise<T>;
}

interface Doc {
  id: string;
  number: string;
  state: string;
  version: number;
  email: { status: string; reason: string | null };
}

let admin: ActingUser;
let outbox: string;
let connectionId: string;
let target: { connectionId: string; resource: string };
let personId: string;
let personEmail: string;

const sentTo = async (to: string) =>
  (await fakeProviderStub(env, outbox).sent()).filter((m) => m.to.includes(to));

const lines = [{ description: "Fixture labour", quantity: 2, unit: "hours", unitPrice: 9000 }];

beforeAll(async () => {
  await setPreset("balanced");
  admin = await createAdmin();
  await op(admin, "integration.setVendor", { vendor: "fake", enabled: true });
  outbox = `${unique("documents")}@example.com`;
  connectionId = await connectFake((name, input) => op(admin, name, input), outbox);
  await op(admin, "connection.bindResource", {
    id: connectionId,
    url: `fake://outbox/${encodeURIComponent(outbox)}`,
  });
  await op(admin, "notification.updateDeliverySettings", { email: connectionId });
  const resolved = await resolveChannelTarget(db.query, "email", connectionId);
  if ("problem" in resolved) throw new Error(resolved.problem);
  target = resolved.target;
  await op(admin, "order.settings.update", { currency: "AUD" });
  personEmail = `${unique("customer")}@outside.test`;
  personId = (
    await op<{ id: string }>(admin, "person.create", {
      givenName: "Fixture",
      familyName: "Customer",
      emails: [{ email: personEmail }],
    })
  ).id;
  // The quote terms a quote is sent with (stage 35 step 6): fixture text.
  const terms = await op<{ id: string }>(admin, "agreement.create", {
    title: unique("Fixture quote terms"),
    kind: "terms",
  });
  const saved = await op<{ hash: string; rev: number }>(admin, "agreement.draft.save", {
    id: terms.id,
    body: { blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture text." }] }] },
    tickLabel: "I have read this fixture",
  });
  await op(admin, "agreement.publish", {
    documentId: terms.id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await op(admin, "agreement.attach", { documentId: terms.id, points: ["quote"] });
}, 120_000);

describe("the host's invoices mail, through the fake outbox", () => {
  it("quote.send writes one email with the quote attached, as the system's", async () => {
    const draft = await op<Doc>(admin, "quote.create", { billTo: { personId }, lines });
    const quote = await op<Doc>(admin, "quote.send", { id: draft.id, version: draft.version });
    expect(quote).toMatchObject({ state: "sent", email: { status: "sent", reason: null } });
    const sent = (await sentTo(personEmail)).filter((m) => m.subject.includes(quote.number));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.attachments).toEqual(["quote.pdf"]);
    expect(sent[0]?.text).toContain(`Here is quote ${quote.number}`);
    const audit = await rawSql.first<{ actor: string; user_id: string; origin: string }>(
      "SELECT actor, user_id, origin FROM core_audit WHERE operation = 'integration.outbound' AND CAST(input AS text) LIKE ? ORDER BY at DESC",
      "%fake.invoice%",
    );
    expect(audit).toMatchObject({ actor: "automation", user_id: SYSTEM_USER.id });
    expect(jsonColumn(audit?.origin ?? "{}")).toEqual({
      surface: "system",
      automationId: "system.invoices",
    });
  });

  it("invoice.send issues a draft and writes one email with the invoice attached", async () => {
    const draft = await op<Doc>(admin, "invoice.create", { billTo: { personId }, lines });
    const invoice = await op<Doc>(admin, "invoice.send", { id: draft.id, version: draft.version });
    expect(invoice).toMatchObject({ state: "sent", email: { status: "sent", reason: null } });
    const sent = (await sentTo(personEmail)).filter((m) => m.subject.includes(invoice.number));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.attachments).toEqual(["invoice.pdf"]);
  });

  it("an invoice is refused to every other caller, and to the host's orders mail", async () => {
    const message = (to: string) => ({
      to: [to],
      subject: "Fixture: invoice INV-9999",
      text: "Fixture text.",
      invoice: { kind: "invoice", summary: "Invoice INV-9999 to Fixture, $1.00" },
    });
    const callers: Partial<InvocationContext>[] = [
      {},
      { actor: "mcp", origin: { surface: "mcp", sessionId: `cap_${unique("s")}`, clientId: "c" } },
      { actor: "assistant", origin: { surface: "assistant", sessionId: `ath_${unique("t")}` } },
      { actor: "automation", origin: { surface: "automation", automationId: "aut_x" } },
    ];
    for (const extra of callers) {
      const to = `${unique("victim")}@outside.test`;
      await expect(
        op(
          admin,
          "integration.call",
          { connectionId, resource: "OUTBOX", method: "send", args: [message(to)] },
          extra,
        ),
        JSON.stringify(extra),
      ).rejects.toThrow(/invoice is attached only by the host/);
      expect(await sentTo(to)).toEqual([]);
    }
    const to = `${unique("victim")}@outside.test`;
    await expect(
      integrations.callAsHost?.({
        connectionId: target.connectionId,
        resource: target.resource,
        method: "send",
        args: [message(to)],
        purpose: "orders",
      }),
    ).rejects.toThrow(/invoice is attached only by the host/);
    expect(await sentTo(to)).toEqual([]);
  });
});
