// Jobs' staff tools (stage 39, step 5; ADR 0756). They become operations x.jobs.<tool>, run in the
// sandbox, and reach the host only through ctx.ops. None of them holds a rule: which stage needs
// which fact, who may be on a visit and when, a clash, the crew's reach, which moves a visit, a
// crew place, a line and a variation may make and who may make them are the host's (index.ts). A
// tool asks, and reports what the host answered.
//
// Who may call which:
//   - jobs:manage (every admin and member): enquiries, a job's summary, the office's record of an
//     acceptance and of a variation's decision on the customer's word (a person's own act: the
//     host records it as the office's acceptance, holds what it covers and emails the customer a
//     copy, ADR 0753), marking visits;
//   - jobs:schedule (every admin and member; with Rostering installed the host lets only a
//     rosterer say who works a shift, ADR 0626): booking, moving and cancelling visits, putting
//     crew on and off them. Each is a person's act: an AI's call waits for a person;
//   - jobs:crew (the crew role, and every member): their visits and jobs, marking a visit on the
//     way, on site, done or missed (their own act), materials and variations, what was done, and
//     starting the customer's approval or sign-off on the business's phone (their own act; the
//     host makes the one-time page, ADR 0753, and holds who may sign it). Under the crew role
//     the host holds the account to its own jobs (ADR 0755), so these tools take what it reaches;
//   - jobs:prices (restricted, ADR 0625: admins and whoever an admin grants): lines with prices,
//     approving and voiding lines, and what is unbilled, as numbers and as a CSV (audited).
// No tool here returns a price, a cost or a rate but those naming jobs:prices.
//
// Time on a job (stage 104 step 10, ADR 1384): clockIn and clockOut are the caller's own act and
// call stage 58's time operations, which hold every rule of an entry; jobTime reads a job's time
// and draftLabour turns its approved time into labour lines, a person and rate each.
//
// Not here yet: the customer's link and My account (step 6).
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  BILLING_OF,
  type Billing,
  CALL_OUT_ITEM,
  callOutOf,
  callOutWords,
  coveredMinutes,
  depositAmount,
  depositAs,
  depositFromSettings,
  FIXED_PRICE_ITEM,
  jobSums,
  labourWords,
  lineKey,
  minor,
  ON_SITE_OVER,
  overDepositLimit,
  PRICING,
  type Pricing,
  pricingOf,
  type QuoteDeposit,
} from "./pricing.ts";
import { depositLimit, SETTINGS } from "./settings.ts";

export const JOB = "jobs.job";
export const SITE = "jobs.site";
export const STAGE = "jobs.stage";
export const VISIT_TYPE = "jobs.visittype";
export const VISIT = "jobs.visit";
export const PLACE = "jobs.assignment";
export const LINE = "jobs.line";
export const PHOTO = "jobs.photo";
export const VARIATION = "jobs.variation";
export const PRICE = "jobs.price";
export const ORDER = "jobs.order";
export const SERVICE = "jobs.service";
export const CREW_TEAM = "jobs.crewteam";
export const CREW_MEMBER = "jobs.crewmember";
export const RATE = "jobs.rate";
export const LABOUR_TIME = "jobs.labourtime";
export const MANAGE = "jobs:manage";
export const SCHEDULE = "jobs:schedule";
export const CREW = "jobs:crew";
export const PRICES = "jobs:prices";

/** A record as record.get, record.create and record.update return it. */
export interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
  warnings?: Warning[];
}
interface Warning {
  code: string;
  account?: string | null;
  message: string;
}
interface Page {
  items: HostRecord[];
  nextCursor?: string | null;
}

export const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
/** A user field's value as an id (it may be read as `{ id }`). */
const idOf = (value: unknown): string | null =>
  value && typeof value === "object" && "id" in value
    ? text((value as { id: unknown }).id)
    : text(value);
export const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);
const id = z.string().min(1).max(64);
const words = (max: number) => z.string().trim().min(1).max(max);
const requestId = z
  .string()
  .trim()
  .min(8)
  .max(64)
  .optional()
  .describe(
    "A key the caller makes once per action and sends again on a retry (a phone with poor " +
      "signal): the same request finds what the first made instead of making it twice",
  );
const instant = z.string().datetime({ offset: true });

const codeOf = (error: unknown) =>
  error instanceof OpsCallError ? error.code : (error as { code?: string })?.code;
const isConflict = (error: unknown) => codeOf(error) === "conflict";

function staffOf(ctx: ExtensionContext) {
  if (ctx.caller?.kind !== "staff") {
    throw new OpsCallError("forbidden", "Only a staff member uses this tool");
  }
  return ctx.caller;
}

const get = (ctx: ExtensionContext, object: string, recordId: string) =>
  ctx.ops.call<HostRecord>("record.get", { object, id: recordId });

