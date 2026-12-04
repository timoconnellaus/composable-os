// Factory item s35-6: stage 35 step 6, quotes and acceptance ("Step 6 in detail", amended
// 2026-12-04). Sending without the email (number, bill-to as printed, the link's token kept only
// as its hash, event `sent`), accepting and declining by the link's token as the quote's customer
// (`self`, channel `link`), withdraw, revise, the expiry sweep and the deposit invoice.
//
// The plain token goes only to host code inside `quote.send`, never into an answer. These tests
// recover it the way only a test can: they watch the 256 random bits the send draws and find the
// one whose SHA-256 (as every other token here, ADR 0428 and the feeds) is the hash kept on the
// quote's row.
import { env } from "cloudflare:workers";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createCrmDb } from "@composable-os/db";
import {
  type ActingUser,
  type Actor,
  type InvocationContext,
  PendingApprovalError,
  runQuotesDue,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const GST = { key: "gst", label: "GST", rate: 1000, retired: false };

let admin: ActingUser;
let personId: string;
let personEmail: string;
let givenName: string;
let orgId: string;
let terms: { id: string; versionId: string } | null = null;

interface Quote {
  id: string;
  state: string;
  number: string | null;
  total: number;
  taxTotal: number;
  version: number;
  replacesQuoteId: string | null;
  billTo: { printed: { name: string | null; email: string | null } | null };
  lines: { description: string }[];
}

const staff = (extra: Partial<InvocationContext> = {}) => context(admin, extra);

beforeAll(async () => {
  admin = await createUser("admin");
  await setPreset("balanced");
  givenName = unique("Quinn");
  personEmail = `${unique("quinn")}@example.com`;
  personId = (
    await run<{ id: string }>(
      "person.create",
      { givenName, familyName: "Fixture", emails: [{ email: personEmail }] },
      staff(),
    )
  ).id;
  orgId = (
    await run<{ id: string }>("organisation.create", { name: unique("Fixture Co") }, staff())
  ).id;
  await run("affiliation.create", { personId, organisationId: orgId }, staff());
  // Every quote and invoice is in the business's currency (step 2): set it, as the other quote and
  // invoice tests do.
  await run("order.settings.update", { currency: CURRENCY }, staff());
  // Fixture rates and details: not anyone's real ones.
  await run(
    "invoice.settings.update",
    {
      taxRates: [GST],
      defaultTaxRate: "gst",
      business: {
        legalName: "Fixture Studio Pty",
        addressLines: ["1 Example Street"],
        taxNumber: "00 000 000 000",
        taxNumberLabel: "Tax number",
      },
    },
    staff(),
  );
}, 120_000);

afterAll(() => {
  vi.restoreAllMocks();
});

/** The quote terms, published and attached at the `quote` point (once, after the no-terms test). */
async function quoteTerms() {
  if (!terms) {
    terms = await publishAgreement((name, input) => run(name, input, staff()), "terms", {
      points: ["quote"],
      how: "typed",
      title: unique("Fixture quote terms"),
      text: "Fixture quote terms: not a real document.",
    });
  }
  return terms;
}

/** A draft quote to the fixture Person: $100.00 of work plus 10% GST, $110.00 in all. */
function draft(extra: Record<string, unknown> = {}) {
  return run<Quote>(
    "quote.create",
    {
      billTo: { personId },
      taxMode: "exclusive",
      title: unique("Fixture deck repair"),
      validUntil: day(10),
      lines: [
        {
          description: unique("Fixture labour"),
          quantity: 1,
          unit: "each",
          unitPrice: 10_000,
          taxRate: "gst",
        },
      ],
      ...extra,
    },
    staff(),
  );
}

async function quoteRow(id: string) {
  return (await env.DB.prepare("SELECT * FROM core_quote WHERE id = ?").bind(id).first()) as Record<
    string,
    unknown
  >;
}

const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const toB64u = (b: Uint8Array) =>
  toB64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function digests(text: string): Promise<string[]> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [toHex(d), toB64u(d), toB64(d)];
}

