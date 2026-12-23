// Stage 104 step 5 (ADR 1386): quotes for a job, with the real Jobs pack installed as a product
// installs it, core's real quote operations and real Postgres. What packs/jobs/test/quotes.test.ts
// checks against stand-ins is checked here against the host: what Jobs supplies from a job's
// estimate lines is taken by quote.create as it stands; the quote is found again by what it is
// about; the deposit is the business's usual one, and one for this quote alone is checked against
// the state's limit; writing the quote needs core's own permission, which Jobs' account never
// holds; and a customer accepting the quote by its link accepts the job (ADR 1850): the host writes
// the fact and approves the lines the quote carried, and the job's stage follows.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  memoryEventSink,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { dispatch, runWorkflows } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, unique } from "./helpers.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files = packFiles(
  import.meta.glob<string>("../../../packs/jobs/*.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "jobs"),
    { id: "jobs", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "jobs"
      ? host.commit({
          id,
          files,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const JOB = "jobs.job";
const LINE = "jobs.line";

let admin: ActingUser;
/** jobs:prices and invoices:write. */
let office: ActingUser;
/** jobs:prices, no invoices:write. */
let pricer: ActingUser;
let customer: string;
/** The version of the quote terms the customer accepts. */
let terms: string;

const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    const code = e.code === "extension_error" ? String(e.details?.code) : e.code;
    return { code, message: e.message ?? "", details: inner ?? {} };
  }
  throw new Error("expected a refusal");
}

async function staffAccount(name: string, permissions: string[]) {
  const id = `usr_${unique("q")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("q")}@example.com`,
    now,
    now,
  );
  const user = { id, email: "", name, role: "member" } as ActingUser;
  await run("user.setPermissions", { id, permissions }, staff(admin));
  return user;
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));

interface Supplied {
  create: Record<string, unknown>;
  netTotal: number;
  current: { quoteId: string; state: string } | null;
  inStep: boolean | null;
}
interface Quote {
  id: string;
  state: string;
  version: number;
  netTotal: number;
  taxTotal: number;
  total: number;
  about: { object: string; id: string } | null;
  billTo: { personId: string | null };
  title: string | null;
  siteAddress: string | null;
  deposit: { kind: string; value: number | null };
  lines: { description: string; quantity: number; unit: string | null; unitPrice: number }[];
}
interface Seen {
  quote: {
    quoteId: string;
    state: string;
    total: number;
    deposit: { kind: string; percent: number | null; amount: number };
    depositWarning: { code: string; limitPercent: number; limitAmount: number } | null;
  } | null;
  depositToSet: { kind: string; value: number | null } | null;
  jobAccepted: boolean;
}

/** Published quote terms, attached where a customer accepts a quote: without them none is sent. */
async function quoteTerms(): Promise<string> {
  const as = staff(admin);
  const { id } = await run<{ id: string }>(
    "agreement.create",
    { title: unique("Fixture quote terms"), kind: "terms" },
    as,
  );
  const draft = await run<{ hash: string; rev: number }>(
    "agreement.draft.save",
    {
      id,
      body: {
        blocks: [
          { type: "paragraph", content: [{ type: "text", text: "Fixture terms: not real." }] },
        ],
      },
      tickLabel: "I have read this fixture",
      how: "typed",
    },
    as,
  );
  const { version } = await run<{ version: { id: string } }>(
    "agreement.publish",
    { documentId: id, draftHash: draft.hash, draftRev: draft.rev, number: 1, change: "small" },
    as,
  );
  await run("agreement.attach", { documentId: id, points: ["quote"] }, as);
  return version.id;
}

/** The office's two steps: what Jobs supplies, then core's quote.create as the person. */
async function draftQuote(jobId: string) {
  const supplied = await run<Supplied>("x.jobs.quoteFor", { jobId }, staff(office));
  return run<Quote>("quote.create", supplied.create, staff(office));
}