/** The live record of `object` holding `key`, or null. */
async function byKey(
  ctx: ExtensionContext,
  object: string,
  key: string,
  states?: readonly string[],
): Promise<HostRecord | null> {
  const page = await ctx.ops.call<Page>("record.list", {
    object,
    filter: states
      ? {
          and: [
            { field: "requestKey", op: "eq", value: key },
            { field: "state", op: "in", value: states },
          ],
        }
      : { field: "requestKey", op: "eq", value: key },
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** Records of `object` by id, in one list call per 100 ids. */
async function byIds(ctx: ExtensionContext, object: string, ids: readonly string[]) {
  const found = new Map<string, HostRecord>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const page = await ctx.ops.call<Page>("record.list", {
      object,
      filter: { field: "id", op: "in", value: unique.slice(i, i + 100) },
      limit: 100,
    });
    for (const r of page.items) found.set(r.id, r);
  }
  return found;
}

const warningOut = z.object({
  code: z.string(),
  account: z.string().nullable(),
  message: z.string(),
});
const clientOut = z
  .object({
    as: z.enum(["tenant", "customer"]),
    label: z.string(),
    name: z.string().nullable(),
    phone: z.string().nullable(),
  })
  .nullable();

const warningsOf = (r: HostRecord): z.infer<typeof warningOut>[] =>
  (r.warnings ?? []).map((w) => ({
    code: w.code,
    account: text(w.account),
    message: w.message,
  }));

const VISIT_STATES = ["booked", "on_the_way", "on_site", "done", "missed", "cancelled"] as const;
const VISIT_OPEN = ["booked", "on_the_way", "on_site"] as const;
const LINE_STATES = ["draft", "approved", "billed", "void"] as const;
const LINE_KINDS = ["estimate", "variation", "material", "labour"] as const;
const VARIATION_STATES = ["proposed", "approved", "declined", "withdrawn"] as const;

const visitState = (v: unknown) => (text(v) as (typeof VISIT_STATES)[number] | null) ?? null;

// --- Enquiries -----------------------------------------------------------------------------------

const siteInput = z.object({
  name: words(200).optional().describe("How the office knows it; the street address by default"),
  line1: words(200),
  line2: z.string().trim().max(200).optional(),
  suburb: z.string().trim().max(100).optional(),
  region: z.string().trim().max(100).optional(),
  postcode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(100).optional(),
  hazards: z.string().trim().max(2000).optional(),
  gettingIn: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .describe("How the crew finds the place and gets in; no access codes"),
});

/** A customer not on file yet, as the office types them in with a new job. */
const newCustomer = z.object({
  firstName: words(100),
  lastName: z.string().trim().max(100).optional(),
  mobile: z.string().trim().max(40).optional(),
  email: z.string().trim().max(200).optional(),
});

export const enquire = defineTool({
  description:
    "Takes an enquiry: a new job at the first stage of its pipeline (Trades unless another is " +
    "named), for a customer (a Person id, or a new customer's name with a mobile or an email) " +
    "and at a site (an existing site's id, or a new site's address, made for the same " +
    "customer). A new customer who may already be on file is refused (conflict, rule " +
    "`possible_duplicates` or `person_exists`, naming who): send it again with that person's " +
    "id as customerId, or with confirmNew for someone new. A plain project names no site and the " +
    "Projects pipeline. When another business ordered the work, name it (organisationId) and " +
    "give its order: its own number and its spending limit. Pass requestId to make it safe to " +
    "send again. Opens the new job.",
  input: z.object({
    title: words(200),
    customerId: id.optional().describe("The Person the work is for"),
    customer: newCustomer.optional().describe("A new customer, when customerId is not given"),
    confirmNew: z
      .boolean()
      .optional()
      .describe("The new customer is someone new, whoever else has that name or number"),
    organisationId: id.optional(),
    siteId: id.optional(),
    site: siteInput.optional().describe("A new site, when siteId is not given"),
    pipelineId: id.optional(),
    billing: z.enum(["fixed", "time_and_materials"]).optional(),
    workTypeId: id
      .optional()
      .describe("The type of work (a visit type): it gives the way the job is priced"),
    pricing: z
      .enum(PRICING)
      .optional()
      .describe("The way this job is priced, where it is not the type of work's own"),
    outOfHours: z.boolean().optional().describe("The work is done out of hours"),
    urgent: z.boolean().optional().describe("First in its group in every list of jobs"),
    description: z.string().trim().max(5000).optional(),
    order: z
      .object({
        number: z.string().trim().max(100).optional(),
        spendingLimit: z
          .number()
          .min(0)
          .max(10_000_000)
          .optional()
          .describe("In the base currency, before tax"),
        received: z.enum(["typed", "phone", "email"]).optional(),
      })
      .optional()
      .describe("The ordering business's work order; needs organisationId"),
    requestId,
  }),
  output: z.object({
    jobId: z.string(),
    orderId: z.string().nullable(),
    siteId: z.string().nullable(),
    stageId: z.string().nullable(),
    existing: z.boolean().describe("True when this request had already made the job"),
    open: z.object({ object: z.literal(JOB), id: z.string() }),
  }),
  risk: "write",
  permission: MANAGE,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    if (input.siteId && input.site) {
      throw new OpsCallError("invalid_input", "Give siteId or a new site, not both");
    }
    if (input.customerId && input.customer) {
      throw new OpsCallError("invalid_input", "Give customerId or a new customer, not both");
    }
    const mobile = input.customer?.mobile || null;
    const email = input.customer?.email || null;
    if (input.customer && !mobile && !email) {
      throw new OpsCallError("invalid_input", "Add a mobile number", { field: "mobile" });
    }
    /** The new customer as the host takes a person. */
    const person = input.customer && {
      givenName: input.customer.firstName,
      ...(input.customer.lastName ? { familyName: input.customer.lastName } : {}),
      ...(mobile ? { phones: [{ number: mobile, label: "mobile", primary: true }] } : {}),
      ...(email ? { emails: [{ email, primary: true }] } : {}),
    };
    if (input.order && !input.organisationId) {
      throw new OpsCallError("invalid_input", "A work order names the business that sent it");
    }
    // The key names who asked and the request: another person's retry never finds this job.
    const key = input.requestId ? `enquire:${caller.userId}:${input.requestId}` : null;
    // The job's work order, made once: a retry after the job was made still gives it one.
    const orderOf = async (jobId: string): Promise<string | null> => {
      if (!input.order) return null;
      const find = () =>
        ctx.ops.call<Page>("record.list", {
          object: ORDER,
          filter: { field: "job", op: "eq", value: jobId },
          limit: 1,
        });
      const found = (await find()).items[0];
      if (found) return found.id;
      try {
        const made = await ctx.ops.call<HostRecord>("record.create", {
          object: ORDER,
          values: {
            job: jobId,
            ...(input.order.number ? { number: input.order.number } : {}),
            ...(input.order.spendingLimit !== undefined
              ? { spendingLimit: input.order.spendingLimit }
              : {}),
            ...(input.order.received ? { received: input.order.received } : {}),
          },
        });
        return made.id;
      } catch (error) {
        // One for a job: the same request at once made it.
        const other = isConflict(error) ? (await find()).items[0] : undefined;
        if (other) return other.id;
        throw error;
      }
    };
    const done = async (job: HostRecord, existing: boolean) => ({
      jobId: job.id,
      orderId: await orderOf(job.id),
      siteId: text(job.values.site),
      stageId: text(job.values.stage),
      existing,
      open: { object: JOB, id: job.id } as const,
    });
    const siteValues = input.site && {
      ...Object.fromEntries(
        Object.entries(input.site).filter(([, v]) => v !== undefined && v !== ""),
      ),
      name: input.site.name ?? input.site.line1,
    };
    // A new site is made after its job, never before: a job that is refused leaves no site (or
    // customer) behind, and a job whose site was not made is given it when the request comes again.
    const sited = async (job: HostRecord): Promise<HostRecord> => {
      if (!siteValues || text(job.values.site)) return job;
      const customer = text(job.values.customer);
      const site = await ctx.ops.call<HostRecord>("record.create", {
        object: SITE,
        values: { ...siteValues, ...(customer ? { customer } : {}) },
      });
      return ctx.ops.call<HostRecord>("record.update", {
        object: JOB,
        id: job.id,
        values: { site: site.id },
      });
    };
    if (key) {
      const found = await byKey(ctx, JOB, key);
      if (found) return done(await sited(found), true);
    }
    // Before anything is made: a way to price and a billing basis that disagree make nothing.
    const priced = await pricedAs(ctx, input, null);
    if (priced.pricing && input.billing && input.billing !== priced.billing) {
      throw new OpsCallError(
        "invalid_input",
        `A job priced by ${priced.pricing} is charged as ${priced.billing}: leave billing out`,
      );
    }
    const values = {
      title: input.title,
      ...(input.organisationId ? { organisation: input.organisationId } : {}),
      ...(input.siteId ? { site: input.siteId } : {}),
      ...(input.pipelineId ? { pipeline: input.pipelineId } : {}),
      ...(input.billing ? { billing: input.billing } : {}),
      ...priced.values,
      ...(input.urgent ? { urgent: true } : {}),
      ...(input.description ? { description: input.description } : {}),
      ...(key ? { requestKey: key } : {}),
    };
    let job: HostRecord;
    try {
      if (person) {
        // A new customer is made with their job, in one write after the host's check for
        // someone already on file: refused, neither is made.
        const made = await ctx.ops.call<{ personId: string; id: string }>("person.createWith", {
          person,
          object: JOB,
          field: "customer",
          values,
          allowDuplicates: input.confirmNew === true,
        });
        job = await get(ctx, JOB, made.id);
      } else {
        job = await ctx.ops.call<HostRecord>("record.create", {
          object: JOB,
          values: { ...values, ...(input.customerId ? { customer: input.customerId } : {}) },
        });
      }
    } catch (error) {
      // The same request at once: the other call made it.
      if (key && isConflict(error)) {
        const found = await byKey(ctx, JOB, key);
        if (found) return done(await sited(found), true);
      }
      throw error;
    }
    return done(await sited(job), false);
  },
});

// --- A job brought in from another system ----------------------------------------------------------

/** What an import wrote on a job, kept on the job (`importWritten`) for its next run to compare. */
const imported = z.object({
  title: z.string(),
  customer: z.string().nullable(),
  organisation: z.string().nullable(),
  site: z.string().nullable(),
  workType: z.string().nullable(),
  pricing: z.string().nullable(),
  urgent: z.boolean(),
  description: z.string().nullable(),
  orderNumber: z.string().nullable(),
  /** The stage the job was made at: one that has moved on is the office's. */
  stage: z.string().nullable(),
});
type Imported = z.infer<typeof imported>;
const IMPORTED_FIELDS = [
  "title",
  "customer",
  "organisation",
  "site",
  "workType",
  "pricing",
  "urgent",
  "description",
  "orderNumber",
] as const satisfies readonly (keyof Imported)[];

function importedOf(job: HostRecord): Imported | null {
  try {
    return imported.parse(JSON.parse(String(job.values.importWritten ?? "")));
  } catch {
    return null;
  }
}

export const importJob = defineTool({
  description:
    "Brings in one open job from another system, named by the key that system gives it (stage " +
    "132). A new key makes the job at the first stage of the Trades pipeline, as enquire does, " +
    "for a customer or an ordering business already on file, with its site, type of work, way " +
    "to price and the ordering business's order number. A key seen before changes the job only " +
    "while it is still as the import left it: a job with a visit, or one that has moved on a " +
    "stage, is the office's and is left (`left`); a job someone edited is a `conflict` with the " +
    "fields, and nothing is written. dryRun says what would happen and writes nothing. It " +
    "sends nothing to anyone.",
  input: z.object({
    key: z
      .string()
      .regex(/^[A-Za-z0-9._:-]{1,200}$/)
      .describe("The job's key in the other system"),
    title: words(200),
    customerId: id.optional().describe("The Person the work is for"),
    organisationId: id.optional().describe("The business that ordered it"),
    siteId: id.optional(),
    workTypeId: id.optional().describe("The type of work (a visit type)"),
    pricing: z.enum(PRICING).optional(),
    urgent: z.boolean().optional(),
    description: z.string().trim().max(5000).optional(),
    orderNumber: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe("The ordering business's work order number; needs organisationId"),
    dryRun: z.boolean().optional(),
  }),
  output: z.object({
    jobId: z.string().nullable(),
    outcome: z.enum(["created", "updated", "unchanged", "left", "conflict"]),
    fields: z.array(z.string()).describe("What changed, or what someone edited"),
    reason: z.enum(["has_visit", "moved_on", "edited", "not_imported"]).nullable(),
  }),
  risk: "write",
  permission: MANAGE,
  async handler(input, ctx) {
    staffOf(ctx);
    if (!input.customerId && !input.organisationId) {
      throw new OpsCallError("invalid_input", "A job is for a customer or a business");
    }
    if (input.orderNumber && !input.organisationId) {
      throw new OpsCallError("invalid_input", "A work order names the business that sent it");
    }
    const key = `import:${input.key}`;
    const answer = (
      outcome: "created" | "updated" | "unchanged" | "left" | "conflict",
      jobId: string | null,
      fields: string[] = [],
      reason: "has_visit" | "moved_on" | "edited" | "not_imported" | null = null,
    ) => ({ jobId, outcome, fields, reason });
    const priced = await pricedAs(
      ctx,
      {
        ...(input.workTypeId ? { workTypeId: input.workTypeId } : {}),
        ...(input.pricing ? { pricing: input.pricing } : {}),
      },
      null,
    );
    const wanted: Omit<Imported, "stage"> = {
      title: input.title,
      customer: input.customerId ?? null,
      organisation: input.organisationId ?? null,
      site: input.siteId ?? null,
      workType: input.workTypeId ?? null,
      pricing: priced.pricing,
      urgent: input.urgent === true,
      description: input.description || null,
      orderNumber: input.orderNumber || null,
    };
    const orderOf = async (jobId: string) =>
      (
        await ctx.ops.call<Page>("record.list", {
          object: ORDER,
          filter: { field: "job", op: "eq", value: jobId },
          limit: 1,
        })
      ).items[0] ?? null;

    let found = await byKey(ctx, JOB, key);
    if (!found) {
      if (input.dryRun) return answer("created", null);
      try {
        const made = await ctx.ops.call<HostRecord>("record.create", {
          object: JOB,
          values: {
            title: wanted.title,
            ...(wanted.customer ? { customer: wanted.customer } : {}),
            ...(wanted.organisation ? { organisation: wanted.organisation } : {}),
            ...(wanted.site ? { site: wanted.site } : {}),
            ...priced.values,
            ...(wanted.urgent ? { urgent: true } : {}),
            ...(wanted.description ? { description: wanted.description } : {}),
            requestKey: key,
          },
        });
        if (wanted.orderNumber) {
          await ctx.ops.call<HostRecord>("record.create", {
            object: ORDER,
            values: { job: made.id, number: wanted.orderNumber },
          });
        }
        // Last, with the stage the host put it at: a job without it is taken up again below.
        await ctx.ops.call<HostRecord>("record.update", {
          object: JOB,
          id: made.id,
          values: {
            importWritten: JSON.stringify({ ...wanted, stage: text(made.values.stage) }),
          },
        });
        return answer("created", made.id);
      } catch (error) {
        // The same key at once: the other call made it.
        found = isConflict(error) ? await byKey(ctx, JOB, key) : null;
        if (!found) throw error;
      }
    }

    const job = found;
    // A visit that was cancelled is not a booking: the job is still as the import left it.
    const visits = await ctx.ops.call<Page>("record.list", {
      object: VISIT,
      filter: {
        and: [
          { field: "job", op: "eq", value: job.id },
          { field: "state", op: "in", value: [...VISIT_OPEN, "done", "missed"] },
        ],
      },
      limit: 1,
    });
    const order = await orderOf(job.id);
    /** The job as it is now, in the import's own shape. */
    const now: Omit<Imported, "stage"> = {
      title: text(job.values.title) ?? "",
      customer: text(job.values.customer),
      organisation: text(job.values.organisation),
      site: text(job.values.site),
      workType: text(job.values.workType),
      pricing: text(job.values.pricing),
      urgent: job.values.urgent === true,
      description: text(job.values.description),
      orderNumber: order ? text(order.values.number) : null,
    };
    // A job whose making stopped before its record of what was written (the call was cut off):
    // nobody can have worked on what never showed as brought in, so it is as the import left it.
    const written: Imported = importedOf(job) ?? { ...now, stage: text(job.values.stage) };
    // How its type of work is priced today is not the other system's word: without a pricing of
    // its own, a job whose type of work did not change keeps the pricing it was given.
    if (!input.pricing && wanted.workType === written.workType) wanted.pricing = written.pricing;
    const changed = IMPORTED_FIELDS.filter((f) => wanted[f] !== written[f]);
    if (!changed.length && importedOf(job)) return answer("unchanged", job.id);
    // The office's from here: booked, or moved on a stage.
    if (visits.items.length) return answer("left", job.id, changed, "has_visit");
    if (text(job.values.stage) !== written.stage) {
      return answer("left", job.id, changed, "moved_on");
    }
    // Field by field: what someone changed here is theirs, and a row that would write over it is
    // a conflict. An edit to a field the other system did not change stops nothing. The type of
    // work and how it is priced go together.
    const priceFields = ["workType", "pricing"] as const;
    const touching = changed.some((f) => (priceFields as readonly string[]).includes(f))
      ? [...new Set([...changed, ...priceFields])]
      : changed;
    // Changed here to what the file now says is no disagreement.
    const edited = touching.filter((f) => now[f] !== written[f] && now[f] !== wanted[f]);
    if (edited.length) return answer("conflict", job.id, edited, "edited");
    if (input.dryRun) return answer(changed.length ? "updated" : "unchanged", job.id, changed);

    const has = (f: (typeof IMPORTED_FIELDS)[number]) => changed.includes(f);
    await ctx.ops.call<HostRecord>("record.update", {
      object: JOB,
      id: job.id,
      values: {
        ...(has("title") ? { title: wanted.title } : {}),
        ...(has("customer") ? { customer: wanted.customer } : {}),
        ...(has("organisation") ? { organisation: wanted.organisation } : {}),
        ...(has("site") ? { site: wanted.site } : {}),
        ...(has("workType") || has("pricing")
          ? { workType: wanted.workType, pricing: priced.pricing, billing: priced.billing }
          : {}),
        ...(has("urgent") ? { urgent: wanted.urgent } : {}),
        ...(has("description") ? { description: wanted.description } : {}),
        importWritten: JSON.stringify({
          ...written,
          ...Object.fromEntries(touching.map((f) => [f, wanted[f]])),
        }),
      },
    });
    if (has("orderNumber")) {
      if (order) {
        await ctx.ops.call<HostRecord>("record.update", {
          object: ORDER,
          id: order.id,
          values: { number: wanted.orderNumber },
        });
      } else if (wanted.orderNumber) {
        await ctx.ops.call<HostRecord>("record.create", {
          object: ORDER,
          values: { job: job.id, number: wanted.orderNumber },
        });
      }
    }
    return answer(changed.length ? "updated" : "unchanged", job.id, changed);
  },
});

// --- A job's summary -----------------------------------------------------------------------------

const crewOut = z.object({
  id: z.string(),
  staff: z.string().nullable(),
  lead: z.boolean(),
  state: z.string().nullable(),
});

const visitOut = z.object({
  id: z.string(),
  title: z.string().nullable(),
  visitType: z.string().nullable(),
  starts: z.string().nullable(),
  ends: z.string().nullable(),
  zone: z.string().nullable(),
  arrivalWindow: z.string().nullable(),
  state: z.enum(VISIT_STATES).nullable(),
});

/** The most visits, variations and lines a job's answer lists. */
export const SUMMARY_LIMIT = 50;

/**
 * The visits listed for a job with more than fit: the one its crew is on, those still to come,
 * soonest first, then the latest before them that were not cancelled, in the order they happen.
 */
async function visitsNearNow(ctx: ExtensionContext, jobId: string): Promise<HostRecord[]> {
  const now = new Date().toISOString();
  const list = (when: readonly object[], direction: "asc" | "desc") =>
    ctx.ops.call<Page>("record.list", {
      object: VISIT,
      filter: { and: [{ field: "job", op: "eq", value: jobId }, ...when] },
      sort: { field: "starts", direction },
      limit: SUMMARY_LIMIT,
    });
  const [there, toCome, before] = await Promise.all([
    // A crew still on site past the visit's end is there now, unless it was left unmarked.
    list(
      [
        { field: "state", op: "eq", value: "on_site" },
        { field: "ends", op: "gte", value: new Date(Date.now() - ON_SITE_OVER).toISOString() },
      ],
      "desc",
    ),
    list(
      [
        { field: "state", op: "in", value: ["booked", "on_the_way", "on_site"] },
        { field: "ends", op: "gte", value: now },
      ],
      "asc",
    ),
    list(
      [
        { field: "state", op: "neq", value: "cancelled" },
        { field: "starts", op: "lt", value: now },
      ],
      "desc",
    ),
  ]);
  const found = new Map([...there.items, ...toCome.items, ...before.items].map((v) => [v.id, v]));
  const at = (v: HostRecord) => Date.parse(text(v.values.starts) ?? "");
  return [...found.values()].slice(0, SUMMARY_LIMIT).sort((a, b) => at(a) - at(b));
}

export const jobSummary = defineTool({
  description:
    "One job for the office: its stage, customer, site, billing basis, the facts the host keeps " +
    "(accepted, signed off, invoiced), its visits with their crew (where it has more than are " +
    "listed, the one its crew is on, those still to come and as many before them as fit; always in date order), its variations " +
    "and how many lines it has of each kind and state. No prices: what is owed is unbilled's, for those who " +
    "see prices. Read-only.",
  input: z.object({ jobId: id }),
  output: z.object({
    id: z.string(),
    title: z.string().nullable(),
    stage: z.string().nullable(),
    status: z.string().nullable(),
    pipeline: z.string().nullable(),
    customer: z.string().nullable(),
    organisation: z.string().nullable(),
    owner: z.string().nullable(),
    billing: z.string().nullable(),
    pricing: z.enum(PRICING).nullable().describe("The way it is priced, where one is set"),
    workType: z.string().nullable().describe("Its type of work (a visit type's id)"),
    outOfHours: z.boolean(),
    urgent: z.boolean(),
    site: z
      .object({
        id: z.string(),
        name: z.string().nullable(),
        address: z.string().nullable(),
        hazards: z.string().nullable(),
      })
      .nullable(),
    acceptedAt: z.string().nullable(),
    acceptedBy: z.string().nullable(),
    signedOffAt: z.string().nullable(),
    invoicedAt: z.string().nullable(),
    visits: z.array(visitOut.extend({ crew: z.array(crewOut) })),
    moreVisits: z.boolean(),
    variations: z.array(
      z.object({ id: z.string(), title: z.string().nullable(), state: z.string().nullable() }),
    ),
    moreVariations: z.boolean(),
    lines: z
      .array(z.object({ kind: z.string(), state: z.string(), count: z.number() }))
      .describe("How many lines of each kind and state, at most the first 200 lines counted"),
  }),
  risk: "read",
  permission: MANAGE,
  async handler(input, ctx) {
    const job = await get(ctx, JOB, input.jobId);
    const v = job.values;
    const siteId = text(v.site);
    const [site, visits, variations, lines] = await Promise.all([
      siteId ? get(ctx, SITE, siteId) : Promise.resolve(null),
      ctx.ops.call<Page>("record.list", {
        object: VISIT,
        filter: { field: "job", op: "eq", value: job.id },
        sort: { field: "starts", direction: "asc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: VARIATION,
        filter: { field: "job", op: "eq", value: job.id },
        sort: { field: "createdAt", direction: "desc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: LINE,
        filter: { field: "job", op: "eq", value: job.id },
        limit: 200,
      }),
    ]);
    const moreVisits = visits.items.length > SUMMARY_LIMIT;
    const shown = moreVisits ? await visitsNearNow(ctx, job.id) : visits.items;
    const crew = shown.length
      ? await ctx.ops.call<Page>("record.list", {
          object: PLACE,
          filter: { field: "visit", op: "in", value: shown.map((x) => x.id) },
          limit: 200,
        })
      : { items: [] };
    const counts = new Map<string, number>();
    for (const line of lines.items) {
      const k = `${text(line.values.kind)}|${text(line.values.state)}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return {
      id: job.id,
      title: text(v.title),
      stage: text(v.stage),
      status: text(v.status),
      pipeline: text(v.pipeline),
      customer: text(v.customer),
      organisation: text(v.organisation),
      owner: text(v.owner),
      billing: text(v.billing),
      pricing: pricingOf(v.pricing),
      workType: text(v.workType),
      outOfHours: v.outOfHours === true,
      urgent: v.urgent === true,
      site: site ? siteOut(site) : null,
      acceptedAt: text(v.acceptedAt),
      acceptedBy: text(v.acceptedBy),
      signedOffAt: text(v.signedOffAt),
      invoicedAt: text(v.invoicedAt),
      visits: shown.map((visit) => ({
        ...visitOf(visit),
        crew: crew.items
          .filter((p) => text(p.values.visit) === visit.id)
          .map((p) => ({
            id: p.id,
            staff: text(p.values.staff),
            lead: p.values.lead === true,
            state: text(p.values.state),
          })),
      })),
      moreVisits,
      variations: variations.items.slice(0, SUMMARY_LIMIT).map((x) => ({
        id: x.id,
        title: text(x.values.title),
        state: text(x.values.state),
      })),
      moreVariations: variations.items.length > SUMMARY_LIMIT,
      lines: [...counts].map(([k, count]) => {
        const [kind, state] = k.split("|");
        return { kind: kind ?? "", state: state ?? "", count };
      }),
    };
  },
});

const visitOf = (visit: HostRecord): z.infer<typeof visitOut> => ({
  id: visit.id,
  title: visit.title ?? text(visit.values.title),
  visitType: text(visit.values.visitType),
  starts: text(visit.values.starts),
  ends: text(visit.values.ends),
  zone: text(visit.values.zone),
  arrivalWindow: text(visit.values.arrivalWindow),
  state: visitState(visit.values.state),
});

/** The most photos of a job the office is shown at once. */
const JOB_PHOTOS_LIMIT = 100;

export const jobPhotos = defineTool({
  description:
    "A job's photos for the office, newest first: each one's picture (a record file's id; the " +
    "host serves it at /api/files/<id> to whoever may read the photo), when it was taken and " +
    "by whom, and the times of the visit it was taken on. Not those taken off a visit. The " +
    `newest ${JOB_PHOTOS_LIMIT}. Read-only.`,
  input: z.object({ jobId: id }),
  output: z.object({
    jobId: z.string(),
    title: z.string().nullable().describe("The job's title"),
    zone: z.string().describe("The business's time zone, for a visit that names none"),
    photos: z.array(
      z.object({
        id: z.string(),
        picture: z.string().nullable().describe("The record file's id; null when it is gone"),
        takenAt: z.string().nullable(),
        sent: z
          .boolean()
          .describe("takenAt is when it was sent: the picture did not say when it was taken"),
        takenByName: z.string().nullable(),
        visit: z
          .object({
            id: z.string(),
            starts: z.string().nullable(),
            ends: z.string().nullable(),
            zone: z.string().nullable(),
          })
          .nullable(),
      }),
    ),
    more: z.boolean().describe(`More photos than the newest ${JOB_PHOTOS_LIMIT} shown`),
  }),
  risk: "read",
  permission: MANAGE,
  async handler(input, ctx) {
    const job = await get(ctx, JOB, input.jobId);
    const [photos, visits, zone] = await Promise.all([
      ctx.ops.call<Page>("record.list", {
        object: PHOTO,
        filter: {
          and: [
            { field: "job", op: "eq", value: job.id },
            { field: "state", op: "neq", value: "removed" },
          ],
        },
        // The newest added; put in the order they were taken below.
        sort: { field: "createdAt", direction: "desc" },
        limit: JOB_PHOTOS_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: VISIT,
        filter: { field: "job", op: "eq", value: job.id },
        limit: 200,
      }),
      ctx.ops.call<{ timezone: string }>("settings.timezone", {}),
    ]);
    const visitOn = new Map(visits.items.map((v) => [v.id, v]));
    const taken = (p: HostRecord) => Date.parse(text(p.values.takenAt) ?? "") || 0;
    const shown = photos.items.slice(0, JOB_PHOTOS_LIMIT).sort((a, b) => taken(b) - taken(a));
    return {
      jobId: job.id,
      title: text(job.values.title),
      zone: zone.timezone,
      photos: shown.map((p) => {
        const visit = visitOn.get(idOf(p.values.visit) ?? "");
        return {
          id: p.id,
          picture: text(p.values.picture),
          takenAt: text(p.values.takenAt),
          sent: text(p.values.timeIs) === "sent",
          takenByName: text(p.values.takenByName),
          visit: visit
            ? {
                id: visit.id,
                starts: text(visit.values.starts),
                ends: text(visit.values.ends),
                zone: text(visit.values.zone),
              }
            : null,
        };
      }),
      more: photos.items.length > JOB_PHOTOS_LIMIT,
    };
  },
});

/**
 * The street part of an address line, for a maps app: a unit written at its front is left off
 * ("Unit 4, 88 Placeholder Parade" and "4/88 Placeholder Parade" are both 88 Placeholder Parade).
 * A lot in an estate ("Lot 14, Wattle Rise estate") has no street address a maps app finds: null.
 */
export function streetLine(line1: string | null): string | null {
  if (!line1) return null;
  if (/^lot\s+\w+/i.test(line1)) return null;
  const street = line1
    .replace(/^(unit|apartment|apt|flat|shop|suite|level|villa|townhouse)\s+[\w-]+\s*[,/]?\s*/i, "")
    .replace(/^[\w-]+\s*\/\s*(?=\d)/, "")
    .trim();
  return street || null;
}

function siteOut(site: HostRecord) {
  const s = site.values;
  const address = [s.line1, s.line2, s.suburb, s.region, s.postcode, s.country]
    .map(text)
    .filter((part): part is string => part !== null)
    .join(", ");
  // What a maps app is given: the street and its town, never the unit, which maps apps read
  // unevenly. A site with no street line has none.
  const line = streetLine(text(s.line1));
  const street = line
    ? [line, text(s.suburb), text(s.region), text(s.postcode)]
        .filter((part): part is string => part !== null)
        .join(", ")
    : null;
  return {
    id: site.id,
    name: text(s.name),
    address: address || null,
    street,
    gettingIn: text(s.gettingIn),
    hazards: text(s.hazards),
  };
}

// --- The office's record of an acceptance --------------------------------------------------------

export const recordAcceptance = defineTool({
  description:
    "Records that the customer accepted the work another way than on their quote's page, such as a " +
    "phone call or a signed paper estimate: sets the job's Accepted fact as the office's (never the customer's), " +
    "approves exactly the estimate lines named (what the customer accepted), and moves the job " +
    "to a stage when one is named. Also approves, on a job accepted already, a line its quote's " +
    "acceptance left as a draft (one with a discount). A person's own act; the assistant cannot do it.",
  input: z.object({
    jobId: id,
    how: words(500).describe("How the customer accepted: a signed paper estimate, a phone call"),
    estimateLines: z
      .array(id)
      .max(200)
      .describe("The estimate lines the customer accepted; other drafts stay drafts"),
    stageId: id.optional().describe("A stage to move the job to in the same write (Accepted)"),
  }),
  output: z.object({
    jobId: z.string(),
    acceptedAt: z.string().nullable(),
    stage: z.string().nullable(),
    approvedLines: z.array(z.string()),
  }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["how"],
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const named = input.estimateLines.length
      ? await byIds(ctx, LINE, input.estimateLines)
      : new Map<string, HostRecord>();
    for (const lineId of input.estimateLines) {
      const line = named.get(lineId);
      if (
        !line ||
        text(line.values.job) !== job.id ||
        text(line.values.kind) !== "estimate" ||
        !["draft", "approved"].includes(String(line.values.state))
      ) {
        throw new OpsCallError(
          "invalid_input",
          `${lineId} is not a draft or approved estimate line of this job`,
        );
      }
    }
    const approved: string[] = [];
    for (const line of named.values()) {
      if (line.values.state === "draft") {
        try {
          await ctx.ops.call("record.update", {
            object: LINE,
            id: line.id,
            from: "draft",
            values: { state: "approved" },
          });
        } catch (error) {
          if (!isConflict(error)) throw error;
        }
      }
      approved.push(line.id);
    }
    // Recorded once: a retry after the fact is set changes nothing but the stage asked for.
    const fact = text(job.values.acceptedAt)
      ? {}
      : {
          acceptedAt: new Date().toISOString(),
          acceptedBy: "office",
          acceptedHow: input.how,
          acceptedByName: caller.name,
        };
    const updated =
      Object.keys(fact).length || input.stageId
        ? await ctx.ops.call<HostRecord>("record.update", {
            object: JOB,
            id: job.id,
            values: { ...fact, ...(input.stageId ? { stage: input.stageId } : {}) },
          })
        : job;
    return {
      jobId: job.id,
      acceptedAt: text(updated.values.acceptedAt),
      stage: text(updated.values.stage),
      approvedLines: approved,
    };
  },
});

// --- Visits and crew -----------------------------------------------------------------------------

const crewIn = z.object({ staffId: id, lead: z.boolean().optional() });

const placeOut = z.object({
  id: z.string(),
  staff: z.string(),
  warnings: z.array(warningOut),
});

/** The people usually on a crew, as a booking's crew: the one who leads it leads the visit. */
async function membersOf(ctx: ExtensionContext, crewTeamId: string) {
  const page = await ctx.ops.call<Page>("record.list", {
    object: CREW_MEMBER,
    filter: { field: "crew", op: "eq", value: crewTeamId },
    limit: 50,
  });
  return page.items.flatMap((m) => {
    const staffId = text(m.values.staff);
    return staffId ? [{ staffId, lead: m.values.lead === true }] : [];
  });
}

/** One of the host's hours entries (`staffing.hours.list`), as far as a booking reads it. */
interface HoursEntry {
  account: string;
  kind: "weekly" | "extra" | "day";
  weekdays: string[];
  fromDate: string | null;
  untilDate: string | null;
  startsAt: string | null;
  onlyFor: unknown[];
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
/** The local date (YYYY-MM-DD) of an instant in a zone. */
const localDateOf = (instant: string, zone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant));
/** A local date some days on. */
const dateAfter = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Whether a person's hours give them any on a local date. */
function worksOn(entries: readonly HoursEntry[], date: string, zone: string): boolean {
  const weekday = WEEKDAY_KEYS[new Date(`${date}T00:00:00Z`).getUTCDay()] as string;
  return entries.some((entry) =>
    entry.kind === "weekly"
      ? entry.weekdays.includes(weekday) &&
        (entry.fromDate ?? "") <= date &&
        (entry.untilDate === null || entry.untilDate >= date)
      : entry.kind === "day"
        ? entry.fromDate === date
        : entry.startsAt !== null && localDateOf(entry.startsAt, zone) === date,
  );
}

/**
 * The time zone and the hours a booking's days are read against: who works which of them. Only
 * someone who rosters reads other people's hours; anyone else is answered their own alone, which
 * would leave off the caller and nobody else, so for them no hours are read at all.
 */
async function hoursOver(ctx: ExtensionContext, starts: readonly string[], given?: string) {
  const me = await ctx.ops.call<{ zone: string; rosters?: boolean }>("staffing.me", {});
  const zone = given ?? me.zone;
  const hours = new Map<string, HoursEntry[]>();
  if (me.rosters !== true) return { zone, hours };
  const dates = starts.map((at) => localDateOf(at, zone)).sort();
  try {
    const found = await ctx.ops.call<{ items: HoursEntry[] }>("staffing.hours.list", {
      from: dateAfter(dates[0] as string, -1),
      to: dateAfter(dates[dates.length - 1] as string, 1),
    });
    for (const entry of found.items) {
      // Hours for some kinds of work only are an appointment book's, not when someone works.
      if (entry.onlyFor.length) continue;
      hours.set(entry.account, [...(hours.get(entry.account) ?? []), entry]);
    }
  } catch (error) {
    if (!(error instanceof OpsCallError && error.code === "forbidden")) throw error;
  }
  return { zone, hours };
}

/**
 * Who a booking puts on a visit that starts at a time: a crew's usual people who work that day,
 * then anyone named, each once. A crew follows its people's hours (stage 104 step 8, ADR 1389):
 * one of them with usual hours and none on the visit's local date is left off, and `notWorking`
 * says who. Someone with no hours set is taken to work every day, and so is everyone when the
 * caller may not read hours (the host then decides who they may put on a visit). Anyone named is
 * put on whatever their hours: that is the office's own choice. A crew with nobody working that
 * day, and nobody named, is refused (`crew_not_working`).
 */
async function crewPlan(
  ctx: ExtensionContext,
  input: { crew: z.infer<typeof crewIn>[]; crewTeamId?: string; zone?: string },
  starts: readonly string[],
) {
  const usual = input.crewTeamId ? await membersOf(ctx, input.crewTeamId) : [];
  // A crew that is gone, or has nobody on it, would book a visit with nobody going.
  if (input.crewTeamId && !usual.length && !input.crew.length) {
    throw new OpsCallError("conflict", "That crew has nobody on it", { rule: "crew_empty" });
  }
  const { zone, hours } =
    usual.length && starts.length
      ? await hoursOver(ctx, starts, input.zone)
      : { zone: input.zone ?? "UTC", hours: new Map<string, HoursEntry[]>() };
  return (at: string) => {
    const date = localDateOf(at, zone);
    const notWorking: string[] = [];
    const out = new Map<string, { staffId: string; lead?: boolean }>();
    for (const member of usual) {
      const theirs = hours.get(member.staffId);
      if (theirs && !worksOn(theirs, date, zone)) notWorking.push(member.staffId);
      else out.set(member.staffId, { staffId: member.staffId, lead: member.lead });
    }
    for (const member of input.crew) {
      const before = out.get(member.staffId);
      out.set(member.staffId, { staffId: member.staffId, lead: before?.lead || member.lead });
    }
    if (usual.length && !out.size) {
      throw new OpsCallError("conflict", "Nobody on that crew works that day", {
        rule: "crew_not_working",
        date,
      });
    }
    const named = new Set(input.crew.map((member) => member.staffId));
    return { crew: [...out.values()], notWorking: notWorking.filter((who) => !named.has(who)) };
  };
}

/** A visit ends after it starts: bookDays asks the same of each day. */
function endsAfterStart(starts: string, ends: string | undefined) {
  if (ends !== undefined && Date.parse(ends) <= Date.parse(starts)) {
    throw new OpsCallError("invalid_input", "A visit ends after it starts");
  }
}

/** A visit cancelled because its booking was refused: the refusal is what the caller hears. */
const unbook = (ctx: ExtensionContext, visitId: string) =>
  ctx.ops
    .call("record.update", {
      object: VISIT,
      id: visitId,
      from: "booked",
      values: { state: "cancelled" },
    })
    // A visit left booked shows on the board.
    .catch(() => undefined);

/**
 * One visit booked with its crew, or found by its key. A clash refuses it whole (the host names
 * who): the visit and any place made go, cancelled.
 */
async function bookOne(
  ctx: ExtensionContext,
  at: {
    jobId: string;
    visitTypeId: string;
    starts: string;
    ends?: string;
    zone?: string;
    arrivalWindow?: string;
    crewNotes?: string;
    wholeDay?: boolean;
    span?: string;
  },
  crew: { staffId: string; lead?: boolean }[],
  key: string | null,
) {
  let visit = key ? await byKey(ctx, VISIT, key, VISIT_OPEN) : null;
  let existing = visit !== null;
  if (!visit) {
    let ends = at.ends;
    if (!ends) {
      const type = await get(ctx, VISIT_TYPE, at.visitTypeId);
      const minutes = num(type.values.defaultMinutes) ?? 60;
      ends = new Date(Date.parse(at.starts) + minutes * 60_000).toISOString();
    }
    try {
      visit = await ctx.ops.call<HostRecord>("record.create", {
        object: VISIT,
        values: {
          job: at.jobId,
          visitType: at.visitTypeId,
          starts: at.starts,
          ends,
          ...(at.zone ? { zone: at.zone } : {}),
          ...(at.arrivalWindow ? { arrivalWindow: at.arrivalWindow } : {}),
          ...(at.crewNotes ? { crewNotes: at.crewNotes } : {}),
          ...(at.wholeDay ? { wholeDay: true } : {}),
          ...(at.span ? { span: at.span } : {}),
          ...(key ? { requestKey: key } : {}),
        },
      });
    } catch (error) {
      // The same request at once: the other call made it, and it is not this call's to cancel.
      const other = key && isConflict(error) ? await byKey(ctx, VISIT, key, VISIT_OPEN) : null;
      if (!other) throw error;
      visit = other;
      existing = true;
    }
  }
  const places: z.infer<typeof placeOut>[] = [];
  try {
    for (const member of crew) {
      places.push(await place(ctx, visit.id, member.staffId, member.lead));
    }
  } catch (error) {
    // Whatever refused the crew (a clash, or the host not letting this caller roster, or a
    // person it does not know): the visit this call made does not stay booked with nobody on it.
    if (!existing) await unbook(ctx, visit.id);
    throw error;
  }
  return { visitId: visit.id, existing, crew: places };
}

export const crewDays = defineTool({
  description:
    "Who of each crew does not work each day asked about, by their usual hours, before anything " +
    "is booked: the people `bookVisit` and `bookDays` would leave off a visit that starts then. " +
    "Someone with no hours set works every day. Reads only.",
  input: z.object({
    // As many as the crews list holds: the week asks about every crew at once.
    crewTeamIds: z.array(id).min(1).max(200),
    starts: z.array(instant).min(1).max(31).describe("When each day's visit would start"),
    zone: z.string().max(64).optional().describe("An IANA time zone; the deployment's if left out"),
  }),
  output: z.object({
    crews: z.array(
      z.object({
        crewTeamId: z.string(),
        days: z.array(
          z.object({
            starts: z.string(),
            notWorking: z.array(z.string()).describe("Staff accounts not working that day"),
            nobody: z.boolean().describe("Nobody on the crew works that day"),
          }),
        ),
      }),
    ),
  }),
  risk: "read",
  permission: SCHEDULE,
  async handler(input, ctx) {
    staffOf(ctx);
    const { zone, hours } = await hoursOver(ctx, input.starts, input.zone);
    const crews = [];
    for (const crewTeamId of input.crewTeamIds) {
      const usual = await membersOf(ctx, crewTeamId);
      crews.push({
        crewTeamId,
        days: input.starts.map((starts) => {
          const date = localDateOf(starts, zone);
          const notWorking = usual
            .filter((member) => {
              const theirs = hours.get(member.staffId);
              return theirs !== undefined && !worksOn(theirs, date, zone);
            })
            .map((member) => member.staffId);
          return {
            starts,
            notWorking,
            nobody: usual.length > 0 && notWorking.length === usual.length,
          };
        }),
      });
    }
    return { crews };
  },
});

export const bookVisit = defineTool({
  description:
    "Books a visit to a job's site at a time, with its crew (each person a crew place, a shift " +
    "on the roster). Name the people, or a crew (crewTeamId) for the people usually on it, or " +
    "both. Of a crew, only those who work that day go (by their usual hours): `notWorking` " +
    "names anyone left off, and a crew with nobody working that day is refused " +
    "(`crew_not_working`) unless someone is named, and so is a crew with nobody on it " +
    "(`crew_empty`). The end defaults to the visit type's usual length. Answers each crew " +
    "member's warnings (away, not qualified for the visit type); if anyone would be in two " +
    "places at once, nothing is booked and the refusal names them. An assistant's booking waits " +
    "for a person. Pass requestId to make it safe to send again.",
  input: z.object({
    jobId: id,
    visitTypeId: id,
    starts: instant,
    ends: instant.optional(),
    zone: z.string().max(64).optional().describe("An IANA time zone; the deployment's if left out"),
    arrivalWindow: z.string().trim().max(100).optional(),
    crewNotes: z.string().trim().max(2000).optional(),
    crew: z.array(crewIn).max(10).default([]),
    crewTeamId: id.optional().describe("A crew: the people usually on it go on the visit"),
    requestId,
  }),
  output: z.object({
    visitId: z.string(),
    existing: z.boolean(),
    crew: z.array(placeOut),
    notWorking: z.array(z.string()).describe("The crew's people who do not work that day"),
    open: z.object({ object: z.literal(VISIT), id: z.string() }),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    endsAfterStart(input.starts, input.ends);
    // The key names the job it books for: the same request id on another job is another visit.
    const key = input.requestId ? `visit:${input.jobId}:${input.requestId}` : null;
    const plan = (await crewPlan(ctx, input, [input.starts]))(input.starts);
    const booked = await bookOne(ctx, input, plan.crew, key);
    return {
      ...booked,
      notWorking: plan.notWorking,
      open: { object: VISIT, id: booked.visitId } as const,
    };
  },
});

/** A zone's wall clock at an instant, read as if it were UTC. */
function wallClock(ms: number, zone: string): number {
  const parts: Record<string, number> = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, Number(part.value)]),
  );
  const of = (k: string) => parts[k] ?? 0;
  return Date.UTC(of("year"), of("month") - 1, of("day"), of("hour"), of("minute"));
}

/** The instant a time on the clock (`07:30`) of a local date is in a zone. */
function instantOn(date: string, time: string, zone: string): string {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let at = wanted;
  // Twice: the zone's offset at the first guess, then at the instant that gives.
  for (let i = 0; i < 2; i += 1) at = wanted - (wallClock(at, zone) - at);
  return new Date(at).toISOString();
}

export const importVisit = defineTool({
  description:
    "Brings in one visit another system had already booked for a later time, named by the key " +
    "that system gives it (stage 132): booked as bookVisit books, with the people named or a " +
    "crew, and refused the same way (someone in two places, a crew with nobody working that " +
    "day). A key seen before is never booked twice and never changed: `unchanged` when the " +
    "visit is still at that time, `left` when it has since been moved, cancelled or done here, " +
    "or the other system's time is now another. The day and the time are the business's own " +
    "(its time zone). dryRun says what would happen, with who of " +
    "the crew does not work that day, and writes nothing. It sends nothing to anyone. An " +
    "assistant's booking waits for a person.",
  input: z.object({
    key: z
      .string()
      .regex(/^[A-Za-z0-9._:-]{1,200}$/)
      .describe("The visit's key in the other system"),
    jobId: id,
    visitTypeId: id,
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The day, in the business's time zone"),
    start: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .describe("The start on the business's clock: 07:30"),
    minutes: z
      .number()
      .int()
      .min(15)
      .max(1440)
      .optional()
      .describe("How long; the usual length of its type of work when left out"),
    arrivalWindow: z.string().trim().max(100).optional(),
    crewNotes: z.string().trim().max(2000).optional(),
    crew: z.array(crewIn).max(10).default([]),
    crewTeamId: id.optional().describe("A crew: the people usually on it go on the visit"),
    dryRun: z.boolean().optional(),
  }),
  output: z.object({
    visitId: z.string().nullable(),
    outcome: z.enum(["created", "unchanged", "left"]),
    starts: z.string().describe("The instant the day and time are"),
    notWorking: z.array(z.string()).describe("The crew's people who do not work that day"),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const { zone } = await ctx.ops.call<{ zone: string }>("staffing.me", {});
    const starts = instantOn(input.date, input.start, zone);
    const at = {
      jobId: input.jobId,
      visitTypeId: input.visitTypeId,
      starts,
      ...(input.minutes
        ? { ends: new Date(Date.parse(starts) + input.minutes * 60_000).toISOString() }
        : {}),
      ...(input.arrivalWindow ? { arrivalWindow: input.arrivalWindow } : {}),
      ...(input.crewNotes ? { crewNotes: input.crewNotes } : {}),
    };
    const key = `import:${input.key}`;
    // In any state: a visit cancelled or done here is not booked again.
    const found = await byKey(ctx, VISIT, key);
    if (found) {
      const same =
        Date.parse(String(found.values.starts)) === Date.parse(starts) &&
        (VISIT_OPEN as readonly string[]).includes(text(found.values.state) ?? "booked");
      return {
        visitId: found.id,
        outcome: same ? ("unchanged" as const) : ("left" as const),
        starts,
        notWorking: [],
      };
    }
    if (!input.crew.length && !input.crewTeamId) {
      throw new OpsCallError("invalid_input", "Name who goes, or a crew");
    }
    if (Date.parse(starts) <= Date.now()) {
      throw new OpsCallError("invalid_input", "A visit brought in starts later than now", {
        rule: "in_the_past",
      });
    }
    const plan = (await crewPlan(ctx, { ...input, zone }, [starts]))(starts);
    if (input.dryRun) {
      // What the write would be refused for: one of them on another visit over that time. The
      // host's own check on the write is the last word (it also knows their other shifts).
      let ends = at.ends;
      if (!ends) {
        const type = await get(ctx, VISIT_TYPE, input.visitTypeId);
        ends = new Date(
          Date.parse(starts) + (num(type.values.defaultMinutes) ?? 60) * 60_000,
        ).toISOString();
      }
      const busy = plan.crew.length
        ? await ctx.ops.call<Page>("record.list", {
            object: PLACE,
            filter: {
              and: [
                { field: "staff", op: "in", value: plan.crew.map((member) => member.staffId) },
                { field: "state", op: "eq", value: "booked" },
                { field: "starts", op: "lt", value: ends },
                { field: "ends", op: "gte", value: starts },
              ],
            },
            limit: 20,
          })
        : { items: [] };
      if (busy.items.some((p) => Date.parse(String(p.values.ends)) > Date.parse(starts))) {
        throw new OpsCallError("conflict", "Someone on it has another visit then", {
          rule: "busy",
        });
      }
      return { visitId: null, outcome: "created" as const, starts, notWorking: plan.notWorking };
    }
    let booked: Awaited<ReturnType<typeof bookOne>>;
    try {
      booked = await bookOne(ctx, at, plan.crew, key);
    } catch (error) {
      // Refused (someone in two places): the visit this call made was cancelled. It gives up the
      // key, so a later run books it once the clash is gone, and its job is not taken as booked.
      const left = await byKey(ctx, VISIT, key);
      if (left && text(left.values.state) === "cancelled") {
        await ctx.ops
          .call("record.update", {
            object: VISIT,
            id: left.id,
            values: { requestKey: `refused:${left.id}` },
          })
          .catch(() => undefined);
      }
      throw error;
    }
    return {
      visitId: booked.visitId,
      outcome: booked.existing ? ("unchanged" as const) : ("created" as const),
      starts,
      notWorking: plan.notWorking,
    };
  },
});

/** The most days one booking holds. */
const DAYS_LIMIT = 31;

export const bookDays = defineTool({
  description:
    "Books a job for whole days (a painter on one site for a week): one visit for each day " +
    "given, each with the same crew, drawn on the schedule as one bar. Give each day's start " +
    "and end (the working day). Name the people, or a crew (crewTeamId), or both. Of a crew, " +
    "only those who work a day go on it (by their usual hours): each visit's `notWorking` names " +
    "anyone left off, and a day nobody on the crew works refuses the booking " +
    "(`crew_not_working`) unless someone is named. If anyone " +
    "would be in two places at once on any of the days, nothing is booked and the refusal " +
    "names them. A day can be moved or cancelled alone afterwards. An assistant's booking " +
    "waits for a person. Pass requestId to make it safe to send again.",
  input: z.object({
    jobId: id,
    visitTypeId: id,
    days: z
      .array(z.object({ starts: instant, ends: instant }))
      .min(1)
      .max(DAYS_LIMIT)
      .describe("Each working day's start and end, in date order"),
    zone: z.string().max(64).optional().describe("An IANA time zone; the deployment's if left out"),
    crewNotes: z.string().trim().max(2000).optional(),
    crew: z.array(crewIn).max(10).default([]),
    crewTeamId: id.optional().describe("A crew: the people usually on it go on each day"),
    requestId: requestId.unwrap(),
  }),
  output: z.object({
    span: z.string(),
    existing: z.boolean(),
    visits: z.array(
      z.object({
        visitId: z.string(),
        starts: z.string(),
        crew: z.array(placeOut),
        notWorking: z.array(z.string()).describe("The crew's people who do not work that day"),
        existing: z.boolean().describe("True when this day's visit was already there"),
      }),
    ),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    for (const [i, day] of input.days.entries()) {
      const before = input.days[i - 1];
      if (Date.parse(day.ends) <= Date.parse(day.starts)) {
        throw new OpsCallError("invalid_input", "A day ends after it starts");
      }
      if (before && Date.parse(day.starts) < Date.parse(before.ends)) {
        throw new OpsCallError("invalid_input", "The days are in date order and do not overlap");
      }
    }
    const span = `days:${input.jobId}:${input.requestId}`;
    const planFor = await crewPlan(
      ctx,
      input,
      input.days.map((day) => day.starts),
    );
    // Every day's crew is worked out first: a day nobody works refuses before anything is made.
    const plans = input.days.map((day) => planFor(day.starts));
    const visits: {
      visitId: string;
      starts: string;
      crew: z.infer<typeof placeOut>[];
      notWorking: string[];
      existing: boolean;
    }[] = [];
    const made: string[] = [];
    let existing = true;
    try {
      for (const [i, day] of input.days.entries()) {
        const booked = await bookOne(
          ctx,
          {
            jobId: input.jobId,
            visitTypeId: input.visitTypeId,
            starts: day.starts,
            ends: day.ends,
            zone: input.zone,
            crewNotes: input.crewNotes,
            wholeDay: true,
            span,
          },
          plans[i]?.crew ?? [],
          `${span}:${i}`,
        );
        if (!booked.existing) {
          existing = false;
          made.push(booked.visitId);
        }
        visits.push({
          visitId: booked.visitId,
          starts: day.starts,
          crew: booked.crew,
          notWorking: plans[i]?.notWorking ?? [],
          existing: booked.existing,
        });
      }
    } catch (error) {
      // One day refused refuses the booking: the days already made go with it.
      for (const visitId of made) await unbook(ctx, visitId);
      throw error;
    }
    return { span, existing, visits };
  },
});

/** Puts `staffId` on the visit, or finds their place there: the host decides everything else. */
async function place(
  ctx: ExtensionContext,
  visitId: string,
  staffId: string,
  lead?: boolean,
): Promise<z.infer<typeof placeOut>> {
  try {
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: PLACE,
      values: { visit: visitId, staff: staffId, ...(lead ? { lead: true } : {}) },
    });
    return { id: made.id, staff: staffId, warnings: warningsOf(made) };
  } catch (error) {
    // Already on it (one place a person on a visit): their place, as it is.
    const rule = ((error as OpsCallError).details as { rule?: unknown } | undefined)?.rule;
    if (isConflict(error) && rule === "unique") {
      const page = await ctx.ops.call<Page>("record.list", {
        object: PLACE,
        filter: {
          and: [
            { field: "visit", op: "eq", value: visitId },
            { field: "staff", op: "eq", value: staffId },
            { field: "state", op: "eq", value: "booked" },
          ],
        },
        limit: 1,
      });
      const found = page.items[0];
      if (found) return { id: found.id, staff: staffId, warnings: [] };
    }
    throw error;
  }
}

// --- The times a visit can move to (ADR 1780) ----------------------------------------------------
// A time works when everyone on the visit is free, inside their usual hours and not away, with the
// business's travel gap clear either side of a visit at another site. The host answers who is
// working and what else they have on (`staffing.fit`); which visits share a site is Jobs' to know.
// The write still decides: the host refuses anyone in two places at once whatever was offered.

interface Fit {
  people: { account: string; name: string; usualHours: boolean }[];
  shifts: { account: string; object: string; id: string; starts: string; ends: string }[];
  truncated: boolean;
  candidates: {
    starts: string;
    ends: string;
    working: boolean;
    notWorking?: { account: string; reason: "outside_hours" | "away" }[];
  }[];
}

/** One other thing someone on the visit has on: a visit (its site, where the caller reaches it) or another shift. */
interface Busy {
  key: string;
  starts: number;
  ends: number;
  staff: string[];
  visitId: string | null;
  siteId: string | null;
  address: string | null;
  suburb: string | null;
}

/**
 * The time kept clear either side of a visit at another site (Jobs settings), in milliseconds.
 * A crew account's tools read it too (ADR 1840): the business's gap holds for a tradie's move.
 */
async function travelGapOf(ctx: ExtensionContext): Promise<number> {
  const minutes = num((await settingsOf(ctx)).travelGapMinutes);
  return (minutes ?? 30) * 60_000;
}

/**
 * The host's answer for a visit's people over a window, or null when the caller neither rosters
 * nor is on the visit (the host then decides on the write alone, as it does for hours).
 */
async function fitOf(
  ctx: ExtensionContext,
  visitId: string,
  from: number,
  to: number,
  candidates: { starts: number; ends: number }[],
): Promise<Fit | null> {
  const iso = (ms: number) => new Date(ms).toISOString();
  try {
    return await ctx.ops.call<Fit>("staffing.fit", {
      together: { object: VISIT, id: visitId },
      from: iso(from),
      to: iso(to),
      candidates: candidates.map((c) => ({ starts: iso(c.starts), ends: iso(c.ends) })),
    });
  } catch (error) {
    // Not answered: the caller may not ask, or the visit is past what the host reads at once
    // (more people or days than a call takes). The write itself still decides.
    if (
      error instanceof OpsCallError &&
      (error.code === "forbidden" || error.code === "invalid_input" || error.code === "not_found")
    ) {
      return null;
    }
    throw error;
  }
}

/** What else the visit's people have on, one row a visit, with the site of each the caller reaches. */
async function busyOf(ctx: ExtensionContext, fit: Fit): Promise<Busy[]> {
  const places = await byIds(
    ctx,
    PLACE,
    fit.shifts.filter((s) => s.object === PLACE).map((s) => s.id),
  );
  const visits = await byIds(
    ctx,
    VISIT,
    [...places.values()].map((p) => String(p.values.visit)),
  );
  const jobs = await byIds(
    ctx,
    JOB,
    [...visits.values()].map((v) => String(v.values.job)),
  );
  const sites = await byIds(
    ctx,
    SITE,
    [...jobs.values()].map((j) => text(j.values.site)).filter((x): x is string => x !== null),
  );
  const rows = new Map<string, Busy>();
  for (const shift of fit.shifts) {
    const place = shift.object === PLACE ? places.get(shift.id) : undefined;
    const visit = place ? visits.get(String(place.values.visit)) : undefined;
    const job = visit ? jobs.get(String(visit.values.job)) : undefined;
    const siteId = job ? text(job.values.site) : null;
    const site = siteId ? sites.get(siteId) : undefined;
    const key = visit ? `${VISIT}:${visit.id}` : `${shift.object}:${shift.id}`;
    const row = rows.get(key);
    if (row) {
      if (!row.staff.includes(shift.account)) row.staff.push(shift.account);
      continue;
    }
    rows.set(key, {
      key,
      starts: Date.parse(shift.starts),
      ends: Date.parse(shift.ends),
      staff: [shift.account],
      visitId: visit?.id ?? null,
      siteId,
      address: site ? siteOut(site).address : null,
      suburb: site ? text(site.values.suburb) : null,
    });
  }
  return [...rows.values()].sort((a, b) => a.starts - b.starts || a.key.localeCompare(b.key));
}

/**
 * The host's answer for a span and a travel gap either side of it, for whoever asks. Someone who
 * rosters is answered for any days; a crew account only from yesterday to its days ahead, so a
 * window the host will not answer is asked again kept inside those: nothing before the gap behind
 * now stands against a time still to come, and nothing past its days ahead is read.
 */
async function fitAround(
  ctx: ExtensionContext,
  visitId: string,
  from: number,
  to: number,
  gap: number,
  candidates: { starts: number; ends: number }[],
): Promise<Fit | null> {
  const wide = await fitOf(ctx, visitId, from - gap, to + gap, candidates);
  if (wide) return wide;
  const now = Date.now();
  const kept = {
    from: Math.min(from, Math.max(from - gap, now - gap)),
    to: Math.min(to + gap, Math.max(to, now + MY_MOVE_AHEAD_DAYS * 86_400_000)),
  };
  if (kept.from === from - gap && kept.to === to + gap) return null;
  return fitOf(ctx, visitId, kept.from, kept.to, candidates);
}

/** What stands against a span: who would be in two places, and who is inside the travel gap. */
function against(
  span: { starts: number; ends: number },
  busy: readonly Busy[],
  siteId: string | null,
  gap: number,
) {
  const clash: Busy[] = [];
  const near: Busy[] = [];
  for (const other of busy) {
    if (span.starts < other.ends && span.ends > other.starts) clash.push(other);
    else if (
      !(siteId !== null && other.siteId === siteId) &&
      span.starts < other.ends + gap &&
      span.ends > other.starts - gap
    ) {
      near.push(other);
    }
  }
  return { clash, near };
}

/** The steps a day's times are offered at, and the hours offered when nobody has usual hours. */
const MOVE_DAY = { first: "05:00", last: "21:00", plainFirst: "07:00", plainLast: "19:00" };
/** How far ahead a tradie moves their own visit: what a crew account may ask of the host. */
export const MY_MOVE_AHEAD_DAYS = 21;
/** How many days on `moveTimes` looks for the next day with a time. */
export const MOVE_LOOK_AHEAD_DAYS = 14;

/** One other thing someone on the visit has on, as `moveTimes` answers it. */
const moveOtherOut = z.object({
  starts: z.string(),
  ends: z.string(),
  staff: z.array(z.string()),
  visitId: z.string().nullable(),
  address: z.string().nullable().describe("The site, where the caller may read it"),
  suburb: z.string().nullable(),
  sameSite: z.boolean(),
});

/** What a time of the caller's own goes against. */
const moveCheckedOut = z.object({
  starts: z.string(),
  ends: z.string(),
  clash: z.array(moveOtherOut).describe("Someone would be in two places: refused"),
  near: z.array(moveOtherOut).describe("Another site's visit inside the travel gap"),
  working: z.boolean().describe("Everyone on the visit is working then"),
  notWorking: z
    .array(z.object({ staffId: z.string(), reason: z.enum(["outside_hours", "away"]) }))
    .optional()
    .describe("Who is not working then: only to a person who rosters"),
});

export const moveTimes = defineTool({
  description:
    "The times a visit can move to on a day (the business's own date), for its whole crew: " +
    "everyone free, inside their usual hours, nobody away, and the travel gap (a Jobs setting, " +
    "30 minutes to start) clear either side of a visit at another site. Answers the crew, what " +
    "else they have on that day, the times that work, and, when none does, the next day within " +
    `${MOVE_LOOK_AHEAD_DAYS} that has one. When nobody on the visit has usual hours, times from ` +
    "7 am to 7 pm are offered. A person who rosters is also told who is not working all day " +
    "and why; nobody else learns that someone is away. With `check` (a start the caller chose " +
    "itself) it also answers what that time goes against: who would be in two places at once " +
    "(a move there is refused), whose other visit at another site is inside the travel gap, " +
    "and who is not working then. A visit booked for a whole day keeps its hours: the one " +
    "time offered is those hours on the day asked, `checked` always judges it, and only " +
    "someone away counts as not working (the day's hours are the job's, not a person's). " +
    "For someone on the visit or someone who rosters. Reads " +
    "only: moveVisit still checks on saving.",
  input: z.object({
    visitId: id,
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD"),
    stepMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
    check: instant.optional().describe("A start of the caller's own choosing, to be judged"),
  }),
  output: z.object({
    visitId: z.string(),
    date: z.string(),
    zone: z.string(),
    minutes: z.number().describe("The visit's length"),
    travelGapMinutes: z.number(),
    crew: z.array(z.object({ staffId: z.string(), name: z.string() })),
    title: z.string().nullable().describe("The job's title"),
    wholeDay: z
      .boolean()
      .describe(
        "The visit is booked for a whole day: it moves by its day and keeps its hours, so " +
          "`times` holds at most that one and `checked` judges it",
      ),
    client: clientOut.describe(
      "Who is rung about the move: the job's tenant, else its customer; name and phone only",
    ),
    others: z.array(moveOtherOut),
    times: z.array(z.object({ starts: z.string(), ends: z.string() })),
    checked: moveCheckedOut
      .optional()
      .describe("What `check` goes against; absent when it was not asked or is not a time"),
    notWorking: z
      .array(z.object({ staffId: z.string(), reason: z.enum(["outside_hours", "away"]) }))
      .optional()
      .describe("Who is not working at any time that day: only to a person who rosters"),
    next: z
      .string()
      .nullable()
      .describe("The next date with a time that works, when this has none"),
  }),
  risk: "read",
  permission: [CREW, SCHEDULE],
  async handler(input, ctx) {
    staffOf(ctx);
    const visit = await get(ctx, VISIT, input.visitId);
    // The business's zone is one of the few things a crew account reads of the host.
    const zone =
      text(visit.values.zone) ??
      (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone;
    const startMs = Date.parse(String(visit.values.starts));
    const endMs = Date.parse(String(visit.values.ends));
    const length = endMs > startMs ? endMs - startMs : 3_600_000;
    const job = await get(ctx, JOB, String(visit.values.job));
    const siteId = text(job.values.site);
    const gap = await travelGapOf(ctx);
    const step = input.stepMinutes * 60_000;
    const now = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    const at = (date: string, time: string) => Date.parse(instantOn(date, time, zone));

    const empty = {
      visitId: visit.id,
      date: input.date,
      zone,
      minutes: Math.round(length / 60_000),
      travelGapMinutes: Math.round(gap / 60_000),
      title: text(job.values.title),
      wholeDay: visit.values.wholeDay === true,
      client: null,
      crew: [],
      others: [],
      times: [],
      next: null,
    };
    // Longer than a working day and not booked as one: nothing here can place it.
    if (length > 16 * 3_600_000) return empty;
    // A whole-day visit moves by its day and keeps its hours.
    const whole = visit.values.wholeDay === true;
    const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(startMs));
    /** Of a whole day only someone away counts: its hours are the job's, not a person's. */
    const awayOnly = <N extends { reason: string }>(list: N[] | undefined) =>
      list && whole ? list.filter((n) => n.reason === "away") : list;
    const works = (c: { working: boolean; notWorking?: { reason: string }[] | undefined }) =>
      whole && c.notWorking ? !c.notWorking.some((n) => n.reason === "away") : c.working;

    const day = async (date: string, first: boolean) => {
      const candidates: { starts: number; ends: number }[] = [];
      const last = at(date, MOVE_DAY.last);
      if (whole) {
        const t = at(date, clock);
        if (t > now && t !== startMs) candidates.push({ starts: t, ends: t + length });
      }
      for (
        let t = at(date, MOVE_DAY.first);
        !whole && t + length <= last && candidates.length < 64;
        t += step
      ) {
        if (t > now && t !== startMs) candidates.push({ starts: t, ends: t + length });
      }
      // A travel gap either side of the day too, as the move itself looks (moveMyVisit,
      // moveVisit's cautions): a late time is not offered beside an early visit the next day.
      const dayStarts = at(date, "00:00");
      const dayEnds = at(dateAfter(date, 1), "00:00");
      const fit = await fitAround(ctx, visit.id, dayStarts, dayEnds, gap, candidates);
      // A later day the host will not answer for this caller ends the look ahead.
      if (!fit && !first) return null;
      if (!fit) {
        throw new OpsCallError(
          "forbidden",
          "Only someone on the visit, or someone who rosters, sees the times it can move to",
          { rule: "move_times_reader" },
        );
      }
      const busy = await busyOf(ctx, fit);
      // Nobody with usual hours: the ordinary working day, not the small hours.
      const plain = !whole && !fit.people.some((p) => p.usualHours);
      const from = at(date, MOVE_DAY.plainFirst);
      const until = at(date, MOVE_DAY.plainLast);
      const times = fit.candidates
        .map((c) => ({
          starts: Date.parse(c.starts),
          ends: Date.parse(c.ends),
          working: works(c),
        }))
        .filter((c) => c.working && (!plain || (c.starts >= from && c.ends <= until)))
        .filter((c) => {
          const stands = against(c, busy, siteId, gap);
          return !stands.clash.length && (whole || !stands.near.length);
        });
      const told =
        fit.candidates.length > 0 && fit.candidates.every((c) => c.notWorking !== undefined);
      const notWorking = told
        ? fit.people.flatMap((p) => {
            const reasons = fit.candidates.map(
              (c) => c.notWorking?.find((n) => n.account === p.account)?.reason,
            );
            const first = reasons[0];
            return reasons.length && first && reasons.every((r) => r !== undefined)
              ? [
                  {
                    staffId: p.account,
                    reason: reasons.includes("away") ? ("away" as const) : first,
                  },
                ]
              : [];
          })
        : undefined;
      // What is told of the day is the day's: a neighbouring day's visit only rules times out.
      const onTheDay = busy.filter((b) => b.starts < dayEnds && b.ends > dayStarts);
      return { fit, busy: onTheDay, times, notWorking: awayOnly(notWorking) };
    };

    const asked = await day(input.date, true);
    if (!asked) return empty;
    const other = (b: Busy) => ({
      starts: iso(b.starts),
      ends: iso(b.ends),
      staff: b.staff,
      visitId: b.visitId,
      address: b.address,
      suburb: b.suburb,
      sameSite: siteId !== null && b.siteId === siteId,
    });
    // A time of the caller's own: judged as the move itself would judge it.
    let checked: z.infer<typeof moveCheckedOut> | undefined;
    // A whole day is judged at its own hours on the day asked, whatever `check` says.
    const own = whole ? at(input.date, clock) : input.check ? Date.parse(input.check) : Number.NaN;
    if (Number.isFinite(own) && (!whole || (own > now && own !== startMs))) {
      const span = { starts: own, ends: own + length };
      const fit = await fitAround(ctx, visit.id, span.starts, span.ends, gap, [span]);
      if (fit) {
        const stands = against(span, await busyOf(ctx, fit), siteId, gap);
        const judged = fit.candidates[0];
        checked = {
          starts: iso(span.starts),
          ends: iso(span.ends),
          clash: stands.clash.map(other),
          near: whole ? [] : stands.near.map(other),
          working: judged ? works(judged) : true,
          ...(judged?.notWorking
            ? {
                notWorking: (awayOnly(judged.notWorking) ?? []).map((n) => ({
                  staffId: n.account,
                  reason: n.reason,
                })),
              }
            : {}),
        };
      }
    }
    // Who is rung: the host answers only the customer and tenant of a job the caller reaches.
    const contacts = await ctx.ops
      .call<{
        contacts: { as: string; label: string; name: string | null; phone: string | null }[];
      }>("record.contacts", { object: JOB, id: job.id })
      .then((r) => r.contacts)
      .catch((error) => {
        // Not the caller's to read, or gone: nobody is named. Anything else is a fault.
        if (
          error instanceof OpsCallError &&
          (error.code === "forbidden" || error.code === "not_found")
        ) {
          return [];
        }
        throw error;
      });
    const rung =
      contacts.find((c) => c.as === "tenant") ?? contacts.find((c) => c.as === "customer");
    let next: string | null = null;
    // The next day is for the day's own answer: a time being judged does not ask for it again.
    if (!asked.times.length && !input.check) {
      for (let on = 1; on <= MOVE_LOOK_AHEAD_DAYS && next === null; on += 1) {
        const date = dateAfter(input.date, on);
        const later = await day(date, false);
        if (!later) break;
        if (later.times.length) next = date;
      }
    }
    return {
      visitId: visit.id,
      date: input.date,
      zone,
      minutes: Math.round(length / 60_000),
      travelGapMinutes: Math.round(gap / 60_000),
      title: text(job.values.title),
      wholeDay: whole,
      client: rung
        ? {
            as: rung.as === "tenant" ? ("tenant" as const) : ("customer" as const),
            label: rung.label,
            name: rung.name,
            phone: rung.phone,
          }
        : null,
      crew: asked.fit.people.map((p) => ({ staffId: p.account, name: p.name })),
      others: asked.busy.map(other),
      times: asked.times.map((t) => ({ starts: iso(t.starts), ends: iso(t.ends) })),
      ...(checked ? { checked } : {}),
      ...(asked.notWorking ? { notWorking: asked.notWorking } : {}),
      next,
    };
  },
});

/**
 * What a move to a time would go against, short of anyone being in two places (the host refuses
 * that itself): someone outside their usual hours or away, or a visit at another site inside the
 * travel gap. Null when it could not be checked: the host does not answer this caller, or the
 * visit is more than it reads at once. Of a whole-day visit only someone away counts: its hours
 * are the job's, and it stays on its site all day.
 */
async function moveCautions(
  ctx: ExtensionContext,
  visit: HostRecord,
  starts: number,
  ends: number,
): Promise<z.infer<typeof warningOut>[] | null> {
  const whole = visit.values.wholeDay === true;
  const gap = await travelGapOf(ctx);
  const fit = await fitOf(ctx, visit.id, starts - gap, ends + gap, [{ starts, ends }]);
  if (!fit) return null;
  const name = (account: string) =>
    fit.people.find((p) => p.account === account)?.name ?? "Someone on the visit";
  const out: z.infer<typeof warningOut>[] = [];
  const judged = fit.candidates[0];
  if (judged && !judged.working) {
    if (judged.notWorking) {
      for (const who of judged.notWorking) {
        if (whole && who.reason !== "away") continue;
        out.push({
          code: who.reason,
          account: who.account,
          message:
            who.reason === "away"
              ? `${name(who.account)} is away then.`
              : `${name(who.account)} does not usually work then.`,
        });
      }
    } else {
      out.push({
        code: "not_working",
        account: null,
        message: "Someone on the visit is not working then.",
      });
    }
  }
  if (whole) return out;
  const job = await get(ctx, JOB, String(visit.values.job));
  const stands = against({ starts, ends }, await busyOf(ctx, fit), text(job.values.site), gap);
  const minutes = Math.round(gap / 60_000);
  for (const other of stands.near) {
    for (const account of other.staff) {
      out.push({
        code: "travel_gap",
        account,
        message: `${name(account)} has another visit at another site within ${minutes} minutes of this one.`,
      });
    }
  }
  return out;
}

export const moveVisit = defineTool({
  description:
    "Moves a visit to another time. Its whole crew moves with it in the same write; if anyone " +
    "would then be in two places at once, nothing moves and the refusal names them. Answers " +
    "each crew member's warnings, with who would be outside their usual hours, and whose other " +
    "visit at another site is inside the travel gap (outside_hours, travel_gap, not_working). " +
    "With onlyIfClear, any of those, or someone away, refuses the move instead " +
    "(move_not_clear), naming each: the caller shows them and asks again without it to move " +
    "anyway. Where the caller is not told (someone who neither rosters nor is on the visit) " +
    "onlyIfClear refuses as move_not_checked, and without it the move goes ahead unchecked. " +
    "The end keeps the visit's length unless given. The arrival window the customer was told " +
    "is cleared by a move unless one is given with it. A reason, when given, is kept on the " +
    "visit with who moved it. An assistant's move waits for a person.",
  input: z.object({
    visitId: id,
    starts: instant,
    ends: instant.optional(),
    zone: z.string().max(64).optional(),
    arrivalWindow: z.string().trim().max(100).optional(),
    onlyIfClear: z
      .boolean()
      .optional()
      .describe("Move only when the time works for the whole crew; otherwise refuse and say why"),
    reason: z.string().trim().max(200).optional().describe("Why it is moved, in a few words"),
  }),
  output: z.object({
    visitId: z.string(),
    starts: z.string().nullable(),
    ends: z.string().nullable(),
    warnings: z.array(warningOut),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    endsAfterStart(input.starts, input.ends);
    let ends = input.ends;
    const visit = await get(ctx, VISIT, input.visitId);
    if (!ends) {
      const length =
        Date.parse(String(visit.values.ends)) - Date.parse(String(visit.values.starts));
      ends = new Date(
        Date.parse(input.starts) + (Number.isFinite(length) ? length : 3_600_000),
      ).toISOString();
    }
    const checked = await moveCautions(ctx, visit, Date.parse(input.starts), Date.parse(ends));
    if (input.onlyIfClear && checked === null) {
      throw new OpsCallError("conflict", "That time could not be checked for the visit's crew", {
        rule: "move_not_checked",
      });
    }
    const cautions = checked ?? [];
    if (input.onlyIfClear && cautions.length) {
      throw new OpsCallError("conflict", "That time does not work for everyone on the visit", {
        rule: "move_not_clear",
        cautions,
      });
    }
    const moved = await ctx.ops.call<HostRecord>("record.update", {
      object: VISIT,
      id: input.visitId,
      values: {
        starts: input.starts,
        ends,
        ...(input.zone ? { zone: input.zone } : {}),
        ...lastMove(ctx, visit, "office", input.starts, ends, input.reason),
        ...(input.arrivalWindow !== undefined ? { arrivalWindow: input.arrivalWindow } : {}),
      },
    });
    return {
      visitId: moved.id,
      starts: text(moved.values.starts),
      ends: text(moved.values.ends),
      // Someone away comes back from the host's own write (`unavailable`), to those it tells.
      warnings: [...warningsOf(moved), ...cautions.filter((c) => c.code !== "away")],
    };
  },
});

/**
 * What a visit keeps of its last move, written with the move itself: who moved it, when, from
 * where, and whether from the office or a tradie's phone (the owner, 2026-12-23: the office sees
 * who moved what, from when to when).
 */
function lastMove(
  ctx: ExtensionContext,
  visit: HostRecord,
  via: "office" | "phone",
  starts: string,
  ends: string,
  reason?: string,
) {
  const same = (a: unknown, b: unknown) => Date.parse(String(a)) === Date.parse(String(b));
  // Sent again, or only the arrival window changed: the visit did not move.
  if (same(visit.values.starts, starts) && same(visit.values.ends, ends)) return {};
  // Put back where it was moved from (the Schedule's Undo): it is as if it never moved.
  // A tradie's move is always recorded as theirs, this one included (ADR 1840), and so is an
  // office move given a reason: that is a new move, back to the old time.
  if (
    via === "office" &&
    !reason &&
    same(visit.values.movedFromStarts, starts) &&
    same(visit.values.movedFromEnds, ends)
  ) {
    return {
      movedAt: null,
      movedBy: null,
      movedByName: null,
      movedVia: null,
      movedReason: null,
      movedFromStarts: null,
      movedFromEnds: null,
      // A window given since was for the time it is leaving; Undo gives the old one back.
      arrivalWindow: null,
    };
  }
  const by = staffOf(ctx);
  return {
    movedAt: new Date().toISOString(),
    movedBy: by.userId,
    movedByName: by.name,
    movedVia: via,
    movedReason: reason || null,
    movedFromStarts: text(visit.values.starts),
    movedFromEnds: text(visit.values.ends),
    // The window the customer was told was for the old time; a new one is given with the move.
    arrivalWindow: null,
  };
}

export const moveMyVisit = defineTool({
  description:
    "A tradie moves a visit they are on to another time, from the phone. Only a visit still " +
    "booked (not started, done, missed or cancelled), and only to a time moveTimes would offer " +
    "for that day: still to come, on the quarter hour, within the working day, everyone on the " +
    "visit free, inside their usual hours, nobody away, and the travel gap clear " +
    "(move_not_offered otherwise; move_not_checked when the host will not answer). There is no " +
    "moving anyway: that is the office's (moveVisit). The whole crew moves with it, the visit " +
    "keeps its length, and it keeps who moved it and from when, for the office. A person's own " +
    "act.",
  input: z.object({ visitId: id, starts: instant }),
  output: z.object({
    visitId: z.string(),
    starts: z.string().nullable(),
    ends: z.string().nullable(),
  }),
  risk: "write",
  permission: CREW,
  humanOnly: true,
  async handler(input, ctx) {
    staffOf(ctx);
    // Under the crew role, the host answers not found for a visit the caller is not on.
    const visit = await get(ctx, VISIT, input.visitId);
    if ((text(visit.values.state) ?? "booked") !== "booked") {
      throw new OpsCallError("conflict", "Only a visit that has not started can be moved", {
        rule: "visit_not_booked",
      });
    }
    const was = Date.parse(String(visit.values.starts));
    const length = Date.parse(String(visit.values.ends)) - was;
    // A visit whose time has come is the office's to sort out, marked or not.
    if (!(was > Date.now())) {
      throw new OpsCallError("conflict", "Only a visit that has not started can be moved", {
        rule: "visit_not_booked",
      });
    }
    if (visit.values.wholeDay === true || !(length > 0) || length > 16 * 3_600_000) {
      throw new OpsCallError("conflict", "The office moves a visit booked for whole days", {
        rule: "whole_day",
      });
    }
    const starts = Date.parse(input.starts);
    const ends = starts + length;
    const now = Date.now();
    const notOffered = (why: string) =>
      new OpsCallError("conflict", why, { rule: "move_not_offered" });
    if (!(starts > now)) throw notOffered("Choose a time still to come");
    if (ends > now + MY_MOVE_AHEAD_DAYS * 86_400_000) {
      throw notOffered(`Choose a time in the next ${MY_MOVE_AHEAD_DAYS} days`);
    }
    if (starts === was) throw notOffered("The visit is at that time already");
    const zone =
      text(visit.values.zone) ??
      (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone;
    const date = localDateOf(new Date(starts).toISOString(), zone);
    const at = (time: string) => Date.parse(instantOn(date, time, zone));
    // The times offered step from the start of the working day by a quarter hour at the finest.
    const first = at(MOVE_DAY.first);
    if (starts < first || ends > at(MOVE_DAY.last) || (starts - first) % 900_000 !== 0) {
      throw notOffered("That is not a time a visit is offered");
    }
    const job = await get(ctx, JOB, String(visit.values.job));
    const gap = await travelGapOf(ctx);
    // Everything the crew has on from a gap before to a gap after, whichever day it falls on.
    const fit = await fitAround(ctx, visit.id, starts, ends, gap, [{ starts, ends }]);
    if (!fit || fit.truncated) {
      throw new OpsCallError("conflict", "That time could not be checked for the visit's crew", {
        rule: "move_not_checked",
      });
    }
    const judged = fit.candidates[0];
    const plain = !fit.people.some((p) => p.usualHours);
    const stands = against({ starts, ends }, await busyOf(ctx, fit), text(job.values.site), gap);
    if (
      !judged?.working ||
      (plain && (starts < at(MOVE_DAY.plainFirst) || ends > at(MOVE_DAY.plainLast))) ||
      stands.clash.length ||
      stands.near.length
    ) {
      throw notOffered("That time does not work for everyone on the visit");
    }
    let moved: HostRecord;
    try {
      moved = await ctx.ops.call<HostRecord>("record.update", {
        object: VISIT,
        id: visit.id,
        // Still booked when the write lands: a visit someone has just set off for stays put.
        while: "booked",
        values: {
          starts: new Date(starts).toISOString(),
          ends: new Date(ends).toISOString(),
          ...lastMove(
            ctx,
            visit,
            "phone",
            new Date(starts).toISOString(),
            new Date(ends).toISOString(),
          ),
        },
      });
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      const details = (error.details ?? {}) as { reason?: unknown; rule?: unknown };
      if (details.reason === "not_in_position" || details.reason === "moved_meanwhile") {
        throw new OpsCallError("conflict", "Only a visit that has not started can be moved", {
          rule: "visit_not_booked",
        });
      }
      // Someone was booked elsewhere since the check: said without who, or what they are on.
      if (details.rule === "double_booked") {
        throw notOffered("That time does not work for everyone on the visit");
      }
      // Anything else the host holds: refused plainly, its details kept from the phone.
      throw new OpsCallError("conflict", "The office moves this visit", { rule: "move_refused" });
    }
    return {
      visitId: moved.id,
      starts: text(moved.values.starts),
      ends: text(moved.values.ends),
    };
  },
});

/** Moves a visit from where it is now to `to` (ADR 0437): of two at once, one moves it. */
async function moveVisitState(ctx: ExtensionContext, visitId: string, to: string) {
  const visit = await get(ctx, VISIT, visitId);
  const from = text(visit.values.state) ?? "booked";
  if (from === to) return { visitId: visit.id, state: to, changed: false };
  const moved = await ctx.ops.call<HostRecord>("record.update", {
    object: VISIT,
    id: visit.id,
    from,
    values: { state: to },
  });
  return { visitId: moved.id, state: text(moved.values.state) ?? to, changed: true };
}

const visitMoveOut = z.object({
  visitId: z.string(),
  state: z.string(),
  changed: z.boolean().describe("False when it was already in that state"),
});

export const cancelVisit = defineTool({
  description:
    "Cancels a visit that has not happened: its crew places are cancelled with it, off the " +
    "roster. An assistant's cancel waits for a person.",
  input: z.object({ visitId: id }),
  output: visitMoveOut,
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  handler: (input, ctx) => moveVisitState(ctx, input.visitId, "cancelled"),
});

export const assignCrew = defineTool({
  description:
    "Puts a staff member on a visit (a crew place: a shift at the visit's time). Answers their " +
    "warnings (away, not qualified for the visit type), which never stop it; being on another " +
    "shift at that time does, and the refusal names it. With Rostering installed only someone " +
    "who rosters may do it. An assistant's call waits for a person.",
  input: z.object({ visitId: id, staffId: id, lead: z.boolean().optional() }),
  output: placeOut,
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  handler: async (input, ctx) => {
    staffOf(ctx);
    // A place on a cancelled visit would be a live shift on the roster for a visit that is off.
    const visit = await get(ctx, VISIT, input.visitId);
    if (text(visit.values.state) === "cancelled") {
      throw refuse("visit_cancelled", "This visit is cancelled, so nobody can be put on it.");
    }
    return place(ctx, input.visitId, input.staffId, input.lead);
  },
});

export const assignCrewTeam = defineTool({
  description:
    "Puts a crew on a visit: its people who work that day by their usual hours, its lead " +
    "leading (as `bookVisit` with a crew does). `notWorking` names anyone left off; a crew " +
    "nobody works that day, or with nobody on it, is refused. All of them or none: if anyone " +
    "would be in two places at once, nobody is put on and the refusal names them. An " +
    "assistant's call waits for a person.",
  input: z.object({ visitId: id, crewTeamId: id }),
  output: z.object({
    crew: z.array(placeOut),
    notWorking: z.array(z.string()).describe("The crew's people who do not work that day"),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const visit = await get(ctx, VISIT, input.visitId);
    if (text(visit.values.state) === "cancelled") {
      throw refuse("visit_cancelled", "This visit is cancelled, so nobody can be put on it.");
    }
    const starts = text(visit.values.starts);
    if (!starts) throw refuse("visit_no_time", "This visit has no time yet.");
    const zone = text(visit.values.zone);
    const plan = (
      await crewPlan(ctx, { crew: [], crewTeamId: input.crewTeamId, ...(zone ? { zone } : {}) }, [
        starts,
      ])
    )(starts);
    // Who was on it already stays whatever happens; only the places this call makes are undone.
    const before = await ctx.ops.call<Page>("record.list", {
      object: PLACE,
      filter: {
        and: [
          { field: "visit", op: "eq", value: input.visitId },
          { field: "state", op: "eq", value: "booked" },
        ],
      },
      limit: 200,
    });
    const had = new Set(before.items.map((p) => p.id));
    const places: z.infer<typeof placeOut>[] = [];
    try {
      for (const member of plan.crew) {
        places.push(await place(ctx, input.visitId, member.staffId, member.lead));
      }
    } catch (error) {
      for (const made of places) {
        if (had.has(made.id)) continue;
        await ctx.ops.call("record.update", {
          object: PLACE,
          id: made.id,
          from: "booked",
          values: { state: "cancelled" },
        });
      }
      throw error;
    }
    return { crew: places, notWorking: plan.notWorking };
  },
});

export const removeCrew = defineTool({
  description:
    "Takes a staff member off a visit: their crew place is cancelled, off the roster. An " +
    "assistant's call waits for a person.",
  input: z.object({ placeId: id }),
  output: z.object({ placeId: z.string(), state: z.string() }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    try {
      const moved = await ctx.ops.call<HostRecord>("record.update", {
        object: PLACE,
        id: input.placeId,
        from: "booked",
        values: { state: "cancelled" },
      });
      return { placeId: moved.id, state: text(moved.values.state) ?? "cancelled" };
    } catch (error) {
      if (!isConflict(error)) throw error;
      const now = await get(ctx, PLACE, input.placeId);
      if (now.values.state === "cancelled") return { placeId: now.id, state: "cancelled" };
      throw error;
    }
  },
});

// --- Visits to arrange ---------------------------------------------------------------------------

/** Every page of a list up to a cap, and whether the cap cut it short. */
async function listToEnd(
  ctx: ExtensionContext,
  input: Record<string, unknown>,
  cap = 5000,
): Promise<{ items: HostRecord[]; more: boolean }> {
  const items: HostRecord[] = [];
  let cursor: string | undefined;
  do {
    const page = await ctx.ops.call<Page>("record.list", {
      ...input,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && items.length < cap);
  return { items, more: cursor !== undefined };
}

/** The records that name any of `of`, read a hundred of them at a time, each to its end. */
async function listFor(
  ctx: ExtensionContext,
  of: readonly HostRecord[],
  input: (ids: string[]) => Record<string, unknown>,
): Promise<{ items: HostRecord[]; more: boolean }> {
  const items: HostRecord[] = [];
  let more = false;
  for (let i = 0; i < of.length; i += 100) {
    const read = await listToEnd(ctx, input(of.slice(i, i + 100).map((record) => record.id)));
    items.push(...read.items);
    more ||= read.more;
  }
  return { items, more };
}

/** How far ahead a booked visit with nobody on it is listed. */
const TO_MOVE_DAYS = 60;

export const visitsToArrange = defineTool({
  description:
    "What the office still has to book. toMove: booked visits in the next 60 days with nobody " +
    "on them (their crew was taken off, or is away), soonest first. toArrange: open jobs at a " +
    "site with no visit booked, on the way, on site or done, oldest first; missed says the " +
    "last visit was missed, accepted that the customer has accepted the work. Every open job " +
    "and upcoming visit is read; at most 199 of each are answered (truncated says when there " +
    "were more, or when something could not be read to its end). Read-only.",
  input: z.object({}),
  output: z.object({
    toMove: z.array(
      z.object({
        visitId: z.string(),
        jobId: z.string().nullable(),
        title: z.string().nullable(),
        starts: z.string().nullable(),
        ends: z.string().nullable(),
        arrivalWindow: z.string().nullable(),
        wholeDay: z.boolean(),
      }),
    ),
    toArrange: z.array(
      z.object({
        jobId: z.string(),
        title: z.string().nullable(),
        site: z.string().nullable(),
        customer: z.string().nullable(),
        organisation: z.string().nullable(),
        stage: z.string().nullable(),
        accepted: z.boolean(),
        missed: z.boolean(),
        since: z.string().nullable().describe("When the job was made"),
      }),
    ),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: SCHEDULE,
  async handler(_input, ctx) {
    staffOf(ctx);
    // At most this many of each are answered; what is read to find them is not cut there, since
    // a job with a visit and a visit with its crew are most of what there is.
    const LIMIT = 199;
    const now = Date.now();
    const [jobs, upcoming] = await Promise.all([
      listToEnd(ctx, {
        object: JOB,
        filter: { field: "status", op: "eq", value: "open" },
        sort: { field: "createdAt", direction: "asc" },
      }),
      listToEnd(ctx, {
        object: VISIT,
        filter: {
          and: [
            { field: "state", op: "eq", value: "booked" },
            { field: "starts", op: "gte", value: new Date(now).toISOString() },
            {
              field: "starts",
              op: "lt",
              value: new Date(now + TO_MOVE_DAYS * 86_400_000).toISOString(),
            },
          ],
        },
        sort: { field: "starts", direction: "asc" },
      }),
    ]);
    const atSite = jobs.items.filter((job) => text(job.values.site));
    const [visitsRead, placesRead] = await Promise.all([
      listFor(ctx, atSite, (ids) => ({
        object: VISIT,
        filter: { field: "job", op: "in", value: ids },
        sort: { field: "starts", direction: "asc" },
      })),
      listFor(ctx, upcoming.items, (ids) => ({
        object: PLACE,
        filter: {
          and: [
            { field: "visit", op: "in", value: ids },
            { field: "state", op: "eq", value: "booked" },
          ],
        },
      })),
    ]);
    const visits = visitsRead.items;
    const places = placesRead.items;
    // Something could not be read to its end: the answer says so and leaves nothing out as
    // booked or staffed that it did not see.
    const cut = jobs.more || upcoming.more || visitsRead.more || placesRead.more;
    const staffed = new Set(places.map((p) => text(p.values.visit)));
    // Each job's visits in time order: any that is live or done means it needs no arranging.
    const held = new Set<string>();
    const lastState = new Map<string, string | null>();
    for (const visit of visits) {
      const job = text(visit.values.job);
      const state = text(visit.values.state);
      if (!job) continue;
      if (state === "done" || (VISIT_OPEN as readonly string[]).includes(state ?? "")) {
        held.add(job);
      }
      if (state !== "cancelled") lastState.set(job, state);
    }
    const unstaffed = upcoming.items.filter((visit) => !staffed.has(visit.id));
    const waiting = atSite.filter((job) => !held.has(job.id));
    return {
      toMove: unstaffed.slice(0, LIMIT).map((visit) => ({
        visitId: visit.id,
        jobId: text(visit.values.job),
        title: text(visit.values.title) ?? visit.title,
        starts: text(visit.values.starts),
        ends: text(visit.values.ends),
        arrivalWindow: text(visit.values.arrivalWindow),
        wholeDay: visit.values.wholeDay === true,
      })),
      toArrange: waiting.slice(0, LIMIT).map((job) => ({
        jobId: job.id,
        title: text(job.values.title) ?? job.title,
        site: text(job.values.site),
        customer: text(job.values.customer),
        organisation: text(job.values.organisation),
        stage: text(job.values.stage),
        accepted: text(job.values.acceptedAt) !== null,
        missed: lastState.get(job.id) === "missed",
        since: job.createdAt ?? null,
      })),
      truncated: cut || unstaffed.length > LIMIT || waiting.length > LIMIT,
    };
  },
});

// --- The crew's day ------------------------------------------------------------------------------

const myVisitOut = visitOut.extend({
  placeId: z.string(),
  lead: z.boolean(),
  crewNotes: z.string().nullable(),
  job: z
    .object({
      id: z.string(),
      title: z.string().nullable(),
      urgent: z.boolean(),
      workDone: z.string().nullable().describe("What has been written as done on the job so far"),
    })
    .nullable(),
  client: clientOut.describe(
    "Who lets the crew in: the job's tenant, else its customer; name and phone only",
  ),
  site: z
    .object({
      id: z.string(),
      name: z.string().nullable(),
      address: z.string().nullable(),
      street: z
        .string()
        .nullable()
        .describe("The street address for directions, without the unit; null when there is none"),
      gettingIn: z.string().nullable().describe("How to find the place and get in"),
      hazards: z.string().nullable(),
    })
    .nullable(),
});

/** The most visits the crew's list holds. */
export const MY_VISITS_LIMIT = 50;

export const myVisits = defineTool({
  description:
    "The caller's own visits from today for the next days (7 by default, at most 14), soonest " +
    "first: each visit's time, arrival window, state, notes for the crew, the job, the " +
    "site's address (and its street address for directions, without a unit, or none for a lot), how to get in and its hazards, and the client's name and phone (the tenant, else the " +
    "customer). No prices. Read-only.",
  input: z.object({ days: z.number().int().min(1).max(14).default(7) }),
  output: z.object({ visits: z.array(myVisitOut), truncated: z.boolean() }),
  risk: "read",
  permission: [CREW, MANAGE],
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const now = Date.now();
    const from = new Date(now - 86_400_000).toISOString();
    const until = new Date(now + input.days * 86_400_000).toISOString();
    const places = await ctx.ops.call<Page>("record.list", {
      object: PLACE,
      filter: {
        and: [
          { field: "staff", op: "eq", value: caller.userId },
          { field: "state", op: "eq", value: "booked" },
          { field: "ends", op: "gte", value: from },
          { field: "starts", op: "lte", value: until },
        ],
      },
      sort: { field: "starts", direction: "asc" },
      limit: MY_VISITS_LIMIT + 1,
    });
    const shown = places.items.slice(0, MY_VISITS_LIMIT);
    const visits = await byIds(
      ctx,
      VISIT,
      shown.map((p) => String(p.values.visit)),
    );
    const jobs = await byIds(
      ctx,
      JOB,
      [...visits.values()].map((x) => String(x.values.job)),
    );
    // Only the sites of the jobs the host let the caller reach.
    const sites = await byIds(
      ctx,
      SITE,
      [...jobs.values()].map((j) => text(j.values.site)).filter((s): s is string => s !== null),
    );
    // The client of each job: the host answers only the customer and tenant of a job reached.
    const clients = new Map<string, z.infer<typeof clientOut>>();
    await Promise.all(
      [...jobs.values()].map(async (j) => {
        const { contacts } = await ctx.ops.call<{
          contacts: { as: string; label: string; name: string | null; phone: string | null }[];
        }>("record.contacts", { object: JOB, id: j.id });
        const pick =
          contacts.find((c) => c.as === "tenant") ?? contacts.find((c) => c.as === "customer");
        clients.set(
          j.id,
          pick
            ? {
                as: pick.as === "tenant" ? "tenant" : "customer",
                label: pick.label,
                name: pick.name,
                phone: pick.phone,
              }
            : null,
        );
      }),
    );
    const out: z.infer<typeof myVisitOut>[] = [];
    for (const p of shown) {
      const visit = visits.get(String(p.values.visit));
      if (!visit) continue;
      const job = jobs.get(String(visit.values.job)) ?? null;
      const siteId = job ? text(job.values.site) : null;
      const site = siteId ? (sites.get(siteId) ?? null) : null;
      out.push({
        ...visitOf(visit),
        placeId: p.id,
        lead: p.values.lead === true,
        crewNotes: text(visit.values.crewNotes),
        job: job
          ? {
              id: job.id,
              title: text(job.values.title),
              urgent: job.values.urgent === true,
              workDone: text(job.values.workDone),
            }
          : null,
        site: site ? siteOut(site) : null,
        client: job ? (clients.get(job.id) ?? null) : null,
      });
    }
    return { visits: out, truncated: places.items.length > MY_VISITS_LIMIT };
  },
});

export const myJob = defineTool({
  description:
    "A job as the crew sees it: its title and description, the site's address and hazards, " +
    "its visits, the materials recorded on it (not those taken back), its variations and when " +
    "each photo on it was taken and by whom. " +
    "Quantities, never prices. " +
    "Read-only.",
  input: z.object({ jobId: id }),
  output: z.object({
    id: z.string(),
    title: z.string().nullable(),
    description: z.string().nullable(),
    site: myVisitOut.shape.site,
    visits: z.array(visitOut),
    materials: z.array(
      z.object({
        id: z.string(),
        description: z.string().nullable(),
        quantity: z.number().nullable(),
        unit: z.string().nullable(),
        state: z.enum(LINE_STATES).nullable(),
        recordedByName: z.string().nullable(),
        itemCode: z.string().nullable(),
        mine: z.boolean().describe("The caller recorded it"),
      }),
    ),
    variations: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        state: z.enum(VARIATION_STATES).nullable(),
      }),
    ),
    photos: z
      .array(
        z.object({
          id: z.string(),
          visitId: z.string().nullable(),
          takenAt: z.string().nullable(),
          sent: z
            .boolean()
            .describe("takenAt is when it was sent: the picture did not say when it was taken"),
          takenByName: z.string().nullable(),
          mine: z.boolean().describe("The caller took it"),
        }),
      )
      .describe("The newest 50 photos on the job: when and by whom, never the picture"),
    morePhotos: z.boolean().describe("More photos than the newest 50 shown"),
    moreMaterials: z.boolean().describe("More materials than the newest 50 shown"),
    truncated: z.boolean().describe("More visits, materials or variations than shown (50 each)"),
  }),
  risk: "read",
  permission: [CREW, MANAGE],
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    // Under the crew role, the host answers not found for a job the caller is not on.
    const job = await get(ctx, JOB, input.jobId);
    const siteId = text(job.values.site);
    const [site, visits, materials, variations, photos] = await Promise.all([
      siteId ? get(ctx, SITE, siteId) : Promise.resolve(null),
      ctx.ops.call<Page>("record.list", {
        object: VISIT,
        filter: { field: "job", op: "eq", value: job.id },
        sort: { field: "starts", direction: "asc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: LINE,
        filter: {
          and: [
            { field: "job", op: "eq", value: job.id },
            { field: "kind", op: "eq", value: "material" },
            // One taken back is not on the job: it neither shows nor counts to the 50.
            { field: "state", op: "neq", value: "void" },
          ],
        },
        // The newest 50, so what was just recorded is there on a long job.
        sort: { field: "createdAt", direction: "desc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: VARIATION,
        filter: { field: "job", op: "eq", value: job.id },
        sort: { field: "createdAt", direction: "desc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: PHOTO,
        filter: {
          and: [
            { field: "job", op: "eq", value: job.id },
            { field: "state", op: "neq", value: "removed" },
          ],
        },
        sort: { field: "createdAt", direction: "desc" },
        limit: SUMMARY_LIMIT + 1,
      }),
    ]);
    return {
      id: job.id,
      title: text(job.values.title),
      description: text(job.values.description),
      site: site ? siteOut(site) : null,
      visits: visits.items.slice(0, SUMMARY_LIMIT).map(visitOf),
      materials: materials.items
        .slice(0, SUMMARY_LIMIT)
        .reverse()
        .map((l) => ({
          id: l.id,
          description: text(l.values.description),
          quantity: num(l.values.quantity),
          unit: text(l.values.unit),
          state: (text(l.values.state) as (typeof LINE_STATES)[number] | null) ?? null,
          recordedByName: text(l.values.recordedByName),
          itemCode: text(l.values.itemCode),
          mine: idOf(l.values.recordedBy) === caller.userId,
        })),
      variations: variations.items.slice(0, SUMMARY_LIMIT).map((x) => ({
        id: x.id,
        title: text(x.values.title),
        state: (text(x.values.state) as (typeof VARIATION_STATES)[number] | null) ?? null,
      })),
      photos: photos.items
        .slice(0, SUMMARY_LIMIT)
        .reverse()
        .map((p) => ({
          id: p.id,
          visitId: idOf(p.values.visit),
          takenAt: text(p.values.takenAt),
          sent: text(p.values.timeIs) === "sent",
          takenByName: text(p.values.takenByName),
          mine: idOf(p.values.takenBy) === caller.userId,
        })),
      morePhotos: photos.items.length > SUMMARY_LIMIT,
      moreMaterials: materials.items.length > SUMMARY_LIMIT,
      truncated: [visits, materials, variations].some((p) => p.items.length > SUMMARY_LIMIT),
    };
  },
});

const markTool = (to: string, what: string) =>
  defineTool({
    description: `${what} A person's own act, by someone on the visit or the office; the assistant cannot do it.`,
    input: z.object({ visitId: id }),
    output: visitMoveOut,
    risk: "write",
    permission: [CREW, MANAGE],
    humanOnly: true,
    handler: (input, ctx) => {
      staffOf(ctx);
      return moveVisitState(ctx, input.visitId, to);
    },
  });

export const markOnTheWay = markTool("on_the_way", "Marks a booked visit on the way.");
export const markOnSite = markTool("on_site", "Marks a visit on site: the crew has arrived.");
export const markDone = markTool("done", "Marks a visit done: the work of the day is finished.");
export const markMissed = markTool(
  "missed",
  "Marks a visit missed: nobody could get in, or the crew could not come.",
);

// --- Lines ---------------------------------------------------------------------------------------

const lineIdOut = z.object({ lineId: z.string(), existing: z.boolean() });

/** Makes a line, or finds the one an earlier call with the same key made. */
async function makeLine(
  ctx: ExtensionContext,
  key: string | null,
  values: Record<string, unknown>,
): Promise<z.infer<typeof lineIdOut>> {
  if (key) {
    const found = await byKey(ctx, LINE, key);
    if (found) return { lineId: found.id, existing: true };
  }
  try {
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: LINE,
      values: { ...values, ...(key ? { requestKey: key } : {}) },
    });
    return { lineId: made.id, existing: false };
  } catch (error) {
    if (key && isConflict(error)) {
      const found = await byKey(ctx, LINE, key);
      if (found) return { lineId: found.id, existing: true };
    }
    throw error;
  }
}

export const addMaterial = defineTool({
  description:
    "Records a material used on a job: what, how many and in what unit (and a catalogue item's " +
    "code if it has one), as a draft line the office prices. By someone with a place on the " +
    "job, or the office. No price is asked or shown. Pass requestId to make it safe to send " +
    "again.",
  input: z.object({
    jobId: id,
    description: words(200),
    quantity: z.number().min(0).max(1_000_000),
    unit: z.string().trim().max(60).optional(),
    itemCode: z.string().trim().max(100).optional(),
    requestId,
  }),
  output: lineIdOut,
  risk: "write",
  permission: [CREW, MANAGE],
  handler(input, ctx) {
    const caller = staffOf(ctx);
    return makeLine(ctx, input.requestId ? `material:${input.jobId}:${input.requestId}` : null, {
      job: input.jobId,
      kind: "material",
      description: input.description,
      quantity: input.quantity,
      ...(input.unit ? { unit: input.unit } : {}),
      ...(input.itemCode ? { itemCode: input.itemCode } : {}),
      recordedBy: caller.userId,
      recordedByName: caller.name,
    });
  },
});

export const removeMaterial = defineTool({
  description:
    "Takes back a material you recorded on a job by mistake, while it is still a draft the " +
    "office has not approved: the line is voided. Refused for a line someone else recorded " +
    "(the office voids those with voidLine) and for one approved or on an invoice. A person's " +
    "own act.",
  input: z.object({ lineId: id }),
  output: z.object({ lineId: z.string() }),
  risk: "write",
  permission: [CREW, MANAGE],
  // Leaving draft is a person's act (the line's states): their own, in person.
  humanOnly: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const line = await get(ctx, LINE, input.lineId);
    if (text(line.values.kind) !== "material") {
      throw new OpsCallError("invalid_input", "This line is not a material");
    }
    // As adding one is: under the crew role, the host answers not found for a job the caller
    // is no longer on.
    await get(ctx, JOB, idOf(line.values.job) ?? "");
    if (idOf(line.values.recordedBy) !== caller.userId) {
      throw new OpsCallError("forbidden", "Someone else recorded this material");
    }
    const state = text(line.values.state) ?? "draft";
    if (state === "void") return { lineId: line.id };
    if (state !== "draft") {
      throw refuse(
        "material_not_draft",
        "The office has approved this material: ask them to change it",
      );
    }
    await ctx.ops.call<HostRecord>("record.update", {
      object: LINE,
      id: line.id,
      from: "draft",
      values: { state: "void", voidReason: "voided" },
    });
    return { lineId: line.id };
  },
});

/** The most photos kept on one visit. */
const PHOTOS_A_VISIT = 100;
const PHOTO_TAKEN_WITHIN_MS = 30 * 24 * 60 * 60 * 1000;
const PHOTO_CLOCK_AHEAD_MS = 5 * 60 * 1000;

export const addPhoto = defineTool({
  description:
    "Adds a photo to a visit: a picture you have just uploaded (its file id), kept on the " +
    "visit's job. By someone with a place on the visit, or the office. Pass requestId to make " +
    "it safe to send again. A person's own act.",
  input: z.object({
    visitId: id,
    fileId: z.string().trim().min(5).max(64).describe("The upload's id, from the upload route"),
    takenAt: z
      .string()
      .datetime({ offset: true })
      .optional()
      .describe(
        "When the picture was taken, if the phone knows; within the last 30 days. Without it, " +
          "or with a time outside that, the photo keeps the time it was sent and says so",
      ),
    requestId,
  }),
  output: z.object({ photoId: z.string(), existing: z.boolean() }),
  risk: "write",
  permission: [CREW, MANAGE],
  // Only a person attaches what they uploaded (ADR 0834).
  humanOnly: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    // Under the crew role, the host answers not found for a visit the caller is not on.
    const visit = await get(ctx, VISIT, input.visitId);
    const key = input.requestId ? `photo:${visit.id}:${input.requestId}` : null;
    const found = key ? await byKey(ctx, PHOTO, key) : null;
    if (found) return { photoId: found.id, existing: true };
    const held = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: PHOTO,
      filter: {
        and: [
          { field: "visit", op: "eq", value: visit.id },
          { field: "state", op: "eq", value: "kept" },
        ],
      },
      limit: PHOTOS_A_VISIT,
    });
    if (held.items.length >= PHOTOS_A_VISIT) {
      throw new OpsCallError("conflict", `A visit holds at most ${PHOTOS_A_VISIT} photos`, {
        rule: "photos_full",
      });
    }
    // The phone's time for a picture sent late, when it is a time this could have been taken.
    const now = Date.now();
    const said = input.takenAt ? Date.parse(input.takenAt) : Number.NaN;
    // A phone's clock a few minutes ahead of the host's still took the picture just now.
    const known = said <= now + PHOTO_CLOCK_AHEAD_MS && said > now - PHOTO_TAKEN_WITHIN_MS;
    const takenAt = known ? Math.min(said, now) : now;
    try {
      const made = await ctx.ops.call<HostRecord>("record.create", {
        object: PHOTO,
        values: {
          name: "Photo",
          job: idOf(visit.values.job),
          visit: visit.id,
          picture: input.fileId,
          takenBy: caller.userId,
          takenByName: caller.name,
          takenAt: new Date(takenAt).toISOString(),
          timeIs: known ? "taken" : "sent",
          state: "kept",
          ...(key ? { requestKey: key } : {}),
        },
      });
      return { photoId: made.id, existing: false };
    } catch (error) {
      // The same request landing twice at once: the other made it, with the key or the file.
      if (key) {
        const again = await byKey(ctx, PHOTO, key);
        if (again) return { photoId: again.id, existing: true };
      }
      throw error;
    }
  },
});