interface Sent {
  quote: Quote;
  token: string;
  hashColumn: string;
  logs: string[];
}

/**
 * Sends `id` and recovers the plain token: one of the 256-bit values the call drew, whose SHA-256
 * is the only trace of it on the quote's row.
 */
async function send(id: string, ctx: InvocationContext = staff()): Promise<Sent> {
  const drawn: Uint8Array[] = [];
  const logs: string[] = [];
  const real = crypto.getRandomValues.bind(crypto);
  const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation(((array: ArrayBufferView) => {
    const out = real(array as never) as ArrayBufferView;
    if (out.byteLength === 32) {
      drawn.push(new Uint8Array(out.buffer.slice(out.byteOffset, out.byteOffset + 32)));
    }
    return out;
  }) as never);
  const keep =
    (level: string) =>
    (...args: unknown[]) =>
      logs.push(
        `${level} ${args
          .map((a) => {
            try {
              return typeof a === "string" ? a : JSON.stringify(a);
            } catch {
              return String(a);
            }
          })
          .join(" ")}`,
      );
  const consoles = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(keep(level)),
  );
  let quote: Quote;
  try {
    const version = (await quoteRow(id)).version as number;
    quote = await run<Quote>("quote.send", { id: id, version }, ctx);
  } finally {
    spy.mockRestore();
    for (const c of consoles) c.mockRestore();
  }
  const row = await quoteRow(id);
  const values = new Map(
    Object.entries(row).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
  for (const bytes of drawn) {
    for (const token of [toHex(bytes), toB64u(bytes), toB64(bytes)]) {
      for (const hash of await digests(token)) {
        for (const [column, value] of values) {
          if (value === hash) return { quote, token, hashColumn: column, logs };
        }
      }
    }
  }
  throw new Error("quote.send kept no SHA-256 hash of a 256-bit token on the quote's row");
}

async function sentQuote(extra: Record<string, unknown> = {}) {
  await quoteTerms();
  return send((await draft(extra)).id);
}

const accept = (
  quoteId: string,
  token: string,
  extra: Record<string, unknown> = {},
  ctx = outside(PUBLIC),
) =>
  quoteTerms().then((t) =>
    run(
      "quote.accept",
      { quoteId, token, versionId: t.versionId, typedName: `${givenName} Fixture`, ...extra },
      ctx,
    ),
  );

const decline = (quoteId: string, token: string, reason?: string, ctx = outside(PUBLIC)) =>
  run("quote.decline", { quoteId, token, ...(reason ? { reason } : {}) }, ctx);

async function acceptancesOf(documentId: string) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM core_agreement_acceptance WHERE document_id = ? ORDER BY accepted_at, id",
  )
    .bind(documentId)
    .all<Record<string, unknown>>();
  return results;
}

async function eventsOf(quoteId: string) {
  const { results } = await env.DB.prepare(
    "SELECT seq, document_kind, event FROM core_invoice_event WHERE document_id = ? ORDER BY seq",
  )
    .bind(quoteId)
    .all<{ seq: number; document_kind: string; event: string }>();
  return results;
}

async function depositInvoicesOf(quoteId: string) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM core_invoice WHERE quote_id = ? AND kind = 'deposit'",
  )
    .bind(quoteId)
    .all<Record<string, unknown>>();
  return results;
}

/** Staff notices for the admin since `since` that name the quote (its number or id). */
async function noticesFor(quote: Quote, since: string) {
  const { results } = await env.DB.prepare(
    "SELECT title, body, link FROM core_notifications WHERE user_id = ? AND created_at >= ?",
  )
    .bind(admin.id, since)
    .all<{ title: string; body: string | null; link: string | null }>();
  return results
    .map((n) => `${n.title} ${n.body ?? ""} ${n.link ?? ""}`)
    .filter(
      (text) => text.includes(quote.id) || (quote.number !== null && text.includes(quote.number)),
    );
}

