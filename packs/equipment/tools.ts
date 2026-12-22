// Equipment's staff tools (stage 59, step 3; ADR 0862). They become operations x.equipment.<tool>,
// run in the sandbox, and reach the host only through ctx.ops. None of them holds a rule: the
// tag's uniqueness, which moves an item and a fault may make, who may make them and what each move
// needs are the host's (index.ts). A tool asks, and reports what the host answered.
//
// Who may call which:
//   - equipment:report (every staff member; granted to a coach or a cleaner, ADR 0600): the
//     register, one item, report a fault (with or without taking the item out), take an item
//     out of service;
//   - equipment:manage (restricted, ADR 0625: admins and those granted it): put an item back in
//     service (a person's own act, never an AI's: decision 4), retire it, triage faults, and
//     correct a fault's report or why an item is out (fields only the tools write).
// Taking out, retiring, triage and corrections are a person's acts: the assistant, an MCP client
// or an automation may ask, and the call waits for a person (personApproves, ADR 0552). So is
// `reportFault`, which takes the item out in the same call (decision 3); `reportFaultOnly`
// changes nothing but the new fault, and the assistant may make it as an ordinary write.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";

export const ITEM = "equipment.item";
export const FAULT = "equipment.fault";
export const REPORT = "equipment:report";
export const MANAGE = "equipment:manage";

/** A record as record.get, record.create and record.update return it. */
interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);
const ids = z.string().min(1).max(64);

const isConflict = (error: unknown) =>
  error instanceof OpsCallError
    ? error.code === "conflict"
    : (error as { code?: string })?.code === "conflict";

const ITEM_STATES = ["in_service", "out_of_service", "retired"] as const;
const FAULT_STATES = ["reported", "acknowledged", "fixed", "not_a_fault", "duplicate"] as const;
const SEVERITIES = ["safety_risk", "not_working", "worn"] as const;

/**
 * The organisation's time zone (its general settings), UTC when it names none: a day in this pack
 * (a warranty's last day, the day an item was retired) is the business's own, never UTC's.
 */
async function businessZone(ctx: ExtensionContext): Promise<string> {
  const { timezone } = await ctx.ops.call<{ timezone?: string | null }>("settings.get", {});
  return timezone || "UTC";
}

/**
 * A moment's calendar date (YYYY-MM-DD) in a zone; UTC's when the zone is not one the runtime
 * knows, and "" when the moment is not a time.
 */
function dateIn(at: string | Date, zone: string): string {
  const when = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(when.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(when);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return when.toISOString().slice(0, 10);
  }
}

/** A date (YYYY-MM-DD) on or after the day of `at` in `zone`: under warranty on that day. */
const coversDay = (until: string | null, at: string | null | undefined, zone: string) => {
  if (until === null || typeof at !== "string") return false;
  const day = dateIn(at, zone);
  return day !== "" && until >= day;
};

const staffOf = (ctx: ExtensionContext) => (ctx.caller?.kind === "staff" ? ctx.caller : null);

// --- The register --------------------------------------------------------------------------------

const registerRow = z.object({
  id: z.string(),
  name: z.string().nullable(),
  tag: z.string().nullable(),
  category: z.string().nullable(),
  location: z.string().nullable().describe("Where it is: one of the Location field's options"),
  state: z.enum(ITEM_STATES).nullable(),
  outSince: z.string().nullable(),
  outReason: z.string().nullable(),
  keeper: z.string().nullable().describe("The keeper's account id; empty means the managers"),
  issuedTo: z.string().nullable(),
  supplier: z.string().nullable(),
  warrantyUntil: z.string().nullable(),
  openFaults: z.number().describe("Faults reported or acknowledged, not yet closed"),
  safetyRisks: z.number().describe("Of the open faults, those reported as a safety risk"),
});

/** The most items one call lists. */
export const REGISTER_LIMIT = 200;

/**
 * A case-blind "contains" one statement both databases read alike: `lower(column) LIKE` the part
 * with its own `%`, `_` and `\` taken literally (likePart) and wrapped in `%`. Each `?` it
 * leaves takes likePart(text).
 */
const CONTAINS = "LIKE '%' || lower(?) || '%' ESCAPE '\\'";

/** A search's text for CONTAINS: its LIKE wildcards and the escape itself escaped. */
function likePart(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export const register = defineTool({
  description:
    "The equipment register: items with their tag, category, location, state (in service, out of " +
    "service with why and since when, retired), keeper, supplier, warranty end and how many " +
    "faults are open. Out-of-service items and those with open safety risks come first. Retired " +
    "items are left out unless state is retired. Narrow it with state, category, location or q (a " +
    "name, tag, make, model or serial). Read-only.",
  input: z.object({
    state: z.enum(ITEM_STATES).optional(),
    category: z.string().max(80).optional(),
    location: z
      .string()
      .max(100)
      .optional()
      .describe("Only items at this location: one of the Location field's options, as category"),
    q: z.string().trim().min(1).max(100).optional(),
  }),
  output: z.object({ items: z.array(registerRow), truncated: z.boolean() }),
  risk: "read",
  permission: REPORT,
  async handler(input, ctx) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (input.state) {
      where.push("i.state = ?");
      params.push(input.state);
    } else {
      where.push("i.state <> 'retired'");
    }
    if (input.category) {
      where.push("i.category = ?");
      params.push(input.category);
    }
    if (input.location) {
      where.push("i.location = ?");
      params.push(input.location);
    }
    if (input.q) {
      where.push(
        `(lower(i.name) ${CONTAINS} OR lower(i.tag) = lower(?) OR ` +
          "lower(coalesce(i.make, '') || ' ' || coalesce(i.model, '') || ' ' || " +
          `coalesce(i.serial, '')) ${CONTAINS})`,
      );
      params.push(likePart(input.q), input.q, likePart(input.q));
    }
    // One statement whatever the size of the register: the items, their supplier's name and the
    // open faults counted per item in one grouped join (AC 17).
    const result = await ctx.ops.call<{ rows: Record<string, unknown>[]; truncated: boolean }>(
      "query.sql",
      {
        sql:
          "SELECT i.id AS id, i.name AS name, i.tag AS tag, i.category AS category, " +
          "i.location AS location, i.state AS state, i.out_since AS out_since, " +
          "i.out_reason AS out_reason, i.keeper AS keeper, i.issued_to AS issued_to, " +
          "o.name AS supplier, i.warranty_until AS warranty_until, " +
          "coalesce(f.open_faults, 0) AS open_faults, coalesce(f.safety_risks, 0) AS safety_risks " +
          "FROM rec_x_equipment_item i " +
          "LEFT JOIN rec_organisation o ON o.id = i.supplier " +
          "LEFT JOIN (SELECT item, count(*) AS open_faults, " +
          "sum(CASE WHEN severity = 'safety_risk' THEN 1 ELSE 0 END) AS safety_risks " +
          "FROM rec_x_equipment_fault WHERE state IN ('reported', 'acknowledged') GROUP BY item) f " +
          "ON f.item = i.id " +
          `WHERE ${where.join(" AND ")} ` +
          "ORDER BY (i.state = 'out_of_service') DESC, coalesce(f.safety_risks, 0) DESC, " +
          "coalesce(f.open_faults, 0) DESC, i.name ASC, i.id ASC",
        params,
        // The host stops at this many rows and says when there were more.
        maxRows: REGISTER_LIMIT,
      },
    );
    return {
      truncated: result.truncated === true,
      items: result.rows.slice(0, REGISTER_LIMIT).map((row) => ({
        id: String(row.id),
        name: text(row.name),
        tag: text(row.tag),
        category: text(row.category),
        location: text(row.location),
        state: (text(row.state) as (typeof ITEM_STATES)[number] | null) ?? null,
        outSince: text(row.out_since),
        outReason: text(row.out_reason),
        keeper: text(row.keeper),
        issuedTo: text(row.issued_to),
        supplier: text(row.supplier),
        warrantyUntil: text(row.warranty_until),
        openFaults: Number(row.open_faults ?? 0),
        safetyRisks: Number(row.safety_risks ?? 0),
      })),
    };
  },
});