export const removePhoto = defineTool({
  description:
    "Takes a photo you added off a visit: its picture is deleted and the photo no longer " +
    "shows on the job. Refused for a photo someone else took (the office removes those). A " +
    "person's own act.",
  input: z.object({ photoId: id }),
  output: z.object({ photoId: z.string() }),
  risk: "write",
  permission: [CREW, MANAGE],
  humanOnly: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const photo = await get(ctx, PHOTO, input.photoId);
    // As adding one is: under the crew role, not found for a visit the caller is not on.
    await get(ctx, VISIT, idOf(photo.values.visit) ?? "");
    if (idOf(photo.values.takenBy) !== caller.userId) {
      throw new OpsCallError("forbidden", "Someone else took this photo");
    }
    // Sent again after it went: nothing changes.
    if (text(photo.values.state) === "removed") return { photoId: photo.id };
    // Emptying the file field deletes the picture in the same write (ADR 0834).
    await ctx.ops.call<HostRecord>("record.update", {
      object: PHOTO,
      id: photo.id,
      values: { picture: null, state: "removed" },
    });
    return { photoId: photo.id };
  },
});

const money = z.number().min(0).max(10_000_000);

export const addLine = defineTool({
  description:
    "Adds a priced draft line to a job: an estimate line (what is quoted) or a material line. " +
    "Prices are in the base currency, before tax. Approving an estimate is the customer's " +
    "acceptance; a material line is approved with approveLine. Pass requestId to make it safe " +
    "to send again.",
  input: z.object({
    jobId: id,
    kind: z.enum(["estimate", "material"]),
    description: words(200),
    quantity: z.number().min(0).max(1_000_000),
    unit: z.string().trim().max(20).optional(),
    unitPrice: money.optional(),
    cost: money.optional(),
    taxCode: z.string().trim().max(40).optional(),
    itemCode: z.string().trim().max(100).optional(),
    requestId,
  }),
  output: lineIdOut,
  risk: "write",
  permission: PRICES,
  handler(input, ctx) {
    const caller = staffOf(ctx);
    const { jobId, requestId: request, ...rest } = input;
    return makeLine(ctx, request ? `line:${jobId}:${request}` : null, {
      job: jobId,
      ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)),
      recordedBy: caller.userId,
      recordedByName: caller.name,
    });
  },
});

