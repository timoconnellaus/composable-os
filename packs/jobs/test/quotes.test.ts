// Stage 104 step 5: quotes for a job, Jobs' side. The quote is core's (stage 35): these tests
// stand core's quote operations in with a small store, and check what Jobs hands them, the
// deposit and its warning, and a job catching up with a quote its customer accepted.
import { createTestHost } from "@composable-os/sdk/testing";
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
    return { ...q, netTotal, taxTotal, total: netTotal + taxTotal };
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
    "quote.addLine": op("quote.addLine", (input) => {
      const q = one(input.id);
      q.lines.push(line(input.line as Record<string, unknown>));
      return out(q);
    }),
    "quote.removeLine": op("quote.removeLine", (input) => {
      const q = quotes.find((x) => x.lines.some((l) => l.id === input.lineId));
      if (!q) throw new Error("no line");
      q.lines = q.lines.filter((l) => l.id !== input.lineId);
      return out(q);
    }),
    "quote.reviseAs": op("quote.reviseAs", (input) => {
      const from = one(input.id);
      const q: FakeQuote = {
        ...from,
        id: `qt_${quotes.length + 1}`,
        state: "draft",
        number: null,
        lines: from.lines.map((l) => ({ ...l, id: `ql_${++n}` })),
        replacesQuoteId: from.id,
      };
      quotes.push(q);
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

function hostWith(settings: Record<string, unknown> = {}, rows: Rows = records()) {
  const store = quoteStore();
  const host = createTestHost(extension, {
    records: rows,
    operations: {
      "extensionSettings.list": () => ({ items: [{ extension: "jobs", values: settings }] }),
      ...store.operations,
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

interface Quoted {
  quoteId: string;
  state: string;
  existing: boolean;
  replaces: string | null;
  lines: number;
  netTotal: number;
  total: number;
  deposit: { kind: string; percent: number | null; amount: number };
  depositWarning: {
    code: string;
    limitPercent: number;
    limitAmount: number;
    message: string;
  } | null;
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
  it("passes the contract checks and keeps no quote record of its own", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    expect(Object.keys(host.manifest.objects).filter((o) => /quote/i.test(o))).toEqual([]);
    // Money is for those who see prices; catching a job up is the office's.
    expect(host.manifest.tools.addPriceListLine?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.quoteJob?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.jobQuote?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.jobQuote?.risk).toBe("read");
    expect(host.manifest.tools.followQuote?.permission).toBe("jobs:manage");
    // Sending, accepting and declining stay core's: Jobs may not call them.
    for (const operation of ["quote.send", "quote.accept", "quote.decline", "quote.withdraw"]) {
      expect(host.manifest.permissions.operations).not.toContain(operation);
    }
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

  it("writes the quote from the job's estimate lines, with the business's usual deposit", async () => {
    const { host, store } = await quotedJob({ deposit: "10", state: "NSW" });
    const quote = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    expect(quote).toMatchObject({
      state: "draft",
      existing: false,
      replaces: null,
      lines: 2,
      netTotal: 242000,
      total: 266200,
      deposit: { kind: "percent", percent: 10, amount: 26620 },
      depositWarning: null,
    });
    expect(store.quotes).toHaveLength(1);
    expect(store.quotes[0]?.input).toMatchObject({
      billTo: { personId: "per_1" },
      about: { object: JOB, id: "job_1" },
      title: "Switchboard upgrade",
      siteAddress: "4/12 Example St, Testville",
      taxMode: "exclusive",
      deposit: { kind: "percent", value: 1000 },
      lines: [
        { description: "Switchboard upgrade", quantity: 1, unitPrice: 185000 },
        { description: "Ceiling fan install", quantity: 2, unit: "each", unitPrice: 28500 },
      ],
    });
    // The valid-until is left to core, which counts it from the day the quote is sent.
    expect(store.quotes[0]?.input.validUntil).toBeUndefined();
    // Nothing of the quote is kept on the job or its lines.
    expect(JSON.stringify(row(host, JOB, "job_1"))).not.toContain(quote.quoteId);
    expect(JSON.stringify(lines(host))).not.toContain(quote.quoteId);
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
    const { host, store } = hostWith({ deposit: "none" }, rows);
    await host.runTool("quoteJob", { jobId: "job_1" });
    expect(store.quotes[0]?.input).toMatchObject({
      billTo: { personId: "per_1", organisationId: "org_1" },
      deposit: { kind: "none", value: null },
    });
    // Only live estimate lines are quoted; a retired tax code is left for the usual rate.
    expect(store.quotes[0]?.lines).toMatchObject([
      { description: "Labour", quantity: 1.5, unit: "hours", unitPrice: 11000, taxRate: "gst" },
      { description: "Parts", quantity: 1, unitPrice: 4000 },
    ]);
    expect(store.quotes[0]?.lines[1]?.taxRate).toBeUndefined();
  });

  it("changes the deposit on one quote, and warns over the state's limit without refusing", async () => {
    const { host, store } = await quotedJob({ deposit: "10", state: "NSW" });
    const first = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    const changed = await host.runTool<Quoted>("quoteJob", {
      jobId: "job_1",
      deposit: { kind: "percent", value: 30 },
    });
    expect(changed).toMatchObject({
      quoteId: first.quoteId,
      existing: true,
      deposit: { kind: "percent", percent: 30, amount: 79860 },
      depositWarning: { code: "over_deposit_limit", limitPercent: 10, limitAmount: 26620 },
    });
    expect(changed.depositWarning?.message).toContain("New South Wales");
    // The quote is written all the same, and the business's usual deposit is as it was.
    expect(store.quotes).toHaveLength(1);
    expect(store.quotes[0]?.deposit).toEqual({ kind: "percent", value: 3000 });
    // The job's lines had not changed, so the quote's lines were not written again.
    expect(store.calls).not.toContain("quote.removeLine");
    // An amount, within the limit.
    const amount = await host.runTool<Quoted>("quoteJob", {
      jobId: "job_1",
      deposit: { kind: "amount", value: 200 },
    });
    expect(amount.deposit).toEqual({ kind: "amount", percent: null, amount: 20000 });
    expect(amount.depositWarning).toBeNull();
    // A state with no figure warns of nothing.
    const other = await quotedJob({ deposit: "50", state: "VIC" });
    const half = await other.host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    expect(half.deposit.amount).toBe(133100);
    expect(half.depositWarning).toBeNull();
  });

  it("keeps one draft in step with the job's lines, and keeps its deposit", async () => {
    const { host, store } = await quotedJob({ deposit: "10" });
    const first = await host.runTool<Quoted>("quoteJob", {
      jobId: "job_1",
      deposit: { kind: "percent", value: 5 },
    });
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "Safety switch",
      quantity: 1,
      unitPrice: 120,
    });
    const again = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    expect(again).toMatchObject({ quoteId: first.quoteId, existing: true, lines: 3 });
    expect(again.netTotal).toBe(254000);
    expect(store.quotes).toHaveLength(1);
    expect(store.quotes[0]?.lines.map((l) => l.description)).toEqual([
      "Switchboard upgrade",
      "Ceiling fan install",
      "Safety switch",
    ]);
    // The deposit chosen for this quote stays when only the lines change.
    expect(again.deposit).toMatchObject({ kind: "percent", percent: 5 });
  });

  it("revises a sent quote only when asked, as a draft that replaces it", async () => {
    const { host, store } = await quotedJob({ deposit: "10" });
    const first = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    store.send(first.quoteId);
    expect(await refused(host.runTool("quoteJob", { jobId: "job_1" }))).toBe("quote_sent");
    expect(store.quotes).toHaveLength(1);
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "Safety switch",
      quantity: 1,
      unitPrice: 120,
    });
    const revised = await host.runTool<Quoted>("quoteJob", { jobId: "job_1", revise: true });
    expect(revised).toMatchObject({
      state: "draft",
      existing: false,
      replaces: first.quoteId,
      lines: 3,
      deposit: { kind: "percent", percent: 10 },
    });
    expect(revised.quoteId).not.toBe(first.quoteId);
    // The sent quote stands, untouched, until a person sends the new one.
    expect(store.quotes[0]).toMatchObject({ state: "sent" });
    expect(store.quotes[0]?.lines).toHaveLength(2);
    const seen = await host.runTool<{ quote: { quoteId: string } | null }>("jobQuote", {
      jobId: "job_1",
    });
    expect(seen.quote?.quoteId).toBe(revised.quoteId);
  });

  it("refuses a quote where there is nothing to quote or nobody to quote", async () => {
    const { host, store } = hostWith();
    expect(await refused(host.runTool("quoteJob", { jobId: "job_1" }))).toBe("no_lines");
    expect(await refused(host.runTool("quoteJob", { jobId: "job_2" }))).toBe("not_quoted");
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "To be priced",
      quantity: 1,
    });
    expect(await refused(host.runTool("quoteJob", { jobId: "job_1" }))).toBe("unpriced");
    await host.runTool("addLine", {
      jobId: "job_3",
      kind: "estimate",
      description: "Rewire",
      quantity: 1,
      unitPrice: 9000,
    });
    expect(await refused(host.runTool("quoteJob", { jobId: "job_3" }))).toBe("no_bill_to");
    expect(store.quotes).toHaveLength(0);
  });

  it("reads a job's quote, and says when the job has yet to catch up", async () => {
    const { host, store } = await quotedJob({ deposit: "20", state: "NSW" });
    type Seen = { quote: Quoted | null; jobAccepted: boolean; toFollow: boolean };
    expect(await host.runTool<Seen>("jobQuote", { jobId: "job_1" })).toEqual({
      jobId: "job_1",
      quote: null,
      jobAccepted: false,
      toFollow: false,
    });
    const quote = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    const draft = await host.runTool<Seen>("jobQuote", { jobId: "job_1" });
    expect(draft).toMatchObject({
      quote: { quoteId: quote.quoteId, state: "draft", total: 266200 },
      toFollow: false,
    });
    expect(draft.quote?.depositWarning?.limitAmount).toBe(26620);
    store.send(quote.quoteId);
    store.accept(quote.quoteId);
    expect(await host.runTool<Seen>("jobQuote", { jobId: "job_1" })).toMatchObject({
      quote: { state: "accepted", number: "Q-0041" },
      jobAccepted: false,
      toFollow: true,
    });
  });

  it("an accepted quote moves the job: the fact, its lines approved, the Accepted stage", async () => {
    const { host, store } = await quotedJob({ deposit: "10" });
    const quote = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    type Followed = {
      followed: boolean;
      quoteState: string | null;
      acceptedAt: string | null;
      stage: string | null;
      approvedLines: string[];
      linesNotOnQuote: number;
      notMoved: string | null;
    };
    // Nothing happens while the customer has not decided.
    store.send(quote.quoteId);
    expect(await host.runTool<Followed>("followQuote", { jobId: "job_1" })).toMatchObject({
      followed: false,
      quoteState: "sent",
      acceptedAt: null,
      stage: "stg_sent",
    });
    expect(row(host, JOB, "job_1").acceptedAt).toBeUndefined();
    // Work added after the quote went out is not what the customer accepted.
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "Extra power point",
      quantity: 1,
      unitPrice: 95,
    });
    store.accept(quote.quoteId, "2031-06-04T02:00:00.000Z");
    const followed = await host.runTool<Followed>("followQuote", { jobId: "job_1" });
    expect(followed).toMatchObject({
      followed: true,
      quoteState: "accepted",
      acceptedAt: "2031-06-04T02:00:00.000Z",
      stage: "stg_accepted",
      linesNotOnQuote: 1,
      notMoved: null,
    });
    expect(followed.approvedLines).toHaveLength(2);
    expect(row(host, JOB, "job_1")).toMatchObject({
      acceptedAt: "2031-06-04T02:00:00.000Z",
      acceptedBy: "quote",
      acceptedHow: "Quote Q-0041",
      stage: "stg_accepted",
    });
    expect(lines(host).map((l) => [l.description, l.state])).toEqual([
      ["Switchboard upgrade", "approved"],
      ["Ceiling fan install", "approved"],
      ["Extra power point", "draft"],
    ]);
    // Sent again it changes nothing, and a job moved on since is not pulled back.
    host.records
      .get(JOB)
      ?.set("job_1", { ...row(host, JOB, "job_1"), id: "job_1", stage: "stg_booked" });
    const again = await host.runTool<Followed>("followQuote", { jobId: "job_1" });
    expect(again).toMatchObject({ followed: false, stage: "stg_booked" });
    expect(again.approvedLines).toHaveLength(2);
    // Once accepted, the way the job is priced and its quote both stay.
    expect(await refused(host.runTool("setPricing", { jobId: "job_1", pricing: "callout" }))).toBe(
      "accepted",
    );
    expect(await refused(host.runTool("quoteJob", { jobId: "job_1" }))).toBe("accepted");
  });

  it("leaves an acceptance the office recorded first as it is", async () => {
    const { host, store } = await quotedJob();
    const quote = await host.runTool<Quoted>("quoteJob", { jobId: "job_1" });
    store.send(quote.quoteId);
    await host.runTool("recordAcceptance", {
      jobId: "job_1",
      how: "Phone call",
      estimateLines: [],
    });
    store.accept(quote.quoteId);
    const out = await host.runTool<{ followed: boolean }>("followQuote", { jobId: "job_1" });
    expect(out.followed).toBe(false);
    expect(row(host, JOB, "job_1")).toMatchObject({
      acceptedBy: "office",
      acceptedHow: "Phone call",
    });
  });
});
