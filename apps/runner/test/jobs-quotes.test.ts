// Stage 104 step 5 (ADR 1386): quotes for a job, with the real Jobs pack installed as a product
// installs it, core's real quote operations and real Postgres. What packs/jobs/test/quotes.test.ts
// checks against stand-ins is checked here against the host: what Jobs supplies from a job's
// estimate lines is taken by quote.create as it stands; the quote is found again by what it is
// about; the deposit is the business's usual one, and one for this quote alone is checked against
// the state's limit; writing the quote needs core's own permission, which Jobs' account never
// holds; and a job is left alone while its quote is not accepted.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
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
  toFollow: boolean;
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
      },
      toFollow: false,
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

  it("does nothing to the job while its quote is not accepted", async () => {
    const job = await quotedJob("Waiting switchboard");
    const quote = await draftQuote(job.jobId);
    const before = await run<{
      followed: boolean;
      quoteId: string | null;
      quoteState: string | null;
      approvedLines: string[];
    }>("x.jobs.followQuote", { jobId: job.jobId }, staff(office));
    expect(before).toEqual(
      expect.objectContaining({
        followed: false,
        quoteId: quote.id,
        quoteState: "draft",
        approvedLines: [],
      }),
    );
    expect((await get(JOB, job.jobId)).values.acceptedAt ?? null).toBeNull();
    for (const id of job.lines) expect((await get(LINE, id)).values.state).toBe("draft");
    // The accepted half is in packs/jobs/test/quotes.test.ts. Here the database lets a quote be
    // accepted only with its customer's acceptance (core_quote_accepted), which is made by the
    // quote's link: that journey belongs with the customer's page (stage 104 step 6).
    await expect(
      rawSql.run("UPDATE core_quote SET state = 'accepted' WHERE id = ?", quote.id),
    ).rejects.toThrow();
  });
});