// --- One item ------------------------------------------------------------------------------------

const faultRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  severity: z.enum(SEVERITIES).nullable(),
  state: z.enum(FAULT_STATES).nullable(),
  reportedBy: z.string().nullable(),
  reportedByName: z.string().nullable(),
  closedWhy: z.string().nullable(),
  reportedAt: z.string().nullable(),
  underWarranty: z
    .boolean()
    .describe("The item's warranty had not ended on the day it was reported"),
});

const itemOutput = z.object({
  id: z.string(),
  name: z.string().nullable(),
  tag: z.string().nullable(),
  category: z.string().nullable(),
  location: z.string().nullable(),
  make: z.string().nullable(),
  model: z.string().nullable(),
  serial: z.string().nullable(),
  state: z.enum(ITEM_STATES).nullable(),
  outSince: z.string().nullable(),
  outReason: z.string().nullable(),
  keeper: z.string().nullable(),
  issuedTo: z.string().nullable(),
  supplierId: z.string().nullable(),
  supplier: z.string().nullable(),
  boughtOn: z.string().nullable(),
  warrantyUntil: z.string().nullable(),
  warrantyNotes: z.string().nullable(),
  renewalDue: z.string().nullable(),
  listForMembers: z.string().nullable(),
  notes: z.string().nullable(),
  costs: z.object({
    purchase: z.number().nullable().describe("What it cost to buy, in the base currency"),
  }),
  faults: z.array(faultRow).describe("Newest first, at most 50"),
  moreFaults: z.boolean(),
});

/** The most faults one item's answer lists. */
export const ITEM_FAULTS_LIMIT = 50;

async function readItem(ctx: ExtensionContext, id: string): Promise<HostRecord> {
  return ctx.ops.call<HostRecord>("record.get", { object: ITEM, id });
}

export const item = defineTool({
  description:
    "One item of the register: its details, state (and why and since when it is out of " +
    "service), keeper, who has it, supplier, purchase cost, warranty and renewal dates, and its " +
    "faults newest first, each saying whether the item was under warranty when it was reported. " +
    "Costs are for every staff member. Read-only.",
  input: z.object({ itemId: ids }),
  output: itemOutput,
  risk: "read",
  permission: REPORT,
  async handler(input, ctx) {
    const record = await readItem(ctx, input.itemId);
    const v = record.values;
    const supplierId = text(v.supplier);
    const [zone, supplier, faults] = await Promise.all([
      businessZone(ctx),
      supplierId
        ? ctx.ops
            .call<{ rows: { name: unknown }[] }>("query.sql", {
              sql: "SELECT name FROM rec_organisation WHERE id = ?",
              params: [supplierId],
            })
            .then((r) => text(r.rows[0]?.name))
        : Promise.resolve(null),
      ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: FAULT,
        filter: { field: "item", op: "eq", value: record.id },
        sort: { field: "createdAt", direction: "desc" },
        limit: ITEM_FAULTS_LIMIT + 1,
      }),
    ]);
    const warrantyUntil = text(v.warrantyUntil);
    return {
      id: record.id,
      name: text(v.name),
      tag: text(v.tag),
      category: text(v.category),
      location: text(v.location),
      make: text(v.make),
      model: text(v.model),
      serial: text(v.serial),
      state: (text(v.state) as (typeof ITEM_STATES)[number] | null) ?? null,
      outSince: text(v.outSince),
      outReason: text(v.outReason),
      keeper: text(v.keeper),
      issuedTo: text(v.issuedTo),
      supplierId,
      supplier,
      boughtOn: text(v.boughtOn),
      warrantyUntil,
      warrantyNotes: text(v.warrantyNotes),
      renewalDue: text(v.renewalDue),
      listForMembers: text(v.listForMembers),
      notes: text(v.notes),
      costs: { purchase: num(v.cost) },
      moreFaults: faults.items.length > ITEM_FAULTS_LIMIT,
      faults: faults.items.slice(0, ITEM_FAULTS_LIMIT).map((f) => ({
        id: f.id,
        title: f.title,
        description: text(f.values.description),
        severity: (text(f.values.severity) as (typeof SEVERITIES)[number] | null) ?? null,
        state: (text(f.values.state) as (typeof FAULT_STATES)[number] | null) ?? null,
        reportedBy: text(f.values.reportedBy),
        reportedByName: text(f.values.reportedByName),
        closedWhy: text(f.values.closedWhy),
        reportedAt: f.createdAt ?? null,
        underWarranty: coversDay(warrantyUntil, f.createdAt, zone),
      })),
    };
  },
});

// --- Out of service ------------------------------------------------------------------------------

/**
 * Takes the item out of service, from in service only (ADR 0437): of two people taking it out at
 * once, one write moves it. False when it was not in service; the caller says what it is.
 */
async function moveOut(ctx: ExtensionContext, itemId: string, reason: string): Promise<boolean> {
  try {
    await ctx.ops.call("record.update", {
      object: ITEM,
      id: itemId,
      from: "in_service",
      values: {
        state: "out_of_service",
        outReason: reason,
        outSince: new Date().toISOString(),
      },
    });
    return true;
  } catch (error) {
    if (isConflict(error)) return false;
    throw error;
  }
}

const reason = z.string().trim().min(3).max(500);

const STATE_WORDS: Record<string, string> = {
  in_service: "in service",
  out_of_service: "out of service",
  retired: "retired",
};

/** Why a take-out did not happen: the item was not in service, or the host refused it. */
type MoveOutResult = { moved: true } | { moved: false; error: string | null };