/** Everything a refused decision could have written, to compare before and after. */
async function trace(quoteId: string) {
  const t = await quoteTerms();
  return JSON.stringify({
    quote: await quoteRow(quoteId),
    acceptances: (await acceptancesOf(t.id)).length,
    events: await eventsOf(quoteId),
    deposits: await depositInvoicesOf(quoteId),
  });
}

const NOT_A_PERSON: { actor: Actor; origin: InvocationContext["origin"] }[] = [
  { actor: "assistant", origin: { surface: "assistant", sessionId: "ath_s35_6" } },
  {
    actor: "mcp",
    origin: { surface: "mcp", clientId: "c", clientName: "T", sessionId: "cap_s35_6" },
  },
  { actor: "extension", origin: { surface: "extension", extensionId: "bookings" } },
];

describe("sending (step 6, criterion 1)", () => {
  it("1. without published quote terms at the quote point, sending is refused (no_wording)", async () => {
    const quote = await draft();
    const refused = await refusal(
      run("quote.send", { id: quote.id, version: quote.version }, staff()),
    );
    expect(JSON.stringify(refused)).toContain("no_wording");
    expect(await quoteRow(quote.id)).toMatchObject({ state: "draft", number: null });
  });

  it("2. sending numbers the quote Q-<next>, fixes the bill-to as printed, writes `sent` and keeps only the token's hash", async () => {
    await quoteTerms();
    const one = await send((await draft()).id);
    const two = await send((await draft()).id);
    for (const { quote } of [one, two]) {
      expect(quote.state).toBe("sent");
      expect(quote.number).toMatch(/^Q-\d+$/);
      expect(quote.billTo.printed?.email?.toLowerCase()).toBe(personEmail.toLowerCase());
      expect(quote.billTo.printed?.name).toContain(givenName);
      expect(await eventsOf(quote.id)).toMatchObject([{ document_kind: "quote", event: "sent" }]);
    }
    const seq = (q: Quote) => Number((q.number as string).replace(/^Q-0*/, ""));
    expect(seq(two.quote)).toBe(seq(one.quote) + 1);

    // The plain token is in no answer, audit row, event or log; only its hash is on the row.
    const row = await quoteRow(one.quote.id);
    expect(JSON.stringify(row)).not.toContain(one.token);
    expect(JSON.stringify(one.quote)).not.toContain(one.token);
    expect(JSON.stringify(one.quote)).not.toContain(row[one.hashColumn] as string);
    const { results: audit } = await env.DB.prepare(
      "SELECT a.input, a.result, c.diff FROM core_audit a LEFT JOIN core_audit_changes c ON c.audit_id = a.id WHERE a.operation = 'quote.send'",
    ).all();
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain(one.token);
    expect(JSON.stringify(await eventsOf(one.quote.id))).not.toContain(one.token);
    expect(one.logs.join("\n")).not.toContain(one.token);
  });

  it("3. a sent quote, a quote with no lines and one past its valid-until are refused, and nothing changes", async () => {
    const { quote } = await sentQuote();
    const before = await quoteRow(quote.id);
    await refusal(run("quote.send", { id: quote.id, version: quote.version }, staff()));
    expect(await quoteRow(quote.id)).toEqual(before);

    const empty = await draft({ lines: [] });
    await refusal(run("quote.send", { id: empty.id, version: empty.version }, staff()));
    expect(await quoteRow(empty.id)).toMatchObject({ state: "draft", number: null });

    const stale = await draft({ validUntil: day(-2) });
    await refusal(run("quote.send", { id: stale.id, version: stale.version }, staff()));
    expect(await quoteRow(stale.id)).toMatchObject({ state: "draft", number: null });
    expect(await eventsOf(empty.id)).toEqual([]);
    expect(await eventsOf(stale.id)).toEqual([]);
  });

  it("4. the assistant's send waits for a person: nothing is numbered until it is approved", async () => {
    await quoteTerms();
    const quote = await draft();
    await expect(
      run(
        "quote.send",
        { id: quote.id, version: quote.version },
        staff({
          actor: "assistant",
          origin: { surface: "assistant", sessionId: "ath_s35_6_send" },
        }),
      ),
    ).rejects.toBeInstanceOf(PendingApprovalError);
    expect(await quoteRow(quote.id)).toMatchObject({ state: "draft", number: null });
    expect(await eventsOf(quote.id)).toEqual([]);
  });
});

