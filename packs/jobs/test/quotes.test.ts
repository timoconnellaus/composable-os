// Stage 104 step 5: quotes for a job, Jobs' side. The quote is core's (stage 35): these tests
// stand core's quote operations in with a small store, and check what Jobs supplies for
// quote.create, the deposit and its warning, and the job moving on once its customer has accepted. The same against the real host: apps/runner/test/jobs-quotes.test.ts.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import {
  depositAmount,
  depositAs,
  depositCapPercent,
  depositFromSettings,
  lineKey,
  overDepositLimit,
} from "../pricing.ts";

const JOB = "jobs.job";
const LINE = "jobs.line";
const TYPE = "jobs.visittype";
const PRICE = "jobs.price";
const STAGE = "jobs.stage";
const SITE = "jobs.site";

type Row = { id: string } & Record<string, unknown>;
type Rows = Record<string, Row[]>;

const records = (): Rows => ({
  person: [{ id: "per_1", displayName: "Dana Reyes" }],
  organisation: [{ id: "org_1", name: "Harbour Strata" }],
  [SITE]: [{ id: "site_1", name: "Unit 4", line1: "4/12 Example St", suburb: "Testville" }],
  [STAGE]: [
    { id: "stg_sent", name: "Quote sent", pipeline: "pl_1", position: 4, type: "open" },
    {
      id: "stg_accepted",
      name: "Accepted",
      pipeline: "pl_1",
      position: 5,
      type: "open",
      requiredFields: ["acceptedAt"],
    },
    { id: "stg_booked", name: "Scheduled", pipeline: "pl_1", position: 6, type: "open" },
  ],
  [JOB]: [
    {
      id: "job_1",
      title: "Switchboard upgrade",
      pricing: "quote",
      billing: "fixed",
      customer: "per_1",
      site: "site_1",
      pipeline: "pl_1",
      stage: "stg_sent",
      status: "open",
    },
    { id: "job_2", title: "No hot water", pricing: "callout", billing: "time_and_materials" },
    { id: "job_3", title: "Rewire", pricing: "quote", billing: "fixed" },
  ],
  [TYPE]: [
    { id: "vt_board", name: "Switchboard upgrade", pricing: "quote" },
    { id: "vt_fan", name: "Ceiling fan install", pricing: "fixed" },
  ],
  [PRICE]: [{ id: "pr_1", name: "Ceiling fan install", visitType: "vt_fan", amount: 285 }],
  [LINE]: [],
});

interface FakeLine {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  taxRate?: string;
}
interface FakeQuote {
  id: string;
  state: string;
  number: string | null;
  lines: FakeLine[];
  about: { object: string; id: string } | null;
  billTo: unknown;
  deposit: { kind: string; value: number | null };
  validUntil: string | null;
  replacesQuoteId: string | null;
  acceptedAt: string | null;
  input: Record<string, unknown>;
}