async function quotedJob(title: string) {
  const { jobId } = await run<{ jobId: string }>(
    "x.jobs.enquire",
    {
      title,
      customerId: customer,
      pricing: "quote",
      site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
    },
    staff(office),
  );
  const line = (description: string, quantity: number, unitPrice: number) =>
    run<{ lineId: string }>(
      "x.jobs.addLine",
      { jobId, kind: "estimate", description, quantity, unitPrice },
      staff(office),
    );
  const board = await line("Switchboard upgrade", 1, 1850);
  const fans = await line("Ceiling fan install", 2, 285);
  return { jobId, lines: [board.lineId, fans.lineId] };
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  await createMember();
  await run("order.settings.update", { currency: "AUD" }, staff(admin));
  await run(
    "invoice.settings.update",
    {
      taxRates: [{ key: "gst", label: "GST", rate: 1000, retired: false }],
      defaultTaxRate: "gst",
      amountsIncludeTax: false,
    },
    staff(admin),
  );
  await run(
    "extensionSettings.update",
    { extension: "jobs", values: { state: "NSW", deposit: "10" } },
    staff(admin),
  );
  terms = await quoteTerms();
  office = await staffAccount("Olive Office", ["jobs:prices", "invoices:write"]);
  pricer = await staffAccount("Pat Pricer", ["jobs:prices"]);
  customer = (
    await run<{ id: string }>(
      "person.create",
      {
        givenName: "Casey",
        familyName: unique("Customer"),
        emails: [{ email: `${unique("c")}@example.com` }],
      },
      staff(admin),
    )
  ).id;
}, 180_000);