const lineOut = z.object({
  id: z.string(),
  job: z.string().nullable(),
  kind: z.enum(LINE_KINDS).nullable(),
  description: z.string().nullable(),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  unitPrice: z.number().nullable(),
  cost: z.number().nullable(),
  taxCode: z.string().nullable(),
  state: z.enum(LINE_STATES).nullable(),
});
const lineOf = (l: HostRecord): z.infer<typeof lineOut> => ({
  id: l.id,
  job: text(l.values.job),
  kind: (text(l.values.kind) as (typeof LINE_KINDS)[number] | null) ?? null,
  description: text(l.values.description),
  quantity: num(l.values.quantity),
  unit: text(l.values.unit),
  unitPrice: num(l.values.unitPrice),
  cost: num(l.values.cost),
  taxCode: text(l.values.taxCode),
  state: (text(l.values.state) as (typeof LINE_STATES)[number] | null) ?? null,
});

export const editLine = defineTool({
  description:
    "Changes a draft line (its description, quantity, unit, price, cost, tax code or item; how " +
    "the office prices a material the crew recorded): the draft is voided as replaced and a " +
    "corrected draft made in its place, which this answers. A line's words and numbers never " +
    "change once written, so an approved, billed or void line is never changed (the host " +
    "refuses the void of anything but a draft). Safe to send again.",
  input: z.object({
    lineId: id,
    description: words(200).optional(),
    quantity: z.number().min(0).max(1_000_000).optional(),
    unit: z.string().trim().max(20).nullable().optional(),
    unitPrice: money.nullable().optional(),
    cost: money.nullable().optional(),
    taxCode: z.string().trim().max(40).nullable().optional(),
    itemCode: z.string().trim().max(100).nullable().optional(),
  }),
  output: lineOut,
  risk: "write",
  permission: PRICES,
  personApproves: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const { lineId, ...rest } = input;
    const changes = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    const old = await get(ctx, LINE, lineId);
    if (!Object.keys(changes).length) return lineOf(old);
    // A labour line made from recorded time stands for those entries: it is not rewritten.
    if (num(old.values.minutes) !== null) {
      throw new OpsCallError(
        "invalid_input",
        "This labour line was made from recorded time: void it and draft the labour again, " +
          "naming another rate if it needs one",
      );
    }
    // The key names the line it replaces: one copy, however often this is sent.
    const key = `replace:${old.id}`;
    if (old.values.state !== "void" || old.values.voidReason !== "replaced") {
      // From a draft only, in one write (ADR 0437): of a line approved meanwhile, the host
      // refuses the void as a conflict and nothing changes.
      await ctx.ops.call("record.update", {
        object: LINE,
        id: old.id,
        from: "draft",
        values: { state: "void", voidReason: "replaced" },
      });
    }
    const keep = [
      "job",
      "kind",
      "variation",
      "description",
      "quantity",
      "unit",
      "unitPrice",
      "cost",
      "itemCode",
      "taxCode",
    ];
    const values: Record<string, unknown> = { replaces: old.id };
    for (const name of keep) {
      const value = Object.hasOwn(changes, name) ? changes[name] : old.values[name];
      if (value !== null && value !== undefined && value !== "") values[name] = value;
    }
    const made = await makeLine(ctx, key, {
      ...values,
      recordedBy: caller.userId,
      recordedByName: caller.name,
    });
    const line = await get(ctx, LINE, made.lineId);
    if (made.existing) {
      // Corrected already, from the same draft: this is that correction sent again, or another
      // one from a screen that still showed the draft, which is not answered as though taken.
      const blank = (v: unknown) => (v === undefined || v === "" ? null : v);
      const differs = Object.entries(changes).some(([name, asked]) => {
        const now = blank(line.values[name]);
        const want = blank(asked);
        return typeof want === "number" ? num(now) !== want : now !== want;
      });
      if (differs) {
        throw refuse(
          "replaced",
          "This line was corrected already. Open the corrected line and change that one.",
          { line: line.id },
        );
      }
    }
    return lineOf(line);
  },
});

