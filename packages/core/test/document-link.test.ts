// Stage 35 step 8 (ADR 1640): the customer's page for a quote and an invoice, by its emailed link,
// with no account. Against the real host and its triggers.
//
// The proofs the build was asked for:
//   (a) a link cannot be guessed: a wrong token, another document's token and a malformed one are
//       one answer, and only a hash is kept;
//   (b) a link expires and can be withdrawn;
//   (c) a link shows one customer's document only, and nothing of who they are in the host;
//   (d) an accept and a payment cannot happen twice.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sha256Hex } from "../src/digest.ts";
import { type ActingUser, type InvocationContext, memoryEventSink } from "../src/index.ts";
import { documentLinkUrl, newInvoiceLink, newQuoteLink } from "../src/invoices/links.ts";
import { defineOperation } from "../src/operation.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const GST = { key: "gst", label: "GST", rate: 1000, retired: false };
const RETURN = "https://shop.example.com/invoice/back";
const DAY = 86_400_000;

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { gw, runtime, providerPays } = payments;

let admin: ActingUser;
let personId: string;
let terms: { id: string; versionId: string };

const staff = (extra: Partial<InvocationContext> = {}) =>
  context(admin, { integrations: runtime, events, ...extra });
const guest = () => outside(PUBLIC, { integrations: runtime, events });

interface Doc {
  id: string;
  number: string | null;
  state: string;
  total: number;
  version: number;
  orderId?: string | null;
}

/** Runs `fn` and returns the 32-byte tokens the host made meanwhile, as hex. */
async function catching<T>(fn: () => Promise<T>): Promise<{ out: T; tokens: string[] }> {
  const made: string[] = [];
  const real = crypto.getRandomValues.bind(crypto);
  const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation(((array: Uint8Array) => {
    const out = real(array);
    if (array instanceof Uint8Array && array.length === 32) {
      made.push([...array].map((b) => b.toString(16).padStart(2, "0")).join(""));
    }
    return out;
  }) as typeof crypto.getRandomValues);
  try {
    return { out: await fn(), tokens: made };
  } finally {
    spy.mockRestore();
  }
}

const lines = [
  { description: "Labour", quantity: 10, unit: "hours", unitPrice: 9000 },
  { description: "Materials", quantity: 1, unitPrice: 10_000 },
];

/** A sent quote to the fixture Person ($1,100.00 with GST) and its link's token. */
async function sentQuote(extra: Record<string, unknown> = {}) {
  const draft = await run<Doc>(
    "quote.create",
    { billTo: { personId }, title: "Bathroom", notes: "Two days in the house.", lines, ...extra },
    staff(),
  );
  const { out, tokens } = await catching(() =>
    run<Doc>("quote.send", { id: draft.id, version: draft.version }, staff()),
  );
  const row = (await rawSql.first("SELECT token_hash FROM core_quote WHERE id = ?", draft.id)) as {
    token_hash: string;
  };
  for (const token of tokens) {
    if ((await sha256Hex(token)) === row.token_hash) return { quote: out, token };
  }
  throw new Error("the send's token was not found");
}

/** What S6's email will do: a new link to an issued invoice, made in a staff operation's batch. */
const linkFixture = defineOperation({
  name: "fixture.invoiceLink",
  description: "Fixture: makes a new link to an invoice, as the email that sends it will.",
  input: (await import("zod")).z.object({ id: (await import("zod")).z.string() }),
  output: (await import("zod")).z.object({ token: (await import("zod")).z.string() }),
  permission: "invoices:send",
  risk: "write",
  async handler(input, ctx) {
    return {
      token: input.id.startsWith("qt_")
        ? await newQuoteLink(ctx, input.id)
        : await newInvoiceLink(ctx, input.id),
    };
  },
});

async function invoiceLink(id: string): Promise<string> {
  const { createInvoker, createRegistry } = await import("../src/index.ts");
  const invoker = createInvoker(createRegistry([linkFixture]));
  return ((await invoker.invoke("fixture.invoiceLink", { id }, staff())) as { token: string })
    .token;
}

/** An issued invoice to the fixture Person ($1,100.00 with GST). */
async function issued(extra: Record<string, unknown> = {}) {
  const draft = await run<Doc>(
    "invoice.create",
    { billTo: { personId }, title: "Bathroom", lines, ...extra },
    staff(),
  );
  return run<Doc>("invoice.issue", { id: draft.id, version: draft.version }, staff());
}