describe("quotes for a job (stage 104 step 5)", () => {
  it("supplies what quote.create takes as it stands: a draft about the job, priced and taxed by the host", async () => {
    const job = await quotedJob("Switchboard");
    const supplied = await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(office));
    expect(supplied).toMatchObject({ netTotal: 242000, current: null, inStep: null });
    const quote = await run<Quote>("quote.create", supplied.create, staff(office));
    expect(quote).toMatchObject({
      state: "draft",
      netTotal: 242000,
      taxTotal: 24200,
      total: 266200,
      about: { object: JOB, id: job.jobId },
      title: "Switchboard",
      deposit: { kind: "percent", value: 1000 },
    });
    expect(quote.billTo.personId).toBe(customer);
    expect(quote.siteAddress).toContain("Newtown");
    expect(quote.lines.map((l) => [l.description, l.quantity, l.unitPrice])).toEqual([
      ["Switchboard upgrade", 1, 185000],
      ["Ceiling fan install", 2, 28500],
    ]);
    // Jobs wrote nothing of the quote on the job or its lines.
    const stored = JSON.stringify([
      await get(JOB, job.jobId),
      ...(await Promise.all(job.lines.map((id) => get(LINE, id)))),
    ]);
    expect(stored).not.toContain(quote.id);
  });

  it("finds the job's quote by what it is about, and says when the job's lines have moved on", async () => {
    const job = await quotedJob("Rewire");
    const quote = await draftQuote(job.jobId);
    expect(
      await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(office)),
    ).toMatchObject({ current: { quoteId: quote.id, state: "draft" }, inStep: true });
    await run(
      "x.jobs.addLine",
      {
        jobId: job.jobId,
        kind: "estimate",
        description: "Safety switch",
        quantity: 1,
        unitPrice: 120,
      },
      staff(office),
    );
    const moved = await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(office));
    expect(moved).toMatchObject({ current: { quoteId: quote.id }, inStep: false });
  });

  it("supplies a new quote once the last one was withdrawn, and the new draft is the job's", async () => {
    const job = await quotedJob("Second try");
    const first = await draftQuote(job.jobId);
    const sent = await run<Quote>(
      "quote.send",
      { id: first.id, version: first.version },
      staff(admin),
    );
    await run("quote.withdraw", { id: first.id, version: sent.version }, staff(admin));
    const seen = () => run<Seen>("x.jobs.jobQuote", { jobId: job.jobId }, staff(office));
    expect(await seen()).toMatchObject({ quote: { quoteId: first.id, state: "withdrawn" } });
    const supplied = await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(office));
    expect(supplied).toMatchObject({ netTotal: 242000, current: null });
    const next = await run<Quote>("quote.create", supplied.create, staff(office));
    expect(await seen()).toMatchObject({
      quote: { quoteId: next.id, state: "draft" },
      quoteIds: [next.id, first.id],
      quotes: [
        { quoteId: next.id, state: "draft" },
        { quoteId: first.id, state: "withdrawn" },
      ],
    });
  });

  it("the job's summary finds the visit still to come past the most it lists", async () => {
    const job = await quotedJob("Many visits");
    const { id: visitTypeId } = await run<{ id: string }>(
      "record.create",
      { object: "jobs.visittype", values: { name: unique("Visit") } },
      staff(admin),
    );
    const book = (starts: Date) =>
      run<{ visitId: string }>(
        "x.jobs.bookVisit",
        {
          jobId: job.jobId,
          visitTypeId,
          starts: starts.toISOString(),
          ends: new Date(starts.getTime() + 3_600_000).toISOString(),
        },
        staff(admin),
      );
    const { visitId } = await book(new Date(Date.UTC(2025, 0, 1, 1)));
    // The same visit on each of the next 51 days, without booking each.
    await rawSql.run(
      `INSERT INTO x_jobs_visit
       SELECT copy.* FROM x_jobs_visit v
       CROSS JOIN generate_series(1, 51) AS n
       CROSS JOIN LATERAL jsonb_populate_record(v, jsonb_build_object(
         'id', v.id || '_' || n,
         'starts', to_char(timestamp '2025-01-01 01:00' + n * interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"'),
         'ends', to_char(timestamp '2025-01-01 02:00' + n * interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS".000Z"')
       )) AS copy
       WHERE v.id = ?`,
      visitId,
    );
    const next = await book(new Date(Date.now() + 7 * 86_400_000));
    const summary = await run<{ visits: { id: string }[]; moreVisits: boolean }>(
      "x.jobs.jobSummary",
      { jobId: job.jobId },
      staff(admin),
    );
    expect(summary.visits).toHaveLength(50);
    expect(summary.visits.at(-1)?.id).toBe(next.visitId);
    expect(summary.moreVisits).toBe(true);
  });

  it("reads the deposit on the job's quote and warns over the state's limit, changing nothing", async () => {
    const job = await quotedJob("Deposit");
    const quote = await draftQuote(job.jobId);
    const seen = await run<Seen>("x.jobs.jobQuote", { jobId: job.jobId }, staff(office));
    expect(seen).toMatchObject({
      quote: {
        quoteId: quote.id,
        state: "draft",
        total: 266200,
        deposit: { kind: "percent", percent: 10, amount: 26620 },
        depositWarning: null,
        // What the job's own page says of it: each line and the whole with tax.
        items: [
          { description: "Switchboard upgrade", quantity: 1, total: 203500 },
          { description: "Ceiling fan install", quantity: 2, total: 62700 },
        ],
        currency: "AUD",
        tax: "GST",
        sentAt: null,
        version: quote.version,
      },
      quoteIds: [quote.id],
    });
    const asked = await run<Seen>(
      "x.jobs.jobQuote",
      { jobId: job.jobId, deposit: { kind: "percent", value: 30 } },
      staff(office),
    );
    expect(asked).toMatchObject({
      quote: {
        deposit: { kind: "percent", percent: 30, amount: 79860 },
        depositWarning: { code: "over_deposit_limit", limitPercent: 10, limitAmount: 26620 },
      },
      depositToSet: { kind: "percent", value: 3000 },
    });
    // The office changes it on this quote, in core, with what Jobs answered.
    const changed = await run<Quote>(
      "quote.update",
      { id: quote.id, version: quote.version, deposit: asked.depositToSet },
      staff(office),
    );
    expect(changed.deposit).toEqual({ kind: "percent", value: 3000 });
    const after = await run<Seen>("x.jobs.jobQuote", { jobId: job.jobId }, staff(office));
    expect(after.quote?.depositWarning).toMatchObject({ limitAmount: 26620 });
  });

  it("someone who sees prices but may not write quotes reads what a quote would say, and core refuses them the quote", async () => {
    const job = await quotedJob("No quote yet");
    const supplied = await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(pricer));
    expect(supplied.netTotal).toBe(242000);
    const refused = await refusal(run("quote.create", supplied.create, staff(pricer)));
    expect(refused.code).toBe("forbidden");
    const count = (await rawSql.first(
      "SELECT count(*) AS n FROM core_quote WHERE about_id = ?",
      job.jobId,
    )) as { n: number | string };
    expect(Number(count.n)).toBe(0);
  });

  /** Sends a draft and returns the quote with the token of its link, caught as the host drew it. */
  async function sendQuote(quote: { id: string; version: number }) {
    const drawn: string[] = [];
    const real = crypto.getRandomValues.bind(crypto);
    const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation(((array: Uint8Array) => {
      const out = real(array);
      if (array instanceof Uint8Array && array.length === 32) {
        drawn.push([...array].map((b) => b.toString(16).padStart(2, "0")).join(""));
      }
      return out;
    }) as typeof crypto.getRandomValues);
    try {
      const sent = await run<Quote & { number: string }>(
        "quote.send",
        { id: quote.id, version: quote.version },
        staff(admin),
      );
      return { sent, tokens: drawn };
    } finally {
      spy.mockRestore();
    }
  }

  /** The customer accepts on their own page, by the link, and what follows from it runs. */
  async function acceptByLink(quoteId: string, tokens: string[], using: typeof db = db) {
    const hash = (await rawSql.first(
      "SELECT token_hash FROM core_quote WHERE id = ?",
      quoteId,
    )) as {
      token_hash: string;
    };
    const token = await opens(tokens, hash.token_hash);
    const events = memoryEventSink();
    await invokeByName(
      "quote.accept",
      { quoteId, token, versionId: terms, typedName: "Casey Customer" },
      {
        principal: { kind: "public" },
        db: using,
        extensionHost: shippedHost,
        events,
      },
    );
    await runWorkflows(() => dispatch(events.messages));
  }

  async function opens(tokens: string[], hash: string) {
    for (const token of tokens) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (hex === hash) return token;
    }
    throw new Error("the send's token was not found");
  }

  const stageName = async (jobId: string) => {
    const { values } = await get(JOB, jobId);
    return (await get("jobs.stage", String(values.stage))).values.name;
  };

  it("a customer accepting by the link accepts the job, approves what was quoted and moves it on", async () => {
    const job = await quotedJob("Accepted online");
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    // Sent, and not yet accepted: the job says nothing of it.
    expect((await get(JOB, job.jobId)).values.acceptedAt ?? null).toBeNull();
    for (const id of job.lines) expect((await get(LINE, id)).values.state).toBe("draft");
    // Work added after the quote went out is not what the customer accepted.
    const extra = await run<{ lineId: string }>(
      "x.jobs.addLine",
      {
        jobId: job.jobId,
        kind: "estimate",
        description: "Extra power point",
        quantity: 1,
        unitPrice: 95,
      },
      staff(office),
    );
    await acceptByLink(sent.id, tokens);

    const { values } = await get(JOB, job.jobId);
    expect(values).toMatchObject({ acceptedBy: "quote", acceptedHow: `Quote ${sent.number}` });
    expect(values.acceptedAt).toBeTruthy();
    for (const id of job.lines) expect((await get(LINE, id)).values.state).toBe("approved");
    expect((await get(LINE, extra.lineId)).values.state).toBe("draft");
    expect(await stageName(job.jobId)).toBe("Accepted");
    expect(await run<Seen>("x.jobs.jobQuote", { jobId: job.jobId }, staff(office))).toMatchObject({
      quote: { state: "accepted" },
      jobAccepted: true,
    });
  });

  /** The database, with `meanwhile` done by someone else just before the first write commits. */
  function racing(meanwhile: () => Promise<unknown>): typeof db {
    let first = true;
    return Object.create(db, {
      batch: {
        value: async (statements: Parameters<typeof db.batch>[0]) => {
          if (first) {
            first = false;
            await meanwhile();
          }
          return db.batch(statements);
        },
      },
    }) as typeof db;
  }

  /** The database, with `meanwhile` done by someone else just after the job's lines are read. */
  function readingWhile(meanwhile: () => Promise<unknown>) {
    let done = false;
    const query = db.query.withPlugin({
      transformQuery: ({ node }) => node,
      transformResult: async ({ result }) => {
        const lines = result.rows.filter((row) => row.kind === "estimate" && row.state === "draft");
        if (!done && lines.length > 1) {
          done = true;
          await meanwhile();
        }
        return result;
      },
    });
    return {
      using: Object.create(db, { query: { value: query } }) as typeof db,
      happened: () => done,
    };
  }

  it("a line taken off or put in the Trash while the acceptance reads does not refuse the customer", async () => {
    for (const [title, take] of [
      ["Voided in the read", (id: string) => run("x.jobs.voidLine", { lineId: id }, staff(office))],
      [
        "Trashed in the read",
        (id: string) => run("record.delete", { object: LINE, id }, staff(admin)),
      ],
    ] as const) {
      const job = await quotedJob(title);
      const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
      const [kept, gone] = job.lines as [string, string];
      const race = readingWhile(() => take(gone));
      await acceptByLink(sent.id, tokens, race.using);
      expect(race.happened()).toBe(true);
      expect((await get(JOB, job.jobId)).values.acceptedBy).toBe("quote");
      expect((await get(LINE, kept)).values.state).toBe("approved");
    }
  });

  it("a job in a stage since put in the Trash is accepted where it is", async () => {
    const job = await quotedJob("Stage gone");
    const { values } = await get(JOB, job.jobId);
    const stage = await run<Rec>(
      "record.create",
      {
        object: "jobs.stage",
        values: {
          name: unique("Waiting "),
          pipeline: values.pipeline,
          position: 1.5,
          type: "open",
        },
      },
      staff(admin),
    );
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { stage: stage.id } },
      staff(admin),
    );
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    await run("record.delete", { object: "jobs.stage", id: stage.id }, staff(admin));
    await acceptByLink(sent.id, tokens);
    const after = await get(JOB, job.jobId);
    expect(after.values).toMatchObject({ acceptedBy: "quote", stage: stage.id });
    for (const id of job.lines) expect((await get(LINE, id)).values.state).toBe("approved");
  });

  it("a line the office takes off at the same moment does not refuse the customer", async () => {
    const job = await quotedJob("Changed meanwhile");
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    const [kept, gone] = job.lines as [string, string];
    await acceptByLink(
      sent.id,
      tokens,
      racing(() => run("x.jobs.voidLine", { lineId: gone }, staff(office))),
    );
    expect((await get(JOB, job.jobId)).values.acceptedBy).toBe("quote");
    expect((await get(LINE, kept)).values.state).toBe("approved");
    expect((await get(LINE, gone)).values.state).toBe("void");
  });

  it("an acceptance the office records at the same moment is not written over", async () => {
    const job = await quotedJob("Phoned meanwhile");
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    await acceptByLink(
      sent.id,
      tokens,
      racing(() =>
        run(
          "x.jobs.recordAcceptance",
          { jobId: job.jobId, how: "Phone call", estimateLines: [] },
          staff(admin),
        ),
      ),
    );
    expect((await get(JOB, job.jobId)).values).toMatchObject({
      acceptedBy: "office",
      acceptedHow: "Phone call",
    });
    expect(await run<Seen>("x.jobs.jobQuote", { jobId: job.jobId }, staff(office))).toMatchObject({
      quote: { state: "accepted" },
    });
  });

  it("a line approved already takes its line of the quote; one like it added later stays a draft", async () => {
    const job = await quotedJob("Alike");
    const [board] = job.lines as [string, string];
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    // The office's own record of it stops half way: the line is approved, the job is not accepted.
    await refusal(
      run(
        "x.jobs.recordAcceptance",
        {
          jobId: job.jobId,
          how: "Phone call",
          estimateLines: [board],
          stageId: "rec_00000000000000000000000000",
        },
        staff(admin),
      ),
    );
    expect((await get(LINE, board)).values.state).toBe("approved");
    expect((await get(JOB, job.jobId)).values.acceptedAt ?? null).toBeNull();
    const again = await run<{ lineId: string }>(
      "x.jobs.addLine",
      {
        jobId: job.jobId,
        kind: "estimate",
        description: "Switchboard upgrade",
        quantity: 1,
        unitPrice: 1850,
      },
      staff(office),
    );
    await acceptByLink(sent.id, tokens);
    expect((await get(LINE, board)).values.state).toBe("approved");
    expect((await get(LINE, again.lineId)).values.state).toBe("draft");
  });

  it("a line the quote took money off stays for the office", async () => {
    const job = await quotedJob("Money off");
    const [board, fans] = job.lines as [string, string];
    const supplied = await run<Supplied>("x.jobs.quoteFor", { jobId: job.jobId }, staff(office));
    const [first, ...rest] = supplied.create.lines as Record<string, unknown>[];
    const off = { kind: "amount", value: 10000, reason: "Returning customer" };
    const quote = await run<Quote>(
      "quote.create",
      { ...supplied.create, lines: [{ ...first, discount: off }, ...rest] },
      staff(office),
    );
    const { sent, tokens } = await sendQuote(quote);
    await acceptByLink(sent.id, tokens);
    expect((await get(JOB, job.jobId)).values.acceptedBy).toBe("quote");
    expect((await get(LINE, board)).values.state).toBe("draft");
    expect((await get(LINE, fans)).values.state).toBe("approved");
  });

  it("an acceptance the office recorded first stays as the office recorded it", async () => {
    const job = await quotedJob("Accepted by phone");
    const { sent, tokens } = await sendQuote(await draftQuote(job.jobId));
    await run(
      "x.jobs.recordAcceptance",
      { jobId: job.jobId, how: "Phone call", estimateLines: [] },
      staff(admin),
    );
    const before = await get(JOB, job.jobId);
    await acceptByLink(sent.id, tokens);
    const after = await get(JOB, job.jobId);
    expect(after.values).toMatchObject({
      acceptedAt: before.values.acceptedAt,
      acceptedBy: "office",
      acceptedHow: "Phone call",
      stage: before.values.stage,
    });
    for (const id of job.lines) expect((await get(LINE, id)).values.state).toBe("draft");
  });
});