export const approveLine = defineTool({
  description:
    "Approves a draft material or labour line: it then counts as owed on a time and materials " +
    "job (and as cost on a fixed-price one) and cannot be changed. An estimate line is " +
    "approved by the customer's acceptance and a variation's lines with the variation, not " +
    "here. An assistant's call waits for a person.",
  input: z.object({ lineId: id }),
  output: lineOut,
  risk: "write",
  permission: PRICES,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const line = await get(ctx, LINE, input.lineId);
    const kind = text(line.values.kind);
    if (kind !== "material" && kind !== "labour") {
      throw new OpsCallError(
        "invalid_input",
        kind === "estimate"
          ? "An estimate line is approved by the customer's acceptance"
          : "A variation's lines are approved with the variation",
      );
    }
    // A labour line made from recorded time is approved only while it holds all of that time.
    const minutes = num(line.values.minutes);
    if (kind === "labour" && minutes !== null) {
      const held = (await timeOnLine(ctx, line.id)).reduce(
        (sum, t) => sum + (num(t.values.minutes) ?? 0),
        0,
      );
      if (held !== minutes) {
        throw new OpsCallError(
          "conflict",
          "This labour line no longer holds all the time it was made from: void it and draft " +
            "the labour again",
        );
      }
    }
    return lineOf(
      await ctx.ops.call<HostRecord>("record.update", {
        object: LINE,
        id: line.id,
        from: "draft",
        values: { state: "approved" },
      }),
    );
  },
});