const view = (quoteId: string, token: string) =>
  run<Record<string, unknown> & { depositInvoice: { id: string } | null }>(
    "quote.view",
    { quoteId, token },
    guest(),
  );
const viewInvoice = (id: string, token: string, quoteId?: string) =>
  run<Record<string, unknown> & { money: { paid: number; balance: number } }>(
    "invoice.view",
    { id, token, ...(quoteId ? { quoteId } : {}) },
    guest(),
  );
const pay = (id: string, token: string, extra: Record<string, unknown> = {}) =>
  run<{ url: string; amount: number }>(
    "invoice.checkout",
    { id, token, returnUrl: RETURN, ...extra },
    guest(),
  );
const accept = (quoteId: string, token: string) =>
  run<{ depositInvoice: { id: string } | null }>(
    "quote.accept",
    { quoteId, token, versionId: terms.versionId, typedName: "Pat Customer" },
    guest(),
  );

const notFound = async (call: Promise<unknown>) =>
  expect((await refusal(call)).code).toBe("not_found");

beforeAll(async () => {
  admin = await createUser("admin");
  events = memoryEventSink();
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://shop.example.com"], minPartPayment: 1000 },
    context(admin),
  );
  await run(
    "invoice.settings.update",
    {
      taxRates: [GST],
      defaultTaxRate: "gst",
      amountsIncludeTax: false,
      business: {
        legalName: "Fixture Trades Pty",
        addressLines: ["1 Example Street"],
        taxNumber: "00 000 000 000",
        taxNumberLabel: "Tax number",
      },
      bank: [{ label: "Account", value: "000-000 00000000" }],
    },
    context(admin),
  );
  personId = (
    await run<{ id: string }>(
      "person.create",
      {
        givenName: "Pat",
        familyName: "Customer",
        emails: [{ email: `${unique("pat")}@example.com` }],
      },
      context(admin),
    )
  ).id;
  terms = await publishAgreement((name, input) => run(name, input, context(admin)), "terms", {
    points: ["quote"],
    title: "Quote terms",
  });
  await payments.connect(admin.id);
}, 120_000);

beforeEach(async () => {
  events = memoryEventSink();
  await setPreset("balanced");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the link's address", () => {
  it("is the page on the host's own address, as the guest order page", () => {
    expect(documentLinkUrl("https://app.example.com/", "quote", "qt_1", "ab")).toBe(
      "https://app.example.com/quote/qt_1?token=ab",
    );
    expect(documentLinkUrl("https://app.example.com", "invoice", "inv_1", "ab")).toBe(
      "https://app.example.com/invoice/inv_1?token=ab",
    );
  });
});

