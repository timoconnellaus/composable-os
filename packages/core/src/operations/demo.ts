// Demo data (Settings → Your business → General, "Load the demo gym"): a dataset of fictional
// records (packages/demo-data) loaded through the host's own operations, as the admin who pressed
// Load, so every behaviour, allowance and audit row is real. A dataset is thousands of calls, more
// than one request may make, so a load is a job: `demo.step` runs a budget of its steps and the
// page calls it again until it says done. `demo.clear` removes what it made, and nothing else.
//
// - Refused unless the client is known not to be live (carried-clock.ts: a staging client of a
//   host of many clients, or local development): demo data is for staging and development.
// - Refused on a client that already holds more than a handful of people unless confirmed.
// - Idempotent: every record a step made is kept in core_demo_records by the step's key, so a
//   re-run (Load pressed again, a step retried) makes nothing twice; a dataset's records keep
//   their import keys too (`record.import`).
// - History happens on its day: a step may run at a carried clock (ADR 1060, carried-clock.ts),
//   so a booking eight weeks ago is made the day before its class and ticked during it, by the
//   packs' own tools; every audit row keeps the real time beside it.
//
// The job's own bookkeeping (which steps ran, what they made) is written as each step commits,
// not with this operation's batch at its end: a step's records are committed by its own nested
// call, and a job cut off mid-run must still know them.
import {
  DEMO_DATASETS,
  DEMO_SEED,
  type DemoDataset,
  type DemoStep,
  demoDataset,
  isFind,
  isMe,
  isRef,
} from "@composable-os/demo-data";
import { z } from "zod";
import { onTestEnvironment } from "../carried-clock.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PendingApprovalError,
  ValidationError,
} from "../errors.ts";
import { defineOperation, type HandlerContext, type NestedInvocation } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDay } from "../time/local.ts";
import { SYSTEM_USER } from "../users.ts";

/** More people than this on a client, not made by a demo, and a load asks to be confirmed. */
export const DEMO_BUSY_PEOPLE = 20;
/** How long one `demo.step` runs steps before it answers (the page calls again). */
const STEP_BUDGET_MS = 15_000;
/** At most this many steps in one call. */
const STEP_MAX = 200;

const datasetKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,39}$/)
  .describe("The dataset (`gym`)");

class MissingRef extends Error {}

type Made = Map<string, { object: string; id: string }>;

async function madeOf(ctx: HandlerContext, dataset: string): Promise<Made> {
  const rows = await ctx.db
    .selectFrom("core_demo_records")
    .select(["step_key", "object_type", "record_id"])
    .where("dataset", "=", dataset)
    .execute();
  return new Map(rows.map((r) => [r.step_key, { object: r.object_type, id: r.record_id }]));
}

/** The job's bookkeeping, committed now (see the header). */
async function track(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  key: string,
  object: string,
  id: string,
): Promise<void> {
  if (made.has(key)) return;
  await ctx.db
    .insertInto("core_demo_records")
    .values({
      dataset,
      step_key: key,
      object_type: object,
      record_id: id,
      position: made.size,
      created_at: ctx.now,
    })
    .onConflict((oc) => oc.doNothing())
    .execute();
  made.set(key, { object, id });
}

/** A step's input with every reference replaced by the id it names. */
async function resolve(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  value: unknown,
): Promise<unknown> {
  if (isMe(value)) return ctx.user.id;
  if (isRef(value)) {
    const hit = made.get(value.$ref);
    if (!hit) throw new MissingRef(value.$ref);
    return hit.id;
  }
  if (isFind(value)) {
    const { key, object, where } = value.$find;
    const hit = made.get(key);
    if (hit) return hit.id;
    const filter = {
      and: await Promise.all(
        Object.entries(where).map(async ([field, v]) => ({
          field,
          op: "eq",
          value: await resolve(ctx, dataset, made, v),
        })),
      ),
    };
    const page = (await ctx.pipeline.invoke(
      "record.list",
      { object, filter, limit: 1 },
      { actor: ctx.actor, user: ctx.user, origin: ctx.origin },
    )) as { items: { id: string }[] };
    const id = page.items[0]?.id;
    if (!id) throw new MissingRef(key);
    await track(ctx, dataset, made, key, object, id);
    return id;
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const v of value) out.push(await resolve(ctx, dataset, made, v));
    return out;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = await resolve(ctx, dataset, made, v);
    return out;
  }
  return value;
}

