// Stage 39 step 8 (ADR 0757): `billable`, a job's lines invoiced by stage 35's invoices, with the
// real Jobs pack installed as a product installs it and real Postgres.
//
// By step 8's acceptance criteria: "Invoice this job" makes a draft of a fixed-price job's approved
// estimate and variation lines (a time and materials job's labour and material lines), priced from
// them (1); a line on one draft is refused to a second, by the operation and by the database, and
// of two drafts at once exactly one holds it (2); taking it off the draft, or deleting the draft,
// makes it claimable again (3); issuing bills the lines and sets invoicedAt, after which the
// Invoiced stage takes the job (4); a void unbills them and clears invoicedAt, the stage unchanged
// (5); a credit note for a whole line releases it, one for part of a line does not (6); an
// unpriced line is refused, and a caller without jobs:prices adds no job line (7); a line on a
// draft cannot be voided in Jobs (8). And what the pack shows: unbilled and the CSV leave billed
// lines out and mark one on a draft.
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
/** invoices:write, no jobs:prices. */
let writer: ActingUser;
let customer: string;
const stages: Record<string, string> = {};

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
  const id = `usr_${unique("b")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${unique("b")}@example.com`,
    now,
    now,
  );
  const user = { id, email: "", name, role: "member" } as ActingUser;
  await run("user.setPermissions", { id, permissions }, staff(admin));
  return user;
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));
const lineState = async (id: string) => (await get(LINE, id)).values.state;

interface Invoice {
  id: string;
  state: string;
  number: string | null;
  version: number;
  total: number;
  netTotal: number;
  taxTotal: number;
  about: { object: string; id: string } | null;
  billTo: { personId: string | null; organisationId: string | null };
  lines: {
    id: string;
    description: string;
    quantity: number;
    unit: string | null;
    unitPrice: number;
    net: number;
    tax: number;
    total: number;
    taxRate: { key: string } | null;
  }[];
}

/** A job taken as an enquiry, for the customer. */
async function newJob(title: string, billing: "fixed" | "time_and_materials" = "fixed") {
  return (
    await run<{ jobId: string }>(
      "x.jobs.enquire",
      {
        title,
        customerId: customer,
        billing,
        site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
      },
      staff(office),
    )
  ).jobId;
}

async function addLine(
  jobId: string,
  kind: "estimate" | "material",
  description: string,
  quantity: number,
  unitPrice?: number,
  extra: Record<string, unknown> = {},
) {
  return (
    await run<{ lineId: string }>(
      "x.jobs.addLine",
      {
        jobId,
        kind,
        description,
        quantity,
        ...(unitPrice === undefined ? {} : { unitPrice }),
        ...extra,
      },
      staff(office),
    )
  ).lineId;
}

/** A fixed-price job with two accepted estimate lines, an approved variation and a material. */
async function fixedJob(title = unique("Bathroom")) {
  const jobId = await newJob(title);
  const tiling = await addLine(jobId, "estimate", "Tiling", 1.5, 33.33, { unit: "day" });
  const vanity = await addLine(jobId, "estimate", "Vanity", 1, 800);
  const draftEstimate = await addLine(jobId, "estimate", "Not agreed", 1, 99);
  await run(
    "x.jobs.recordAcceptance",
    { jobId, how: "Signed estimate", estimateLines: [tiling, vanity] },
    staff(office),
  );
  const variation = await run<{ variationId: string; lineIds: string[] }>(
    "x.jobs.proposeVariation",
    {
      jobId,
      title: "Extra niche",
      why: "Asked",
      lines: [{ description: "Niche", quantity: 1 }],
    },
    staff(office),
  );
  const niche = (
    await run<{ id: string }>(
      "x.jobs.editLine",
      { lineId: variation.lineIds[0], unitPrice: 250 },
      staff(office),
    )
  ).id;
  await run(
    "x.jobs.approveVariation",
    { variationId: variation.variationId, note: "Yes on the phone" },
    staff(office),
  );
  const grout = await addLine(jobId, "material", "Grout", 2, 10);
  await run("x.jobs.approveLine", { lineId: grout }, staff(office));
  return { jobId, tiling, vanity, niche, grout, draftEstimate };
}