/**
 * Takes the item out of service and says what happened, never throwing: for a report whose fault
 * is already recorded, which must say truthfully that the take-out failed.
 */
async function tryMoveOut(
  ctx: ExtensionContext,
  itemId: string,
  why: string,
): Promise<MoveOutResult> {
  try {
    return (await moveOut(ctx, itemId, why)) ? { moved: true } : { moved: false, error: null };
  } catch (error) {
    return { moved: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** A short, stable digest of a text (FNV-1a, 32 bits): enough to tell one report from another. */
function digest(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

const reportInput = {
  itemId: ids,
  description: z.string().trim().min(3).max(4000),
  severity: z.enum(SEVERITIES),
  requestId: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "The caller's own id for this report, the same on every retry: a retry finds the report " +
        "it made rather than making a second. Left out, a report by the same person on the same " +
        "item with the same words and severity, still open, is the same report.",
    ),
};

const reportOutput = z.object({
  faultId: z.string(),
  itemId: z.string(),
  alreadyReported: z
    .boolean()
    .describe("This report was made before (a retry, or the same report again): no second fault"),
  takenOut: z.boolean().describe("This call took the item out of service"),
  takeOutFailed: z
    .string()
    .nullable()
    .describe("Why the take-out asked for did not happen, when it did not; the fault is recorded"),
  itemState: z.enum(ITEM_STATES).nullable(),
  underWarranty: z.boolean(),
  message: z.string(),
});

/**
 * Records a fault once: found by its report key (the caller's request id, or the reporter, item,
 * severity and words) among the open faults before it is made, and by the database's uniqueness
 * on the key when two calls make it at once. The host refuses a fault on a retired item.
 */
async function recordFault(
  ctx: ExtensionContext,
  input: { itemId: string; description: string; severity: string; requestId?: string | undefined },
): Promise<{ fault: HostRecord; again: boolean }> {
  const staff = staffOf(ctx);
  const who = staff?.userId ?? "-";
  // The item is part of every key: a request id used again on another item is another report.
  const reportKey = input.requestId
    ? `r:${who}:${input.itemId}:${input.requestId}`
    : `k:${who}:${input.itemId}:${input.severity}:${digest(input.description.toLowerCase())}`;
  /**
   * A fault found by the key is this report only when it says the same: the same item, words and
   * severity. Anything else is another report under a reused request id: refused, never answered
   * as "already reported" (the report it carries would be lost).
   */
  const same = (found: HostRecord): HostRecord => {
    const v = found.values;
    const words = (x: unknown) =>
      String(x ?? "")
        .trim()
        .toLowerCase();
    if (
      v.item !== input.itemId ||
      v.severity !== input.severity ||
      words(v.description) !== words(input.description)
    ) {
      throw new OpsCallError(
        "conflict",
        "This request id was used for another report. Send this report with a new request id, or with none.",
        { reason: "request_id_reused", faultId: found.id },
      );
    }
    return found;
  };
  const find = async () =>
    (
      await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: FAULT,
        filter: {
          and: [
            { field: "reportKey", op: "eq", value: reportKey },
            { field: "state", op: "in", value: ["reported", "acknowledged"] },
          ],
        },
        limit: 1,
      })
    ).items[0];
  const earlier = await find();
  if (earlier) return { fault: same(earlier), again: true };
  try {
    const fault = await ctx.ops.call<HostRecord>("record.create", {
      object: FAULT,
      values: {
        item: input.itemId,
        description: input.description,
        severity: input.severity,
        reportKey,
        reportedBy: staff?.userId ?? null,
        reportedByName: staff?.name || null,
      },
    });
    return { fault, again: false };
  } catch (error) {
    // The same report made at the same moment by another call: that one is this one.
    const raced = isConflict(error) ? await find() : undefined;
    if (raced) return { fault: same(raced), again: true };
    throw error;
  }
}

async function reportHandler(
  input: {
    itemId: string;
    description: string;
    severity: string;
    requestId?: string | undefined;
    takeOut?: { reason: string } | undefined;
  },
  ctx: ExtensionContext,
): Promise<z.input<typeof reportOutput>> {
  // The report first: a call stopped part way leaves the fault recorded, never an item taken
  // out with nothing saying why; a retry finds it and goes on to the take-out.
  const { fault, again } = await recordFault(ctx, input);
  const out = input.takeOut
    ? await tryMoveOut(ctx, input.itemId, input.takeOut.reason)
    : ({ moved: false, error: null } as MoveOutResult);
  const after = await readItem(ctx, input.itemId).catch(() => null);
  const state = (text(after?.values.state) as (typeof ITEM_STATES)[number] | null) ?? null;
  const underWarranty = coversDay(
    text(after?.values.warrantyUntil),
    fault.createdAt ?? new Date().toISOString(),
    // The fault is recorded: a zone that cannot be read never fails the report.
    await businessZone(ctx).catch(() => "UTC"),
  );
  const failed =
    input.takeOut && !out.moved
      ? out.error
        ? `it could not be taken out of service (${out.error}); take it out with takeOut`
        : `it was not taken out of service: it is ${STATE_WORDS[state ?? ""] ?? "not in service"}`
      : null;
  const said = input.takeOut
    ? out.moved
      ? " It is out of service."
      : ` The fault is recorded, but ${failed}.`
    : "";
  return {
    faultId: fault.id,
    itemId: input.itemId,
    alreadyReported: again,
    takenOut: out.moved,
    takeOutFailed: input.takeOut && !out.moved ? failed : null,
    itemState: state,
    underWarranty,
    message: `${again ? "Already reported." : "Fault reported."}${said}${underWarranty ? " The item is under warranty." : ""}`,
  };
}

export const reportFault = defineTool({
  description:
    "Report a fault on an item and take it out of service in the same call: what is wrong " +
    "(never an injury: that goes on the incident form), how bad (safety_risk, not_working, worn) " +
    "and, in takeOut, why it must not be used. For a staff member who sees something unsafe " +
    "(decision 3). To report without taking it out, use reportFaultOnly. The report is recorded " +
    "as the caller's, once: a retry with the same requestId (or the same report while it is " +
    "open) finds it. The answer says whether it was taken out, and why not if not. A fault on a " +
    "retired item is refused. A person's act: the assistant, an MCP client or an automation " +
    "may ask, and it waits for a person to approve it.",
  input: z.object({
    ...reportInput,
    takeOut: z
      .object({ reason })
      .optional()
      .describe("Take the item out of service, with why it must not be used"),
  }),
  output: reportOutput,
  risk: "write",
  permission: REPORT,
  personApproves: true,
  handler: reportHandler,
});

export const reportFaultOnly = defineTool({
  description:
    "Report a fault on an item without taking it out of service: what is wrong (never an " +
    "injury: that goes on the incident form) and how bad (safety_risk, not_working, worn). The " +
    "report is recorded as the caller's, once: a retry with the same requestId (or the same " +
    "report while it is open) finds it. Nothing else changes: the item stays as it is, and a " +
    "manager triages the fault. To take the item out too, use reportFault or takeOut. A fault " +
    "on a retired item is refused.",
  input: z.object(reportInput),
  output: reportOutput,
  risk: "write",
  permission: REPORT,
  handler: (input, ctx) => reportHandler(input, ctx),
});

export const takeOut = defineTool({
  description:
    "Take an item out of service, with why it must not be used: any staff member may (decision " +
    "4). Only from in service; an item already out of service or retired is refused with its " +
    "state. Only a manager puts it back (putBack). A person's act: the assistant, an MCP client " +
    "or an automation may ask, and it waits for a person to approve it.",
  input: z.object({ itemId: ids, reason }),
  output: z.object({
    itemId: z.string(),
    state: z.literal("out_of_service"),
    outSince: z.string(),
  }),
  risk: "write",
  permission: REPORT,
  personApproves: true,
  recordAction: {
    object: ITEM,
    label: "Take out of service",
    idInput: "itemId",
    ask: {
      input: "reason",
      label: "Why must it not be used?",
      options: [
        { value: "Broken: do not use", label: "Broken" },
        { value: "Unsafe: do not use", label: "Unsafe" },
        { value: "Being serviced or repaired", label: "Being serviced or repaired" },
        { value: "Being cleaned", label: "Being cleaned" },
      ],
    },
    hideWhen: { field: "state", values: ["out_of_service", "retired"] },
  },
  async handler(input, ctx) {
    if (!(await moveOut(ctx, input.itemId, input.reason))) {
      const now = await readItem(ctx, input.itemId);
      const state = text(now.values.state) ?? "";
      // A refusal is an error, never an answer: an approved request that cannot apply shows it.
      throw new OpsCallError(
        "conflict",
        `The item is ${STATE_WORDS[state] ?? state}, not in service`,
        {
          reason: "not_in_service",
          state,
        },
      );
    }
    const after = await readItem(ctx, input.itemId);
    return {
      itemId: input.itemId,
      state: "out_of_service" as const,
      outSince: text(after.values.outSince) ?? "",
    };
  },
});

export const putBack = defineTool({
  description:
    "Put an item that is out of service back in service, once it is safe to use: a manager's " +
    "own act (equipment:manage), never the assistant's or an automation's (decision 4). Its " +
    "reason and time out of service are cleared; the state history keeps them.",
  input: z.object({ itemId: ids }),
  output: z.object({ itemId: z.string(), state: z.literal("in_service") }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  recordAction: {
    object: ITEM,
    label: "Put back in service",
    idInput: "itemId",
    confirm: "Is it safe to use again?",
    hideWhen: { field: "state", values: ["in_service", "retired"] },
  },
  async handler(input, ctx) {
    try {
      await ctx.ops.call("record.update", {
        object: ITEM,
        id: input.itemId,
        from: "out_of_service",
        values: { state: "in_service", outReason: null, outSince: null },
      });
    } catch (error) {
      if (!isConflict(error)) throw error;
      const now = await readItem(ctx, input.itemId);
      const state = text(now.values.state) ?? "";
      throw new OpsCallError(
        "conflict",
        `The item is ${STATE_WORDS[state] ?? state}, not out of service`,
        {
          reason: "not_out_of_service",
          state,
        },
      );
    }
    return { itemId: input.itemId, state: "in_service" as const };
  },
});

export const retire = defineTool({
  description:
    "Retire an item for good (worn out, replaced, sold, lost), with why: it leaves the register's " +
    "usual list, is no longer listed for members, and cannot come back. Its faults and history " +
    "stay. A manager's (equipment:manage); the assistant, an MCP client or an automation may " +
    "ask, and it waits for a person to approve it.",
  input: z.object({ itemId: ids, reason }),
  output: z.object({ itemId: z.string(), state: z.literal("retired") }),
  risk: "destructive",
  permission: MANAGE,
  personApproves: true,
  recordAction: {
    object: ITEM,
    label: "Retire",
    idInput: "itemId",
    ask: {
      input: "reason",
      label: "Why is it retired?",
      options: [
        { value: "Worn out", label: "Worn out" },
        { value: "Replaced", label: "Replaced" },
        { value: "Sold or given away", label: "Sold or given away" },
        { value: "Lost or stolen", label: "Lost or stolen" },
      ],
    },
    hideWhen: { field: "state", values: ["retired"] },
  },
  async handler(input, ctx) {
    const now = await readItem(ctx, input.itemId);
    const state = text(now.values.state) ?? "";
    if (state === "retired") {
      // Said as the other tools say it; the host would refuse the move either way.
      throw new OpsCallError("conflict", "The item is already retired", {
        reason: "already_retired",
        state,
      });
    }
    const before = text(now.values.notes);
    // The day it was retired is the business's own (a morning in Sydney is still yesterday in UTC).
    const line = `Retired ${dateIn(new Date(), await businessZone(ctx))}: ${input.reason}`;
    try {
      // From the state just read (ADR 0437): a move made meanwhile is refused, never overwritten.
      await ctx.ops.call("record.update", {
        object: ITEM,
        id: input.itemId,
        from: state,
        values: {
          state: "retired",
          listForMembers: "not_listed",
          notes: before ? `${before}\n\n${line}` : line,
          // Not out of service any more: retired.
          outReason: null,
          outSince: null,
        },
      });
    } catch (error) {
      if (!isConflict(error)) throw error;
      throw new OpsCallError("conflict", "The item changed while it was being retired", {
        reason: "moved_meanwhile",
      });
    }
    return { itemId: input.itemId, state: "retired" as const };
  },
});

// --- Faults --------------------------------------------------------------------------------------

const TRIAGE_TO = {
  acknowledge: "acknowledged",
  fixed: "fixed",
  not_a_fault: "not_a_fault",
  duplicate: "duplicate",
} as const;

export const triage = defineTool({
  description:
    "Triage a fault: acknowledge it (seen, being dealt with), or close it as fixed, not a fault " +
    "or a duplicate, with why (what fixed it, or which report it repeats); closing as fixed " +
    "may name the repair that fixed it (maintenanceId). A manager's " +
    "(equipment:manage); the assistant, an MCP client or an automation may ask, and it waits " +
    "for a person to approve it. A closed fault stays closed. It does not put the item back in " +
    "service: that is putBack.",
  input: z.object({
    faultId: ids,
    action: z.enum(["acknowledge", "fixed", "not_a_fault", "duplicate"]),
    why: z
      .string()
      .trim()
      .min(3)
      .max(1000)
      .optional()
      .describe("Why it is closed. Needed to close one; optional to acknowledge"),
    maintenanceId: ids
      .optional()
      .describe("With fixed: the repair (a maintenance on the same item) that fixed it"),
  }),
  output: z.object({ faultId: z.string(), state: z.enum(FAULT_STATES) }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const fault = await ctx.ops.call<HostRecord>("record.get", {
      object: FAULT,
      id: input.faultId,
    });
    const from = text(fault.values.state) ?? "";
    const to = TRIAGE_TO[input.action];
    // Every close says why, in this call: a note left when it was acknowledged is on the fault
    // already and would meet the host's rule, so a close could otherwise say nothing.
    if (to !== "acknowledged" && !input.why) {
      throw new OpsCallError("invalid_input", "Say why the fault is closed", {
        reason: "why_required",
        field: "why",
      });
    }
    // The repair that fixed it: a maintenance on the same item, linked on the fault.
    if (input.maintenanceId !== undefined) {
      if (to !== "fixed") {
        throw new OpsCallError("invalid_input", "A repair is linked only when closing as fixed", {
          reason: "repair_only_with_fixed",
          field: "maintenanceId",
        });
      }
      const repair = await ctx.ops.call<HostRecord>("record.get", {
        object: "equipment.maintenance",
        id: input.maintenanceId,
      });
      if (text(repair.values.item) !== text(fault.values.item)) {
        throw new OpsCallError("invalid_input", "That maintenance is on another item", {
          reason: "repair_on_another_item",
          field: "maintenanceId",
        });
      }
    }
    // Which moves a fault may make, and that a close says why, are the host's (index.ts): a
    // closed fault, or a close without why, is refused by it and the refusal passed on.
    try {
      await ctx.ops.call("record.update", {
        object: FAULT,
        id: input.faultId,
        from,
        values: {
          state: to,
          ...(input.why ? { closedWhy: input.why } : {}),
          ...(input.maintenanceId ? { maintenance: input.maintenanceId } : {}),
        },
      });
    } catch (error) {
      if (!isConflict(error)) throw error;
      throw new OpsCallError("conflict", "The fault changed while it was being triaged", {
        reason: "moved_meanwhile",
      });
    }
    return { faultId: input.faultId, state: to };
  },
});

// --- Corrections ---------------------------------------------------------------------------------

export const correctFault = defineTool({
  description:
    "Correct a fault's report: how bad it is (safety_risk, not_working, worn) and what is wrong. " +
    "Once reported these are fixed for everyone else, so a safety risk is never quietly lowered; " +
    "a manager (equipment:manage) corrects them here. The assistant, an MCP client or an " +
    "automation may ask, and it waits for a person to approve it.",
  input: z
    .object({
      faultId: ids,
      severity: z.enum(SEVERITIES).optional(),
      description: z.string().trim().min(3).max(4000).optional(),
    })
    .refine((v) => v.severity !== undefined || v.description !== undefined, {
      message: "Give the severity, the description or both",
    }),
  output: z.object({
    faultId: z.string(),
    severity: z.enum(SEVERITIES).nullable(),
    description: z.string().nullable(),
  }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const fault = await ctx.ops.call<HostRecord>("record.get", {
      object: FAULT,
      id: input.faultId,
    });
    const state = text(fault.values.state) ?? "";
    if (state !== "reported" && state !== "acknowledged") {
      // A closed fault is the item's history, kept as it was closed.
      throw new OpsCallError("conflict", "The fault is closed: its report is kept as it was", {
        reason: "closed",
        state,
      });
    }
    const after = await ctx.ops.call<HostRecord>("record.update", {
      object: FAULT,
      id: input.faultId,
      // Only while it is still open as read (ADR 0865): a close landing first wins.
      while: state,
      values: {
        ...(input.severity ? { severity: input.severity } : {}),
        ...(input.description ? { description: input.description } : {}),
      },
    });
    return {
      faultId: input.faultId,
      severity: (text(after.values.severity) as (typeof SEVERITIES)[number] | null) ?? null,
      description: text(after.values.description),
    };
  },
});

export const correctOutReason = defineTool({
  description:
    "Correct why an item that is out of service must not be used. Only the tools that take it " +
    "out write the reason, so nobody can change it to 'fine now' while it is out; a manager " +
    "(equipment:manage) corrects it here. To put the item back, use putBack. The assistant, an " +
    "MCP client or an automation may ask, and it waits for a person to approve it.",
  input: z.object({ itemId: ids, reason }),
  output: z.object({ itemId: z.string(), outReason: z.string().nullable() }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const now = await readItem(ctx, input.itemId);
    const state = text(now.values.state) ?? "";
    if (state !== "out_of_service") {
      throw new OpsCallError(
        "conflict",
        `The item is ${STATE_WORDS[state] ?? state}, not out of service`,
        { reason: "not_out_of_service", state },
      );
    }
    const after = await ctx.ops.call<HostRecord>("record.update", {
      object: ITEM,
      id: input.itemId,
      // Only while it is still out of service (ADR 0865): a put-back landing first wins.
      while: "out_of_service",
      values: { outReason: input.reason },
    });
    return { itemId: input.itemId, outReason: text(after.values.outReason) };
  },
});

export const correctTag = defineTool({
  description:
    "Change an item's tag (the code on its sticker), when a sticker is replaced or was entered " +
    "wrong. Once an item is added its tag is changed only here, by a manager (equipment:manage), " +
    "and only while the item is in service: the sticker of a machine out of service stays with " +
    "it. The tag is unique in the register, whatever its case or spaces. The assistant, an MCP " +
    "client or an automation may ask, and it waits for a person to approve it.",
  input: z.object({ itemId: ids, tag: z.string().trim().min(1).max(100) }),
  output: z.object({ itemId: z.string(), tag: z.string().nullable() }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const after = await ctx.ops.call<HostRecord>("record.update", {
      object: ITEM,
      id: input.itemId,
      // Only while it is in service (ADR 0865): a take-out landing first wins.
      while: "in_service",
      values: { tag: input.tag },
    });
    return { itemId: input.itemId, tag: text(after.values.tag) };
  },
});

// --- Listed for members ---------------------------------------------------------------------------

export const setListed = defineTool({
  description:
    "List an item for members, or stop listing it: a listed item is in the members' Out of order " +
    "list while it is out of service (its name, category, location, state and since when, nothing " +
    "else), and members may report a fault on it. Not listed, members see nothing of it. Once an " +
    "item is added only a manager (equipment:manage) changes this, so nobody hides an item that " +
    "must not be used from members. A retired item is never listed. The assistant, an MCP client " +
    "or an automation may ask, and it waits for a person to approve it.",
  input: z.object({ itemId: ids, listed: z.boolean() }),
  output: z.object({ itemId: z.string(), listForMembers: z.enum(["listed", "not_listed"]) }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const now = await readItem(ctx, input.itemId);
    const state = text(now.values.state) ?? "";
    if (state === "retired" && input.listed) {
      throw new OpsCallError("conflict", "The item is retired: it is not listed for members", {
        reason: "retired",
        state,
      });
    }
    const value = input.listed ? "listed" : "not_listed";
    await ctx.ops.call<HostRecord>("record.update", {
      object: ITEM,
      id: input.itemId,
      // Only while it is in the state just read (ADR 0865): a retirement landing first wins.
      while: state,
      values: { listForMembers: value },
    });
    return { itemId: input.itemId, listForMembers: value as "listed" | "not_listed" };
  },
});

// --- A member's report (customer) -----------------------------------------------------------------

/** Who a member is, as the host says: the Person they are signed in as (ADR 0540). */
interface MemberShape {
  self: { personId: string };
}

const OPEN = ["reported", "acknowledged"];

/** A member's open report on an item, through their own records (my.list): the seam's rows only. */
async function memberOpenReport(ctx: ExtensionContext, itemId: string) {
  return (
    await ctx.ops.call<{ items: HostRecord[] }>("my.list", {
      object: FAULT,
      filter: {
        and: [
          { field: "item", op: "eq", value: itemId },
          { field: "state", op: "in", value: OPEN },
        ],
      },
      sort: { field: "createdAt", direction: "desc" },
      limit: 1,
    })
  ).items[0];
}

const memberReportOutput = z.object({
  faultId: z.string(),
  itemId: z.string(),
  alreadyReported: z
    .boolean()
    .describe(
      "You had already reported a problem with this item that staff have not closed: that report " +
        "stands, and no second one is made",
    ),
  state: z.enum(FAULT_STATES).nullable(),
  message: z.string(),
});

export const reportFaultAsMember = defineTool({
  description:
    "Report a problem with a piece of equipment, as a signed-in member: which item (one the " +
    "business lists for members), what is wrong and how bad (safety_risk, not_working, worn). " +
    "Do not describe an injury: tell a member of staff. The staff are told at once and look at " +
    "it; nothing is taken out of use by a member's report. One open report per member per item: " +
    "reporting the same item again while staff have not closed the first answers with it " +
    "(alreadyReported). An item that is not listed, or not there, is not found. Your reports and " +
    "their state are in My reports (my.list of equipment.fault).",
  input: z.object({
    itemId: ids,
    description: z.string().trim().min(3).max(2000),
    severity: z.enum(SEVERITIES),
  }),
  output: memberReportOutput,
  risk: "write",
  audiences: ["customer"],
  // The fields the report sets beyond whose it is (which the host sets to the caller): what it is
  // about and says, read-only to everyone else once made, and the key that makes it once.
  customerFields: { [FAULT]: ["item", "description", "severity", "reportKey"] },
  async handler(input, ctx) {
    const answer = (fault: HostRecord, again: boolean) => {
      const state = (text(fault.values.state) as (typeof FAULT_STATES)[number] | null) ?? null;
      return {
        faultId: fault.id,
        itemId: input.itemId,
        alreadyReported: again,
        state,
        message: again
          ? "You have already reported a problem with this item. The staff have it."
          : "Thanks: the staff have been told.",
      };
    };
    const earlier = await memberOpenReport(ctx, input.itemId);
    if (earlier) return answer(earlier, true);
    // Whose it is comes from the host (the caller's own Person), never from the input. The key
    // holds one open report per member per item, also when two calls make it at once.
    const { self } = await ctx.ops.call<MemberShape>("me.family", {});
    const reportKey = `m:${self.personId}:${input.itemId}`;
    try {
      // The host sets the reporter to the caller, and refuses an item the member cannot read (not
      // listed, retired or not there) as not found (ADR 0447).
      const made = await ctx.ops.call<HostRecord>("my.create", {
        object: FAULT,
        values: {
          item: input.itemId,
          description: input.description,
          severity: input.severity,
          reportKey,
        },
      });
      return answer(made, false);
    } catch (error) {
      const raced = isConflict(error) ? await memberOpenReport(ctx, input.itemId) : undefined;
      if (raced) return answer(raced, true);
      throw error;
    }
  },
});

// --- Service plans and maintenance (step 4) ------------------------------------------------------
// A service plan makes its maintenance ahead on fixed dates (`recurring`, ADR 0860); a maintenance
// is one dated piece of work on one item. Finishing one is a move only these tools make: its
// person's own (finishMaintenance) or a manager's for anyone (finishMaintenanceFor), and the host
// refuses it while an inspection's checklist is not done (`requiredFor`, ADR 0861).

export const PLAN = "equipment.plan";
export const MAINTENANCE = "equipment.maintenance";
export const WORK = "equipment:work";

const OUTCOMES = ["passed", "passed_with_faults", "failed"] as const;
const MAINTENANCE_WORDS: Record<string, string> = {
  due: "due",
  done: "done",
  missed: "missed",
  cancelled: "cancelled",
};

export const MY_MAINTENANCE_LIMIT = 100;

const maintenanceRow = z.object({
  id: z.string(),
  title: z.string().nullable(),
  itemId: z.string().nullable(),
  kind: z.string().nullable(),
  state: z.string(),
  startsAt: z.string().nullable().describe("ISO 8601, UTC: show it in `zone`"),
  dueBy: z.string().nullable().describe("ISO 8601, UTC: show it in `zone`"),
  dueOn: z.string().nullable().describe("The day it is due by, in `zone` (YYYY-MM-DD)"),
  overdue: z.boolean().describe("Still due after its due-by time"),
  assignee: z.string().nullable(),
  hasChecklist: z.boolean(),
  outcome: z.string().nullable(),
  cost: z.number().nullable(),
  reference: z.string().nullable(),
  notes: z.string().nullable(),
  zone: z.string(),
});

/** A maintenance as the read tools answer it; its days are the record's zone's, else the business's. */
function maintenanceOf(record: HostRecord, businessZoneName: string, now: number) {
  const v = record.values;
  const zone = text(v.zone) ?? businessZoneName;
  const dueBy = text(v.dueBy);
  const state = text(v.state) ?? "due";
  return {
    id: record.id,
    title: record.title ?? text(v.title),
    itemId: text(v.item),
    kind: text(v.kind),
    state,
    startsAt: text(v.startsAt),
    dueBy,
    dueOn: dueBy ? dateIn(dueBy, zone) || null : null,
    overdue: state === "due" && dueBy !== null && Date.parse(dueBy) < now,
    assignee: text(v.assignee),
    hasChecklist: text(v.checklist) !== null,
    outcome: text(v.outcome),
    cost: num(v.cost),
    reference: text(v.reference),
    notes: text(v.notes),
    zone,
  };
}

async function readMaintenance(ctx: ExtensionContext, id: string): Promise<HostRecord> {
  return ctx.ops.call<HostRecord>("record.get", { object: MAINTENANCE, id });
}

export const myMaintenance = defineTool({
  description:
    "The maintenance assigned to you that is still due (services, inspections, safety tests and " +
    "repairs), soonest first, each with its item, when it is due by and whether it is overdue " +
    "or carries a checklist. At most 100.",
  input: z.object({}),
  output: z.object({ items: z.array(maintenanceRow), truncated: z.boolean() }),
  risk: "read",
  permission: WORK,
  async handler(_input, ctx) {
    const staff = staffOf(ctx);
    if (!staff) return { items: [], truncated: false };
    const { items } = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: MAINTENANCE,
      filter: {
        and: [
          { field: "assignee", op: "eq", value: staff.userId },
          { field: "state", op: "eq", value: "due" },
        ],
      },
      sort: { field: "dueBy", direction: "asc" },
      limit: MY_MAINTENANCE_LIMIT + 1,
    });
    const zone = await businessZone(ctx);
    const now = Date.now();
    return {
      items: items.slice(0, MY_MAINTENANCE_LIMIT).map((r) => maintenanceOf(r, zone, now)),
      truncated: items.length > MY_MAINTENANCE_LIMIT,
    };
  },
});