export const voidLine = defineTool({
  description:
    "Voids a draft or approved line: it no longer counts. A line on an invoice is refused " +
    "(on_invoice, naming it) until it is taken off the draft; a billed line is given back only " +
    "when its invoice is voided. An assistant's call waits for a person.",
  input: z.object({ lineId: id }),
  output: lineOut,
  risk: "write",
  permission: PRICES,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const line = await get(ctx, LINE, input.lineId);
    const from = text(line.values.state) ?? "draft";
    if (from === "void") {
      await releaseTime(ctx, line.id);
      return lineOf(line);
    }
    const voided = await ctx.ops.call<HostRecord>("record.update", {
      object: LINE,
      id: line.id,
      from,
      values: { state: "void", voidReason: "voided" },
    });
    // The time a labour line stood for is free to go on another (ADR 1384). Sent again, a void
    // that stopped half way finishes here.
    await releaseTime(ctx, line.id);
    return lineOf(voided);
  },
});

// --- Time on a job (stage 104 step 10, ADR 1384) -------------------------------------------------
//
// Time is stage 58's time entry: the host keeps it, approves it and refuses a person's overlap.
// Jobs records against a job, or against the caller's place on a visit (which counts to the
// visit's job), reads a job's time, and drafts labour lines from the approved part. Which
// entries a line stands for are jobs.labourtime records, one an entry, unique while counted.

/** An entry as staffing.time.forRecord lists it. */
interface TimeItem {
  id: string;
  account: string;
  name: string;
  localDate: string;
  minutes: number | null;
  state: "open" | "waiting" | "approved" | "rejected";
  against: { object: string; id: string };
}
interface RecordTime {
  items: TimeItem[];
  approvedMinutes: number;
}
interface EntryAnswer {
  id: string;
  entry: Record<string, unknown>;
}

/** Every record of a filter, a hundred at a time (at most `max`). */
async function listAll(
  ctx: ExtensionContext,
  object: string,
  filter: unknown,
  max = 2000,
): Promise<HostRecord[]> {
  const out: HostRecord[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await ctx.ops.call<Page>("record.list", {
      object,
      filter,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && out.length < max);
  return out;
}

/** The time a labour line stands for now. */
const timeOnLine = (ctx: ExtensionContext, lineId: string) =>
  listAll(ctx, LABOUR_TIME, {
    and: [
      { field: "line", op: "eq", value: lineId },
      { field: "state", op: "eq", value: "counted" },
    ],
  });

/** Frees the time a line stood for. Safe to run again. */
async function releaseTime(ctx: ExtensionContext, lineId: string): Promise<void> {
  for (const held of await timeOnLine(ctx, lineId)) {
    try {
      await ctx.ops.call("record.update", {
        object: LABOUR_TIME,
        id: held.id,
        from: "counted",
        values: { state: "released" },
      });
    } catch (error) {
      // Released meanwhile by the same void sent twice.
      if (!isConflict(error)) throw error;
    }
  }
}

/** The key stage 58 takes for a start sent again (16 to 128 of its characters). */
const startKey = (request: string) => `jobs.clockIn:${request.replace(/[^A-Za-z0-9._:-]/g, "_")}`;

export const clockIn = defineTool({
  description:
    "Starts recording the time you work, from now: on a visit you have a place on (it counts " +
    "to the visit's job), or on a job itself (workshop or project work with no visit). One " +
    "started entry at a time. Your own act, never an assistant's. Pass requestId to make it " +
    "safe to send again.",
  input: z
    .object({ visitId: id.optional(), jobId: id.optional(), requestId })
    .refine((v) => (v.visitId === undefined) !== (v.jobId === undefined), {
      message: "Name the visit or the job, one of them",
    }),
  output: z.object({ entryId: z.string(), existing: z.boolean() }),
  risk: "write",
  permission: [CREW, MANAGE],
  humanOnly: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    let against = { object: JOB, id: input.jobId ?? "" };
    // A job the caller reaches (a crew account: one it has a place on); the host refuses others.
    if (input.jobId) await get(ctx, JOB, input.jobId);
    if (input.visitId) {
      const page = await ctx.ops.call<Page>("record.list", {
        object: PLACE,
        filter: {
          and: [
            { field: "visit", op: "eq", value: input.visitId },
            { field: "staff", op: "eq", value: caller.userId },
            { field: "state", op: "eq", value: "booked" },
          ],
        },
        limit: 1,
      });
      const place = page.items[0];
      if (!place) {
        throw new OpsCallError("forbidden", "You have no place on this visit");
      }
      against = { object: PLACE, id: place.id };
    }
    const out = await ctx.ops.call<EntryAnswer & { replayed?: boolean }>("staffing.time.clockIn", {
      against,
      ...(input.requestId ? { key: startKey(input.requestId) } : {}),
    });
    return { entryId: out.id, existing: out.replayed === true };
  },
});

export const clockOut = defineTool({
  description:
    "Finishes the time entry you started, now, with the unpaid break minutes you took. It is " +
    "approved by the host when it matches your visit's times, and otherwise waits for whoever " +
    "approves time. Your own act, never an assistant's.",
  input: z.object({ breakMinutes: z.number().int().min(0).max(600).optional() }),
  output: z.object({ entryId: z.string() }),
  risk: "write",
  permission: [CREW, MANAGE],
  humanOnly: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const out = await ctx.ops.call<EntryAnswer>("staffing.time.clockOut", {
      ...(input.breakMinutes === undefined ? {} : { breakMinutes: input.breakMinutes }),
    });
    return { entryId: out.id };
  },
});

/** The live labour time records of these entries, by entry. */
async function countedByEntry(ctx: ExtensionContext, entryIds: readonly string[]) {
  const found = new Map<string, HostRecord>();
  for (let i = 0; i < entryIds.length; i += 100) {
    const some = await listAll(ctx, LABOUR_TIME, {
      and: [
        { field: "entry", op: "in", value: entryIds.slice(i, i + 100) },
        { field: "state", op: "eq", value: "counted" },
      ],
    });
    for (const t of some) found.set(String(t.values.entry), t);
  }
  return found;
}

const timeStates = ["open", "waiting", "approved", "rejected"] as const;

export const jobTime = defineTool({
  description:
    "The time recorded against a job and its visits: each entry's person, day, minutes and " +
    "state, whether it is already on a labour line, and the totals of approved minutes and of " +
    "approved minutes not yet on a line. No prices. For a person in the office, never an " +
    "assistant; every read is in the audit log.",
  input: z.object({ jobId: id }),
  output: z.object({
    jobId: z.string(),
    entries: z.array(
      z.object({
        id: z.string(),
        staff: z.string(),
        name: z.string(),
        date: z.string(),
        minutes: z.number().int().nullable(),
        state: z.enum(timeStates),
        visitPlace: z.string().nullable(),
        lineId: z.string().nullable(),
      }),
    ),
    approvedMinutes: z.number().int(),
    notOnALineMinutes: z.number().int(),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  auditReads: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const time = await ctx.ops.call<RecordTime>("staffing.time.forRecord", {
      object: JOB,
      id: input.jobId,
    });
    const counted = await countedByEntry(
      ctx,
      time.items.map((e) => e.id),
    );
    const entries = time.items.map((e) => ({
      id: e.id,
      staff: e.account,
      name: e.name,
      date: e.localDate,
      minutes: e.minutes,
      state: e.state,
      visitPlace: e.against.object === PLACE ? e.against.id : null,
      lineId: text(counted.get(e.id)?.values.line),
    }));
    return {
      jobId: input.jobId,
      entries,
      approvedMinutes: time.approvedMinutes,
      notOnALineMinutes: entries.reduce(
        (sum, e) => sum + (e.state === "approved" && !e.lineId ? (e.minutes ?? 0) : 0),
        0,
      ),
    };
  },
});

/** Hours for a line's quantity: the minutes over 60, to a millionth, so the amount rounds once. */
const hoursOf = (minutes: number) => Math.round((minutes / 60) * 1_000_000) / 1_000_000;

export const draftLabour = defineTool({
  description:
    "Drafts labour lines from a job's approved time that is not yet on a line: one draft line " +
    "for each person, in hours at their rate (the rate named here for them, else their usual " +
    "rate, else the job's default rate; with none of these the line has no price until the " +
    "office voids it and drafts again with a rate). notCharged drafts the time at a price of " +
    "zero, so it is accounted for and not billed. On a job priced by call-out, each person's " +
    "first minutes on the job are what the call-out fee includes (the business's own number): " +
    "they are left out of the hours charged, and coveredMinutes says how many. Each entry goes " +
    "on one line only. Approve " +
    "a line with approveLine; voiding it frees its time. For a person who sees prices, never " +
    "an assistant. Pass requestId to make it safe to send again.",
  input: z.object({
    jobId: id,
    rates: z
      .array(z.object({ staffId: id, rateId: id }))
      .max(50)
      .optional()
      .describe(
        "A rate for one person's time on this draft (After hours), in place of their usual",
      ),
    staffIds: z.array(id).max(50).optional().describe("Only these people's time"),
    notCharged: z.boolean().optional(),
    requestId,
  }),
  output: z.object({
    lines: z.array(
      z.object({
        lineId: z.string(),
        staff: z.string(),
        name: z.string(),
        minutes: z.number().int(),
        coveredMinutes: z
          .number()
          .int()
          .describe("Minutes the call-out includes for this person, not charged"),
        hours: z.number().describe("The hours charged: the time less what the call-out covers"),
        rateId: z.string().nullable(),
        rate: z.string().nullable(),
        priced: z.boolean(),
        existing: z.boolean(),
      }),
    ),
    minutes: z.number().int(),
  }),
  risk: "write",
  permission: PRICES,
  humanOnly: true,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const time = await ctx.ops.call<RecordTime>("staffing.time.forRecord", {
      object: JOB,
      id: job.id,
    });
    const only = input.staffIds ? new Set(input.staffIds) : null;
    const approved = time.items.filter(
      (e) => e.state === "approved" && (e.minutes ?? 0) > 0 && (!only || only.has(e.account)),
    );
    // Time on a line that was voided and never released (a void that stopped half way) is freed
    // first; what is still on a live line is left where it is.
    const counted = await countedByEntry(
      ctx,
      approved.map((e) => e.id),
    );
    const lines = await byIds(
      ctx,
      LINE,
      [...counted.values()].map((t) => String(t.values.line)),
    );
    const taken = new Set<string>();
    const stale = new Set<string>();
    for (const [entry, held] of counted) {
      const line = lines.get(String(held.values.line));
      if (!line || line.values.state === "void") stale.add(String(held.values.line));
      else taken.add(entry);
    }
    for (const lineId of stale) await releaseTime(ctx, lineId);

    const byPerson = new Map<string, TimeItem[]>();
    for (const e of approved) {
      if (taken.has(e.id)) continue;
      byPerson.set(e.account, [...(byPerson.get(e.account) ?? []), e]);
    }
    if (!byPerson.size) return { lines: [], minutes: 0 };

    // Each person's rate: named here, else their usual (their crew member record), else the job's.
    const named = new Map((input.rates ?? []).map((r) => [r.staffId, r.rateId]));
    const usual = new Map<string, string>();
    const people = [...byPerson.keys()];
    for (let i = 0; i < people.length; i += 100) {
      const members = await listAll(ctx, CREW_MEMBER, {
        field: "staff",
        op: "in",
        value: people.slice(i, i + 100),
      });
      for (const m of members) {
        const rate = text(m.values.rate);
        if (rate) usual.set(String(m.values.staff), rate);
      }
    }
    const jobRate = text(job.values.defaultRate);
    const rateOf = (staff: string) => named.get(staff) ?? usual.get(staff) ?? jobRate;
    const rates = await byIds(
      ctx,
      RATE,
      people.map(rateOf).filter((r): r is string => r !== null && r !== undefined),
    );
    for (const [staffId, rateId] of named) {
      if (byPerson.has(staffId) && !rates.has(rateId)) {
        throw new OpsCallError("invalid_input", "That rate is not one of the business's rates");
      }
    }

    // A call-out covers each person's first minutes on the job (the owner, 2026-12-22): what
    // their earlier labour lines already left out counts against it. A business that charges no
    // call-out fee includes nothing.
    let included = 0;
    const before = new Map<string, number>();
    if (pricingOf(job.values.pricing) === "callout" && !input.notCharged) {
      const callOut = callOutOf(await settingsOf(ctx), job.values.outOfHours === true);
      included = callOut.fee > 0 ? callOut.includesMinutes : 0;
      if (included > 0) {
        const labour = await listAll(ctx, LINE, {
          and: [
            { field: "job", op: "eq", value: job.id },
            { field: "kind", op: "eq", value: "labour" },
          ],
        });
        for (const line of labour) {
          const worker = text(line.values.worker);
          if (!worker || line.values.state === "void") continue;
          before.set(worker, (before.get(worker) ?? 0) + (num(line.values.coveredMinutes) ?? 0));
        }
      }
    }

    const out = [];
    for (const [staff, entries] of byPerson) {
      const minutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
      const covered = coveredMinutes(minutes, included, before.get(staff) ?? 0);
      const charged = minutes - covered;
      const rate = rates.get(rateOf(staff) ?? "") ?? null;
      const perHour = input.notCharged ? 0 : num(rate?.values.perHour);
      const rateName = text(rate?.values.name);
      const made = await makeLine(
        ctx,
        input.requestId ? `labour:${job.id}:${staff}:${input.requestId}` : null,
        {
          job: job.id,
          kind: "labour",
          description: input.notCharged ? "Labour, not charged" : labourWords(rateName, covered),
          quantity: hoursOf(charged),
          unit: "hours",
          ...(perHour === null ? {} : { unitPrice: perHour }),
          worker: staff,
          minutes,
          ...(covered > 0 ? { coveredMinutes: covered } : {}),
          ...(rate ? { rate: rate.id } : {}),
          recordedBy: caller.userId,
          recordedByName: caller.name,
        },
      );
      try {
        for (const e of entries) {
          await ctx.ops.call("record.create", {
            object: LABOUR_TIME,
            values: { entry: e.id, line: made.lineId, worker: staff, minutes: e.minutes ?? 0 },
          });
        }
      } catch (error) {
        if (!isConflict(error)) throw error;
        // The same request sent again finds its own line holding this time: nothing to do. Else
        // someone drafted this time meanwhile: this line is taken back whole, never left short.
        const holder = await countedByEntry(
          ctx,
          entries.map((e) => e.id),
        );
        const own = entries.every((e) => text(holder.get(e.id)?.values.line) === made.lineId);
        if (!own) {
          await ctx.ops.call("record.update", {
            object: LINE,
            id: made.lineId,
            from: "draft",
            values: { state: "void", voidReason: "voided" },
          });
          await releaseTime(ctx, made.lineId);
          throw new OpsCallError(
            "conflict",
            "Some of this time was put on another labour line just now: draft the labour again",
          );
        }
      }
      out.push({
        lineId: made.lineId,
        staff,
        name: entries[0]?.name ?? "",
        minutes,
        coveredMinutes: covered,
        hours: hoursOf(charged),
        rateId: rate?.id ?? null,
        rate: rateName,
        priced: perHour !== null,
        existing: made.existing,
      });
    }
    return { lines: out, minutes: out.reduce((sum, l) => sum + l.minutes, 0) };
  },
});