describe("accepting and declining by the link's token (criteria 2 to 4, 8)", () => {
  it("5. the quote's customer accepts with the token: one acceptance by self on the link, with the quote as its context; the copy queued; staff told", async () => {
    const { quote, token } = await sentQuote();
    const t = await quoteTerms();
    const since = new Date(Date.now() - 1000).toISOString();
    const before = (await acceptancesOf(t.id)).length;
    await accept(quote.id, token);

    const row = await quoteRow(quote.id);
    expect(row.state).toBe("accepted");
    const all = await acceptancesOf(t.id);
    expect(all).toHaveLength(before + 1);
    const acceptance = all.find((a) => a.id === row.acceptance_id);
    expect(acceptance).toMatchObject({
      by: "self",
      channel: "link",
      person_id: personId,
      version_id: t.versionId,
      how: "typed",
      typed_name: `${givenName} Fixture`,
      account_id: null,
    });
    expect(String(acceptance?.email).toLowerCase()).toBe(personEmail.toLowerCase());
    expect(String(acceptance?.shown_hash)).toMatch(/^[0-9a-f]{64}$/);
    const ctx = String(acceptance?.context);
    expect(ctx).toContain(quote.number as string);
    expect(ctx).toContain(quote.lines[0]?.description as string);
    expect(ctx).toContain(String(quote.total));

    const copy = await env.DB.prepare("SELECT * FROM core_agreement_copy WHERE acceptance_id = ?")
      .bind(acceptance?.id)
      .first<Record<string, unknown>>();
    expect(String(copy?.to_address).toLowerCase()).toBe(personEmail.toLowerCase());
    expect((await noticesFor(quote, since)).some((n) => /accept/i.test(n))).toBe(true);
    expect(await depositInvoicesOf(quote.id)).toEqual([]);
  });

  it("6. a wrong token, another quote's token, a wrong terms version, a decided, withdrawn or revised quote: one answer, nothing written", async () => {
    const a = await sentQuote();
    const b = await sentQuote();
    // One answer per operation: accept's refusals all alike, decline's all alike. An answer may
    // repeat the quote id the caller sent (theirs already), so ids are read as one.
    const answers = { accept: new Set<string>(), decline: new Set<string>() };
    const ids = new Set<string>(["qt_nothing_here", a.quote.id, b.quote.id]);
    const asOne = (text: string) =>
      [...ids].reduce((t, id) => t.split(id).join("<quote id>"), text);
    const same = async (
      call: () => Promise<unknown>,
      quoteId: string,
      op: "accept" | "decline" = "accept",
    ) => {
      const before = await trace(quoteId);
      const r = await refusal(call());
      answers[op].add(asOne(JSON.stringify({ code: r.code, message: r.message })));
      expect(await trace(quoteId)).toBe(before);
    };
    const wrong = toHex(crypto.getRandomValues(new Uint8Array(32)));
    await same(() => accept(a.quote.id, wrong), a.quote.id);
    await same(() => decline(a.quote.id, wrong, "Fixture reason"), a.quote.id, "decline");
    await same(() => accept(a.quote.id, b.token), a.quote.id);
    await same(() => accept("qt_nothing_here", a.token), a.quote.id);

    // The current terms only.
    const stale = await refusal(accept(a.quote.id, a.token, { versionId: "agv_not_current" }));
    expect(stale.code).toBeTruthy();
    expect(await quoteRow(a.quote.id)).toMatchObject({ state: "sent" });

    // Decided: accepted once, then a second accept and a decline.
    await accept(a.quote.id, a.token);
    await same(() => accept(a.quote.id, a.token), a.quote.id);
    await same(() => decline(a.quote.id, a.token), a.quote.id, "decline");

    // Withdrawn.
    const w = await sentQuote();
    ids.add(w.quote.id);
    await run(
      "quote.withdraw",
      { id: w.quote.id, version: (await quoteRow(w.quote.id)).version, reason: "Fixture" },
      staff(),
    );
    await same(() => accept(w.quote.id, w.token), w.quote.id);
    await same(() => decline(w.quote.id, w.token), w.quote.id, "decline");

    // Declined.
    const d = await sentQuote();
    ids.add(d.quote.id);
    await decline(d.quote.id, d.token, "Fixture: too dear");
    await same(() => accept(d.quote.id, d.token), d.quote.id);

    expect(answers.accept.size).toBe(1);
    expect(answers.decline.size).toBe(1);
  });

  it("7. past its valid-until a quote cannot be accepted or declined: the answer says expired only to the token's holder", async () => {
    const { quote, token } = await sentQuote({ validUntil: day(2) });
    const later = (n: number) => outside(PUBLIC, { clock: () => new Date(Date.now() + n * DAY) });
    const before = await trace(quote.id);
    const expired = await refusal(accept(quote.id, token, {}, later(5)));
    expect(JSON.stringify(expired)).toMatch(/expired/i);
    await refusal(decline(quote.id, token, "Late", later(5)));
    const guess = await refusal(
      accept(quote.id, toHex(crypto.getRandomValues(new Uint8Array(32))), {}, later(5)),
    );
    expect(JSON.stringify(guess)).not.toMatch(/expired/i);
    expect(await trace(quote.id)).toBe(before);
  });

  it("8. declining with a reason moves the quote to declined and tells staff", async () => {
    const { quote, token } = await sentQuote();
    const since = new Date(Date.now() - 1000).toISOString();
    await decline(quote.id, token, "Fixture: went with another builder");
    expect(await quoteRow(quote.id)).toMatchObject({
      state: "declined",
      decline_reason: "Fixture: went with another builder",
    });
    expect((await noticesFor(quote, since)).some((n) => /declin/i.test(n))).toBe(true);
    expect(await depositInvoicesOf(quote.id)).toEqual([]);
  });

  it("9. an AI, an MCP client and an extension cannot accept or decline; the token's holder can", async () => {
    const { quote, token } = await sentQuote();
    const before = await trace(quote.id);
    for (const { actor, origin } of NOT_A_PERSON) {
      await refusal(accept(quote.id, token, {}, staff({ actor, origin }) as never));
      await refusal(decline(quote.id, token, "AI", staff({ actor, origin }) as never));
    }
    expect(await trace(quote.id)).toBe(before);
    await accept(quote.id, token);
    expect(await quoteRow(quote.id)).toMatchObject({ state: "accepted" });
  });
});