export const maintenance = defineTool({
  description:
    "One maintenance: its item, kind, window, who does it, its state, and once finished its " +
    "outcome, cost, the supplier's reference and notes. How an inspection's checklist went is " +
    "not here (inspection).",
  input: z.object({ maintenanceId: ids }),
  output: maintenanceRow,
  risk: "read",
  permission: WORK,
  async handler(input, ctx) {
    const record = await readMaintenance(ctx, input.maintenanceId);
    return maintenanceOf(record, await businessZone(ctx), Date.now());
  },
});

const finishInput = {
  maintenanceId: ids,
  outcome: z
    .enum(OUTCOMES)
    .describe("How it went. Report each problem found as a fault (reportFault)."),
  cost: z.number().min(0).max(100_000_000).optional().describe("In the base currency"),
  reference: z.string().trim().max(200).optional().describe("The supplier's invoice number"),
  notes: z.string().trim().max(5000).optional(),
};
const finishOutput = z.object({
  maintenanceId: z.string(),
  state: z.literal("done"),
  outcome: z.enum(OUTCOMES),
});

/** The move to done, from due only; the host refuses it while an inspection's checklist is not done. */
async function finish(
  ctx: ExtensionContext,
  input: {
    maintenanceId: string;
    outcome: (typeof OUTCOMES)[number];
    cost?: number;
    reference?: string;
    notes?: string;
  },
) {
  try {
    await ctx.ops.call("record.update", {
      object: MAINTENANCE,
      id: input.maintenanceId,
      from: "due",
      values: {
        state: "done",
        // Asked for in this call, whatever the record already holds.
        outcome: input.outcome,
        ...(input.cost !== undefined ? { cost: input.cost } : {}),
        ...(input.reference !== undefined ? { reference: input.reference } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });
  } catch (error) {
    if (!isConflict(error)) throw error;
    const now = await readMaintenance(ctx, input.maintenanceId);
    const state = text(now.values.state) ?? "";
    if (state === "due") throw error;
    throw new OpsCallError(
      "conflict",
      `The maintenance is ${MAINTENANCE_WORDS[state] ?? state}, not due`,
      { reason: "not_due", state },
    );
  }
  return {
    maintenanceId: input.maintenanceId,
    state: "done" as const,
    outcome: input.outcome,
  };
}

export const finishMaintenance = defineTool({
  description:
    "Finish a maintenance assigned to you: how it went (passed, passed with faults, failed), and " +
    "its cost, the supplier's reference and notes if any. Only while it is due. An inspection " +
    "is refused until its checklist is marked done (inspectionDone). Report each problem found " +
    "as a fault. A person's act: the assistant or an automation may ask, and it waits for a " +
    "person to approve it.",
  input: z.object(finishInput),
  output: finishOutput,
  risk: "write",
  permission: WORK,
  personApproves: true,
  async handler(input, ctx) {
    const staff = staffOf(ctx);
    const record = await readMaintenance(ctx, input.maintenanceId);
    if (!staff || text(record.values.assignee) !== staff.userId) {
      throw new OpsCallError(
        "forbidden",
        "This maintenance is not assigned to you. A manager finishes it for someone else.",
        { reason: "not_assignee" },
      );
    }
    return finish(ctx, input);
  },
});

export const finishMaintenanceFor = defineTool({
  description:
    "Finish any maintenance, whoever it is assigned to (a supplier's technician did it, or its " +
    "person is away): how it went, its cost, the supplier's reference and notes. A manager's " +
    "(equipment:manage). Only while it is due; an inspection is refused until its checklist is " +
    "marked done. The assistant or an automation may ask, and it waits for a person to approve.",
  input: z.object(finishInput),
  output: finishOutput,
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  recordAction: {
    object: MAINTENANCE,
    label: "Finish",
    idInput: "maintenanceId",
    ask: {
      input: "outcome",
      label: "How did it go?",
      options: [
        { value: "passed", label: "Passed" },
        { value: "passed_with_faults", label: "Passed with faults" },
        { value: "failed", label: "Failed" },
      ],
    },
    hideWhen: { field: "state", values: ["done", "missed", "cancelled"] },
  },
  handler: (input, ctx) => finish(ctx, input),
});

export const closeMaintenance = defineTool({
  description:
    "Close a maintenance that is still due without it being done: missed (it did not happen in " +
    "time) or cancelled (it is not needed). A manager's (equipment:manage). The plan's next " +
    "date does not move. The assistant or an automation may ask, and it waits for a person to " +
    "approve it.",
  input: z.object({
    maintenanceId: ids,
    as: z.enum(["missed", "cancelled"]),
    why: z.string().trim().min(3).max(500),
  }),
  output: z.object({ maintenanceId: z.string(), state: z.enum(["missed", "cancelled"]) }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const record = await readMaintenance(ctx, input.maintenanceId);
    const state = text(record.values.state) ?? "";
    if (state !== "due") {
      throw new OpsCallError(
        "conflict",
        `The maintenance is ${MAINTENANCE_WORDS[state] ?? state}, not due`,
        { reason: "not_due", state },
      );
    }
    const before = text(record.values.notes);
    const word = input.as === "missed" ? "Missed" : "Cancelled";
    const line = `${word} ${dateIn(new Date(), await businessZone(ctx))}: ${input.why}`;
    try {
      await ctx.ops.call("record.update", {
        object: MAINTENANCE,
        id: input.maintenanceId,
        from: "due",
        values: { state: input.as, notes: before ? `${before}\n\n${line}` : line },
      });
    } catch (error) {
      if (!isConflict(error)) throw error;
      throw new OpsCallError("conflict", "The maintenance changed while it was being closed", {
        reason: "moved_meanwhile",
      });
    }
    return { maintenanceId: input.maintenanceId, state: input.as };
  },
});

// --- Inspections (step 4): the checklist a maintenance carries (ADRs 0650, 0861) -------------------
// Who ticks, the window, a done run never changing and who reads a run are the host's (the
// maintenance's `checklists` declaration: its assignee, and whoever holds equipment:manage). Every
// one of these is a person's own at the screen: an assistant never ticks or reads how one went.

const maintenanceRef = { maintenanceId: ids };
const refOf = (input: { maintenanceId: string }) => ({
  object: MAINTENANCE,
  id: input.maintenanceId,
});
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");

export const inspection = defineTool({
  description:
    "An inspection's checklist and how it is going: each step, its tick (who ticked it, and for " +
    "whom), what was missed, and corrections; before it opens, its steps. Its person and the " +
    "equipment managers only; `canTick` says whether you may tick it now. A person's own read.",
  input: z.object(maintenanceRef),
  output: z.object({}).passthrough(),
  risk: "read",
  permission: WORK,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("checklist.forRecord", refOf(input))) as never,
});

export const tick = defineTool({
  description:
    "Tick one step of your inspection's checklist: done (with a note where the step asks for " +
    "one), not done (with why), or clear your tick. Every tick is kept; the latest counts. From " +
    "when the maintenance starts until 2 hours after it is due by. An equipment manager may " +
    "tick someone's for them, saying why (forWhy): it is kept as ticked by them for that " +
    "person. A person's own act.",
  input: z.object({
    ...maintenanceRef,
    step: z.number().int().min(0).max(49),
    state: z.enum(["done", "not_done", "clear"]),
    note: z.string().trim().max(1000).optional(),
    why: z.string().trim().max(500).optional(),
    forWhy: z.string().trim().max(500).optional(),
  }),
  output: z.object({}).passthrough(),
  risk: "write",
  permission: WORK,
  humanOnly: true,
  redact: ["note", "why", "forWhy"],
  handler: async ({ maintenanceId, ...rest }, ctx) =>
    (await ctx.ops.call("checklist.tick", { ...refOf({ maintenanceId }), ...rest })) as never,
});

export const inspectionDone = defineTool({
  description:
    "Mark your inspection's checklist done, once every required step is ticked. Done is final: " +
    "it never changes again. Then finish the maintenance with how it went (finishMaintenance). " +
    "An equipment manager may mark someone's done for them, saying why. A person's own act.",
  input: z.object({ ...maintenanceRef, forWhy: z.string().trim().max(500).optional() }),
  output: z.object({ run: z.string(), state: z.literal("done") }),
  risk: "write",
  permission: WORK,
  humanOnly: true,
  redact: ["forWhy"],
  handler: async ({ maintenanceId, ...rest }, ctx) =>
    (await ctx.ops.call("checklist.complete", { ...refOf({ maintenanceId }), ...rest })) as never,
});

export const inspectionRuns = defineTool({
  description:
    "How inspections went, by checklist and date: every run from `from` to `to` (local dates, " +
    "at most 62 days), with its maintenance, its person, whether it is open, done, missed or " +
    "cancelled, the steps ticked, those missed, and ticks made for the person by someone else. " +
    "The equipment managers, a person only.",
  input: z.object({ from: localDate, to: localDate, template: ids.optional() }),
  output: z.object({}).passthrough(),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  handler: async (input, ctx) => (await ctx.ops.call("checklist.runs", input)) as never,
});

export const inspectionCorrect = defineTool({
  description:
    "Add a correction beside a closed inspection checklist (done, missed or cancelled): a note " +
    "kept with it, never a change to its ticks. The equipment managers, a person only.",
  input: z.object({ run: ids, text: z.string().trim().min(1).max(1000) }),
  output: z.object({ id: z.string(), run: z.string() }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  redact: ["text"],
  handler: async (input, ctx) => (await ctx.ops.call("checklist.correct", input)) as never,
});

// --- Costs (step 4, decision 8) ------------------------------------------------------------------

export const COSTS_LIMIT = 200;

/** A total in the base currency, rounded once to cents, half up. */
const money = (value: unknown): number => Math.round(Number(value ?? 0) * 100 + 1e-9) / 100;

export const costs = defineTool({
  description:
    "What maintenance has cost, per item, for finished maintenance due from `from` to `to` " +
    "(dates, both included; without them, everything): each item with its purchase cost, how " +
    "many were done and their total cost, the most costly first. Narrow it to one item or one " +
    "supplier. Costs are recorded, never paid. Read-only; every staff member's (decision 8).",
  input: z.object({
    from: localDate.optional(),
    to: localDate.optional(),
    itemId: ids.optional(),
    supplierId: ids.optional(),
  }),
  output: z.object({
    items: z.array(
      z.object({
        itemId: z.string(),
        name: z.string().nullable(),
        tag: z.string().nullable(),
        purchaseCost: z.number().nullable(),
        maintenanceDone: z.number(),
        maintenanceCost: z.number(),
      }),
    ),
    total: z.number().describe("The maintenance cost of the items listed"),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: REPORT,
  async handler(input, ctx) {
    const where = ["m.state = 'done'", "m.cost IS NOT NULL"];
    const params: unknown[] = [];
    if (input.from) {
      where.push("m.due_by >= ?");
      params.push(`${input.from}T00:00:00.000Z`);
    }
    if (input.to) {
      where.push("m.due_by <= ?");
      params.push(`${input.to}T23:59:59.999Z`);
    }
    if (input.itemId) {
      where.push("m.item = ?");
      params.push(input.itemId);
    }
    if (input.supplierId) {
      where.push("m.supplier = ?");
      params.push(input.supplierId);
    }
    // One statement whatever the size of the register.
    const result = await ctx.ops.call<{ rows: Record<string, unknown>[]; truncated: boolean }>(
      "query.sql",
      {
        sql:
          "SELECT i.id AS id, i.name AS name, i.tag AS tag, i.cost AS purchase_cost, " +
          "count(*) AS done, sum(m.cost) AS cost " +
          "FROM rec_x_equipment_maintenance m " +
          "JOIN rec_x_equipment_item i ON i.id = m.item " +
          `WHERE ${where.join(" AND ")} ` +
          "GROUP BY i.id, i.name, i.tag, i.cost ORDER BY sum(m.cost) DESC, i.name ASC, i.id ASC",
        params,
        maxRows: COSTS_LIMIT,
      },
    );
    const items = result.rows.slice(0, COSTS_LIMIT).map((row) => ({
      itemId: String(row.id),
      name: text(row.name),
      tag: text(row.tag),
      purchaseCost: num(row.purchase_cost),
      maintenanceDone: Number(row.done ?? 0),
      maintenanceCost: money(row.cost),
    }));
    return {
      items,
      total: money(items.reduce((sum, row) => sum + row.maintenanceCost, 0)),
      truncated: result.truncated === true,
    };
  },
});