describe("a quote by its link", () => {
  it("shows the quote as sent, its terms and the business, and nothing of who the customer is in the host", async () => {
    const { quote, token } = await sentQuote({ deposit: { kind: "percent", value: 2500 } });
    const seen = await view(quote.id, token);
    expect(seen).toMatchObject({
      id: quote.id,
      number: quote.number,
      state: "sent",
      canDecide: true,
      total: 110_000,
      taxTotal: 10_000,
      notes: "Two days in the house.",
      deposit: { kind: "percent", amount: 27_500 },
      depositInvoice: null,
      payOnline: true,
      business: { name: "Fixture Trades Pty", bank: [{ label: "Account" }] },
    });
    expect(seen.lines).toHaveLength(2);
    expect((seen.terms as { id: string }[]).map((t) => t.id)).toEqual([terms.versionId]);
    const text = JSON.stringify(seen);
    expect(text).not.toContain(personId);
    expect(text).not.toContain("@example.com");
    expect(text).not.toContain(token);
  });

  it("a wrong token, another quote's token and a malformed one are one answer (a)", async () => {
    const one = await sentQuote();
    const other = await sentQuote();
    await notFound(view(one.quote.id, other.token));
    await notFound(view(one.quote.id, "0".repeat(64)));
    await notFound(view(one.quote.id, "not-a-token"));
    await notFound(view("qt_nothing", one.token));
  });

  it("a withdrawn quote's link opens nothing (b)", async () => {
    const { quote, token } = await sentQuote();
    const row = (await rawSql.first("SELECT version FROM core_quote WHERE id = ?", quote.id)) as {
      version: number;
    };
    await run("quote.withdraw", { id: quote.id, version: row.version }, staff());
    await notFound(view(quote.id, token));
  });

  it("past its valid-until it reads as lapsed and cannot be decided; 90 days on it opens nothing (b)", async () => {
    // A quote is good for 30 days by default.
    const { quote, token } = await sentQuote();
    const later = (days: number) =>
      outside(PUBLIC, { clock: () => new Date(Date.now() + days * DAY) });
    const input = { quoteId: quote.id, token };
    expect(await run("quote.view", input, later(32))).toMatchObject({
      state: "expired",
      canDecide: false,
      terms: [],
    });
    const refused = await refusal(
      run(
        "quote.accept",
        { ...input, versionId: terms.versionId, typedName: "Pat Customer" },
        later(32),
      ),
    );
    expect(refused.details).toMatchObject({ rule: "quote_expired" });
    await notFound(run("quote.view", input, later(125)));
  });

  it("is accepted once: the second accept writes nothing, and the page then shows the deposit invoice (d)", async () => {
    const { quote, token } = await sentQuote({ deposit: { kind: "percent", value: 2500 } });
    const done = await accept(quote.id, token);
    await notFound(accept(quote.id, token));
    const invoices = await rawSql.all("SELECT id FROM core_invoice WHERE quote_id = ?", quote.id);
    expect(invoices).toHaveLength(1);
    const seen = await view(quote.id, token);
    expect(seen).toMatchObject({
      state: "accepted",
      canDecide: false,
      terms: [],
      depositInvoice: {
        id: done.depositInvoice?.id,
        total: 27_500,
        money: { paid: 0, balance: 27_500 },
      },
    });
  });

  it("emailed again it has a second link: both open and decide it, neither opens another quote, and it is accepted once", async () => {
    const { quote, token } = await sentQuote();
    const other = await sentQuote();
    const again = await invoiceLink(quote.id);
    expect(again).not.toBe(token);
    expect(await view(quote.id, again)).toMatchObject({ id: quote.id, canDecide: true });
    await view(quote.id, token);
    await notFound(view(other.quote.id, again));
    await accept(quote.id, again);
    await notFound(accept(quote.id, token));
    expect(await view(quote.id, token)).toMatchObject({ state: "accepted" });
    // A decided quote is not sent again.
    expect((await refusal(invoiceLink(quote.id))).details).toMatchObject({
      rule: "quote_not_sent",
    });
  });

  it("its token opens its own deposit invoice and no other invoice (c)", async () => {
    const { quote, token } = await sentQuote({ deposit: { kind: "percent", value: 2500 } });
    const done = await accept(quote.id, token);
    const deposit = done.depositInvoice?.id as string;
    expect(await viewInvoice(deposit, token, quote.id)).toMatchObject({
      kind: "deposit",
      total: 27_500,
      quote: { number: quote.number },
      money: { balance: 27_500 },
    });
    // Not as one of the invoice's own links, and not for another invoice.
    await notFound(viewInvoice(deposit, token));
    const other = await issued();
    await notFound(viewInvoice(other.id, token, quote.id));
    // Another accepted quote's token does not open this deposit invoice.
    const second = await sentQuote({ deposit: { kind: "percent", value: 2500 } });
    await accept(second.quote.id, second.token);
    await notFound(viewInvoice(deposit, second.token, second.quote.id));
    await notFound(viewInvoice(deposit, second.token, quote.id));
  });
});