describe("the deposit invoice (criterion 5)", () => {
  it("10. accepting a quote with a deposit issues its deposit invoice in the same act, the tax the quote's split in proportion", async () => {
    const { quote, token } = await sentQuote({
      billTo: { personId, organisationId: orgId },
      deposit: { kind: "amount", value: 2_750 },
    });
    expect(quote).toMatchObject({ total: 11_000, taxTotal: 1_000 });
    await accept(quote.id, token);

    const row = await quoteRow(quote.id);
    expect(row.state).toBe("accepted");
    const acceptance = await env.DB.prepare(
      "SELECT by, channel, person_id FROM core_agreement_acceptance WHERE id = ?",
    )
      .bind(row.acceptance_id)
      .first();
    // An organisation's quote is accepted as its contact Person's own.
    expect(acceptance).toEqual({ by: "self", channel: "link", person_id: personId });

    const deposits = await depositInvoicesOf(quote.id);
    expect(deposits).toHaveLength(1);
    const invoice = deposits[0] as Record<string, unknown>;
    expect(["issued", "sent"]).toContain(invoice.state);
    expect(String(invoice.number)).toMatch(/^INV-\d+$/);
    expect(invoice.order_id).toBeTruthy();
    expect(invoice).toMatchObject({ total: 2_750, tax_total: 250 });
    const order = await env.DB.prepare("SELECT total FROM core_order WHERE id = ?")
      .bind(invoice.order_id)
      .first<{ total: number }>();
    expect(order?.total).toBe(2_750);

    // Accepting is once: no second deposit invoice.
    await refusal(accept(quote.id, token));
    expect(await depositInvoicesOf(quote.id)).toHaveLength(1);
  });
});

