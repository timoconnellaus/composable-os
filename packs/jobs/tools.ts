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

export const JOB = "jobs.job";
export const SITE = "jobs.site";
export const VISIT_TYPE = "jobs.visittype";
export const VISIT = "jobs.visit";
export const PLACE = "jobs.assignment";
export const LINE = "jobs.line";
export const VARIATION = "jobs.variation";
export const PRICE = "jobs.price";
export const ORDER = "jobs.order";
export const CREW_TEAM = "jobs.crewteam";
export const CREW_MEMBER = "jobs.crewmember";
export const RATE = "jobs.rate";
export const LABOUR_TIME = "jobs.labourtime";
export const MANAGE = "jobs:manage";
export const SCHEDULE = "jobs:schedule";
export const CREW = "jobs:crew";
export const PRICES = "jobs:prices";

/** A record as record.get, record.create and record.update return it. */
interface HostRecord {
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

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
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
});

export const enquire = defineTool({
  description:
    "Takes an enquiry: a new job at the first stage of its pipeline (Trades unless another is " +
    "named), for a customer (a Person id) and at a site (an existing site's id, or a new " +
    "site's address, made for the same customer). A plain project names no site and the " +
    "Projects pipeline. When another business ordered the work, name it (organisationId) and " +
    "give its order: its own number and its spending limit. Pass requestId to make it safe to " +
    "send again. Opens the new job.",
  input: z.object({
    title: words(200),
    customerId: id.optional().describe("The Person the work is for"),
    organisationId: id.optional(),
    siteId: id.optional(),
    site: siteInput.optional().describe("A new site, when siteId is not given"),
    pipelineId: id.optional(),
    billing: z.enum(["fixed", "time_and_materials"]).optional(),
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
    if (key) {
      const found = await byKey(ctx, JOB, key);
      if (found) return done(found, true);
    }
    let siteId = input.siteId ?? null;
    if (input.site) {
      const site = await ctx.ops.call<HostRecord>("record.create", {
        object: SITE,
        values: {
          ...Object.fromEntries(
            Object.entries(input.site).filter(([, v]) => v !== undefined && v !== ""),
          ),
          name: input.site.name ?? input.site.line1,
          ...(input.customerId ? { customer: input.customerId } : {}),
        },
      });
      siteId = site.id;
    }
    try {
      const job = await ctx.ops.call<HostRecord>("record.create", {
        object: JOB,
        values: {
          title: input.title,
          ...(input.customerId ? { customer: input.customerId } : {}),
          ...(input.organisationId ? { organisation: input.organisationId } : {}),
          ...(siteId ? { site: siteId } : {}),
          ...(input.pipelineId ? { pipeline: input.pipelineId } : {}),
          ...(input.billing ? { billing: input.billing } : {}),
          ...(input.description ? { description: input.description } : {}),
          ...(key ? { requestKey: key } : {}),
        },
      });
      return done(job, false);
    } catch (error) {
      // The same request at once: the other call made it.
      if (key && isConflict(error)) {
        const found = await byKey(ctx, JOB, key);
        if (found) return done(found, true);
      }
      throw error;
    }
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

export const jobSummary = defineTool({
  description:
    "One job for the office: its stage, customer, site, billing basis, the facts the host keeps " +
    "(accepted, signed off, invoiced), its visits with their crew, its variations and how many " +
    "lines it has of each kind and state. No prices: what is owed is unbilled's, for those who " +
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
    const shown = visits.items.slice(0, SUMMARY_LIMIT);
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
      moreVisits: visits.items.length > SUMMARY_LIMIT,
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

function siteOut(site: HostRecord) {
  const s = site.values;
  const address = [s.line1, s.line2, s.suburb, s.region, s.postcode, s.country]
    .map(text)
    .filter((part): part is string => part !== null)
    .join(", ");
  return {
    id: site.id,
    name: text(s.name),
    address: address || null,
    hazards: text(s.hazards),
  };
}

// --- The office's record of an acceptance --------------------------------------------------------

export const recordAcceptance = defineTool({
  description:
    "Records that the customer accepted the work, on their word or a paper estimate, before " +
    "quotes are built: sets the job's Accepted fact as the office's (never the customer's), " +
    "approves exactly the estimate lines named (what the customer accepted), and moves the job " +
    "to a stage when one is named. A person's own act; the assistant cannot do it.",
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

/** Who a booking puts on its visits: a crew's usual people, then anyone named, each once. */
async function crewFor(
  ctx: ExtensionContext,
  input: { crew: z.infer<typeof crewIn>[]; crewTeamId?: string },
) {
  const usual = input.crewTeamId ? await membersOf(ctx, input.crewTeamId) : [];
  const out = new Map<string, { staffId: string; lead?: boolean }>();
  for (const member of [...usual, ...input.crew]) {
    const before = out.get(member.staffId);
    out.set(member.staffId, { staffId: member.staffId, lead: before?.lead || member.lead });
  }
  return [...out.values()];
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
  const existing = visit !== null;
  if (!visit) {
    let ends = at.ends;
    if (!ends) {
      const type = await get(ctx, VISIT_TYPE, at.visitTypeId);
      const minutes = num(type.values.defaultMinutes) ?? 60;
      ends = new Date(Date.parse(at.starts) + minutes * 60_000).toISOString();
    }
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
  }
  const places: z.infer<typeof placeOut>[] = [];
  try {
    for (const member of crew) {
      places.push(await place(ctx, visit.id, member.staffId, member.lead));
    }
  } catch (error) {
    if (!existing && isConflict(error)) await unbook(ctx, visit.id);
    throw error;
  }
  return { visitId: visit.id, existing, crew: places };
}

export const bookVisit = defineTool({
  description:
    "Books a visit to a job's site at a time, with its crew (each person a crew place, a shift " +
    "on the roster). Name the people, or a crew (crewTeamId) for the people usually on it, or " +
    "both. The end defaults to the visit type's usual length. Answers each crew " +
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
    open: z.object({ object: z.literal(VISIT), id: z.string() }),
  }),
  risk: "write",
  permission: SCHEDULE,
  personApproves: true,
  async handler(input, ctx) {
    staffOf(ctx);
    // The key names the job it books for: the same request id on another job is another visit.
    const key = input.requestId ? `visit:${input.jobId}:${input.requestId}` : null;
    const booked = await bookOne(ctx, input, await crewFor(ctx, input), key);
    return { ...booked, open: { object: VISIT, id: booked.visitId } as const };
  },
});

/** The most days one booking holds. */
const DAYS_LIMIT = 31;

export const bookDays = defineTool({
  description:
    "Books a job for whole days (a painter on one site for a week): one visit for each day " +
    "given, each with the same crew, drawn on the schedule as one bar. Give each day's start " +
    "and end (the working day). Name the people, or a crew (crewTeamId), or both. If anyone " +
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
    visits: z.array(z.object({ visitId: z.string(), starts: z.string(), crew: z.array(placeOut) })),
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
    const crew = await crewFor(ctx, input);
    const visits: { visitId: string; starts: string; crew: z.infer<typeof placeOut>[] }[] = [];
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
          crew,
          `${span}:${i}`,
        );
        if (!booked.existing) {
          existing = false;
          made.push(booked.visitId);
        }
        visits.push({ visitId: booked.visitId, starts: day.starts, crew: booked.crew });
      }
    } catch (error) {
      // One day refused refuses the booking: the days already made go with it.
      if (isConflict(error)) for (const visitId of made) await unbook(ctx, visitId);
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

export const moveVisit = defineTool({
  description:
    "Moves a visit to another time. Its whole crew moves with it in the same write; if anyone " +
    "would then be in two places at once, nothing moves and the refusal names them. Answers " +
    "each crew member's warnings. The end keeps the visit's length unless given. An " +
    "assistant's move waits for a person.",
  input: z.object({
    visitId: id,
    starts: instant,
    ends: instant.optional(),
    zone: z.string().max(64).optional(),
    arrivalWindow: z.string().trim().max(100).optional(),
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
    let ends = input.ends;
    if (!ends) {
      const visit = await get(ctx, VISIT, input.visitId);
      const length =
        Date.parse(String(visit.values.ends)) - Date.parse(String(visit.values.starts));
      ends = new Date(
        Date.parse(input.starts) + (Number.isFinite(length) ? length : 3_600_000),
      ).toISOString();
    }
    const moved = await ctx.ops.call<HostRecord>("record.update", {
      object: VISIT,
      id: input.visitId,
      values: {
        starts: input.starts,
        ends,
        ...(input.zone ? { zone: input.zone } : {}),
        ...(input.arrivalWindow !== undefined ? { arrivalWindow: input.arrivalWindow } : {}),
      },
    });
    return {
      visitId: moved.id,
      starts: text(moved.values.starts),
      ends: text(moved.values.ends),
      warnings: warningsOf(moved),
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
  handler: (input, ctx) => {
    staffOf(ctx);
    return place(ctx, input.visitId, input.staffId, input.lead);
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

/** How far ahead a booked visit with nobody on it is listed. */
const TO_MOVE_DAYS = 60;

export const visitsToArrange = defineTool({
  description:
    "What the office still has to book. toMove: booked visits in the next 60 days with nobody " +
    "on them (their crew was taken off, or is away), soonest first. toArrange: open jobs at a " +
    "site with no visit booked, on the way, on site or done, oldest first; missed says the " +
    "last visit was missed, accepted that the customer has accepted the work. At most 200 of " +
    "each (truncated says when there were more). Read-only.",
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
    const LIMIT = 200;
    const now = Date.now();
    const [jobs, upcoming] = await Promise.all([
      ctx.ops.call<Page>("record.list", {
        object: JOB,
        filter: { field: "status", op: "eq", value: "open" },
        sort: { field: "createdAt", direction: "asc" },
        limit: LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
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
        limit: LIMIT + 1,
      }),
    ]);
    const atSite = jobs.items.slice(0, LIMIT).filter((job) => text(job.values.site));
    const [visits, places] = await Promise.all([
      atSite.length
        ? ctx.ops.call<Page>("record.list", {
            object: VISIT,
            filter: { field: "job", op: "in", value: atSite.map((job) => job.id) },
            sort: { field: "starts", direction: "asc" },
            limit: 1000,
          })
        : { items: [] },
      upcoming.items.length
        ? ctx.ops.call<Page>("record.list", {
            object: PLACE,
            filter: {
              and: [
                { field: "visit", op: "in", value: upcoming.items.map((v) => v.id) },
                { field: "state", op: "eq", value: "booked" },
              ],
            },
            limit: 1000,
          })
        : { items: [] },
    ]);
    const staffed = new Set(places.items.map((p) => text(p.values.visit)));
    // Each job's visits in time order: any that is live or done means it needs no arranging.
    const held = new Set<string>();
    const lastState = new Map<string, string | null>();
    for (const visit of visits.items) {
      const job = text(visit.values.job);
      const state = text(visit.values.state);
      if (!job) continue;
      if (state === "done" || (VISIT_OPEN as readonly string[]).includes(state ?? "")) {
        held.add(job);
      }
      if (state !== "cancelled") lastState.set(job, state);
    }
    return {
      toMove: upcoming.items
        .slice(0, LIMIT)
        .filter((visit) => !staffed.has(visit.id))
        .map((visit) => ({
          visitId: visit.id,
          jobId: text(visit.values.job),
          title: text(visit.values.title) ?? visit.title,
          starts: text(visit.values.starts),
          ends: text(visit.values.ends),
          arrivalWindow: text(visit.values.arrivalWindow),
          wholeDay: visit.values.wholeDay === true,
        })),
      toArrange: atSite
        .filter((job) => !held.has(job.id))
        .map((job) => ({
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
      truncated: jobs.items.length > LIMIT || upcoming.items.length > LIMIT,
    };
  },
});

// --- The crew's day ------------------------------------------------------------------------------

/** Who the crew deals with at the site: the job's tenant when it has one, else its customer. */
const clientOut = z
  .object({
    as: z.enum(["tenant", "customer"]),
    label: z.string(),
    name: z.string().nullable(),
    phone: z.string().nullable(),
  })
  .nullable();

const myVisitOut = visitOut.extend({
  placeId: z.string(),
  lead: z.boolean(),
  crewNotes: z.string().nullable(),
  job: z.object({ id: z.string(), title: z.string().nullable() }).nullable(),
  client: clientOut.describe(
    "Who lets the crew in: the job's tenant, else its customer; name and phone only",
  ),
  site: z
    .object({
      id: z.string(),
      name: z.string().nullable(),
      address: z.string().nullable(),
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
    "site's address and hazards, and the client's name and phone (the tenant, else the " +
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
        job: job ? { id: job.id, title: text(job.values.title) } : null,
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
    "its visits, the materials recorded on it and its variations. Quantities, never prices. " +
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
      }),
    ),
    variations: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        state: z.enum(VARIATION_STATES).nullable(),
      }),
    ),
    truncated: z.boolean().describe("More visits, materials or variations than shown (50 each)"),
  }),
  risk: "read",
  permission: [CREW, MANAGE],
  async handler(input, ctx) {
    staffOf(ctx);
    // Under the crew role, the host answers not found for a job the caller is not on.
    const job = await get(ctx, JOB, input.jobId);
    const siteId = text(job.values.site);
    const [site, visits, materials, variations] = await Promise.all([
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
          ],
        },
        sort: { field: "createdAt", direction: "asc" },
        limit: SUMMARY_LIMIT + 1,
      }),
      ctx.ops.call<Page>("record.list", {
        object: VARIATION,
        filter: { field: "job", op: "eq", value: job.id },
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
      materials: materials.items.slice(0, SUMMARY_LIMIT).map((l) => ({
        id: l.id,
        description: text(l.values.description),
        quantity: num(l.values.quantity),
        unit: text(l.values.unit),
        state: (text(l.values.state) as (typeof LINE_STATES)[number] | null) ?? null,
        recordedByName: text(l.values.recordedByName),
      })),
      variations: variations.items.slice(0, SUMMARY_LIMIT).map((x) => ({
        id: x.id,
        title: text(x.values.title),
        state: (text(x.values.state) as (typeof VARIATION_STATES)[number] | null) ?? null,
      })),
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
    unit: z.string().trim().max(20).optional(),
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
    return lineOf(await get(ctx, LINE, made.lineId));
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
async function everyRecord(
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
  everyRecord(ctx, LABOUR_TIME, {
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
    const some = await everyRecord(ctx, LABOUR_TIME, {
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
    "zero, so it is accounted for and not billed. Each entry goes on one line only. Approve " +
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
        hours: z.number(),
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
      const members = await everyRecord(ctx, CREW_MEMBER, {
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

    const out = [];
    for (const [staff, entries] of byPerson) {
      const minutes = entries.reduce((sum, e) => sum + (e.minutes ?? 0), 0);
      const rate = rates.get(rateOf(staff) ?? "") ?? null;
      const perHour = input.notCharged ? 0 : num(rate?.values.perHour);
      const rateName = text(rate?.values.name);
      const made = await makeLine(
        ctx,
        input.requestId ? `labour:${job.id}:${staff}:${input.requestId}` : null,
        {
          job: job.id,
          kind: "labour",
          description: input.notCharged
            ? "Labour, not charged"
            : rateName
              ? `Labour (${rateName})`
              : "Labour",
          quantity: hoursOf(minutes),
          unit: "hours",
          ...(perHour === null ? {} : { unitPrice: perHour }),
          worker: staff,
          minutes,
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
        hours: hoursOf(minutes),
        rateId: rate?.id ?? null,
        rate: rateName,
        priced: perHour !== null,
        existing: made.existing,
      });
    }
    return { lines: out, minutes: out.reduce((sum, l) => sum + l.minutes, 0) };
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