/** Runs one step through the pipeline and keeps what it made. */
async function runStep(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  step: DemoStep,
): Promise<void> {
  if (made.has(step.key)) return;
  let input: unknown;
  try {
    input = await resolve(ctx, dataset, made, step.input);
  } catch (error) {
    // A step about a record a tolerated refusal never made (a booking a full class refused).
    if (error instanceof MissingRef && step.tolerate) return;
    throw error;
  }
  const at = step.at;
  const nested: NestedInvocation =
    step.actor === "host"
      ? { actor: "automation", user: SYSTEM_USER, origin: { ...ctx.origin, surface: "system" } }
      : step.actor === "assistant"
        ? {
            actor: "assistant",
            user: ctx.user,
            origin: { ...ctx.origin, surface: "assistant" },
            reason: step.reason,
          }
        : { actor: ctx.actor, user: ctx.user, origin: ctx.origin };
  if (at) nested.carriedAt = at;
  let out: Record<string, unknown>;
  try {
    out = (await ctx.pipeline.invoke(step.op, input, nested)) as Record<string, unknown>;
  } catch (error) {
    // An assistant's change that waits for a person: what the step was for.
    if (step.actor === "assistant" && error instanceof PendingApprovalError) {
      await track(ctx, dataset, made, step.key, "approval", error.pending.changeSetId);
      return;
    }
    throw error;
  }
  if (typeof out?.result === "string" && out.result !== "booked" && out.result !== "waiting") {
    if (step.tolerate?.includes(out.result)) return;
  }
  if (step.op === "record.import") {
    const results = (out.results ?? []) as {
      key: string;
      id: string | null;
      outcome: string;
      problems: string[];
    }[];
    for (const r of results) {
      if (r.outcome === "invalid" || r.outcome === "conflict") {
        if (r.outcome === "invalid" && step.tolerate?.includes("invalid")) continue;
        throw new ValidationError(`${r.key}: ${r.problems.join("; ") || r.outcome}`);
      }
      if (r.id && step.makes) await track(ctx, dataset, made, r.key, step.makes.object, r.id);
    }
    return;
  }
  if (!step.makes) return;
  const id = out[step.makes.idField ?? "id"];
  if (typeof id === "string") await track(ctx, dataset, made, step.key, step.makes.object, id);
}

const jobOut = z.object({
  dataset: z.string(),
  label: z.string(),
  summary: z.string(),
  /** none: never loaded; loading: started, steps left; loaded: every step ran. */
  state: z.enum(["none", "loading", "loaded"]),
  done: z.number().int(),
  total: z.number().int(),
  /** Records it made so far (what Clear removes). */
  records: z.number().int(),
  /** Why the last step stopped the load, when one did: Load again retries it. */
  error: z.string().nullable(),
  /** Once loaded: what the dataset leaves empty and why, in the admin's words. */
  gaps: z.array(z.string()),
});

async function jobState(ctx: HandlerContext, key: string): Promise<z.infer<typeof jobOut>> {
  const dataset = demoDataset(key);
  if (!dataset) throw new NotFoundError("demo dataset", key);
  const [job, count] = await Promise.all([
    ctx.db.selectFrom("core_demo_job").selectAll().where("dataset", "=", key).executeTakeFirst(),
    ctx.db
      .selectFrom("core_demo_records")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("dataset", "=", key)
      .executeTakeFirst(),
  ]);
  return {
    dataset: key,
    label: dataset.label,
    summary: dataset.summary,
    state: !job ? "none" : job.finished_at ? "loaded" : "loading",
    done: job?.cursor ?? 0,
    total: job?.total ?? 0,
    records: Number(count?.n ?? 0),
    error: job?.error ?? null,
    gaps: job?.finished_at ? dataset.gaps : [],
  };
}

/** People on the client a demo did not make. */
async function othersPeople(ctx: HandlerContext): Promise<number> {
  const row = await ctx.db
    .selectFrom("core_person")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("deleted_at", "is", null)
    .where(({ not, exists, selectFrom }) =>
      not(
        exists(
          selectFrom("core_demo_records")
            .select("record_id")
            .whereRef("core_demo_records.record_id", "=", "core_person.id"),
        ),
      ),
    )
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

export const demoStatus = defineOperation({
  name: "demo.status",
  description:
    "The demo datasets this host can load (the demo gym) and how far each has got: none, " +
    "loading (steps done of the total) or loaded, with how many records it made. Also whether " +
    "this client may load one: never on a live client, and only with confirm on a client that " +
    "already holds more than a handful of people. Read-only.",
  input: z.object({}),
  output: z.object({
    datasets: z.array(jobOut),
    /** Why a load is refused here, or null. */
    refused: z.enum(["live"]).nullable(),
    /** People on the client that no demo made: more than DEMO_BUSY_PEOPLE asks for confirm. */
    people: z.number().int(),
    busyAt: z.number().int(),
  }),
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    return {
      datasets: await Promise.all(Object.keys(DEMO_DATASETS).map((key) => jobState(ctx, key))),
      refused: !onTestEnvironment() ? ("live" as const) : null,
      people: await othersPeople(ctx),
      busyAt: DEMO_BUSY_PEOPLE,
    };
  },
});