/** Core's quote operations, as far as Jobs calls them: 10% tax on every line. */
function quoteStore() {
  const quotes: FakeQuote[] = [];
  const calls: string[] = [];
  let n = 0;
  const out = (q: FakeQuote) => {
    const netTotal = q.lines.reduce((sum, l) => sum + Math.round(l.quantity * l.unitPrice), 0);
    const taxTotal = Math.round(netTotal / 10);
    return {
      ...q,
      lines: q.lines.map((l) => {
        const net = Math.round(l.quantity * l.unitPrice);
        return {
          ...l,
          taxRate: { key: "gst", label: "GST", rate: 1000 },
          total: Math.round(net * 1.1),
        };
      }),
      currency: "AUD",
      sentAt: q.state === "draft" ? null : "2031-06-03T02:00:00.000Z",
      version: 3,
      netTotal,
      taxTotal,
      total: netTotal + taxTotal,
    };
  };
  const one = (id: unknown) => {
    const q = quotes.find((x) => x.id === id);
    if (!q) throw new Error(`no quote ${String(id)}`);
    return q;
  };
  const line = (l: Record<string, unknown>): FakeLine => ({
    id: `ql_${++n}`,
    description: String(l.description),
    quantity: Number(l.quantity),
    unit: (l.unit as string | undefined) ?? null,
    unitPrice: Number(l.unitPrice),
    ...(l.taxRate ? { taxRate: String(l.taxRate) } : {}),
  });
  const op =
    (name: string, run: (input: Record<string, unknown>) => unknown) =>
    (input: Record<string, unknown>) => {
      calls.push(name);
      return run(input);
    };
  const operations = {
    "invoice.settings.get": () => ({
      taxRates: [
        { key: "gst", retired: false },
        { key: "old", retired: true },
      ],
    }),
    "quote.list": op("quote.list", (input) => {
      const filter = input.filter as { and: { field: string; value: unknown }[] };
      const about = Object.fromEntries(filter.and.map((c) => [c.field, c.value]));
      return {
        items: quotes
          .filter((q) => q.about?.object === about.aboutObject && q.about?.id === about.aboutId)
          .reverse()
          .map(out),
        nextCursor: null,
      };
    }),
    "quote.get": op("quote.get", (input) => out(one(input.id))),
    "quote.create": op("quote.create", (input) => {
      const q: FakeQuote = {
        id: `qt_${quotes.length + 1}`,
        state: "draft",
        number: null,
        lines: (input.lines as Record<string, unknown>[]).map(line),
        about: input.about as FakeQuote["about"],
        billTo: input.billTo,
        deposit: input.deposit as FakeQuote["deposit"],
        validUntil: (input.validUntil as string | undefined) ?? null,
        replacesQuoteId: null,
        acceptedAt: null,
        input,
      };
      quotes.push(q);
      return out(q);
    }),
    "quote.update": op("quote.update", (input) => {
      const q = one(input.id);
      if (input.deposit) q.deposit = input.deposit as FakeQuote["deposit"];
      if (input.validUntil) q.validUntil = String(input.validUntil);
      return out(q);
    }),
  };
  return {
    quotes,
    calls,
    operations,
    /** What core does when a person sends the quote, and when its customer accepts it. */
    send(id: string) {
      const q = one(id);
      q.state = "sent";
      q.number = `Q-00${quotes.indexOf(q) + 41}`;
      const old = q.replacesQuoteId ? one(q.replacesQuoteId) : null;
      if (old) old.state = "withdrawn";
    },
    accept(id: string, at = "2031-06-04T02:00:00.000Z") {
      const q = one(id);
      q.state = "accepted";
      q.acceptedAt = at;
    },
  };
}

type Operations = NonNullable<Parameters<typeof createTestHost>[1]>["operations"];
function hostWith(
  settings: Record<string, unknown> = {},
  rows: Rows = records(),
  operations: Operations = {},
) {
  const store = quoteStore();
  const host = createTestHost(extension, {
    records: rows,
    operations: {
      "extensionSettings.list": () => ({ items: [{ extension: "jobs", values: settings }] }),
      ...store.operations,
      ...operations,
    },
  });
  return { host, store };
}
type Host = ReturnType<typeof hostWith>["host"];
const row = (host: Host, object: string, id: string): Record<string, unknown> =>
  host.records.get(object)?.get(id) ?? {};
const lines = (host: Host) => [...(host.records.get(LINE)?.values() ?? [])];
const refused = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (error) {
    const e = error as { code?: string; details?: { rule?: string } };
    return e.details?.rule ?? e.code ?? "error";
  }
  return null;
};

interface Supplied {
  create: Record<string, unknown> & { lines: Record<string, unknown>[] };
  lineTotals: number[];
  netTotal: number;
  current: { quoteId: string; state: string } | null;
  inStep: boolean | null;
  sameCustomer: boolean | null;
}
interface Seen {
  quote: {
    quoteId: string;
    state: string;
    number: string | null;
    total: number;
    deposit: { kind: string; percent: number | null; amount: number };
    depositWarning: {
      code: string;
      limitPercent: number;
      limitAmount: number;
      message: string;
    } | null;
  } | null;
  depositToSet: { kind: string; value: number | null } | null;
  jobAccepted: boolean;
}

/** job_1 with two estimate lines: a switchboard at $1,850 and two fans from the price list. */
async function quotedJob(settings: Record<string, unknown> = {}) {
  const made = hostWith(settings);
  await made.host.runTool("addLine", {
    jobId: "job_1",
    kind: "estimate",
    description: "Switchboard upgrade",
    quantity: 1,
    unitPrice: 1850,
  });
  await made.host.runTool("addPriceListLine", {
    jobId: "job_1",
    workTypeId: "vt_fan",
    quantity: 2,
  });
  return made;
}

/** What the office does next, as itself: quote.create with what quoteFor supplied. */
async function draftFrom(made: ReturnType<typeof hostWith>, jobId = "job_1") {
  const supplied = await made.host.runTool<Supplied>("quoteFor", { jobId });
  const quote = made.store.operations["quote.create"](supplied.create) as { id: string };
  return { supplied, quoteId: quote.id };
}