describe("an invoice by its link", () => {
  it("keeps only the token's hash, and each link opens that invoice only (a, c)", async () => {
    const invoice = await issued();
    const other = await issued();
    const token = await invoiceLink(invoice.id);
    const rows = await rawSql.all<{ token_hash: string }>(
      "SELECT token_hash FROM core_record_link WHERE record_id = ?",
      invoice.id,
    );
    expect(rows.map((r) => r.token_hash)).toEqual([await sha256Hex(token)]);
    const seen = await viewInvoice(invoice.id, token);
    expect(seen).toMatchObject({
      id: invoice.id,
      number: invoice.number,
      state: "issued",
      total: 110_000,
      money: { paid: 0, balance: 110_000 },
      payOnline: true,
      business: { name: "Fixture Trades Pty" },
    });
    const text = JSON.stringify(seen);
    expect(text).not.toContain(personId);
    expect(text).not.toContain("@example.com");
    expect(text).not.toContain(invoice.orderId as string);
    await notFound(viewInvoice(other.id, token));
    await notFound(viewInvoice(invoice.id, "f".repeat(64)));
    await notFound(pay(other.id, token));
  });

  it("a draft has no link, and a void invoice's link opens nothing", async () => {
    const draft = await run<Doc>("invoice.create", { billTo: { personId }, lines }, staff());
    expect((await refusal(invoiceLink(draft.id))).details).toMatchObject({
      rule: "invoice_not_issued",
    });
    const invoice = await issued();
    const token = await invoiceLink(invoice.id);
    await rawSql.run(
      "UPDATE core_invoice SET state = 'void', version = version + 1 WHERE id = ?",
      invoice.id,
    );
    await notFound(viewInvoice(invoice.id, token));
    await notFound(pay(invoice.id, token));
  });

  it("two emails make two links that both open it; withdrawing ends both; a new one works (b)", async () => {
    const invoice = await issued();
    const first = await invoiceLink(invoice.id);
    const second = await invoiceLink(invoice.id);
    expect(first).not.toBe(second);
    await viewInvoice(invoice.id, first);
    await viewInvoice(invoice.id, second);
    expect(await run("invoice.revokeLinks", { id: invoice.id }, staff())).toMatchObject({
      revoked: 2,
    });
    await notFound(viewInvoice(invoice.id, first));
    await notFound(viewInvoice(invoice.id, second));
    await notFound(pay(invoice.id, first));
    const third = await invoiceLink(invoice.id);
    await viewInvoice(invoice.id, third);
  });

  it("keeps at most 20 live links, retiring the oldest", async () => {
    const invoice = await issued();
    const first = await invoiceLink(invoice.id);
    for (let i = 0; i < 20; i++) await invoiceLink(invoice.id);
    const live = (await rawSql.first(
      "SELECT count(*) AS n FROM core_record_link WHERE record_id = ? AND revoked_at IS NULL",
      invoice.id,
    )) as { n: number | string };
    expect(Number(live.n)).toBe(20);
    await notFound(viewInvoice(invoice.id, first));
  });

  it("is paid through the provider's page once: paid in full, a second checkout is refused (d)", async () => {
    const invoice = await issued();
    const token = await invoiceLink(invoice.id);
    const opened = await pay(invoice.id, token);
    expect(opened.amount).toBe(110_000);
    expect(gw.checkouts.at(-1)).toMatchObject({ orderId: invoice.orderId, amount: 110_000 });
    // Coming back marks nothing paid: only the provider's confirmation does.
    expect((await viewInvoice(invoice.id, token)).money).toMatchObject({ paid: 0 });
    const { event } = await providerPays(invoice.orderId as string);
    expect(await viewInvoice(invoice.id, token)).toMatchObject({
      state: "paid",
      money: { paid: 110_000, balance: 0 },
      payOnline: false,
    });
    // The same confirmation again changes nothing, and nothing more can be charged.
    await payments.deliver(event);
    expect((await viewInvoice(invoice.id, token)).money).toMatchObject({ paid: 110_000 });
    const before = gw.checkouts.length;
    expect((await refusal(pay(invoice.id, token))).code).not.toBe("not_found");
    expect(gw.checkouts).toHaveLength(before);
  });

  it("a part payment is refused unless the business allowed part payments", async () => {
    const invoice = await issued();
    const token = await invoiceLink(invoice.id);
    await refusal(pay(invoice.id, token, { amount: 5_000 }));
    expect(gw.checkouts.some((c) => c.orderId === invoice.orderId)).toBe(false);
  });

  it("90 days after it is paid the link opens nothing (b)", async () => {
    const invoice = await issued();
    const token = await invoiceLink(invoice.id);
    await pay(invoice.id, token);
    await providerPays(invoice.orderId as string);
    await viewInvoice(invoice.id, token);
    await notFound(
      run(
        "invoice.view",
        { id: invoice.id, token },
        outside(PUBLIC, { clock: () => new Date(Date.now() + 91 * DAY) }),
      ),
    );
  });

  it("a quote's deposit invoice is paid from the quote's link", async () => {
    const { quote, token } = await sentQuote({ deposit: { kind: "percent", value: 2500 } });
    const deposit = (await accept(quote.id, token)).depositInvoice?.id as string;
    const opened = await pay(deposit, token, { quoteId: quote.id });
    expect(opened.amount).toBe(27_500);
  });
});

describe("who may call", () => {
  it("staff do not withdraw links without invoices:send, and an AI opens no customer page", async () => {
    const invoice = await issued();
    const member = await createUser("member");
    expect(
      (await refusal(run("invoice.revokeLinks", { id: invoice.id }, context(member)))).code,
    ).toBe("forbidden");
    const { quote, token } = await sentQuote();
    await refusal(
      run(
        "quote.view",
        { quoteId: quote.id, token },
        context(admin, {
          actor: "assistant",
          origin: { surface: "assistant", sessionId: "ath_link" },
        }),
      ),
    );
  });
});