export const demoStep = defineOperation({
  name: "demo.step",
  description:
    "Load a demo dataset (the demo gym) a part at a time: runs its next steps through the " +
    "host's own operations, as you, for up to about 15 seconds, and says how far it has got; " +
    "call again until it says loaded. Every record it makes is kept so Clear removes exactly " +
    "those. Refused on a live client, and on a client already holding more than a handful of " +
    "people unless confirm. Human admins only.",
  input: z.object({
    dataset: datasetKey,
    confirm: z
      .boolean()
      .default(false)
      .describe("This client already holds people: load the demo beside them anyway"),
  }),
  output: jobOut,
  permission: "settings:manage",
  risk: "bulk-write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const dataset = demoDataset(input.dataset);
    if (!dataset) throw new NotFoundError("demo dataset", input.dataset);
    if (!onTestEnvironment()) {
      throw new ForbiddenError(
        "Demo data is loaded only on a test environment (a staging client, or local development), never on a live one.",
      );
    }
    let job = await ctx.db
      .selectFrom("core_demo_job")
      .selectAll()
      .where("dataset", "=", dataset.key)
      .executeTakeFirst();
    if (!job) {
      const people = await othersPeople(ctx);
      if (people > DEMO_BUSY_PEOPLE && !input.confirm) {
        throw new ConflictError(
          `This client already holds ${people} people: confirm to load the demo beside them.`,
        );
      }
      const general = await loadGeneralSettings(ctx.db);
      const start = {
        dataset: dataset.key,
        anchor: localDay(ctx.now, general.timezone).date,
        timezone: general.timezone,
        currency: general.baseCurrency,
        seed: DEMO_SEED,
        cursor: 0,
        total: 0,
        started_by: ctx.user.id,
        started_at: ctx.now,
        finished_at: null,
        error: null,
      };
      start.total = dataset.steps(optionsOf(start)).length;
      await ctx.db.insertInto("core_demo_job").values(start).execute();
      job = start;
    }
    if (job.finished_at) return jobState(ctx, dataset.key);
    const steps = dataset.steps(optionsOf(job));
    const made = await madeOf(ctx, dataset.key);
    const until = Date.now() + STEP_BUDGET_MS;
    let cursor = job.cursor;
    let error: string | null = null;
    for (let n = 0; cursor < steps.length && n < STEP_MAX && Date.now() < until; n++) {
      const step = steps[cursor] as DemoStep;
      try {
        await runStep(ctx, dataset.key, made, step);
      } catch (e) {
        error = `${step.key}: ${e instanceof Error ? e.message : String(e)}`;
        break;
      }
      cursor += 1;
      await ctx.db
        .updateTable("core_demo_job")
        .set({ cursor })
        .where("dataset", "=", dataset.key)
        .execute();
    }
    await ctx.db
      .updateTable("core_demo_job")
      .set({ error, finished_at: cursor >= steps.length ? ctx.now : null })
      .where("dataset", "=", dataset.key)
      .execute();
    return jobState(ctx, dataset.key);
  },
});

function optionsOf(job: { anchor: string; timezone: string; currency: string; seed: number }) {
  return { anchor: job.anchor, timeZone: job.timezone, currency: job.currency, seed: job.seed };
}