// --- How a job is priced (stage 104 step 2) ------------------------------------------------------
// The three ways: the call-out fee then by the hour, the type of work's fixed price, or a quote
// first. The way is a fact of the job that anyone who manages jobs sets; the money is written and
// read only by those who see prices. Every sum is pricing.ts's, so that time on a job and quotes
// work a price out the same way.

/** Jobs' settings as they stand: what the business saved over each setting's default. */
async function settingsOf(ctx: ExtensionContext): Promise<Record<string, unknown>> {
  const answer = await ctx.ops.call<{
    items: { extension?: string; values?: Record<string, unknown> }[];
  }>("extensionSettings.list", { extension: "jobs" });
  const stored =
    (answer.items.find((i) => i.extension === "jobs") ?? answer.items[0])?.values ?? {};
  const out: Record<string, unknown> = {};
  for (const [name, spec] of Object.entries(SETTINGS)) {
    const fallback = "default" in spec ? spec.default : null;
    out[name] = stored[name] ?? fallback;
  }
  return out;
}

/**
 * The way a job is priced from what was asked: the way named, else the named type of work's own,
 * else the job's as it stands. Answers the job values to write, with `billing` kept in step.
 */
async function pricedAs(
  ctx: ExtensionContext,
  input: { workTypeId?: string; pricing?: Pricing; outOfHours?: boolean },
  job: HostRecord | null,
): Promise<{ pricing: Pricing | null; billing: Billing | null; values: Record<string, unknown> }> {
  const type = input.workTypeId ? await get(ctx, VISIT_TYPE, input.workTypeId) : null;
  const pricing =
    input.pricing ??
    (type
      ? (pricingOf(type.values.pricing) ?? "callout")
      : job
        ? pricingOf(job.values.pricing)
        : null);
  const billing = pricing ? BILLING_OF[pricing] : null;
  return {
    pricing,
    billing,
    values: {
      ...(pricing ? { pricing, billing } : {}),
      ...(type ? { workType: type.id } : {}),
      ...(input.outOfHours !== undefined ? { outOfHours: input.outOfHours } : {}),
    },
  };
}

const LINE_LIVE = ["draft", "approved", "billed"] as const;

/** The job's live call-out or fixed price line, or null. */
async function priceLine(ctx: ExtensionContext, jobId: string, item: string) {
  const page = await ctx.ops.call<Page>("record.list", {
    object: LINE,
    filter: {
      and: [
        { field: "job", op: "eq", value: jobId },
        { field: "itemCode", op: "eq", value: item },
        { field: "state", op: "in", value: LINE_LIVE },
      ],
    },
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** The price list's fixed price for a type of work, or null where it has none. */
async function listPrice(ctx: ExtensionContext, workTypeId: string | null) {
  if (!workTypeId) return null;
  const page = await ctx.ops.call<Page>("record.list", {
    object: PRICE,
    filter: { field: "visitType", op: "eq", value: workTypeId },
    limit: 1,
  });
  return num(page.items[0]?.values.amount);
}

const pricingOut = z.object({
  jobId: z.string(),
  pricing: z.enum(PRICING).nullable(),
  billing: z.string().nullable(),
  workType: z.string().nullable(),
  outOfHours: z.boolean(),
});

export const setPricing = defineTool({
  description:
    "Says how a job is priced: by the call-out fee then the hourly rate, at its type of work's " +
    "fixed price, or by a quote first. Naming a type of work takes that type's own way unless " +
    "another is named; out of hours takes the out-of-hours call-out where the business has " +
    "one. Keeps how the job is charged in step (call-out: time and materials; fixed price and " +
    "quote: fixed). Refused once the customer has accepted the work. Writes no price and " +
    "shows none: priceJob does that. Safe to send again.",
  input: z.object({
    jobId: id,
    workTypeId: id.optional().describe("The type of work (a visit type)"),
    pricing: z.enum(PRICING).optional(),
    outOfHours: z.boolean().optional(),
  }),
  output: pricingOut,
  risk: "write",
  permission: MANAGE,
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const priced = await pricedAs(ctx, input, job);
    if (!priced.pricing) {
      throw new OpsCallError("invalid_input", "Name a way to price the job, or its type of work");
    }
    const changes = Object.fromEntries(
      Object.entries(priced.values).filter(([name, value]) => (job.values[name] ?? null) !== value),
    );
    if (
      text(job.values.acceptedAt) &&
      (Object.hasOwn(changes, "pricing") || Object.hasOwn(changes, "billing"))
    ) {
      throw refuse(
        "accepted",
        "The customer has accepted this job, so the way it is priced stays. Extra work is a variation.",
      );
    }
    const now = Object.keys(changes).length
      ? await ctx.ops.call<HostRecord>("record.update", {
          object: JOB,
          id: job.id,
          values: changes,
        })
      : job;
    return {
      jobId: job.id,
      pricing: pricingOf(now.values.pricing),
      billing: text(now.values.billing),
      workType: text(now.values.workType),
      outOfHours: now.values.outOfHours === true,
    };
  },
});

export const priceJob = defineTool({
  description:
    "Writes a job's starting price from the way it is priced, as one draft line. Call-out then " +
    "by the hour: the business's call-out fee (the out-of-hours one for a job out of hours), " +
    "as a labour line that says what it includes. Fixed price: the type of work's price from " +
    "the price list, or the amount given for this job, as an estimate line; refused " +
    "(fixed_price_needed) where there is neither. Quote first: nothing is written, since the " +
    "quote carries the price. A job has one such line: sent again, this answers the one it " +
    "has. The amount is an integer in minor units (cents), before tax.",
  input: z.object({
    jobId: id,
    amount: money
      .optional()
      .describe("A fixed price for this job alone, in the base currency before tax"),
  }),
  output: z.object({
    jobId: z.string(),
    pricing: z.enum(PRICING),
    lineId: z.string().nullable().describe("The line holding the price; null where none is"),
    existing: z.boolean().describe("True when the job already had the line"),
    amount: z.number().int().nullable(),
    includesMinutes: z
      .number()
      .nullable()
      .describe("The minutes of labour a call-out includes; null for the other ways"),
    outOfHours: z.boolean(),
  }),
  risk: "write",
  permission: PRICES,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const pricing = pricingOf(job.values.pricing);
    if (!pricing) {
      throw refuse("not_priced", "Say how this job is priced first (setPricing).");
    }
    const base = { jobId: job.id, pricing, outOfHours: job.values.outOfHours === true };
    if (pricing === "quote") {
      return { ...base, lineId: null, existing: false, amount: null, includesMinutes: null };
    }
    const item = pricing === "fixed" ? FIXED_PRICE_ITEM : CALL_OUT_ITEM;
    const callOut =
      pricing === "callout" ? callOutOf(await settingsOf(ctx), base.outOfHours) : null;
    const includesMinutes = callOut ? callOut.includesMinutes : null;
    const had = await priceLine(ctx, job.id, item);
    if (had) {
      return {
        ...base,
        outOfHours: callOut ? callOut.outOfHours : base.outOfHours,
        lineId: had.id,
        existing: true,
        amount: minor((num(had.values.quantity) ?? 0) * (num(had.values.unitPrice) ?? 0)),
        includesMinutes,
      };
    }
    const workTypeId = text(job.values.workType);
    let description: string;
    let unitPrice: number;
    if (callOut) {
      // A business that charges no call-out has no line to write.
      if (callOut.fee <= 0) {
        return {
          ...base,
          outOfHours: callOut.outOfHours,
          lineId: null,
          existing: false,
          amount: 0,
          includesMinutes,
        };
      }
      description = callOutWords(callOut);
      unitPrice = callOut.fee;
    } else {
      const listed = input.amount ?? (await listPrice(ctx, workTypeId));
      if (listed === null) {
        throw refuse(
          "fixed_price_needed",
          "This type of work has no fixed price yet. Give the price for this job.",
        );
      }
      const type = workTypeId ? await get(ctx, VISIT_TYPE, workTypeId) : null;
      description = text(type?.values.name) ?? text(job.values.title) ?? "Fixed price";
      unitPrice = listed;
    }
    // The key holds a job to one such line; a line voided or replaced since keeps the key, and
    // the look-up above is then what finds the live one.
    const key = `price:${job.id}:${pricing}`;
    const made = await makeLine(ctx, (await byKey(ctx, LINE, key)) ? null : key, {
      job: job.id,
      kind: callOut ? "labour" : "estimate",
      description,
      quantity: 1,
      unit: "each",
      unitPrice,
      itemCode: item,
      recordedBy: caller.userId,
      recordedByName: caller.name,
    });
    return {
      ...base,
      outOfHours: callOut ? callOut.outOfHours : base.outOfHours,
      lineId: made.lineId,
      existing: made.existing,
      amount: minor(unitPrice),
      includesMinutes,
    };
  },
});

/** The most lines a job's price counts: the most one record.list answers. */
export const PRICE_LINES_LIMIT = 200;

export const jobPrice = defineTool({
  description:
    "What a job comes to so far, by the way it is priced. Call-out then by the hour: its " +
    "labour and material lines, with the call-out fee and the minutes of labour it includes. " +
    "Fixed price and quote first: its estimate and variation lines, with the price list's " +
    "price for its type of work. Agreed is what is approved or billed, draft what is not yet " +
    "approved; unpriced counts lines with no price (a material the crew recorded). Amounts " +
    "are integers in minor units (cents), before tax. At most 200 lines counted. Read-only.",
  input: z.object({ jobId: id }),
  output: z.object({
    jobId: z.string(),
    pricing: z.enum(PRICING).nullable(),
    billing: z.enum(["fixed", "time_and_materials"]),
    outOfHours: z.boolean(),
    callOut: z
      .object({
        fee: z.number().int(),
        includesMinutes: z.number(),
        outOfHours: z.boolean(),
        lineId: z.string().nullable().describe("The job's call-out line, once priceJob wrote it"),
      })
      .nullable(),
    fixed: z
      .object({
        priceList: z.number().int().nullable().describe("The type of work's price, if it has one"),
        lineId: z.string().nullable().describe("The job's fixed price line, once written"),
      })
      .nullable(),
    agreed: z.number().int(),
    draft: z.number().int(),
    total: z.number().int().describe("Agreed and draft together"),
    unpriced: z.number().int(),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: PRICES,
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const pricing = pricingOf(job.values.pricing);
    const billing: Billing =
      text(job.values.billing) === "time_and_materials" ? "time_and_materials" : "fixed";
    const outOfHours = job.values.outOfHours === true;
    const lines = await ctx.ops.call<Page>("record.list", {
      object: LINE,
      filter: { field: "job", op: "eq", value: job.id },
      sort: { field: "createdAt", direction: "asc" },
      limit: PRICE_LINES_LIMIT,
    });
    const counted = lines.items.slice(0, PRICE_LINES_LIMIT);
    const live = (item: string) =>
      counted.find((l) => text(l.values.itemCode) === item && text(l.values.state) !== "void")
        ?.id ?? null;
    const sums = jobSums(
      billing,
      counted.map((l) => ({
        kind: l.values.kind,
        state: l.values.state,
        quantity: l.values.quantity,
        unitPrice: l.values.unitPrice,
      })),
    );
    const callOut = pricing === "callout" ? callOutOf(await settingsOf(ctx), outOfHours) : null;
    const listed = pricing === "fixed" ? await listPrice(ctx, text(job.values.workType)) : null;
    return {
      jobId: job.id,
      pricing,
      billing,
      outOfHours,
      callOut: callOut
        ? {
            fee: minor(callOut.fee),
            includesMinutes: callOut.includesMinutes,
            outOfHours: callOut.outOfHours,
            lineId: live(CALL_OUT_ITEM),
          }
        : null,
      fixed:
        pricing === "fixed"
          ? { priceList: listed === null ? null : minor(listed), lineId: live(FIXED_PRICE_ITEM) }
          : null,
      agreed: sums.agreed,
      draft: sums.draft,
      total: sums.agreed + sums.draft,
      unpriced: sums.unpriced,
      truncated: Boolean(lines.nextCursor),
    };
  },
});

// --- Quotes for a job (stage 104 step 5) ---------------------------------------------------------
// A job's quote is core's quote (stage 35), about the job. Jobs keeps no quote record and no
// acceptance of its own, and writes no quote: a pack's own account does not hold the permission
// to (invoices:write is a person's, by an admin's grant), and that is the host's rule to keep.
// So Jobs supplies. Its estimate lines are what is quoted; quoteFor answers them as the input of
// quote.create, which the person who may write quotes then calls; the quote is found again by
// what it is about; and the host marks the job accepted, and its quoted lines approved, when its
// customer accepts (`quoted`, ADR 1850), which moves the job on (automations.ts).
// Sending, revising and deciding a quote are core's operations. A deposit over the state's limit
// for home building work is said, never refused (pricing.ts).

const QUOTE_STATES = ["draft", "sent", "accepted", "declined", "expired", "withdrawn"] as const;
type QuoteState = (typeof QUOTE_STATES)[number];

/** A quote's line and a quote as core's quote operations answer them: the parts read here. */
interface HostQuoteLine {
  id: string;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  taxRate: { label: string } | null;
  total: number;
}
interface HostQuote {
  id: string;
  state: QuoteState;
  number: string | null;
  lines: HostQuoteLine[];
  netTotal: number;
  taxTotal: number;
  total: number;
  validUntil: string | null;
  deposit: { kind: "none" | "amount" | "percent"; value: number | null };
  replacesQuoteId: string | null;
  currency: string;
  sentAt: string | null;
  acceptedAt?: string | null;
  version: number;
  billTo: { personId: string | null; organisationId?: string | null };
}
interface QuoteRow {
  id: string;
  state: string;
}

/** The most quotes about one job that are read to find the one that counts. */
const JOB_QUOTES_LIMIT = 50;

/**
 * The quotes about a job, newest first, and the one that counts now: the accepted one, else the
 * draft being written, else the one the customer holds, else the newest.
 */
async function quotesOf(ctx: ExtensionContext, jobId: string) {
  const page = await ctx.ops.call<{ items: QuoteRow[] }>("quote.list", {
    filter: {
      and: [
        { field: "aboutObject", op: "eq", value: JOB },
        { field: "aboutId", op: "eq", value: jobId },
      ],
    },
    sort: { field: "createdAt", direction: "desc" },
    limit: JOB_QUOTES_LIMIT,
  });
  const of = (state: QuoteState) => page.items.find((q) => q.state === state) ?? null;
  const accepted = of("accepted");
  const draft = of("draft");
  const sent = of("sent");
  return {
    all: page.items,
    accepted,
    draft,
    sent,
    current: accepted ?? draft ?? sent ?? page.items[0] ?? null,
  };
}

/** A job's live estimate lines, oldest first, as many as one list holds: what a quote says. */
async function estimateLines(ctx: ExtensionContext, jobId: string, states: readonly string[]) {
  const page = await ctx.ops.call<Page>("record.list", {
    object: LINE,
    filter: {
      and: [
        { field: "job", op: "eq", value: jobId },
        { field: "kind", op: "eq", value: "estimate" },
        { field: "state", op: "in", value: states },
      ],
    },
    sort: { field: "createdAt", direction: "asc" },
    limit: PRICE_LINES_LIMIT,
  });
  return page.items;
}

const depositIn = z
  .object({
    kind: z.enum(["none", "percent", "amount"]),
    value: z
      .number()
      .min(0)
      .max(10_000_000)
      .optional()
      .describe("A percent of the quote (10 is 10%), or an amount in the base currency"),
  })
  .describe("The deposit this quote asks for, in place of the business's usual one");

const depositOut = z.object({
  kind: z.enum(["none", "percent", "amount"]),
  percent: z.number().nullable().describe("The share of the quote, where it is a share"),
  amount: z.number().int().describe("What it comes to on this quote, in minor units"),
});
const depositWarningOut = z
  .object({
    code: z.literal("over_deposit_limit"),
    limitPercent: z.number(),
    limitAmount: z.number().int(),
    message: z.string(),
  })
  .nullable()
  .describe(
    "Set where the deposit is more than the state's limit for home building work at this " +
      "price. For a person to read: the quote is still written",
  );

const quoteOut = z.object({
  jobId: z.string(),
  quoteId: z.string(),
  number: z.string().nullable().describe("Given when the quote is sent"),
  state: z.enum(QUOTE_STATES),
  replaces: z.string().nullable().describe("The sent quote this draft revises"),
  lines: z.number().int(),
  netTotal: z.number().int(),
  taxTotal: z.number().int(),
  total: z.number().int(),
  validUntil: z.string().nullable(),
  deposit: depositOut,
  depositWarning: depositWarningOut,
  items: z
    .array(
      z.object({
        description: z.string(),
        quantity: z.number(),
        unit: z.string().nullable(),
        total: z.number().int().describe("What the line comes to with its tax, in minor units"),
      }),
    )
    .describe("The quote's lines as the customer reads them; they add up to the total"),
  currency: z.string(),
  tax: z
    .string()
    .nullable()
    .describe('What the tax in the total is called ("GST"); null where no line is taxed'),
  sentAt: z.string().nullable(),
  acceptedAt: z.string().nullable(),
  version: z.number().int().describe("What quote.send asks for: the quote as it was read"),
});

/** A quote as these tools answer it, with its deposit worked out and checked against the limit. */
function quoteOf(jobId: string, quote: HostQuote, state: unknown): z.infer<typeof quoteOut> {
  const deposit: QuoteDeposit =
    quote.deposit.kind === "none" || quote.deposit.value === null
      ? { kind: "none", value: null }
      : { kind: quote.deposit.kind, value: quote.deposit.value };
  const over = overDepositLimit(state, deposit, quote.total);
  const said = over ? depositLimit(state)?.words : null;
  const taxes = new Set(quote.lines.flatMap((l) => l.taxRate?.label ?? []));
  return {
    jobId,
    quoteId: quote.id,
    number: quote.number,
    state: quote.state,
    replaces: quote.replacesQuoteId,
    lines: quote.lines.length,
    netTotal: quote.netTotal,
    taxTotal: quote.taxTotal,
    total: quote.total,
    validUntil: quote.validUntil,
    deposit: {
      kind: deposit.kind,
      percent: deposit.kind === "percent" ? deposit.value / 100 : null,
      amount: depositAmount(deposit, quote.total),
    },
    depositWarning: over
      ? {
          code: "over_deposit_limit",
          limitPercent: over.limitPercent,
          limitAmount: over.limitAmount,
          message:
            `${said ?? "This deposit is over the limit for home building work."} ` +
            "Check this deposit before the quote is sent.",
        }
      : null,
    items: quote.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unit: l.unit,
      total: l.total,
    })),
    currency: quote.currency,
    tax: taxes.size > 1 ? "tax" : ([...taxes][0] ?? null),
    sentAt: quote.sentAt,
    acceptedAt: quote.acceptedAt ?? null,
    version: quote.version,
  };
}

export const addPriceListLine = defineTool({
  description:
    "Adds a type of work from the price list to what a job quotes, as a draft estimate line: " +
    "the type's name and its fixed price, times how many. A type with no fixed price takes " +
    "the price given, and is refused (price_needed) with neither. Prices are in the base " +
    "currency, before tax. quoteFor then says the quote from the job's estimate lines. Pass " +
    "requestId to make it safe to send again.",
  input: z.object({
    jobId: id,
    workTypeId: id.describe("The type of work (a visit type)"),
    quantity: z.number().positive().max(1_000_000).default(1),
    unitPrice: money.optional().describe("A price for this job, in place of the price list's"),
    description: words(200).optional().describe("What the line says, in place of the type's name"),
    requestId,
  }),
  output: lineIdOut.extend({
    unitPrice: z.number().describe("The price taken, in the base currency before tax"),
    fromPriceList: z.boolean(),
  }),
  risk: "write",
  permission: PRICES,
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const type = await get(ctx, VISIT_TYPE, input.workTypeId);
    const listed = input.unitPrice === undefined ? await listPrice(ctx, type.id) : null;
    const unitPrice = input.unitPrice ?? listed;
    if (unitPrice === null) {
      throw refuse(
        "price_needed",
        "This type of work has no fixed price yet. Give the price for this job.",
      );
    }
    const made = await makeLine(ctx, input.requestId ? `line:${job.id}:${input.requestId}` : null, {
      job: job.id,
      kind: "estimate",
      description: input.description ?? text(type.values.name) ?? "Work",
      quantity: input.quantity,
      unit: "each",
      unitPrice,
      recordedBy: caller.userId,
      recordedByName: caller.name,
    });
    return { ...made, unitPrice, fromPriceList: input.unitPrice === undefined };
  },
});