const fromJob = (jobId: string, user = office, lineIds?: string[]) =>
  run<Invoice>(
    "invoice.fromRecord",
    { about: { object: JOB, id: jobId }, ...(lineIds ? { lineIds } : {}) },
    staff(user),
  );

const versionOf = async (id: string) =>
  (
    (await rawSql.first("SELECT version FROM core_invoice WHERE id = ?", id)) as {
      version: number;
    }
  ).version;

const issue = async (id: string) =>
  run<Invoice>("invoice.issue", { id, version: await versionOf(id) }, staff(admin));

const voidInvoice = async (id: string) =>
  run("invoice.void", { id, reason: "Wrong job", version: await versionOf(id) }, staff(admin));

async function claimCount(recordId: string) {
  return (
    (await rawSql.first(
      "SELECT count(*) AS n FROM core_billable_claim WHERE record_id = ?",
      recordId,
    )) as { n: number }
  ).n;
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
      taxRates: [
        { key: "gst", label: "GST", rate: 1000, retired: false },
        { key: "free", label: "GST free", rate: 0, retired: false },
      ],
      defaultTaxRate: "gst",
      amountsIncludeTax: false,
    },
    staff(admin),
  );
  office = await staffAccount("Olive Office", ["jobs:prices", "invoices:write"]);
  writer = await staffAccount("Wes Writer", ["invoices:write"]);
  customer = (
    await run<{ id: string }>(
      "person.create",
      // An address for the copy of the office's record of a variation (step 4, ADR 0753).
      {
        givenName: "Casey",
        familyName: unique("Customer"),
        emails: [{ email: `${unique("c")}@example.com` }],
      },
      staff(admin),
    )
  ).id;
  const results = await rawSql.all<{ id: string; name: string; pipeline: string }>(
    "SELECT s.id AS id, s.name AS name, p.name AS pipeline FROM rec_x_jobs_stage s JOIN rec_x_jobs_pipeline p ON p.id = s.pipeline",
  );
  for (const r of results) stages[`${r.pipeline}:${r.name}`] = r.id;
}, 180_000);