/** How each kind of record a demo made is removed: through the host's own operations. */
async function removeOne(
  ctx: HandlerContext,
  dataset: DemoDataset,
  object: string,
  id: string,
): Promise<void> {
  const nested = { actor: ctx.actor, user: ctx.user, origin: ctx.origin };
  // A record that still holds something (a place) is freed first, as staff would.
  for (const rule of dataset.release?.[object] ?? []) {
    const record = (await ctx.pipeline.invoke("record.get", { object, id }, nested)) as {
      values: Record<string, unknown>;
    };
    const value = record.values[rule.field];
    if (typeof value !== "string" || !rule.from.includes(value)) continue;
    if (rule.call) {
      const input = Object.fromEntries(
        Object.entries(rule.call.input).map(([k, v]) => [k, v === "$id" ? id : v]),
      );
      await ctx.pipeline.invoke(rule.call.op, input, nested);
    } else if (rule.to) {
      await ctx.pipeline.invoke(
        "record.update",
        { object, id, values: { [rule.field]: rule.to } },
        nested,
      );
    }
  }
  if (object === "person") await ctx.pipeline.invoke("person.erase", { id }, nested);
  else if (object === "organisation")
    await ctx.pipeline.invoke("organisation.erase", { id }, nested);
  else if (object === "task") await ctx.pipeline.invoke("task.delete", { id }, nested);
  else if (object === "activity") await ctx.pipeline.invoke("activity.delete", { id }, nested);
  else if (object === "approval") {
    // Rejected, unless a person already decided it (then nothing waits to be removed).
    const set = (await ctx.pipeline
      .invoke("approval.get", { changeSetId: id }, nested)
      .catch(() => null)) as { status?: string } | null;
    if (set?.status !== "awaiting_review") return;
    await ctx.pipeline.invoke(
      "approval.reject",
      { changeSetId: id, note: "Demo data cleared" },
      nested,
    );
  } else if (object === "checklist") {
    // A checklist is retired, not deleted: its runs are history.
    const list = (await ctx.pipeline.invoke("checklist.get", { id }, nested)) as {
      name: string;
      steps: { text: string; required: boolean; note: boolean }[];
    };
    await ctx.pipeline.invoke(
      "checklist.save",
      { id, name: list.name, steps: list.steps, active: false, schedule: null },
      nested,
    );
  } else if (object.includes("."))
    await ctx.pipeline.invoke("record.delete", { object, id }, nested);
  else throw new ValidationError(`No way to remove a demo's ${object}`);
}

export const demoClear = defineOperation({
  name: "demo.clear",
  description:
    "Remove a demo dataset: every record it made (and nothing else), newest first, through the " +
    "host's own deletes, a part at a time; call again until it says none. Human admins only.",
  input: z.object({ dataset: datasetKey }),
  output: jobOut.extend({ failed: z.array(z.string()) }),
  permission: "settings:manage",
  risk: "destructive",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const dataset = demoDataset(input.dataset);
    if (!dataset) throw new NotFoundError("demo dataset", input.dataset);
    // Its people first: erasing a person takes what is theirs with them (their bookings, passes,
    // logged sets), which the host keeps as history and would not let go one by one. Then the
    // rest, newest first, so nothing is removed before what points at it.
    const rows = await ctx.db
      .selectFrom("core_demo_records")
      .selectAll()
      .where("dataset", "=", dataset.key)
      .orderBy((eb) => eb.case().when("object_type", "=", "person").then(0).else(1).end())
      .orderBy("position", "desc")
      .limit(STEP_MAX)
      .execute();
    const until = Date.now() + STEP_BUDGET_MS;
    const failed: string[] = [];
    for (const row of rows) {
      if (Date.now() > until) break;
      const live = await stillThere(ctx, row.object_type, row.record_id);
      if (live) {
        try {
          await removeOne(ctx, dataset, row.object_type, row.record_id);
        } catch (e) {
          failed.push(`${row.step_key}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      // Its import key goes with it, so a later load makes it again.
      await ctx.db
        .deleteFrom("core_import_key")
        .where("object_type", "=", row.object_type)
        .where("import_key", "=", row.step_key)
        .execute();
      await ctx.db
        .deleteFrom("core_demo_records")
        .where("dataset", "=", row.dataset)
        .where("step_key", "=", row.step_key)
        .execute();
    }
    const left = await ctx.db
      .selectFrom("core_demo_records")
      .select("step_key")
      .where("dataset", "=", dataset.key)
      .limit(1)
      .executeTakeFirst();
    if (!left) {
      await ctx.db.deleteFrom("core_demo_job").where("dataset", "=", dataset.key).execute();
    }
    return { ...(await jobState(ctx, dataset.key)), failed };
  },
});

/** Whether a record is still there to remove (a person erased with another, a deleted record). */
async function stillThere(ctx: HandlerContext, object: string, id: string): Promise<boolean> {
  // A waiting change and a checklist: their removal says itself whether there was anything.
  if (object === "approval" || object === "checklist") return true;
  const table =
    object === "person"
      ? "core_person"
      : object === "organisation"
        ? "core_organisation"
        : object === "task"
          ? "core_task"
          : object === "activity"
            ? "core_activity"
            : null;
  if (table) {
    const row = await ctx.db
      .selectFrom(table)
      .select(["id", "deleted_at"])
      .where("id", "=", id)
      .executeTakeFirst();
    return Boolean(row) && (object === "person" || object === "organisation" || !row?.deleted_at);
  }
  try {
    const record = (await ctx.pipeline.invoke(
      "record.get",
      { object, id },
      { actor: ctx.actor, user: ctx.user, origin: ctx.origin },
    )) as { deletedAt?: string | null } | null;
    return Boolean(record) && !record?.deletedAt;
  } catch {
    return false;
  }
}

export const demoOperations = [demoStatus, demoStep, demoClear] as const;