export const quoteFor = defineTool({
  description:
    "What a quote for a job says, from its estimate lines, ready to hand to quote.create as it " +
    "stands: whom it is for (the job's organisation with its customer as contact, else the " +
    "customer), the site, the job it is about, its title, each line's words, quantity and " +
    "price in minor units before tax, and the business's usual deposit. Also the job's draft " +
    "or sent quote if it has one, whether that quote still says what the job's lines say, and " +
    "whether it is to the job's customer. " +
    "This writes nothing and sends nothing: a person who may write quotes makes the draft " +
    "with quote.create, changes it with the quote operations, and sends it. Refused for a job " +
    "charged by the hour, one the customer has accepted, one with no estimate lines, a line " +
    "with no price, or no customer. Read-only.",
  input: z.object({ jobId: id }),
  output: z.object({
    jobId: z.string(),
    create: z
      .object({
        billTo: z.object({ personId: z.string(), organisationId: z.string().optional() }),
        siteAddress: z.string().optional(),
        about: z.object({ object: z.string(), id: z.string() }),
        title: z.string().optional(),
        taxMode: z.literal("exclusive"),
        deposit: z.object({
          kind: z.enum(["none", "percent", "amount"]),
          value: z.number().int().nullable(),
        }),
        lines: z.array(
          z.object({
            description: z.string(),
            quantity: z.number(),
            unit: z.string().optional(),
            unitPrice: z.number().int(),
            taxRate: z.string().optional(),
          }),
        ),
      })
      .describe("The input of quote.create for this job"),
    lineTotals: z
      .array(z.number().int())
      .describe("What each of create.lines comes to before tax, in minor units, in their order"),
    netTotal: z.number().int().describe("The lines' sum before tax, in minor units"),
    current: z
      .object({ quoteId: z.string(), state: z.enum(QUOTE_STATES) })
      .nullable()
      .describe("The job's draft, else the quote its customer holds; null where it has neither"),
    inStep: z
      .boolean()
      .nullable()
      .describe("Whether the current quote's lines are the job's lines; null with no quote"),
    sameCustomer: z
      .boolean()
      .nullable()
      .describe("Whether the current quote is to the job's customer; null with no quote"),
  }),
  risk: "read",
  permission: PRICES,
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    notLost(job);
    if (text(job.values.billing) === "time_and_materials") {
      throw refuse(
        "not_quoted",
        "This job is charged by the hour. Say it is priced by a quote first (setPricing).",
      );
    }
    const found = await quotesOf(ctx, job.id);
    if (text(job.values.acceptedAt) || found.accepted) {
      throw refuse(
        "accepted",
        "The customer has accepted this job, so its quote stays. Extra work is a variation.",
      );
    }
    const lines = await estimateLines(ctx, job.id, ["draft", "approved"]);
    if (!lines.length) {
      throw refuse("no_lines", "This job has nothing to quote yet. Add what it quotes first.");
    }
    const unpriced = lines.filter(
      (l) => num(l.values.unitPrice) === null || !((num(l.values.quantity) ?? 0) > 0),
    );
    if (unpriced.length) {
      throw refuse("unpriced", "Each line of a quote needs a price and a quantity.", {
        lines: unpriced.map((l) => l.id),
      });
    }
    const customer = text(job.values.customer);
    if (!customer) {
      throw refuse("no_bill_to", "This job has no customer to send a quote to yet.");
    }
    // A line's tax code names one of the business's tax rates, or the quote takes the usual rate.
    const tax = await ctx.ops.call<{ taxRates?: { key: string; retired?: boolean }[] }>(
      "invoice.settings.get",
      {},
    );
    const rates = new Set((tax.taxRates ?? []).filter((r) => !r.retired).map((r) => r.key));
    const wanted = lines.map((l) => {
      const code = text(l.values.taxCode);
      const unit = text(l.values.unit);
      return {
        description: text(l.values.description) ?? "Work",
        quantity: num(l.values.quantity) ?? 1,
        ...(unit ? { unit } : {}),
        unitPrice: minor(num(l.values.unitPrice) ?? 0),
        ...(code && rates.has(code) ? { taxRate: code } : {}),
      };
    });
    const organisation = text(job.values.organisation);
    const site = text(job.values.site)
      ? siteOut(await get(ctx, SITE, String(job.values.site)))
      : null;
    const title = text(job.values.title);
    const row = found.draft ?? found.sent;
    const current = row ? await ctx.ops.call<HostQuote>("quote.get", { id: row.id }) : null;
    const inStep = current
      ? current.lines.length === wanted.length &&
        current.lines.every((l, i) => {
          const w = wanted[i];
          return (
            w !== undefined &&
            lineKey(l.description, l.quantity, l.unitPrice) ===
              lineKey(w.description, w.quantity, w.unitPrice) &&
            (l.unit ?? null) === (w.unit ?? null)
          );
        })
      : null;
    const sameCustomer = current
      ? current.billTo.personId === customer &&
        (current.billTo.organisationId ?? null) === (organisation ?? null)
      : null;
    const lineTotals = wanted.map((l) => minor((l.quantity * l.unitPrice) / 100));
    return {
      jobId: job.id,
      create: {
        billTo: { personId: customer, ...(organisation ? { organisationId: organisation } : {}) },
        ...(site?.address ? { siteAddress: site.address } : {}),
        about: { object: JOB, id: job.id },
        ...(title ? { title } : {}),
        taxMode: "exclusive" as const,
        deposit: depositFromSettings(await settingsOf(ctx)),
        lines: wanted,
      },
      lineTotals,
      netTotal: lineTotals.reduce((sum, t) => sum + t, 0),
      current: current ? { quoteId: current.id, state: current.state } : null,
      inStep,
      sameCustomer,
    };
  },
});

export const jobQuote = defineTool({
  description:
    "A job's quote as it stands: the accepted one, else the draft being written, else the one " +
    "the customer holds, else the newest. Its number, state, lines, totals, valid-until and deposit, " +
    "with a warning where the deposit is over the state's limit for home building work at " +
    "this price, and whether the job is accepted. Give a deposit to see what it would come to on this quote and whether it is over " +
    "the limit, with the value to hand to quote.update: nothing is changed here. Null where " +
    "the job has no quote. Amounts are integers in minor units (cents). Read-only.",
  input: z.object({ jobId: id, deposit: depositIn.optional() }),
  output: z.object({
    jobId: z.string(),
    quote: quoteOut.omit({ jobId: true }).nullable(),
    depositToSet: z
      .object({ kind: z.enum(["none", "percent", "amount"]), value: z.number().int().nullable() })
      .nullable()
      .describe("The deposit asked about, as quote.update takes it; null where none was given"),
    jobAccepted: z.boolean().describe("True once the job holds its Accepted fact"),
    quoteIds: z.array(z.string()).describe("Every quote about the job, newest first"),
    quotes: z
      .array(z.object({ quoteId: z.string(), state: z.enum(QUOTE_STATES) }))
      .describe("The same quotes with the state of each: a job can hold more than one"),
  }),
  risk: "read",
  permission: PRICES,
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    const { current, all } = await quotesOf(ctx, job.id);
    const quoteIds = all.map((q) => q.id);
    const quotes = all.map((q) => ({ quoteId: q.id, state: q.state as QuoteState }));
    const jobAccepted = text(job.values.acceptedAt) !== null;
    const asked = input.deposit ? depositAs(input.deposit.kind, input.deposit.value) : null;
    if (!current) {
      return { jobId: job.id, quote: null, depositToSet: asked, jobAccepted, quoteIds, quotes };
    }
    const quote = await ctx.ops.call<HostQuote>("quote.get", { id: current.id });
    const { jobId: _job, ...out } = quoteOf(
      job.id,
      asked ? { ...quote, deposit: asked } : quote,
      (await settingsOf(ctx)).state,
    );
    return {
      jobId: job.id,
      quote: out,
      depositToSet: asked,
      jobAccepted,
      quoteIds,
      quotes,
    };
  },
});

// --- Variations ----------------------------------------------------------------------------------

export const proposeVariation = defineTool({
  description:
    "Proposes extra work on a job (a variation): what, why and who asked, with its lines (what " +
    "and how many; the office prices them). It is approved before the work is done. By " +
    "someone with a place on the job, or the office. Pass requestId to make it safe to send " +
    "again.",
  input: z.object({
    jobId: id,
    title: words(200),
    why: words(2000),
    askedBy: z.enum(["customer", "crew", "office"]).optional(),
    lines: z
      .array(
        z.object({
          description: words(200),
          quantity: z.number().min(0).max(1_000_000),
          unit: z.string().trim().max(20).optional(),
        }),
      )
      .min(1)
      .max(20),
    requestId,
  }),
  output: z.object({
    variationId: z.string(),
    lineIds: z.array(z.string()),
    existing: z.boolean(),
  }),
  risk: "write",
  permission: [CREW, MANAGE],
  async handler(input, ctx) {
    const caller = staffOf(ctx);
    const key = input.requestId ? `variation:${input.jobId}:${input.requestId}` : null;
    let variation = key ? await byKey(ctx, VARIATION, key) : null;
    const existing = variation !== null;
    if (!variation) {
      try {
        variation = await ctx.ops.call<HostRecord>("record.create", {
          object: VARIATION,
          values: {
            job: input.jobId,
            title: input.title,
            why: input.why,
            ...(input.askedBy ? { askedBy: input.askedBy } : {}),
            proposedBy: caller.userId,
            proposedByName: caller.name,
            ...(key ? { requestKey: key } : {}),
          },
        });
      } catch (error) {
        variation = key && isConflict(error) ? await byKey(ctx, VARIATION, key) : null;
        if (!variation) throw error;
      }
    }
    const lineIds: string[] = [];
    for (const [i, line] of input.lines.entries()) {
      const made = await makeLine(ctx, `variation:${variation.id}:${i}`, {
        job: input.jobId,
        variation: variation.id,
        kind: "variation",
        description: line.description,
        quantity: line.quantity,
        ...(line.unit ? { unit: line.unit } : {}),
        recordedBy: caller.userId,
        recordedByName: caller.name,
      });
      lineIds.push(made.lineId);
    }
    return { variationId: variation.id, lineIds, existing };
  },
});

const decisionOut = z.object({
  variationId: z.string(),
  state: z.enum(VARIATION_STATES).nullable(),
  decidedBy: z.string().nullable(),
});

const decide = (to: "approved" | "declined", word: string) =>
  defineTool({
    description:
      `Records that the customer ${word} a proposed variation, on their word (a phone call, an ` +
      "email): an acceptance recorded as the office's, never as the customer's own, of what the " +
      "variation says now; what it covers is then held, and the customer is emailed a copy. " +
      (to === "approved" ? "Its lines are approved with it. " : "Its lines are voided with it. ") +
      "A person's own act; the assistant cannot do it.",
    input: z.object({
      variationId: id,
      note: words(500).describe("How the customer said so"),
    }),
    output: decisionOut,
    risk: "write",
    permission: MANAGE,
    humanOnly: true,
    redact: ["note"],
    async handler(input, ctx) {
      staffOf(ctx);
      try {
        // The host records the acceptance, moves the variation and its lines, holds what it
        // covers and queues the copy, in one write (ADR 0753).
        await ctx.ops.call("agreement.record.office", {
          object: VARIATION,
          id: input.variationId,
          decision: to === "approved" ? "accepted" : "declined",
          note: input.note,
        });
      } catch (error) {
        if (!isConflict(error)) throw error;
        // Decided already (a retry, or someone else at once): say what it is.
        const now = await get(ctx, VARIATION, input.variationId);
        if (now.values.state !== to) throw error;
      }
      const now = await get(ctx, VARIATION, input.variationId);
      return {
        variationId: now.id,
        state: (text(now.values.state) as (typeof VARIATION_STATES)[number] | null) ?? null,
        decidedBy: text(now.values.decidedBy),
      };
    },
  });

export const approveVariation = decide("approved", "approved");
export const declineVariation = decide("declined", "declined");

export const withdrawVariation = defineTool({
  description:
    "Withdraws a proposed variation nobody wants any more: its lines are voided with it. An " +
    "assistant's call waits for a person.",
  input: z.object({ variationId: id }),
  output: decisionOut,
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const moved = await ctx.ops.call<HostRecord>("record.update", {
      object: VARIATION,
      id: input.variationId,
      from: "proposed",
      values: { state: "withdrawn" },
    });
    return {
      variationId: moved.id,
      state: (text(moved.values.state) as (typeof VARIATION_STATES)[number] | null) ?? null,
      decidedBy: text(moved.values.decidedBy),
    };
  },
});

// --- The customer's approval and sign-off on the business's phone (step 4, ADR 0753) -------------

const handoverOut = z.object({
  url: z.string().describe("The page to open on the phone, or show as a QR code; it opens once"),
  endsAt: z.string().describe("When the page ends unless answered first (15 minutes)"),
});

const refuse = (rule: string, message: string, extra: Record<string, unknown> = {}) =>
  new OpsCallError("conflict", message, { rule, ...extra });

/** A job whose stage is a lost one is not asked anything. */
function notLost(job: HostRecord) {
  if (text(job.values.status) === "lost") {
    throw refuse("lost", "This job is lost: the customer is not asked anything on it.");
  }
}

/** Starts the host's page for a record, answering its URL and its end. */
async function handover(
  ctx: ExtensionContext,
  object: string,
  recordId: string,
  customerPresent?: boolean,
) {
  const started = await ctx.ops.call<{ url: string; endsAt: string }>("agreement.record.handover", {
    object,
    id: recordId,
    ...(customerPresent === undefined ? {} : { customerPresent }),
  });
  return { url: started.url, endsAt: started.endsAt };
}

export const startApproval = defineTool({
  description:
    "Starts the page on the business's phone where the job's customer approves a proposed " +
    "variation (extra cost): answers its URL, to open in the phone's browser or show as a QR " +
    "code, and when it ends. Only the job's customer approves: confirm the person in front of " +
    "you is them (customerPresent). On a fixed-price job every line is priced first. By someone " +
    "with a place on the job, or the office; a person's own act, the assistant cannot do it.",
  input: z.object({
    variationId: id,
    customerPresent: z
      .boolean()
      .optional()
      .describe(
        "The person in front of you is the job's customer: you have checked. Left out or false, " +
          "the host refuses customer_only",
      ),
  }),
  output: handoverOut,
  risk: "write",
  permission: [CREW, MANAGE],
  humanOnly: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const variation = await get(ctx, VARIATION, input.variationId);
    // Under the crew role, the host answers not found for a job the caller is not on.
    const job = await get(ctx, JOB, String(variation.values.job));
    notLost(job);
    if (text(job.values.billing) === "fixed") {
      const lines = await ctx.ops.call<Page>("record.list", {
        object: LINE,
        filter: {
          and: [
            { field: "variation", op: "eq", value: variation.id },
            { field: "state", op: "in", value: ["draft", "approved"] },
          ],
        },
        limit: 100,
      });
      const unpriced = lines.items.filter((l) => num(l.values.unitPrice) === null);
      if (unpriced.length) {
        throw refuse(
          "not_priced",
          `On a fixed-price job every line is priced before the customer is asked: ${unpriced
            .map((l) => text(l.values.description) ?? l.id)
            .join(", ")} ${unpriced.length === 1 ? "has" : "have"} no price yet.`,
          { lines: unpriced.map((l) => l.id) },
        );
      }
    }
    return handover(ctx, VARIATION, variation.id, input.customerPresent);
  },
});

export const startSignOff = defineTool({
  description:
    "Starts the page on the business's phone where the customer, or whoever is there for them, " +
    "signs the finished work off: answers its URL, to open in the phone's browser or show as a " +
    "QR code, and when it ends. Needs the work done written first, and no variation waiting. By " +
    "someone with a place on the job, or the office; a person's own act, the assistant cannot " +
    "do it.",
  input: z.object({ jobId: id }),
  output: handoverOut,
  risk: "write",
  permission: [CREW, MANAGE],
  humanOnly: true,
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await get(ctx, JOB, input.jobId);
    notLost(job);
    if (text(job.values.signedOffAt)) {
      throw refuse("already_signed_off", "This job is signed off already.");
    }
    if (!text(job.values.workDone)) {
      throw refuse(
        "no_work_done",
        "Write what was done (Work done) before the customer signs off.",
      );
    }
    const waiting = await ctx.ops.call<Page>("record.list", {
      object: VARIATION,
      filter: {
        and: [
          { field: "job", op: "eq", value: job.id },
          { field: "state", op: "eq", value: "proposed" },
        ],
      },
      limit: 1,
    });
    if (waiting.items.length) {
      throw refuse(
        "variation_waiting",
        "A variation on this job waits for a decision: it is approved, declined or withdrawn first.",
      );
    }
    return handover(ctx, JOB, job.id);
  },
});

export const writeWorkDone = defineTool({
  description:
    "Writes what was done on a job (Work done), in words the customer reads when they sign it " +
    "off. By someone with a place on the job, or the office. Held once the job is signed off.",
  input: z.object({ jobId: id, workDone: words(5000) }),
  output: z.object({ jobId: z.string(), workDone: z.string().nullable() }),
  risk: "write",
  permission: [CREW, MANAGE],
  async handler(input, ctx) {
    staffOf(ctx);
    const job = await ctx.ops.call<HostRecord>("record.update", {
      object: JOB,
      id: input.jobId,
      values: { workDone: input.workDone },
    });
    return { jobId: job.id, workDone: text(job.values.workDone) };
  },
});

// --- What is unbilled ----------------------------------------------------------------------------

/** The most lines one answer of what is unbilled holds. */
export const UNBILLED_LIMIT = 500;

interface UnbilledRow {
  jobId: string;
  jobTitle: string | null;
  billing: string | null;
  lineId: string;
  kind: string | null;
  description: string | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  amount: number;
  taxCode: string | null;
  itemCode: string | null;
  /** The draft invoice holding it (ADR 0757), or null: a billed line is not unbilled. */
  onInvoice: string | null;
}

/** What a line on a draft invoice says, in what is unbilled and the CSV. */
export const ON_DRAFT = "on a draft invoice";

/**
 * The approved, unbilled lines that are owed, one statement: on a fixed-price job its estimate and
 * variation lines, on a time and materials job its labour and material lines (decision 1). Each
 * line's amount is its quantity times its unit price in minor units, rounded once, half away from
 * zero (SQLite's round), as an integer.
 */
async function unbilledRows(
  ctx: ExtensionContext,
  jobId: string | undefined,
): Promise<{ rows: UnbilledRow[]; truncated: boolean }> {
  const result = await ctx.ops.call<{ rows: Record<string, unknown>[]; truncated: boolean }>(
    "query.sql",
    {
      sql:
        "SELECT j.id AS job_id, j.title AS job_title, j.billing AS billing, l.id AS line_id, " +
        "l.kind AS kind, l.description AS description, l.quantity AS quantity, l.unit AS unit, " +
        "l.unit_price AS unit_price, " +
        "CAST(round(round(CAST(coalesce(l.quantity, 0) * coalesce(l.unit_price, 0) * 100 AS NUMERIC), 6)) AS BIGINT) AS amount, " +
        "l.tax_code AS tax_code, l.item_code AS item_code, l.invoice AS invoice " +
        "FROM rec_x_jobs_line l JOIN rec_x_jobs_job j ON j.id = l.job " +
        "WHERE l.state = 'approved' AND (" +
        "(coalesce(j.billing, 'fixed') = 'fixed' AND l.kind IN ('estimate', 'variation')) OR " +
        "(j.billing = 'time_and_materials' AND l.kind IN ('labour', 'material')))" +
        (jobId ? " AND j.id = ?" : "") +
        " ORDER BY j.title ASC, j.id ASC, l.created_at ASC, l.id ASC",
      params: jobId ? [jobId] : [],
      maxRows: UNBILLED_LIMIT,
    },
  );
  return {
    truncated: result.truncated === true,
    rows: result.rows.slice(0, UNBILLED_LIMIT).map((r) => ({
      jobId: String(r.job_id),
      jobTitle: text(r.job_title),
      billing: text(r.billing),
      lineId: String(r.line_id),
      kind: text(r.kind),
      description: text(r.description),
      quantity: num(r.quantity),
      unit: text(r.unit),
      unitPrice: num(r.unit_price),
      amount: Number(r.amount ?? 0),
      taxCode: text(r.tax_code),
      itemCode: text(r.item_code),
      onInvoice: text(r.invoice),
    })),
  };
}

export const unbilled = defineTool({
  description:
    "What is owed and not yet billed, by job: on a fixed-price job its approved estimate and " +
    "variation lines, on a time and materials job its approved labour and material lines. A " +
    "billed line is not listed; one on a draft invoice says so. Each " +
    "line's amount and each job's total are integers in minor units of the base currency " +
    "(cents), before tax. One job with jobId, else every job, at most 500 lines (truncated " +
    "says when there were more). Read-only.",
  input: z.object({ jobId: id.optional() }),
  output: z.object({
    jobs: z.array(
      z.object({
        jobId: z.string(),
        title: z.string().nullable(),
        billing: z.string().nullable(),
        total: z.number().int(),
        lines: z.array(
          z.object({
            lineId: z.string(),
            kind: z.string().nullable(),
            description: z.string().nullable(),
            quantity: z.number().nullable(),
            unit: z.string().nullable(),
            unitPrice: z.number().nullable(),
            amount: z.number().int(),
            taxCode: z.string().nullable(),
            onInvoice: z
              .string()
              .nullable()
              .describe("The draft invoice holding it, or null: not on one yet"),
            status: z
              .string()
              .nullable()
              .describe(`"${ON_DRAFT}" while a draft invoice holds it; null otherwise`),
          }),
        ),
      }),
    ),
    total: z.number().int(),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: PRICES,
  async handler(input, ctx) {
    const { rows, truncated } = await unbilledRows(ctx, input.jobId);
    const jobs = new Map<
      string,
      {
        jobId: string;
        title: string | null;
        billing: string | null;
        total: number;
        lines: unknown[];
      }
    >();
    for (const r of rows) {
      const job = jobs.get(r.jobId) ?? {
        jobId: r.jobId,
        title: r.jobTitle,
        billing: r.billing,
        total: 0,
        lines: [],
      };
      job.total += r.amount;
      job.lines.push({
        lineId: r.lineId,
        kind: r.kind,
        description: r.description,
        quantity: r.quantity,
        unit: r.unit,
        unitPrice: r.unitPrice,
        amount: r.amount,
        taxCode: r.taxCode,
        onInvoice: r.onInvoice,
        status: r.onInvoice ? ON_DRAFT : null,
      });
      jobs.set(r.jobId, job);
    }
    const list = [...jobs.values()] as never[];
    return {
      jobs: list,
      total: rows.reduce((sum, r) => sum + r.amount, 0),
      truncated,
    };
  },
});

/** A CSV cell: quoted when it holds a comma, a quote or a line break; never a formula. */
function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  // A spreadsheet runs a cell starting with these as a formula: kept as text.
  if (/^[=+\-@\t\r]/.test(s) && typeof value === "string") s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const CSV_COLUMNS = [
  "job_id",
  "job",
  "billing",
  "line_id",
  "kind",
  "description",
  "quantity",
  "unit",
  "unit_price",
  "amount_minor",
  "tax_code",
  "item_code",
  "status",
];

export const exportUnbilled = defineTool({
  description:
    "What is owed and not yet billed, as a CSV file for the accounting system: one row per " +
    "approved line that is owed (unbilled's), amounts in minor units of the base currency " +
    "before tax, a line on a draft invoice saying so in its status. At most 500 lines; truncated says when there were more. A person only, and " +
    "every download is in the audit log.",
  input: z.object({ jobId: id.optional() }),
  output: z.object({
    filename: z.string(),
    contentType: z.literal("text/csv"),
    csv: z.string(),
    lines: z.number().int(),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: PRICES,
  humanOnly: true,
  auditReads: true,
  redactResult: ["csv"],
  async handler(input, ctx) {
    const { rows, truncated } = await unbilledRows(ctx, input.jobId);
    const body = rows.map((r) =>
      [
        r.jobId,
        r.jobTitle,
        r.billing,
        r.lineId,
        r.kind,
        r.description,
        r.quantity,
        r.unit,
        r.unitPrice,
        r.amount,
        r.taxCode,
        r.itemCode,
        r.onInvoice ? ON_DRAFT : null,
      ]
        .map(cell)
        .join(","),
    );
    const day = new Date().toISOString().slice(0, 10);
    return {
      filename: `unbilled-${input.jobId ?? "all"}-${day}.csv`,
      contentType: "text/csv" as const,
      csv: `${[CSV_COLUMNS.join(","), ...body].join("\r\n")}\r\n`,
      lines: rows.length,
      truncated,
    };
  },
});