describe("a quote's deposit (pricing.ts)", () => {
  it("reads the business's usual deposit from its settings, as core holds a deposit", () => {
    expect(depositFromSettings({ deposit: "10" })).toEqual({ kind: "percent", value: 1000 });
    expect(depositFromSettings({ deposit: "none" })).toEqual({ kind: "none", value: null });
    expect(depositFromSettings({ deposit: "amount", depositAmount: 250 })).toEqual({
      kind: "amount",
      value: 25000,
    });
    // An amount of nothing, and a business that never chose, ask for no deposit.
    expect(depositFromSettings({ deposit: "amount", depositAmount: 0 }).kind).toBe("none");
    expect(depositFromSettings({}).kind).toBe("none");
  });

  it("takes a deposit the way a person says it", () => {
    expect(depositAs("percent", 6.5)).toEqual({ kind: "percent", value: 650 });
    expect(depositAs("amount", 199.999)).toEqual({ kind: "amount", value: 20000 });
    expect(depositAs("percent", 0).kind).toBe("none");
    expect(depositAs("none", 50).kind).toBe("none");
  });

  it("works a deposit out on a quote's total", () => {
    expect(depositAmount({ kind: "percent", value: 1000 }, 266200)).toBe(26620);
    expect(depositAmount({ kind: "amount", value: 25000 }, 266200)).toBe(25000);
    expect(depositAmount({ kind: "none", value: null }, 266200)).toBe(0);
  });

  it("knows the limit that applies at a price in the three states it has figures for", () => {
    expect(depositCapPercent("NSW", 100_000)).toBe(10);
    expect(depositCapPercent("QLD", 329_999)).toBe(20);
    expect(depositCapPercent("QLD", 330_000)).toBe(10);
    expect(depositCapPercent("QLD", 2_000_000)).toBe(5);
    expect(depositCapPercent("WA", 749_999)).toBeNull();
    expect(depositCapPercent("WA", 750_000)).toBe(6.5);
    for (const state of ["VIC", "SA", "TAS", "ACT", "NT", null, undefined]) {
      expect(depositCapPercent(state, 1_000_000), String(state)).toBeNull();
    }
  });

  it("says a deposit is over the limit only when it is", () => {
    const ten = { kind: "percent", value: 1000 } as const;
    expect(overDepositLimit("NSW", ten, 266200)).toBeNull();
    expect(overDepositLimit("NSW", { kind: "percent", value: 2000 }, 266200)).toEqual({
      limitPercent: 10,
      limitAmount: 26620,
      amount: 53240,
    });
    // An amount is checked as what it comes to on this quote.
    expect(overDepositLimit("NSW", { kind: "amount", value: 26621 }, 266200)?.limitAmount).toBe(
      26620,
    );
    expect(overDepositLimit("NSW", { kind: "amount", value: 26620 }, 266200)).toBeNull();
    // Queensland's share falls as the price rises.
    expect(overDepositLimit("QLD", ten, 2_500_000)?.limitPercent).toBe(5);
    expect(overDepositLimit("VIC", { kind: "percent", value: 5000 }, 266200)).toBeNull();
    expect(overDepositLimit("NSW", { kind: "none", value: null }, 266200)).toBeNull();
  });

  it("tells a job line and a quote line apart by words, quantity and price", () => {
    expect(lineKey(" Fan ", 2, 28500)).toBe(lineKey("Fan", 2.0, 28500));
    expect(lineKey("Fan", 2, 28500)).not.toBe(lineKey("Fan", 2, 28501));
    expect(lineKey("Fan", 2, 28500)).not.toBe(lineKey("Fan", 3, 28500));
  });
});