describe("invoicing a job (step 8)", () => {
  it("a fixed-price job's draft holds its approved estimate and variation lines, priced from them (1)", async () => {
    const job = await fixedJob("Fixed bathroom");
    const invoice = await fromJob(job.jobId);
    expect(invoice.state).toBe("draft");
    expect(invoice.about).toEqual({ object: JOB, id: job.jobId });
    expect(invoice.billTo.personId).toBe(customer);
    expect(invoice.lines.map((l) => l.description)).toEqual(["Tiling", "Vanity", "Niche"]);
    // 1.5 days at $33.33 before tax: 4999.5 cents, rounded half up once; GST added on top.
    expect(invoice.lines[0]).toMatchObject({
      quantity: 1.5,
      unit: "day",
      unitPrice: 3333,
      net: 5000,
      tax: 500,
      total: 5500,
      taxRate: { key: "gst" },
    });
    expect(invoice.lines.map((l) => l.net)).toEqual([5000, 80000, 25000]);
    expect(invoice.netTotal).toBe(110000);
    // The lines say which invoice holds them; the material and the unaccepted estimate are left.
    for (const id of [job.tiling, job.vanity, job.niche]) {
      expect((await get(LINE, id)).values).toMatchObject({
        state: "approved",
        invoice: invoice.id,
      });
    }
    expect((await get(LINE, job.grout)).values.invoice).toBeNull();
    expect(await claimCount(job.grout)).toBe(0);
    expect(await claimCount(job.draftEstimate)).toBe(0);
    // Jobs' unbilled shows them on a draft invoice; the CSV says so too.
    const owed = await run<{
      jobs: { lines: { lineId: string; status: string | null; onInvoice: string | null }[] }[];
    }>("x.jobs.unbilled", { jobId: job.jobId }, staff(office));
    const status = Object.fromEntries(
      (owed.jobs[0]?.lines ?? []).map((l) => [l.lineId, [l.status, l.onInvoice]]),
    );
    expect(status[job.tiling]).toEqual(["on a draft invoice", invoice.id]);
    const csv = await run<{ csv: string }>(
      "x.jobs.exportUnbilled",
      { jobId: job.jobId },
      staff(office),
    );
    expect(csv.csv.split("\r\n")[0]).toContain(",status");
    expect(csv.csv).toContain("on a draft invoice");
  });

  it("a time and materials job's draft holds its approved materials, never an estimate (1)", async () => {
    const jobId = await newJob("Hourly repairs", "time_and_materials");
    const estimate = await addLine(jobId, "estimate", "Guess", 1, 500);
    await run(
      "x.jobs.recordAcceptance",
      { jobId, how: "Phone", estimateLines: [estimate] },
      staff(office),
    );
    const tap = await addLine(jobId, "material", "Tap", 1, 89.99, { taxCode: "free" });
    const draftMaterial = await addLine(jobId, "material", "Draft washer", 3, 1);
    await run("x.jobs.approveLine", { lineId: tap }, staff(office));
    const invoice = await fromJob(jobId);
    expect(invoice.lines).toHaveLength(1);
    expect(invoice.lines[0]).toMatchObject({
      description: "Tap",
      unitPrice: 8999,
      tax: 0,
      taxRate: { key: "free" },
    });
    // Named one at a time: the estimate is not billed on this job, a draft line is not ready.
    for (const id of [estimate, draftMaterial]) {
      expect((await refusal(fromJob(jobId, office, [id]))).details.rule).toBe("not_claimable");
    }
  });

  it("a line is on one draft only: refused by the operation, by the database, and once of two at once (2)", async () => {
    const job = await fixedJob();
    const first = await fromJob(job.jobId, office, [job.tiling]);
    const second = await refusal(fromJob(job.jobId, office, [job.tiling]));
    expect(second.details).toMatchObject({ rule: "already_claimed", invoiceId: first.id });
    // Added one at a time to another draft: the same refusal.
    const other = await run<Invoice>(
      "invoice.create",
      { billTo: { personId: customer } },
      staff(office),
    );
    expect(
      (
        await refusal(
          run(
            "invoice.addLine",
            { id: other.id, line: { billable: { object: LINE, id: job.tiling } } },
            staff(office),
          ),
        )
      ).details.rule,
    ).toBe("already_claimed");
    // Every job's remaining line: "Invoice this job" leaves the held one out.
    const rest = await fromJob(job.jobId);
    expect(rest.lines.map((l) => l.description)).toEqual(["Vanity", "Niche"]);
    // The database refuses a second claim whatever the code read: a claim valid in every other
    // way (a real line of a draft, claimed by nothing) is refused by the primary key alone.
    const typed = await run<Invoice>(
      "invoice.addLine",
      { id: other.id, line: { description: "Call-out", unitPrice: 5000 } },
      staff(office),
    );
    const freeLine = typed.lines.find((l) => l.description === "Call-out")?.id;
    const claim = (recordId: string) =>
      rawSql.run(
        "INSERT INTO core_billable_claim (object, record_id, invoice_id, invoice_line_id, of_object, of_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        LINE,
        recordId,
        other.id,
        freeLine,
        JOB,
        job.jobId,
        new Date().toISOString(),
      );
    await expect(claim(job.tiling)).rejects.toThrow(
      // SQLite's words, or Postgres's for the same key.
      /UNIQUE constraint failed: core_billable_claim\.object, core_billable_claim\.record_id|duplicate key value violates unique constraint "core_billable_claim/,
    );
    // The same row for a record nobody holds is taken: the refusal was the claim already made.
    await claim(job.draftEstimate);
    await rawSql.run("DELETE FROM core_billable_claim WHERE record_id = ?", job.draftEstimate);
    // Two drafts at once: exactly one holds the line.
    const race = await fixedJob();
    const results = await Promise.allSettled([
      fromJob(race.jobId, office, [race.vanity]),
      fromJob(race.jobId, office, [race.vanity]),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await claimCount(race.vanity)).toBe(1);
  });

  it("taking a line off the draft, or deleting the draft, makes it claimable again (3)", async () => {
    const job = await fixedJob();
    const invoice = await fromJob(job.jobId);
    const tilingLine = invoice.lines.find((l) => l.description === "Tiling");
    // Its words and numbers are the job line's; a discount may be given.
    expect(
      (
        await refusal(
          run(
            "invoice.updateLine",
            { lineId: tilingLine?.id, change: { unitPrice: 1 } },
            staff(office),
          ),
        )
      ).details.rule,
    ).toBe("from_billable");
    await run(
      "invoice.updateLine",
      {
        lineId: tilingLine?.id,
        change: { discount: { kind: "amount", value: 100, reason: "Loyal" } },
      },
      staff(office),
    );
    await run("invoice.removeLine", { lineId: tilingLine?.id }, staff(office));
    expect((await get(LINE, job.tiling)).values.invoice).toBeNull();
    expect(await claimCount(job.tiling)).toBe(0);
    const again = await fromJob(job.jobId, office, [job.tiling]);
    expect(again.lines).toHaveLength(1);
    // Deleting the drafts gives every line back.
    await run("invoice.delete", { id: again.id }, staff(office));
    await run("invoice.delete", { id: invoice.id }, staff(office));
    for (const id of [job.tiling, job.vanity, job.niche]) {
      expect(await claimCount(id)).toBe(0);
      expect((await get(LINE, id)).values.invoice).toBeNull();
    }
    expect((await fromJob(job.jobId)).lines).toHaveLength(3);
  });

  it("issuing bills the lines and sets invoicedAt; the Invoiced stage then takes the job (4)", async () => {
    const job = await fixedJob();
    const invoiced = stages["Trades:Invoiced"];
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: JOB, id: job.jobId, values: { stage: invoiced } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    const invoice = await issue((await fromJob(job.jobId)).id);
    expect(invoice.state).toBe("issued");
    for (const id of [job.tiling, job.vanity, job.niche])
      expect(await lineState(id)).toBe("billed");
    expect((await get(JOB, job.jobId)).values.invoicedAt).toEqual(expect.any(String));
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { stage: invoiced } },
      staff(admin),
    );
    expect((await get(JOB, job.jobId)).values.stage).toBe(invoiced);
    // Unbilled leaves billed lines out: only the material (cost on a fixed-price job) is not owed.
    const owed = await run<{ jobs: unknown[] }>(
      "x.jobs.unbilled",
      { jobId: job.jobId },
      staff(office),
    );
    expect(owed.jobs).toHaveLength(0);
  });

  it("a void unbills the lines and clears invoicedAt; the stage stays, and the office is told (5)", async () => {
    const job = await fixedJob(unique("Voided job"));
    const invoice = await issue((await fromJob(job.jobId)).id);
    await run(
      "record.update",
      { object: JOB, id: job.jobId, values: { stage: stages["Trades:Invoiced"] } },
      staff(admin),
    );
    await voidInvoice(invoice.id);
    for (const id of [job.tiling, job.vanity, job.niche]) {
      expect((await get(LINE, id)).values).toMatchObject({ state: "approved", invoice: null });
      expect(await claimCount(id)).toBe(0);
    }
    const after = (await get(JOB, job.jobId)).values;
    expect(after.invoicedAt).toBeNull();
    expect(after.stage).toBe(stages["Trades:Invoiced"]);
    const told = await rawSql.all(
      "SELECT title FROM core_notifications WHERE user_id = ? AND title LIKE ?",
      admin.id,
      "%no longer invoiced%",
    );
    expect(told.length).toBeGreaterThan(0);
    // Billed again on a new invoice.
    expect((await fromJob(job.jobId)).lines).toHaveLength(3);
  });

  it("invoicedAt stays while another issued invoice still holds a line of the job (5)", async () => {
    const job = await fixedJob();
    const one = await issue((await fromJob(job.jobId, office, [job.tiling])).id);
    await issue((await fromJob(job.jobId, office, [job.vanity])).id);
    await voidInvoice(one.id);
    expect(await lineState(job.tiling)).toBe("approved");
    expect(await lineState(job.vanity)).toBe("billed");
    expect((await get(JOB, job.jobId)).values.invoicedAt).toEqual(expect.any(String));
  });

  it("a credit note for a whole line releases it; one for part of a line does not (6)", async () => {
    const job = await fixedJob();
    const invoice = await issue((await fromJob(job.jobId)).id);
    const line = (name: string) => invoice.lines.find((l) => l.description === name)?.id;
    const credit = async (lines: { lineId: string | undefined; quantity?: number }[]) => {
      const note = await run<{ id: string; version: number }>(
        "creditNote.create",
        { invoiceId: invoice.id, lines, reason: "Adjusted", settle: "reduce" },
        staff(admin),
      );
      await run("creditNote.issue", { id: note.id, version: note.version }, staff(admin));
    };
    // Part of the tiling (0.5 of 1.5 days): still billed.
    await credit([{ lineId: line("Tiling"), quantity: 0.5 }]);
    expect(await lineState(job.tiling)).toBe("billed");
    // The whole vanity: released, unbilled again.
    await credit([{ lineId: line("Vanity") }]);
    expect((await get(LINE, job.vanity)).values).toMatchObject({
      state: "approved",
      invoice: null,
    });
    // The rest of the tiling: now credited in full, released.
    await credit([{ lineId: line("Tiling") }]);
    expect(await lineState(job.tiling)).toBe("approved");
    expect(await lineState(job.niche)).toBe("billed");
    expect((await get(JOB, job.jobId)).values.invoicedAt).toEqual(expect.any(String));
  });

  it("an unpriced line is refused; without jobs:prices no job line goes on an invoice (7)", async () => {
    const jobId = await newJob("Unpriced", "time_and_materials");
    const material = await run<{ lineId: string }>(
      "x.jobs.addMaterial",
      { jobId, description: "Mystery part", quantity: 1 },
      staff(office),
    );
    await run("x.jobs.approveLine", { lineId: material.lineId }, staff(office));
    const unpriced = await refusal(fromJob(jobId));
    expect(unpriced.details).toMatchObject({
      rule: "not_priced",
      record: { object: LINE, id: material.lineId },
    });
    const job = await fixedJob();
    expect((await refusal(fromJob(job.jobId, writer))).code).toBe("forbidden");
    const draft = await run<Invoice>(
      "invoice.create",
      { billTo: { personId: customer } },
      staff(writer),
    );
    expect(
      (
        await refusal(
          run(
            "invoice.addLine",
            { id: draft.id, line: { billable: { object: LINE, id: job.tiling } } },
            staff(writer),
          ),
        )
      ).code,
    ).toBe("forbidden");
    expect(await claimCount(job.tiling)).toBe(0);
  });

  it("a line on a draft cannot be voided in Jobs, nor its invoice field written (8)", async () => {
    const job = await fixedJob();
    const invoice = await fromJob(job.jobId, office, [job.vanity]);
    const refused = await refusal(run("x.jobs.voidLine", { lineId: job.vanity }, staff(office)));
    expect(refused.code).toBe("conflict");
    expect(JSON.stringify(refused.details)).toContain("on_invoice");
    expect(JSON.stringify(refused.details)).toContain(invoice.id);
    expect(await lineState(job.vanity)).toBe("approved");
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: LINE, id: job.vanity, values: { invoice: null } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    // Off the draft, it may be voided.
    await run("invoice.delete", { id: invoice.id }, staff(office));
    await run("x.jobs.voidLine", { lineId: job.vanity }, staff(office));
    expect(await lineState(job.vanity)).toBe("void");
  });

  it("bills the job's organisation with its customer as contact, though they are not linked", async () => {
    const organisation = (
      await run<{ id: string }>("organisation.create", { name: unique("Acme ") }, staff(admin))
    ).id;
    const jobId = (
      await run<{ jobId: string }>(
        "x.jobs.enquire",
        { title: "Office fit-out", customerId: customer, organisationId: organisation },
        staff(office),
      )
    ).jobId;
    const fitOut = await addLine(jobId, "estimate", "Fit-out", 1, 1000);
    await run(
      "x.jobs.recordAcceptance",
      { jobId, how: "Phone", estimateLines: [fitOut] },
      staff(office),
    );
    const invoice = await fromJob(jobId);
    expect(invoice.billTo).toMatchObject({ personId: customer, organisationId: organisation });
    // Set again by staff on the draft, the job's pairing still stands.
    await run(
      "invoice.update",
      { id: invoice.id, billTo: { personId: customer, organisationId: organisation } },
      staff(office),
    );
    // Someone else, at no organisation and not the job's customer, is refused as its contact.
    const stranger = (
      await run<{ id: string }>(
        "person.create",
        { givenName: "Sam", familyName: unique("Stranger"), email: `${unique("s")}@example.com` },
        staff(admin),
      )
    ).id;
    expect(
      (
        await refusal(
          run(
            "invoice.update",
            { id: invoice.id, billTo: { personId: stranger, organisationId: organisation } },
            staff(office),
          ),
        )
      ).details.rule,
    ).toBe("contact_not_at_organisation");
    // An invoice about no job gets no such pass: the contact must be someone at the organisation.
    expect(
      (
        await refusal(
          run(
            "invoice.create",
            { billTo: { personId: customer, organisationId: organisation } },
            staff(office),
          ),
        )
      ).details.rule,
    ).toBe("contact_not_at_organisation");
    // Issued to the organisation, its customer the contact.
    const issued = await issue(invoice.id);
    expect(issued.state).toBe("issued");
    expect(issued.billTo).toMatchObject({ personId: customer, organisationId: organisation });
  });

  it("invoice.addLine takes one job line onto a draft, with a discount, and nothing else (1, 2)", async () => {
    const job = await fixedJob();
    const draft = await run<Invoice>(
      "invoice.create",
      { billTo: { personId: customer } },
      staff(office),
    );
    const added = await run<Invoice>(
      "invoice.addLine",
      { id: draft.id, line: { billable: { object: LINE, id: job.vanity } } },
      staff(office),
    );
    expect(added.lines).toHaveLength(1);
    expect(added.lines[0]).toMatchObject({
      description: "Vanity",
      quantity: 1,
      unitPrice: 80000,
      net: 80000,
      tax: 8000,
      taxRate: { key: "gst" },
    });
    expect(await claimCount(job.vanity)).toBe(1);
    expect((await get(LINE, job.vanity)).values.invoice).toBe(draft.id);
    // With a discount: $10 off before tax.
    const discounted = await run<Invoice>(
      "invoice.addLine",
      {
        id: draft.id,
        line: {
          billable: { object: LINE, id: job.niche },
          discount: { kind: "amount", value: 1000, reason: "Goodwill" },
        },
      },
      staff(office),
    );
    expect(discounted.lines[1]).toMatchObject({
      description: "Niche",
      unitPrice: 25000,
      net: 24000,
      tax: 2400,
    });
    expect((await get(LINE, job.niche)).values.invoice).toBe(draft.id);
    // Anything but a discount is refused: the line is written from the record.
    for (const extra of [{ description: "Other words" }, { unitPrice: 1 }, { taxRate: "free" }]) {
      expect(
        (
          await refusal(
            run(
              "invoice.addLine",
              { id: draft.id, line: { billable: { object: LINE, id: job.tiling }, ...extra } },
              staff(office),
            ),
          )
        ).details.rule,
      ).toBe("from_billable");
    }
    expect(await claimCount(job.tiling)).toBe(0);
  });

  it("on a document typed with tax, a line's price before tax has its tax added; a change of mode keeps its net (1)", async () => {
    const settings = (amountsIncludeTax: boolean) =>
      run(
        "invoice.settings.update",
        {
          taxRates: [
            { key: "gst", label: "GST", rate: 1000, retired: false },
            { key: "free", label: "GST free", rate: 0, retired: false },
          ],
          defaultTaxRate: "gst",
          amountsIncludeTax,
        },
        staff(admin),
      );
    const job = await fixedJob();
    let invoice: Invoice;
    await settings(true);
    try {
      invoice = await fromJob(job.jobId, office, [job.vanity]);
    } finally {
      await settings(false);
    }
    // $800 before tax at 10%: $880 typed with tax; its net and tax as the job line's.
    expect(invoice.lines[0]).toMatchObject({
      unitPrice: 88000,
      net: 80000,
      tax: 8000,
      total: 88000,
    });
    // Typed without tax now: priced from the line's $800 again, not from $880 less tax.
    const exclusive = await run<Invoice>(
      "invoice.update",
      { id: invoice.id, taxMode: "exclusive" },
      staff(office),
    );
    expect(exclusive.lines[0]).toMatchObject({
      unitPrice: 80000,
      net: 80000,
      tax: 8000,
      total: 88000,
    });
    // And with tax again: the same.
    const inclusive = await run<Invoice>(
      "invoice.update",
      { id: invoice.id, taxMode: "inclusive" },
      staff(office),
    );
    expect(inclusive.lines[0]).toMatchObject({ unitPrice: 88000, net: 80000, tax: 8000 });
  });

  it("a job with no customer is refused, naming why", async () => {
    const jobId = (
      await run<{ jobId: string }>("x.jobs.enquire", { title: "Internal" }, staff(office))
    ).jobId;
    expect((await refusal(fromJob(jobId))).details.rule).toBe("no_bill_to");
  });
});
