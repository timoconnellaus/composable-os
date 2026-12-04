// Stage 39 step 8 (ADR 0757): `billable` and invoicing a job's lines, in the real host with the
// Jobs pack installed as shipped and stage 35's invoices, real D1. The examples the owner agreed
// (docs/stages/39-jobs.md, "Step 8: `billable` and invoicing a job's lines", criteria 1 to 8).
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { createAdmin, createMember, db, host, unique } from "./helpers.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  jobs: packFiles(
    import.meta.glob<string>("../../../packs/jobs/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "jobs"),
    { id: "jobs", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const JOB = "jobs.job";
const LINE = "jobs.line";

let admin: ActingUser;
/** jobs:prices and every invoices permission: the office that bills. */
let biller: ActingUser;
/** invoices:write but not jobs:prices. */
let clerk: ActingUser;
let customer: string;
let organisation: string;
const stages: Record<string, string> = {};
let projects: string;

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

/** Everything a refusal carries, as text: its code, message and details (a tool's unwrapped). */
async function refusal(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: unknown };
    return JSON.stringify({ code: e.code, message: e.message, details: e.details });
  }
  throw new Error("expected a refusal");
}

async function staffAccount(name: string, permissions: string[]) {
  const id = `usr_${unique("b")}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, 1, ?, ?, 'member')",
  )
    .bind(id, name, `${unique("b")}@example.com`, now, now)
    .run();
  const user = { id, email: "", name, role: "member" } as ActingUser;
  await run("user.setPermissions", { id, permissions }, staff(admin));
  return user;
}

interface InvLine {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  taxRate: { key: string } | null;
}
interface Invoice {
  id: string;
  state: string;
  version: number;
  taxMode: string;
  about: { object: string; id: string } | null;
  billTo: { personId: string | null; organisationId: string | null };
  lines: InvLine[];
}

type Rec = { id: string; values: Record<string, unknown> };
const get = (object: string, id: string) => run<Rec>("record.get", { object, id }, staff(admin));
const lineState = async (id: string) => (await get(LINE, id)).values.state;
const invoicedAt = async (jobId: string) => (await get(JOB, jobId)).values.invoicedAt ?? null;

async function newJob(
  title: string,
  extra: Record<string, unknown> = {},
): Promise<{ jobId: string }> {
  return run(
    "x.jobs.enquire",
    {
      title,
      customerId: customer,
      site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" },
      ...extra,
    },
    staff(admin),
  );
}

async function addLine(jobId: string, values: Record<string, unknown>): Promise<string> {
  return (
    await run<{ lineId: string }>(
      "x.jobs.addLine",
      { jobId, quantity: 1, ...values, description: values.description ?? unique("Line ") },
      staff(biller),
    )
  ).lineId;
}

/** An approved material line on a time and materials job. */
async function approvedMaterial(jobId: string, values: Record<string, unknown> = {}) {
  const lineId = await addLine(jobId, { kind: "material", unitPrice: 10, ...values });
  await run("x.jobs.approveLine", { lineId }, staff(biller));
  return lineId;
}

/** A time and materials job with `n` approved material lines. */
async function tmJob(n = 1) {
  const { jobId } = await newJob(unique("T&M "), { billing: "time_and_materials" });
  const lines: string[] = [];
  for (let i = 0; i < n; i++) lines.push(await approvedMaterial(jobId, { quantity: 2 }));
  return { jobId, lines };
}

const fromRecord = (jobId: string, lineIds?: string[], ctx = staff(biller)) =>
  run<Invoice>(
    "invoice.fromRecord",
    { about: { object: JOB, id: jobId }, ...(lineIds ? { lineIds } : {}) },
    ctx,
  );

const invoiceGet = (id: string) => run<Invoice>("invoice.get", { id }, staff(biller));

async function versionOf(table: "core_invoice" | "core_credit_note", id: string) {
  return (
    (await env.DB.prepare(`SELECT version FROM ${table} WHERE id = ?`).bind(id).first()) as {
      version: number;
    }
  ).version;
}

const issue = async (id: string) =>
  run<Invoice>(
    "invoice.issue",
    { id, version: await versionOf("core_invoice", id) },
    staff(biller),
  );

const voidInvoice = async (id: string) =>
  run(
    "invoice.void",
    { id, reason: "Wrong job", version: await versionOf("core_invoice", id) },
    staff(biller),
  );

async function credit(invoiceId: string, lines: { lineId: string; quantity?: number }[]) {
  const note = await run<{ id: string }>(
    "creditNote.create",
    { invoiceId, lines, reason: "Credited", settle: "reduce" },
    staff(biller),
  );
  return run(
    "creditNote.issue",
    { id: note.id, version: await versionOf("core_credit_note", note.id) },
    staff(biller),
  );
}

/** The invoice line taken from a job line, found by the job line's description. */
async function invoiceLineOf(invoice: Invoice, jobLineId: string) {
  const description = (await get(LINE, jobLineId)).values.description;
  return invoice.lines.find((l) => l.description === description);
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://studio.test"] },
    staff(admin),
  );
  await run(
    "invoice.settings.update",
    {
      taxRates: [
        { key: "gst", label: "GST", rate: 1000, retired: false },
        { key: "free", label: "GST free", rate: 0, retired: false },
      ],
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
    staff(admin),
  );
  biller = await staffAccount("Bea Biller", [
    "jobs:prices",
    "invoices:write",
    "invoices:send",
    "invoices:credit",
    "invoices:payments",
  ]);
  clerk = await staffAccount("Cal Clerk", ["invoices:write", "invoices:send"]);
  await createMember();
  customer = (
    await run<{ id: string }>(
      "person.create",
      {
        givenName: "Casey",
        familyName: unique("Customer"),
        emails: [{ email: `${unique("casey")}@example.com` }],
      },
      staff(admin),
    )
  ).id;
  organisation = (
    await run<{ id: string }>("organisation.create", { name: unique("Acme ") }, staff(admin))
  ).id;
  const { results } = await env.DB.prepare(
    "SELECT s.id AS id, s.name AS name, p.name AS pipeline FROM rec_x_jobs_stage s JOIN rec_x_jobs_pipeline p ON p.id = s.pipeline",
  ).all<{ id: string; name: string; pipeline: string }>();
  for (const r of results) stages[`${r.pipeline}:${r.name}`] = r.id;
  projects = String(
    (
      await env.DB.prepare("SELECT id FROM rec_x_jobs_pipeline WHERE name = 'Projects'").first<{
        id: string;
      }>()
    )?.id,
  );
}, 180_000);

describe("invoicing a job's lines (stage 39 step 8)", () => {
  it("1. a fixed-price job's draft holds its approved estimate and variation lines, priced from them, in the job's order", async () => {
    const { jobId } = await newJob(unique("Fixed "));
    const est = await addLine(jobId, {
      kind: "estimate",
      description: "Downlights fitted",
      quantity: 6,
      unit: "each",
      unitPrice: 45,
    });
    const notAgreed = await addLine(jobId, {
      kind: "estimate",
      description: "Not agreed",
      unitPrice: 99,
    });
    await run(
      "x.jobs.recordAcceptance",
      { jobId, how: "Signed paper estimate", estimateLines: [est] },
      staff(admin),
    );
    const variation = await run<{ variationId: string; lineIds: string[] }>(
      "x.jobs.proposeVariation",
      {
        jobId,
        title: "Extra point",
        why: "Asked",
        lines: [{ description: "Power point", quantity: 1 }],
      },
      staff(admin),
    );
    const priced = await run<{ id: string }>(
      "x.jobs.editLine",
      { lineId: variation.lineIds[0], unitPrice: 120 },
      staff(biller),
    );
    await run(
      "x.jobs.approveVariation",
      { variationId: variation.variationId, note: "Yes on the phone" },
      staff(admin),
    );
    const material = await approvedMaterial(jobId, { description: "Cable used" });

    const draft = await fromRecord(jobId);
    expect(draft.state).toBe("draft");
    expect(draft.about).toEqual({ object: JOB, id: jobId });
    expect(draft.taxMode).toBe("exclusive");
    expect(draft.lines.map((l) => l.description)).toEqual(["Downlights fitted", "Power point"]);
    expect(draft.lines[0]).toMatchObject({ quantity: 6, unit: "each", unitPrice: 4500 });
    expect(draft.lines[1]).toMatchObject({ quantity: 1, unitPrice: 12000 });
    expect(await invoiceLineOf(draft, notAgreed)).toBeUndefined();
    expect(await invoiceLineOf(draft, material)).toBeUndefined();
    expect(priced.id).toBeTruthy();
  });

  it("1. a time and materials job's draft holds its approved material lines and leaves estimates, drafts and void lines off", async () => {
    const { jobId } = await newJob(unique("Hourly "), { billing: "time_and_materials" });
    const estimate = await addLine(jobId, {
      kind: "estimate",
      description: "Guess",
      unitPrice: 500,
    });
    const used = await approvedMaterial(jobId, { description: "Mixer tap", unitPrice: 89.99 });
    const draftLine = await addLine(jobId, {
      kind: "material",
      description: "Still a draft",
      unitPrice: 5,
    });
    const voided = await approvedMaterial(jobId, { description: "Voided washer" });
    await run("x.jobs.voidLine", { lineId: voided }, staff(biller));

    const draft = await fromRecord(jobId);
    expect(draft.lines.map((l) => l.description)).toEqual(["Mixer tap"]);
    expect(draft.lines[0]?.unitPrice).toBe(8999);
    for (const off of [estimate, draftLine, voided]) {
      expect(await invoiceLineOf(draft, off)).toBeUndefined();
    }
    expect(used).toBeTruthy();
  });

  it("bills the job's organisation with its customer as contact, else the customer; with neither, no_bill_to", async () => {
    const plain = await tmJob();
    expect((await fromRecord(plain.jobId)).billTo).toMatchObject({
      personId: customer,
      organisationId: null,
    });
    const { jobId: orgJob } = await newJob(unique("Org "), {
      billing: "time_and_materials",
      organisationId: organisation,
    });
    await approvedMaterial(orgJob);
    expect((await fromRecord(orgJob)).billTo).toMatchObject({
      personId: customer,
      organisationId: organisation,
    });
    const { jobId: project } = await run<{ jobId: string }>(
      "x.jobs.enquire",
      { title: unique("Internal project "), pipelineId: projects, billing: "time_and_materials" },
      staff(admin),
    );
    await approvedMaterial(project);
    expect(await refusal(fromRecord(project))).toContain("no_bill_to");
  });

  it("takes only the lines named, and a line's tax rate from its tax code when it names one of the business's rates", async () => {
    const { jobId } = await newJob(unique("Named "), { billing: "time_and_materials" });
    const free = await approvedMaterial(jobId, { description: "Tax free part", taxCode: "free" });
    const unknown = await approvedMaterial(jobId, { description: "Odd code", taxCode: "nonsense" });
    const left = await approvedMaterial(jobId, { description: "Left for later" });
    const draft = await fromRecord(jobId, [free, unknown]);
    expect(draft.lines.map((l) => l.description)).toEqual(["Tax free part", "Odd code"]);
    expect((await invoiceLineOf(draft, free))?.taxRate?.key).toBe("free");
    expect((await invoiceLineOf(draft, unknown))?.taxRate?.key).toBe("gst");
    expect(await invoiceLineOf(draft, left)).toBeUndefined();
    // The one left is still claimable: a second draft takes it, and only it.
    const second = await fromRecord(jobId);
    expect(second.lines.map((l) => l.description)).toEqual(["Left for later"]);
  });

  it("2. the same line on a second draft is refused (already_claimed, naming the document), by fromRecord and by addLine", async () => {
    const { jobId, lines } = await tmJob();
    const first = await fromRecord(jobId);
    const other = await fromRecord((await tmJob()).jobId);
    const byFrom = await refusal(fromRecord(jobId, [lines[0] as string]));
    expect(byFrom).toContain("already_claimed");
    expect(byFrom).toContain(first.id);
    const byAdd = await refusal(
      run(
        "invoice.addLine",
        { id: other.id, line: { billable: { object: LINE, id: lines[0] } } },
        staff(biller),
      ),
    );
    expect(byAdd).toContain("already_claimed");
    expect((await invoiceGet(other.id)).lines).toHaveLength(1);
  });

  it("2. two drafts at once naming one line: exactly one holds it", async () => {
    const { jobId, lines } = await tmJob();
    const results = await Promise.allSettled([fromRecord(jobId, lines), fromRecord(jobId, lines)]);
    const made = results.filter(
      (r) => r.status === "fulfilled",
    ) as PromiseFulfilledResult<Invoice>[];
    expect(made).toHaveLength(1);
    expect(made[0]?.value.lines).toHaveLength(1);
  });

  it("3. removing the line from the draft, or deleting the draft, makes it claimable again", async () => {
    const { jobId, lines } = await tmJob(2);
    const draft = await fromRecord(jobId);
    const onDraft = (await invoiceLineOf(draft, lines[0] as string)) as InvLine;
    await run(
      "invoice.removeLine",
      { lineId: onDraft.id, version: await versionOf("core_invoice", draft.id) },
      staff(biller),
    );
    const again = await fromRecord(jobId, [lines[0] as string]);
    expect(again.lines).toHaveLength(1);
    // The other is still the first draft's until that draft is deleted.
    expect(await refusal(fromRecord(jobId, [lines[1] as string]))).toContain("already_claimed");
    await run(
      "invoice.delete",
      { id: draft.id, version: await versionOf("core_invoice", draft.id) },
      staff(biller),
    );
    const third = await fromRecord(jobId, [lines[1] as string]);
    expect(third.lines).toHaveLength(1);
  });

  it("a billable line's words and numbers are not edited on the draft", async () => {
    const { jobId, lines } = await tmJob();
    const draft = await fromRecord(jobId);
    const onDraft = (await invoiceLineOf(draft, lines[0] as string)) as InvLine;
    for (const change of [{ description: "Changed" }, { quantity: 9 }, { unitPrice: 1 }]) {
      await refusal(
        run(
          "invoice.updateLine",
          { lineId: onDraft.id, version: await versionOf("core_invoice", draft.id), ...change },
          staff(biller),
        ),
      );
    }
    expect((await invoiceGet(draft.id)).lines[0]).toMatchObject({
      description: onDraft.description,
      quantity: onDraft.quantity,
      unitPrice: onDraft.unitPrice,
    });
  });

  it("4. issuing moves its lines to billed and sets invoicedAt; the Invoiced stage then accepts the job; unbilled leaves them out", async () => {
    const { jobId, lines } = await tmJob(2);
    expect(await invoicedAt(jobId)).toBeNull();
    // Invoiced is refused before.
    await refusal(
      run(
        "record.update",
        { object: JOB, id: jobId, values: { stage: stages["Trades:Invoiced"] } },
        staff(admin),
      ),
    );
    const draft = await fromRecord(jobId);
    // On a draft, still unbilled, shown as on a draft invoice.
    const before = await run<{ jobs: { lines: Record<string, unknown>[] }[] }>(
      "x.jobs.unbilled",
      { jobId },
      staff(biller),
    );
    const entries = before.jobs[0]?.lines ?? [];
    expect(entries.map((l) => l.lineId)).toEqual(lines);
    for (const e of entries) expect(JSON.stringify(e).toLowerCase()).toContain("draft");
    await issue(draft.id);
    for (const l of lines) expect(await lineState(l)).toBe("billed");
    const first = await invoicedAt(jobId);
    expect(first).toBeTruthy();
    await run(
      "record.update",
      { object: JOB, id: jobId, values: { stage: stages["Trades:Invoiced"] } },
      staff(admin),
    );
    expect((await get(JOB, jobId)).values.stage).toBe(stages["Trades:Invoiced"]);
    const after = await run<{ jobs: unknown[] }>("x.jobs.unbilled", { jobId }, staff(biller));
    expect(after.jobs).toEqual([]);
  });

  it("5. voiding the invoice gives the lines back and clears invoicedAt when no other invoice claims the job's lines; the stage is unchanged", async () => {
    const { jobId, lines } = await tmJob(2);
    const one = await issue((await fromRecord(jobId, [lines[0] as string])).id);
    const at = await invoicedAt(jobId);
    const two = await issue((await fromRecord(jobId, [lines[1] as string])).id);
    // A second invoice leaves the first date.
    expect(await invoicedAt(jobId)).toBe(at);
    await run(
      "record.update",
      { object: JOB, id: jobId, values: { stage: stages["Trades:Invoiced"] } },
      staff(admin),
    );
    await voidInvoice(one.id);
    expect(await lineState(lines[0] as string)).toBe("approved");
    expect(await lineState(lines[1] as string)).toBe("billed");
    expect(await invoicedAt(jobId)).toBe(at);
    await voidInvoice(two.id);
    expect(await lineState(lines[1] as string)).toBe("approved");
    expect(await invoicedAt(jobId)).toBeNull();
    expect((await get(JOB, jobId)).values.stage).toBe(stages["Trades:Invoiced"]);
    // Unbilled again, and claimable again.
    const owed = await run<{ jobs: { lines: { lineId: string }[] }[] }>(
      "x.jobs.unbilled",
      { jobId },
      staff(biller),
    );
    expect(owed.jobs[0]?.lines.map((l) => l.lineId)).toEqual(lines);
    expect((await fromRecord(jobId)).lines).toHaveLength(2);
  });

  it("6. a credit note for a whole line releases it; one for part of a line does not", async () => {
    const { jobId, lines } = await tmJob(2);
    const invoice = await issue((await fromRecord(jobId)).id);
    const whole = (await invoiceLineOf(invoice, lines[0] as string)) as InvLine;
    const part = (await invoiceLineOf(invoice, lines[1] as string)) as InvLine;
    await credit(invoice.id, [{ lineId: part.id, quantity: 1 }]);
    expect(await lineState(lines[1] as string)).toBe("billed");
    await credit(invoice.id, [{ lineId: whole.id }]);
    expect(await lineState(lines[0] as string)).toBe("approved");
    // The other line is still on an issued invoice: invoicedAt stays.
    expect(await invoicedAt(jobId)).toBeTruthy();
    expect((await fromRecord(jobId, [lines[0] as string])).lines).toHaveLength(1);
  });

  it("7. an unpriced line is refused (not_priced, naming it)", async () => {
    const { jobId } = await newJob(unique("Unpriced "));
    const priced = await addLine(jobId, { kind: "estimate", description: "Priced", unitPrice: 50 });
    const unpriced = await addLine(jobId, { kind: "estimate", description: "No price yet" });
    await run(
      "x.jobs.recordAcceptance",
      { jobId, how: "Email", estimateLines: [priced, unpriced] },
      staff(admin),
    );
    const refused = await refusal(fromRecord(jobId));
    expect(refused).toContain("not_priced");
    expect(refused).toContain(unpriced);
    const draft = await fromRecord(jobId, [priced]);
    const byAdd = await refusal(
      run(
        "invoice.addLine",
        { id: draft.id, line: { billable: { object: LINE, id: unpriced } } },
        staff(biller),
      ),
    );
    expect(byAdd).toContain("not_priced");
    expect((await invoiceGet(draft.id)).lines).toHaveLength(1);
  });

  it("7. a caller without jobs:prices cannot add a job's lines; a line the job's basis does not bill, or not approved, is not taken", async () => {
    const { jobId, lines } = await tmJob();
    expect(await refusal(fromRecord(jobId, undefined, staff(clerk)))).toContain("forbidden");
    const typed = await run<Invoice>(
      "invoice.create",
      { billTo: { personId: customer }, lines: [{ description: "Call out", unitPrice: 9000 }] },
      staff(clerk),
    );
    await refusal(
      run(
        "invoice.addLine",
        { id: typed.id, line: { billable: { object: LINE, id: lines[0] } } },
        staff(clerk),
      ),
    );
    expect((await invoiceGet(typed.id)).lines).toHaveLength(1);
    // A material line of a fixed-price job, and a draft line, are not billable.
    const { jobId: fixed } = await newJob(unique("Fixed material "));
    const material = await approvedMaterial(fixed);
    const draftLine = await addLine(jobId, { kind: "material", unitPrice: 3 });
    for (const id of [material, draftLine]) {
      await refusal(
        run(
          "invoice.addLine",
          { id: typed.id, line: { billable: { object: LINE, id } } },
          staff(biller),
        ),
      );
    }
    expect((await invoiceGet(typed.id)).lines).toHaveLength(1);
    // The clerk's refusal claimed nothing: the biller still can.
    expect((await fromRecord(jobId)).lines).toHaveLength(1);
  });

  it("8. voiding a line that is on a draft is refused in Jobs (on_invoice, naming the document) until it is off the draft", async () => {
    const { jobId, lines } = await tmJob();
    const draft = await fromRecord(jobId);
    const refused = await refusal(run("x.jobs.voidLine", { lineId: lines[0] }, staff(biller)));
    expect(refused).toContain("on_invoice");
    expect(refused).toContain(draft.id);
    expect(await lineState(lines[0] as string)).toBe("approved");
    const onDraft = (await invoiceLineOf(draft, lines[0] as string)) as InvLine;
    await run(
      "invoice.removeLine",
      { lineId: onDraft.id, version: await versionOf("core_invoice", draft.id) },
      staff(biller),
    );
    await run("x.jobs.voidLine", { lineId: lines[0] }, staff(biller));
    expect(await lineState(lines[0] as string)).toBe("void");
  });
});
