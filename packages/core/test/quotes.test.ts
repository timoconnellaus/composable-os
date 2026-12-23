// Stage 35 step 6 (ADR 0736): a quote sent with its link's token, accepted or declined by it as the
// quote's customer, withdrawn, revised and expired, and the deposit invoice its acceptance issues.
// Against the real host and its triggers.
//
// The proofs the build was asked for:
//   (a) only the token's hash is kept, and the token is in no answer or audit row;
//   (b) a wrong token, another quote's, and a quote that can no longer be decided write nothing;
//   (c) the acceptance is the customer's own by the link, with the quote as its context;
//   (d) staff, an AI, an MCP client and an extension cannot accept or decline.

import { jsonColumn } from "@composable-os/db";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "../src/digest.ts";
import {
  type ActingUser,
  type Actor,
  type InvocationContext,
  PendingApprovalError,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";

const GST = { key: "gst", label: "GST", rate: 1000, retired: false };
const TODAY = new Date().toISOString().slice(0, 10);
const DAY = 86_400_000;

let admin: ActingUser;
let personId: string;
let personEmail: string;
let orgId: string;
let contactId: string;
let terms: { id: string; versionId: string };

interface Quote {
  id: string;
  number: string | null;
  state: string;
  total: number;
  taxTotal: number;
  validUntil: string | null;
  version: number;
  replacesQuoteId: string | null;
  billTo: { printed: { name: string | null; email: string | null } | null };
  acceptanceId?: string | null;
}

const staff = (user = admin) => context(user);

/** A draft quote to the fixture Person: 10 hours at $90.00 plus GST, and $100.00 of materials. */
function draft(extra: Record<string, unknown> = {}, billTo: unknown = { personId }) {
  return run<Quote>(
    "quote.create",
    {
      billTo,
      title: "Bathroom",
      lines: [
        { description: "Labour", quantity: 10, unit: "hours", unitPrice: 9000 },
        { description: "Materials", quantity: 1, unitPrice: 10_000 },
      ],
      ...extra,
    },
    staff(),
  );
}

async function versionOf(id: string) {
  return (
    (await rawSql.first("SELECT version FROM core_quote WHERE id = ?", id)) as {
      version: number;
    }
  ).version;
}

/** Sends the quote and returns it with the link's token, caught as the host made it. */
async function send(id: string, ctx = staff()): Promise<{ quote: Quote; token: string }> {
  const made: Uint8Array[] = [];
  const real = crypto.getRandomValues.bind(crypto);
  const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation(((array: Uint8Array) => {
    const out = real(array);
    if (array instanceof Uint8Array && array.length === 32) made.push(new Uint8Array(array));
    return out;
  }) as typeof crypto.getRandomValues);
  try {
    const quote = await run<Quote>("quote.send", { id, version: await versionOf(id) }, ctx);
    const row = (await rawSql.first("SELECT token_hash FROM core_quote WHERE id = ?", id)) as {
      token_hash: string;
    };
    for (const bytes of made) {
      const token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
      if ((await sha256Hex(token)) === row.token_hash) return { quote, token };
    }
    throw new Error("the send's token was not found");
  } finally {
    spy.mockRestore();
  }
}

const accept = (
  quoteId: string,
  token: string,
  extra: Record<string, unknown> = {},
  ctx = outside(PUBLIC),
) =>
  run<{
    quoteId: string;
    state: string;
    acceptanceId: string;
    depositInvoice: { id: string; number: string | null; total: number } | null;
  }>(
    "quote.accept",
    { quoteId, token, versionId: terms.versionId, typedName: "Pat Customer", ...extra },
    ctx,
  );

const decline = (quoteId: string, token: string, reason?: string, ctx = outside(PUBLIC)) =>
  run<{ state: string }>("quote.decline", { quoteId, token, ...(reason ? { reason } : {}) }, ctx);

async function quoteRow(id: string) {
  return (await rawSql.first("SELECT * FROM core_quote WHERE id = ?", id)) as Record<
    string,
    unknown
  >;
}

async function acceptancesOf(person: string) {
  const results = await rawSql.all<Record<string, unknown>>(
    "SELECT * FROM core_agreement_acceptance WHERE person_id = ? ORDER BY accepted_at",
    person,
  );
  return results;
}

async function notices(quoteId: string, kind: string) {
  const results = await rawSql.all<{ user_id: string; title: string; body: string }>(
    "SELECT user_id, title, body FROM core_notifications WHERE dedupe_key = ?",
    `quote.${kind}:${quoteId}`,
  );
  return results;
}

beforeAll(async () => {
  admin = await createUser("admin");
  await run("order.settings.update", { currency: CURRENCY }, staff());
  await run(
    "invoice.settings.update",
    { taxRates: [GST], defaultTaxRate: "gst", amountsIncludeTax: false },
    staff(),
  );
  personEmail = `${unique("pat")}@example.com`;
  personId = (
    await run<{ id: string }>(
      "person.create",
      { givenName: "Pat", familyName: "Customer", emails: [{ email: personEmail }] },
      staff(),
    )
  ).id;
  contactId = (
    await run<{ id: string }>(
      "person.create",
      { givenName: "Casey", emails: [{ email: `${unique("casey")}@example.com` }] },
      staff(),
    )
  ).id;
  orgId = (
    await run<{ id: string }>("organisation.create", { name: unique("Fixture Co") }, staff())
  ).id;
  await run("affiliation.create", { personId: contactId, organisationId: orgId }, staff());
}, 120_000);

beforeEach(async () => {
  await setPreset("balanced");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("before the business publishes its quote terms", () => {
  it("a quote is not sent (no_wording)", async () => {
    const quote = await draft();
    const refused = await refusal(
      run("quote.send", { id: quote.id, version: quote.version }, staff()),
    );
    expect(refused.details).toMatchObject({ rule: "no_wording", point: "quote" });
    expect((await quoteRow(quote.id)).state).toBe("draft");
  });
});

describe("with the quote terms published at the quote point", () => {
  beforeAll(async () => {
    const call = (name: string, input: unknown) => run(name, input, staff());
    terms = await publishAgreement(call, "terms", { points: ["quote"], title: "Quote terms" });
  });

  describe("sending (criterion 1)", () => {
    it("numbers it, fixes the bill-to, keeps only the token's hash and logs `sent`", async () => {
      const before = (await rawSql.first(
        "SELECT next_number FROM core_document_counter WHERE series = 'quote'",
      )) as { next_number: number };
      const created = await draft();
      const { quote, token } = await send(created.id);
      expect(quote).toMatchObject({
        state: "sent",
        number: `Q-${String(before.next_number).padStart(4, "0")}`,
      });
      expect(quote.billTo.printed?.email).toBe(personEmail.toLowerCase());
      expect(quote.billTo.printed?.name).toContain("Pat");
      expect(quote.validUntil).not.toBeNull();
      const row = await quoteRow(quote.id);
      expect(row.token_hash).toBe(await sha256Hex(token));
      expect(JSON.stringify(row)).not.toContain(token);
      expect(JSON.stringify(quote)).not.toContain(token);
      const audit = await rawSql.all(
        "SELECT * FROM core_audit WHERE operation = 'quote.send' AND user_id = ?",
        admin.id,
      );
      expect(JSON.stringify(audit)).not.toContain(token);
      const events = await rawSql.all(
        "SELECT document_kind, event, amount FROM core_invoice_event WHERE document_id = ?",
        quote.id,
      );
      expect(events).toEqual([{ document_kind: "quote", event: "sent", amount: quote.total }]);
    });

    it("is refused for a sent quote and without lines", async () => {
      const { quote } = await send((await draft()).id);
      expect(
        (await refusal(run("quote.send", { id: quote.id, version: quote.version }, staff())))
          .details.rule,
      ).toBe("document_immutable");
      const empty = await run<Quote>("quote.create", { billTo: { personId } }, staff());
      expect(
        (await refusal(run("quote.send", { id: empty.id, version: empty.version }, staff())))
          .details.rule,
      ).toBe("no_lines");
    });

    it("an AI's send waits for a person", async () => {
      const quote = await draft();
      await expect(
        run(
          "quote.send",
          { id: quote.id, version: quote.version },
          context(admin, {
            actor: "assistant",
            origin: { surface: "assistant", sessionId: "ath_q" },
          }),
        ),
      ).rejects.toBeInstanceOf(PendingApprovalError);
      expect((await quoteRow(quote.id)).state).toBe("draft");
    });
  });

  describe("accepting by the link (criteria 2 and 5)", () => {
    it("is the customer's own, by the link, with the quote as its context", async () => {
      const { quote, token } = await send((await draft()).id);
      const before = (await acceptancesOf(personId)).length;
      const done = await accept(quote.id, token);
      expect(done).toMatchObject({ quoteId: quote.id, state: "accepted", depositInvoice: null });
      const rows = await acceptancesOf(personId);
      expect(rows.length).toBe(before + 1);
      const row = rows.find((r) => r.id === done.acceptanceId) as Record<string, unknown>;
      expect(row).toMatchObject({
        by: "self",
        channel: "link",
        account_id: null,
        email: personEmail.toLowerCase(),
        how: "typed",
        typed_name: "Pat Customer",
        document_id: terms.id,
      });
      const context = jsonColumn(row.context as string) as {
        quote: { number: string; total: number; lines: unknown[] };
      };
      expect(context.quote).toMatchObject({ number: quote.number, total: quote.total });
      expect(context.quote.lines).toHaveLength(2);
      const version = (await rawSql.first(
        "SELECT hash FROM core_agreement_version WHERE id = ?",
        terms.versionId,
      )) as { hash: string };
      expect(row.shown_hash).toBe(await sha256Hex(`${version.hash}\n${row.context}`));
      expect(await quoteRow(quote.id)).toMatchObject({
        state: "accepted",
        acceptance_id: done.acceptanceId,
      });
      // The copy is queued, and staff are told.
      expect(
        await rawSql.first(
          "SELECT state FROM core_agreement_copy WHERE acceptance_id = ?",
          done.acceptanceId,
        ),
      ).toEqual({ state: "queued" });
      expect((await notices(quote.id, "accepted")).map((n) => n.user_id)).toContain(admin.id);
    });

    it("an organisation's quote is accepted for its contact", async () => {
      const { quote, token } = await send(
        (await draft({}, { personId: contactId, organisationId: orgId })).id,
      );
      const done = await accept(quote.id, token);
      const row = (await acceptancesOf(contactId)).find((r) => r.id === done.acceptanceId);
      expect(row).toMatchObject({ by: "self", channel: "link", person_id: contactId });
    });

    it("issues the deposit invoice in the acceptance's batch, its tax the quote's in proportion", async () => {
      // $900 labour + $100 materials, plus GST: $1,100.00, of which $100.00 tax. 25% deposit.
      const { quote, token } = await send(
        (await draft({ deposit: { kind: "percent", value: 2500 } })).id,
      );
      expect(quote.total).toBe(110_000);
      const done = await accept(quote.id, token);
      expect(done.depositInvoice).toMatchObject({ total: 27_500 });
      expect(done.depositInvoice?.number).toMatch(/^INV-/);
      const invoice = await run<{
        kind: string;
        state: string;
        quoteId: string;
        total: number;
        taxTotal: number;
        orderId: string;
      }>("invoice.get", { id: done.depositInvoice?.id }, staff());
      expect(invoice).toMatchObject({
        kind: "deposit",
        state: "issued",
        quoteId: quote.id,
        total: 27_500,
        taxTotal: 2500,
      });
      expect(invoice.orderId).toBeTruthy();
    });

    it("a quote with an untaxed line gives the deposit invoice a GST line and an untaxed one", async () => {
      // $900.00 labour plus GST ($990.00) and $100.00 untaxed: $1,090.00, of which $90.00 tax.
      // 25% deposit: $247.50 at GST ($22.50 tax) and $25.00 untaxed, $272.50 with $22.50 tax.
      const { quote, token } = await send(
        (
          await draft({
            deposit: { kind: "percent", value: 2500 },
            lines: [
              { description: "Labour", quantity: 10, unit: "hours", unitPrice: 9000 },
              { description: "Permit", quantity: 1, unitPrice: 10_000, taxRate: null },
            ],
          })
        ).id,
      );
      expect(quote).toMatchObject({ total: 109_000, taxTotal: 9000 });
      const done = await accept(quote.id, token);
      expect(done.depositInvoice).toMatchObject({ total: 27_250 });
      const invoice = await run<{
        kind: string;
        state: string;
        total: number;
        taxTotal: number;
        lines: {
          taxRate: { key: string; rate: number } | null;
          net: number;
          tax: number;
          total: number;
        }[];
      }>("invoice.get", { id: done.depositInvoice?.id }, staff());
      expect(invoice).toMatchObject({
        kind: "deposit",
        state: "issued",
        total: 27_250,
        taxTotal: 2250,
      });
      expect(
        invoice.lines.map((l) => ({
          rate: l.taxRate?.key ?? null,
          net: l.net,
          tax: l.tax,
          total: l.total,
        })),
      ).toEqual([
        { rate: "gst", net: 22_500, tax: 2250, total: 24_750 },
        { rate: null, net: 2500, tax: 0, total: 2500 },
      ]);
    });

    describe("when the quote terms are signed by drawing", () => {
      let drawn: { id: string; versionId: string };
      const SIGNATURE = {
        width: 1000,
        height: 400,
        strokes: [
          [
            [100, 200],
            [200, 100],
            [300, 300],
            [400, 100],
          ],
        ],
      };

      beforeAll(async () => {
        const call = (name: string, input: unknown) => run(name, input, staff());
        drawn = await publishAgreement(call, "terms", {
          points: ["quote"],
          title: "Quote terms, signed",
          how: "drawn",
        });
      });

      afterAll(async () => {
        await run("agreement.detach", { documentId: drawn.id, points: ["quote"] }, staff());
      });

      it("a typed name alone is refused and writes nothing; with strokes it is drawn, signed", async () => {
        const { quote, token } = await send((await draft()).id);
        const before = (await acceptancesOf(personId)).length;
        const refused = await refusal(accept(quote.id, token, { versionId: drawn.versionId }));
        expect(refused.details).toMatchObject({ rule: "agreement_signature" });
        expect(await quoteRow(quote.id)).toMatchObject({ state: "sent", acceptance_id: null });
        expect((await acceptancesOf(personId)).length).toBe(before);

        const done = await accept(quote.id, token, {
          versionId: drawn.versionId,
          signature: SIGNATURE,
        });
        expect(done.state).toBe("accepted");
        const row = (await acceptancesOf(personId)).find((r) => r.id === done.acceptanceId);
        expect(row).toMatchObject({
          by: "self",
          channel: "link",
          how: "drawn",
          typed_name: "Pat Customer",
          document_id: drawn.id,
        });
        const signed = (await rawSql.first(
          "SELECT strokes FROM core_agreement_signature WHERE acceptance_id = ?",
          done.acceptanceId,
        )) as { strokes: string } | null;
        expect(jsonColumn(signed?.strokes ?? "null")).toMatchObject({
          strokes: SIGNATURE.strokes,
        });
      });
    });
  });

  describe("what the link cannot decide (criterion 3)", () => {
    it("a wrong token, another quote's token and a decided quote write nothing", async () => {
      const first = await send((await draft()).id);
      const second = await send((await draft()).id);
      const before = (await acceptancesOf(personId)).length;
      for (const [id, token] of [
        [first.quote.id, "0".repeat(64)],
        [first.quote.id, second.token],
        ["qt_missing", first.token],
      ] as const) {
        expect((await refusal(accept(id, token))).code).toBe("not_found");
        expect((await refusal(decline(id, token))).code).toBe("not_found");
      }
      expect((await quoteRow(first.quote.id)).state).toBe("sent");
      await decline(first.quote.id, first.token, "Too dear");
      expect((await refusal(accept(first.quote.id, first.token))).code).toBe("not_found");
      await accept(second.quote.id, second.token);
      expect((await refusal(decline(second.quote.id, second.token))).code).toBe("not_found");
      expect((await refusal(accept(second.quote.id, second.token))).code).toBe("not_found");
      expect((await acceptancesOf(personId)).length).toBe(before + 1);
    });

    it("a quote past valid-until is refused as expired, and nothing is written", async () => {
      const { quote, token } = await send((await draft({ validUntil: TODAY })).id);
      const later = { clock: () => new Date(Date.now() + 3 * DAY) };
      const before = (await acceptancesOf(personId)).length;
      expect((await refusal(accept(quote.id, token, {}, outside(PUBLIC, later)))).details).toEqual({
        rule: "quote_expired",
      });
      expect(
        (await refusal(decline(quote.id, token, undefined, outside(PUBLIC, later)))).details,
      ).toEqual({ rule: "quote_expired" });
      expect((await quoteRow(quote.id)).state).toBe("sent");
      expect((await acceptancesOf(personId)).length).toBe(before);
    });
  });

  it("declining keeps the reason and tells staff (criterion 4)", async () => {
    const { quote, token } = await send((await draft()).id);
    expect(await decline(quote.id, token, "We went with someone else")).toMatchObject({
      state: "declined",
    });
    expect(await quoteRow(quote.id)).toMatchObject({
      state: "declined",
      decline_reason: "We went with someone else",
    });
    const told = await notices(quote.id, "declined");
    expect(told.map((n) => n.user_id)).toContain(admin.id);
    expect(told[0]?.body).toContain("We went with someone else");
  });

  // The journey signals a pipeline waits for (stage 104 step 18, ADR 0802).
  it("being sent, accepted and declined are each the person's own signal", async () => {
    const who = (
      await run<{ id: string }>(
        "person.create",
        { givenName: "Sam", emails: [{ email: `${unique("sam")}@example.com` }] },
        staff(),
      )
    ).id;
    const signals = async () =>
      Object.fromEntries(
        (
          await rawSql.all<{ signal: string; object_type: string; record_id: string }>(
            "SELECT signal, object_type, record_id FROM core_person_signal WHERE person_id = ?",
            who,
          )
        ).map((row) => [row.signal, `${row.object_type}:${row.record_id}`]),
      );
    const made = await draft({}, { personId: who });
    expect(await signals()).toEqual({});
    const first = await send(made.id);
    expect(await signals()).toEqual({ "quote.sent": `quote:${first.quote.id}` });
    await decline(first.quote.id, first.token);
    const second = await send((await draft({}, { personId: who })).id);
    await accept(second.quote.id, second.token);
    expect(await signals()).toEqual({
      "quote.sent": `quote:${second.quote.id}`,
      "quote.declined": `quote:${first.quote.id}`,
      "quote.accepted": `quote:${second.quote.id}`,
    });
    const third = await send((await draft({}, { personId: who })).id);
    // Replaced by a revised one: the new quote's own signal is all there is to say.
    const revised = await run<Quote>("quote.reviseAs", { id: third.quote.id }, staff());
    const fourth = await send(revised.id);
    expect(await signals()).not.toHaveProperty("quote.withdrawn");
    await run("quote.withdraw", { id: fourth.quote.id }, staff());
    expect(await signals()).toMatchObject({
      "quote.sent": `quote:${fourth.quote.id}`,
      "quote.withdrawn": `quote:${fourth.quote.id}`,
    });
  });

  it("the signals are listed beside the packs' own", async () => {
    const listed = await run<{ items: { id: string; label: string }[] }>(
      "journey.signals",
      {},
      staff(),
    );
    const ids = listed.items.map((item) => item.id);
    for (const id of ["quote.sent", "quote.accepted", "quote.declined", "invoice.paid"]) {
      expect(ids).toContain(id);
    }
  });

  describe("withdraw and revise (criterion 6)", () => {
    it("a withdrawn quote's token decides nothing", async () => {
      const { quote, token } = await send((await draft()).id);
      const withdrawn = await run<Quote>(
        "quote.withdraw",
        { id: quote.id, reason: "Priced wrong" },
        staff(),
      );
      expect(withdrawn.state).toBe("withdrawn");
      expect((await refusal(accept(quote.id, token))).code).toBe("not_found");
      expect((await refusal(decline(quote.id, token))).code).toBe("not_found");
    });

    it("sending a revision gives a new number naming the old and withdraws the old", async () => {
      const old = await send((await draft()).id);
      const revision = await run<Quote>("quote.reviseAs", { id: old.quote.id }, staff());
      expect(revision).toMatchObject({
        state: "draft",
        number: null,
        replacesQuoteId: old.quote.id,
      });
      // Until the revision is sent, the old one stands.
      expect((await quoteRow(old.quote.id)).state).toBe("sent");
      const sent = await send(revision.id);
      expect(sent.quote.number).not.toBe(old.quote.number);
      expect(sent.quote.replacesQuoteId).toBe(old.quote.id);
      expect((await quoteRow(old.quote.id)).state).toBe("withdrawn");
      expect((await refusal(accept(old.quote.id, old.token))).code).toBe("not_found");
      expect((await accept(sent.quote.id, sent.token)).state).toBe("accepted");
    });

    it("a revision of a quote accepted meanwhile is not sent", async () => {
      const old = await send((await draft()).id);
      const revision = await run<Quote>("quote.reviseAs", { id: old.quote.id }, staff());
      await accept(old.quote.id, old.token);
      const refused = await refusal(
        run("quote.send", { id: revision.id, version: revision.version }, staff()),
      );
      expect(refused.details.rule).toBe("replaced_accepted");
      expect((await quoteRow(revision.id)).state).toBe("draft");
    });
  });

  it("quote.expireDue expires every sent quote past valid-until, and no other (criterion 7)", async () => {
    const due = await send((await draft({ validUntil: TODAY })).id);
    const later = new Date(Date.now() + 40 * DAY);
    const notDue = await send(
      (await draft({ validUntil: new Date(Date.now() + 60 * DAY).toISOString().slice(0, 10) })).id,
    );
    const accepted = await send((await draft({ validUntil: TODAY })).id);
    await accept(accepted.quote.id, accepted.token);
    const result = await run<{ expired: string[] }>(
      "quote.expireDue",
      {},
      context(admin, {
        actor: "automation",
        origin: { surface: "system", automationId: "system.quotes" },
        clock: () => later,
      }),
    );
    expect(result.expired).toContain(due.quote.id);
    expect(result.expired).not.toContain(notDue.quote.id);
    expect((await quoteRow(due.quote.id)).state).toBe("expired");
    expect((await quoteRow(notDue.quote.id)).state).toBe("sent");
    expect((await quoteRow(accepted.quote.id)).state).toBe("accepted");
    expect((await refusal(accept(due.quote.id, due.token))).code).toBe("not_found");
  });

  describe("only the customer decides (criterion 8)", () => {
    const callers: { actor: Actor; origin: InvocationContext["origin"] }[] = [
      { actor: "assistant", origin: { surface: "assistant", sessionId: "ath_q" } },
      { actor: "mcp", origin: { surface: "mcp", clientId: "c", clientName: "T", sessionId: "s" } },
      { actor: "extension", origin: { surface: "extension", extensionId: "bookings" } },
      { actor: "human", origin: { surface: "ui" } },
    ];
    for (const caller of callers) {
      it(`${caller.actor === "human" ? "staff" : caller.actor} cannot accept or decline`, async () => {
        const { quote, token } = await send((await draft()).id);
        const ctx = context(admin, { actor: caller.actor, origin: caller.origin });
        expect((await refusal(accept(quote.id, token, {}, ctx as never))).code).toBe("forbidden");
        expect((await refusal(decline(quote.id, token, undefined, ctx as never))).code).toBe(
          "forbidden",
        );
        expect((await quoteRow(quote.id)).state).toBe("sent");
      });
    }
  });
});