describe("quotes for a job (stage 104 step 5)", () => {
  it("passes the contract checks, keeps no quote record and writes no quote", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    expect(Object.keys(host.manifest.objects).filter((o) => /quote/i.test(o))).toEqual([]);
    // Money is for those who see prices; what an acceptance changes is the host's to write.
    expect(host.manifest.tools.addPriceListLine?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.quoteFor?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.quoteFor?.risk).toBe("read");
    expect(host.manifest.tools.jobQuote?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.jobQuote?.risk).toBe("read");
    expect(Object.keys(host.manifest.tools)).not.toContain("followQuote");
    // Jobs reads a quote and nothing more: writing, sending and deciding one stay core's.
    expect(
      host.manifest.permissions.operations.filter((o) => o.startsWith("quote.")).sort(),
    ).toEqual(["quote.get", "quote.list"]);
  });

  it("adds a type of work from the price list as an estimate line", async () => {
    const { host } = hostWith();
    const fan = await host.runTool<{ lineId: string; unitPrice: number; fromPriceList: boolean }>(
      "addPriceListLine",
      { jobId: "job_1", workTypeId: "vt_fan", quantity: 2, requestId: "req-fan-0001" },
    );
    expect(fan).toMatchObject({ unitPrice: 285, fromPriceList: true, existing: false });
    expect(row(host, LINE, fan.lineId)).toMatchObject({
      job: "job_1",
      kind: "estimate",
      description: "Ceiling fan install",
      quantity: 2,
      unitPrice: 285,
    });
    // Sent again, it is the same line.
    const again = await host.runTool<{ lineId: string; existing: boolean }>("addPriceListLine", {
      jobId: "job_1",
      workTypeId: "vt_fan",
      quantity: 2,
      requestId: "req-fan-0001",
    });
    expect(again).toMatchObject({ lineId: fan.lineId, existing: true });
    // A type with no fixed price needs the price for this job.
    expect(
      await refused(host.runTool("addPriceListLine", { jobId: "job_1", workTypeId: "vt_board" })),
    ).toBe("price_needed");
    const board = await host.runTool<{ lineId: string; fromPriceList: boolean }>(
      "addPriceListLine",
      { jobId: "job_1", workTypeId: "vt_board", unitPrice: 1850, description: "New switchboard" },
    );
    expect(board.fromPriceList).toBe(false);
    expect(row(host, LINE, board.lineId)).toMatchObject({
      description: "New switchboard",
      unitPrice: 1850,
    });
    expect(lines(host)).toHaveLength(2);
  });

  it("supplies the quote from the job's estimate lines, with the business's usual deposit", async () => {
    const made = await quotedJob({ deposit: "10", state: "NSW" });
    const supplied = await made.host.runTool<Supplied>("quoteFor", { jobId: "job_1" });
    expect(supplied).toEqual({
      jobId: "job_1",
      create: {
        billTo: { personId: "per_1" },
        siteAddress: "4/12 Example St, Testville",
        about: { object: JOB, id: "job_1" },
        title: "Switchboard upgrade",
        taxMode: "exclusive",
        deposit: { kind: "percent", value: 1000 },
        lines: [
          { description: "Switchboard upgrade", quantity: 1, unitPrice: 185000 },
          { description: "Ceiling fan install", quantity: 2, unit: "each", unitPrice: 28500 },
        ],
      },
      lineTotals: [185000, 57000],
      netTotal: 242000,
      current: null,
      inStep: null,
      sameCustomer: null,
    });
    // It wrote nothing: no quote, and nothing on the job or its lines.
    expect(made.store.quotes).toHaveLength(0);
    expect(made.store.calls.filter((c) => !["quote.list", "quote.get"].includes(c))).toEqual([]);
  });

  it("bills the organisation with the customer as its contact, and passes a live tax code", async () => {
    const rows = records();
    Object.assign(rows[JOB]?.[0] ?? {}, { organisation: "org_1" });
    rows[LINE] = [
      {
        id: "ln_1",
        job: "job_1",
        kind: "estimate",
        state: "draft",
        description: "Labour",
        quantity: 1.5,
        unit: "hours",
        unitPrice: 110,
        taxCode: "gst",
      },
      {
        id: "ln_2",
        job: "job_1",
        kind: "estimate",
        state: "draft",
        description: "Parts",
        quantity: 1,
        unitPrice: 40,
        taxCode: "old",
      },
      {
        id: "ln_3",
        job: "job_1",
        kind: "material",
        state: "draft",
        description: "Tape",
        quantity: 1,
      },
      {
        id: "ln_4",
        job: "job_1",
        kind: "estimate",
        state: "void",
        description: "No",
        quantity: 1,
        unitPrice: 9,
      },
    ];
    const { host } = hostWith({ deposit: "none" }, rows);
    const supplied = await host.runTool<Supplied>("quoteFor", { jobId: "job_1" });
    expect(supplied.create).toMatchObject({
      billTo: { personId: "per_1", organisationId: "org_1" },
      deposit: { kind: "none", value: null },
    });
    // Only live estimate lines are quoted; a retired tax code is left for the usual rate.
    expect(supplied.create.lines).toEqual([
      { description: "Labour", quantity: 1.5, unit: "hours", unitPrice: 11000, taxRate: "gst" },
      { description: "Parts", quantity: 1, unitPrice: 4000 },
    ]);
    expect(supplied).toMatchObject({ lineTotals: [16500, 4000], netTotal: 20500 });
  });

  it("finds the job's quote again and says when it no longer says what the job's lines say", async () => {
    const made = await quotedJob({ deposit: "10" });
    const { quoteId } = await draftFrom(made);
    const same = await made.host.runTool<Supplied>("quoteFor", { jobId: "job_1" });
    expect(same).toMatchObject({
      current: { quoteId, state: "draft" },
      inStep: true,
      sameCustomer: true,
    });
    const written = made.store.quotes[0];
    if (!written) throw new Error("no quote");
    written.billTo = { personId: "per_2" };
    expect(await made.host.runTool<Supplied>("quoteFor", { jobId: "job_1" })).toMatchObject({
      inStep: true,
      sameCustomer: false,
    });
    written.billTo = { personId: "per_1" };
    await made.host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "Safety switch",
      quantity: 1,
      unitPrice: 120,
    });
    const changed = await made.host.runTool<Supplied>("quoteFor", { jobId: "job_1" });
    expect(changed).toMatchObject({ current: { quoteId }, inStep: false, netTotal: 254000 });
    expect(changed.create.lines).toHaveLength(3);
    // A sent quote is still the job's quote: the office revises it in core.
    made.store.send(quoteId);
    expect(await made.host.runTool<Supplied>("quoteFor", { jobId: "job_1" })).toMatchObject({
      current: { quoteId, state: "sent" },
      inStep: false,
    });
  });

  it("refuses where there is nothing to quote or nobody to quote", async () => {
    const { host } = hostWith();
    expect(await refused(host.runTool("quoteFor", { jobId: "job_1" }))).toBe("no_lines");
    expect(await refused(host.runTool("quoteFor", { jobId: "job_2" }))).toBe("not_quoted");
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "To be priced",
      quantity: 1,
    });
    expect(await refused(host.runTool("quoteFor", { jobId: "job_1" }))).toBe("unpriced");
    await host.runTool("addLine", {
      jobId: "job_3",
      kind: "estimate",
      description: "Rewire",
      quantity: 1,
      unitPrice: 9000,
    });
    expect(await refused(host.runTool("quoteFor", { jobId: "job_3" }))).toBe("no_bill_to");
  });

  it("reads a job's quote, its deposit and the warning over the state's limit", async () => {
    const made = await quotedJob({ deposit: "10", state: "NSW" });
    expect(await made.host.runTool<Seen>("jobQuote", { jobId: "job_1" })).toEqual({
      jobId: "job_1",
      quote: null,
      depositToSet: null,
      jobAccepted: false,
      quoteIds: [],
      quotes: [],
    });
    const { quoteId } = await draftFrom(made);
    const draft = await made.host.runTool<Seen>("jobQuote", { jobId: "job_1" });
    expect(draft).toMatchObject({
      quote: {
        quoteId,
        state: "draft",
        total: 266200,
        deposit: { kind: "percent", percent: 10, amount: 26620 },
        depositWarning: null,
        // As the customer reads it: each line with its tax, which add up to the total.
        items: [
          { description: "Switchboard upgrade", quantity: 1, unit: null, total: 203500 },
          { description: "Ceiling fan install", quantity: 2, unit: "each", total: 62700 },
        ],
        currency: "AUD",
        tax: "GST",
        sentAt: null,
        acceptedAt: null,
        version: 3,
      },
      quoteIds: [quoteId],
      quotes: [{ quoteId, state: "draft" }],
    });
    // A deposit for this quote alone: what it would come to, the warning, and what to hand to
    // quote.update. Nothing is changed by asking.
    const asked = await made.host.runTool<Seen>("jobQuote", {
      jobId: "job_1",
      deposit: { kind: "percent", value: 30 },
    });
    expect(asked).toMatchObject({
      quote: {
        deposit: { kind: "percent", percent: 30, amount: 79860 },
        depositWarning: { code: "over_deposit_limit", limitPercent: 10, limitAmount: 26620 },
      },
      depositToSet: { kind: "percent", value: 3000 },
    });
    expect(asked.quote?.depositWarning?.message).toContain("New South Wales");
    expect(made.store.quotes[0]?.deposit).toEqual({ kind: "percent", value: 1000 });
    expect(made.store.calls).not.toContain("quote.update");
    // The office changes it in core; the warning is then the quote's own.
    made.store.operations["quote.update"]({ id: quoteId, deposit: asked.depositToSet });
    const changed = await made.host.runTool<Seen>("jobQuote", { jobId: "job_1" });
    expect(changed.quote?.depositWarning?.limitAmount).toBe(26620);
    // An amount within the limit, and a state with no figure, warn of nothing.
    const amount = await made.host.runTool<Seen>("jobQuote", {
      jobId: "job_1",
      deposit: { kind: "amount", value: 200 },
    });
    expect(amount.quote?.deposit).toEqual({ kind: "amount", percent: null, amount: 20000 });
    expect(amount.quote?.depositWarning).toBeNull();
    const other = await quotedJob({ deposit: "50", state: "VIC" });
    await draftFrom(other);
    const half = await other.host.runTool<Seen>("jobQuote", { jobId: "job_1" });
    expect(half.quote?.deposit.amount).toBe(133100);
    expect(half.quote?.depositWarning).toBeNull();
    // Accepted: the quote says so. The job's own fact is the host's to write (`quoted`).
    made.store.send(quoteId);
    made.store.accept(quoteId);
    expect(await made.host.runTool<Seen>("jobQuote", { jobId: "job_1" })).toMatchObject({
      quote: { state: "accepted", number: "Q-0041" },
      jobAccepted: false,
    });
  });

  it("says what the host changes on a job when its customer accepts", () => {
    const { host } = hostWith();
    expect(host.manifest.objects.job?.quoted).toEqual({
      acceptedAt: "acceptedAt",
      acceptedBy: { field: "acceptedBy", value: "quote" },
      acceptedHow: "acceptedHow",
      lines: { object: "line", from: "draft", only: { field: "kind", value: "estimate" } },
    });
  });

  /** job_1 as the host leaves it once its quote is accepted, in `stage`. */
  const acceptedRows = (stage: string, more: Record<string, unknown> = {}): Rows => {
    const rows = records();
    const job = rows[JOB]?.[0];
    if (!job) throw new Error("no job");
    Object.assign(job, {
      acceptedAt: "2031-06-04T02:00:00.000Z",
      acceptedBy: "quote",
      acceptedHow: "Quote Q-0041",
      stage,
      ...more,
    });
    return rows;
  };
  const accepted = (stage: string, more: Record<string, unknown> = {}) =>
    hostWith({}, acceptedRows(stage, more)).host;

  it("an accepted quote moves the job to the next stage that needs it accepted", async () => {
    const host = accepted("stg_sent");
    const run = await host.runAutomation("quoteAccepted", { record: { object: JOB, id: "job_1" } });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(run.value).toEqual({ moved: true });
    expect(row(host, JOB, "job_1").stage).toBe("stg_accepted");
    // Once accepted, the way the job is priced and its quote both stay.
    expect(await refused(host.runTool("setPricing", { jobId: "job_1", pricing: "callout" }))).toBe(
      "accepted",
    );
    expect(await refused(host.runTool("quoteFor", { jobId: "job_1" }))).toBe("accepted");
  });

  it("leaves a job already past that stage, or no longer open, where it is", async () => {
    for (const [stage, more] of [
      ["stg_accepted", {}],
      ["stg_booked", {}],
      ["stg_sent", { status: "lost" }],
    ] as const) {
      const host = accepted(stage, more);
      const run = await host.runAutomation("quoteAccepted", {
        record: { object: JOB, id: "job_1" },
      });
      expect(run.value).toEqual({ moved: false });
      expect(row(host, JOB, "job_1").stage).toBe(stage);
    }
  });

  it("leaves the move to the office where the stage needs more, and fails on any other refusal", async () => {
    const refusing = (code: string, details: Record<string, unknown>) => {
      const { host } = hostWith({}, acceptedRows("stg_sent"), {
        "record.update": () => {
          throw new ExtensionToolError(code, "Refused", details);
        },
      });
      return host.runAutomation("quoteAccepted", { record: { object: JOB, id: "job_1" } });
    };
    for (const [code, details] of [
      ["invalid_input", { rule: "stage_required_fields", field: "site" }],
      ["conflict", { reason: "not_in_position" }],
      ["conflict", { reason: "moved_meanwhile" }],
    ] as const) {
      const run = await refusing(code, details);
      expect(run.error).toBeNull();
      expect(run.value).toEqual({ moved: false, reason: "Refused" });
    }
    expect((await refusing("invalid_input", { field: "stage" })).error).not.toBeNull();
  });
});