describe("withdraw and revise (criterion 6)", () => {
  it("11. withdrawing ends the token's power to decide", async () => {
    const { quote, token } = await sentQuote();
    await run(
      "quote.withdraw",
      {
        id: quote.id,
        version: (await quoteRow(quote.id)).version,
        reason: "Fixture: priced wrong",
      },
      staff(),
    );
    expect(await quoteRow(quote.id)).toMatchObject({ state: "withdrawn" });
    await refusal(accept(quote.id, token));
    await refusal(decline(quote.id, token));
    expect(await quoteRow(quote.id)).toMatchObject({ state: "withdrawn" });
  });

  it("12. sending a revision gives it a new number naming the old quote and withdraws the old in the same act", async () => {
    const old = await sentQuote();
    const revision = await run<Quote>(
      "quote.reviseAs",
      { id: old.quote.id, version: (await quoteRow(old.quote.id)).version },
      staff(),
    );
    expect(revision).toMatchObject({ state: "draft", number: null, replacesQuoteId: old.quote.id });
    expect(await quoteRow(old.quote.id)).toMatchObject({ state: "sent" });

    const sent = await send(revision.id);
    expect(sent.quote.number).toMatch(/^Q-\d+$/);
    expect(sent.quote.number).not.toBe(old.quote.number);
    expect(sent.quote.replacesQuoteId).toBe(old.quote.id);
    expect(await quoteRow(old.quote.id)).toMatchObject({ state: "withdrawn" });
    await refusal(accept(old.quote.id, old.token));
    await accept(sent.quote.id, sent.token);
    expect(await quoteRow(sent.quote.id)).toMatchObject({ state: "accepted" });
  });

  it("13. a revision is not sent once the old quote was accepted meanwhile", async () => {
    const old = await sentQuote();
    const revision = await run<Quote>(
      "quote.reviseAs",
      { id: old.quote.id, version: (await quoteRow(old.quote.id)).version },
      staff(),
    );
    await accept(old.quote.id, old.token);
    await refusal(
      run(
        "quote.send",
        { id: revision.id, version: (await quoteRow(revision.id)).version },
        staff(),
      ),
    );
    expect(await quoteRow(revision.id)).toMatchObject({ state: "draft", number: null });
    expect(await quoteRow(old.quote.id)).toMatchObject({ state: "accepted" });
  });
});

describe("expiry (criterion 7)", () => {
  it("14. the daily sweep moves every sent quote past its valid-until to expired, and no other", async () => {
    const due = await sentQuote({ validUntil: day(2) });
    const notYet = await sentQuote({ validUntil: day(30) });
    const accepted = await sentQuote({ validUntil: day(2) });
    await accept(accepted.quote.id, accepted.token);
    const stillDraft = await draft({ validUntil: day(2) });

    // The host's own daily sweep, as its cron runs it.
    await runQuotesDue(createCrmDb(env.DB), { clock: () => new Date(Date.now() + 5 * DAY) });
    expect(await quoteRow(due.quote.id)).toMatchObject({ state: "expired" });
    expect(await quoteRow(notYet.quote.id)).toMatchObject({ state: "sent" });
    expect(await quoteRow(accepted.quote.id)).toMatchObject({ state: "accepted" });
    expect(await quoteRow(stillDraft.id)).toMatchObject({ state: "draft" });
    // Expired is final: the token decides nothing now, even today.
    await refusal(accept(due.quote.id, due.token));
    expect(await quoteRow(due.quote.id)).toMatchObject({ state: "expired" });
  });
});
