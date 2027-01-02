// Demo data (Settings → Your business → General, "Load the demo gym"): a dataset of fictional
// records (the product's own, `products/<id>/demo/`, in the build's catalogue; the framework is
// packages/demo-data) loaded through the host's own operations, as the admin who pressed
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
// - On top of setup (stage 91 Part G, ADR 1160): a client is offered its product's dataset only,
//   and a step names a set-up record the product's setup made with `{ $setup: key }`, read from
//   the client's setup ledger (`core_product_setup`) and kept as used, never made, so Clear leaves
//   it. Where setup made nothing (a business already running when the entry shipped, or one that
//   deleted the record), the demo makes the entry's record itself, as the entry says, and Clear
//   removes that one: the set-up record is written once, in the product.
// - History happens on its day: a step may run at a carried clock (ADR 1060, carried-clock.ts),
//   so a booking eight weeks ago is made the day before its class and ticked during it, by the
//   packs' own tools; every audit row keeps the real time beside it.
//
// The job's own bookkeeping (which steps ran, what they made) is written as each step commits,
// not with this operation's batch at its end: a step's records are committed by its own nested
// call, and a job cut off mid-run must still know them.

import { flag, jsonColumn } from "@composable-os/db";
import {
  DEMO_RECORDS_STEP,
  DEMO_SEED,
  type DemoDataset,
  type DemoStep,
  FAIL_CHARGE_STEP,
  isFind,
  isMe,
  isRef,
  isSetup,
  PAYMENTS_STEP,
} from "@composable-os/demo-data";
import {
  asRef,
  asSeedRef,
  type Product,
  SEED_REF_RE,
  type SetupRecord,
} from "@composable-os/products";
import { DEMO_DATASETS, demoDataset } from "@composable-os/products/built";
import { z } from "zod";
import { onTestEnvironment } from "../carried-clock.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  OperationError,
  PendingApprovalError,
  ValidationError,
} from "../errors.ts";
import { seedRecordId } from "../extensions/seed.ts";
import { defineOperation, type HandlerContext, type NestedInvocation } from "../operation.ts";
import { paymentsTarget, payPretendCheckout, stepPretendSubscription } from "../orders/gateway.ts";
import { currentProduct } from "../product.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDay } from "../time/local.ts";
import { SYSTEM_USER } from "../users.ts";
import { createRecord, requireExtensionObject, updateRecord } from "./record.ts";

/** More people than this on a client, not made by a demo, and a load asks to be confirmed. */
export const DEMO_BUSY_PEOPLE = 20;
/** How long one `demo.step` runs steps before it answers (the page calls again). */
const STEP_BUDGET_MS = 15_000;
/** At most this many steps in one call. */
const STEP_MAX = 200;
/** How many steps that may go side by side (`DemoStep.together`) are under way at once. */
const SIDE_BY_SIDE = 8;
/** The most records one `demo.records` writes. */
const RECORDS_MAX = 50;

const datasetKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,39}$/)
  .describe("The dataset: the id of the product it is the demo of (`gym`)");

class MissingRef extends Error {}

/**
 * A step that waits on something arriving in its own time (a provider's events, delivered by the
 * host after the call that paid): this call ends here, and the next takes the step again.
 */
class NotYet extends Error {}

/** How long a step may wait for what it needs before it is passed over. */
const WAIT_MS = 120_000;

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
  await trackAll(ctx, dataset, made, object, [{ key, id }]);
}

/** `track` for all the records of one object that a step made, in one write. */
async function trackAll(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  object: string,
  records: readonly { key: string; id: string }[],
): Promise<void> {
  const fresh = records.filter((r) => !made.has(r.key));
  if (!fresh.length) return;
  await ctx.db
    .insertInto("core_demo_records")
    .values(
      fresh.map((r, i) => ({
        dataset,
        step_key: r.key,
        object_type: object,
        record_id: r.id,
        position: made.size + i,
        created_at: ctx.now,
      })),
    )
    .onConflict((oc) => oc.doNothing())
    .execute();
  for (const r of fresh) made.set(r.key, { object, id: r.id });
}

/** A step's input with every reference replaced by the id it names. */
async function resolve(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  value: unknown,
): Promise<unknown> {
  if (isMe(value)) return ctx.user.id;
  if (isSetup(value)) return setupRecord(ctx, dataset, made, value.$setup);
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
    // A record the demo only uses (a seeded delivery option) is kept, never removed by Clear.
    await track(ctx, dataset, made, key, value.$find.kept ? "kept" : object, id);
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

/** What the demo keeps a `{ $setup }` under in its own list: apart from its steps' keys. */
const setupMark = (key: string) => `$setup:${key}`;

/** The client's product's `record` setup entry `key`, or a refusal saying why there is none. */
function setupEntryOf(product: Product | null, key: string): SetupRecord {
  const entry = product?.setup?.find((e) => e.key === key);
  if (!product || !entry || !("record" in entry)) {
    throw new ValidationError(
      `The demo names the set-up record ${key}, which ${product ? `the ${product.id} product's setup does not make` : "no product's setup makes here"}`,
    );
  }
  return entry.record;
}

/** Whether the record `id` of `object` is there (not deleted). */
async function recordThere(ctx: HandlerContext, object: string, id: string): Promise<boolean> {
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

/**
 * The id of the record the client's product's setup entry `key` made: read from the setup ledger
 * and kept as used (Clear leaves it); or, where setup made nothing here or the record is gone, made
 * by the demo from the entry (its values' `$ref`s are set-up records too, `$seed`s pack seed
 * records), and removed by Clear.
 */
async function setupRecord(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  key: string,
): Promise<string> {
  const mark = setupMark(key);
  const hit = made.get(mark);
  if (hit) return hit.id;
  const product = currentProduct();
  const record = setupEntryOf(product, key);
  const row = await ctx.db
    .selectFrom("core_product_setup")
    .select("made")
    .where("product", "=", (product as Product).id)
    .where("key", "=", key)
    .executeTakeFirst();
  const ledgerId = (row?.made ? (jsonColumn(row.made) as { id?: unknown }) : null)?.id;
  if (typeof ledgerId === "string" && (await recordThere(ctx, record.object, ledgerId))) {
    await track(ctx, dataset, made, mark, "kept", ledgerId);
    return ledgerId;
  }
  const resolveEntry = async (value: unknown): Promise<unknown> => {
    const ref = asRef(value);
    if (ref !== null) return setupRecord(ctx, dataset, made, ref);
    const seed = asSeedRef(value);
    if (seed !== null) {
      const m = SEED_REF_RE.exec(seed);
      if (!m) throw new ValidationError(`${seed} is not a pack seed record`);
      return seedRecordId(m[1] as string, m[2] as string, m[3] as string);
    }
    if (Array.isArray(value)) return Promise.all(value.map(resolveEntry));
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) out[k] = await resolveEntry(v);
      return out;
    }
    return value;
  };
  const values = await resolveEntry(record.values);
  const nested = { actor: ctx.actor, user: ctx.user, origin: ctx.origin };
  if (record.seed !== undefined) {
    // A pack's seed record the entry renames: there whatever setup did; the demo only uses it.
    const [pack, object] = record.object.split(".") as [string, string];
    const id = seedRecordId(pack, object, record.seed);
    await track(ctx, dataset, made, mark, "kept", id);
    return id;
  }
  if (record.find) {
    // An entry that finds one the business has: the demo uses that one, as setup would.
    const where = (await resolveEntry(record.find)) as Record<string, unknown>;
    const page = (await ctx.pipeline.invoke(
      "record.list",
      {
        object: record.object,
        filter: { and: Object.entries(where).map(([field, v]) => ({ field, op: "eq", value: v })) },
        limit: 1,
      },
      nested,
    )) as { items: { id: string }[] };
    const found = page.items[0]?.id;
    if (found) {
      await track(ctx, dataset, made, mark, "kept", found);
      return found;
    }
  }
  const out = (await ctx.pipeline.invoke(
    "record.create",
    { object: record.object, values },
    nested,
  )) as { id?: unknown };
  if (typeof out.id !== "string") {
    throw new ValidationError(`record.create of ${record.object} answered no id`);
  }
  await track(ctx, dataset, made, mark, record.object, out.id);
  return out.id;
}

/** A `demo.records` step's input, without the changes to records its rules refused earlier. */
function withoutRefused(made: Made, step: DemoStep): unknown {
  if (step.op !== DEMO_RECORDS_STEP) return step.input;
  const input = step.input as { create?: { key: string }[]; update?: { id: unknown }[] };
  return {
    ...input,
    create: input.create?.filter((r) => !made.has(r.key)),
    update: input.update?.filter((r) => !isRef(r.id) || made.has(r.id.$ref)),
  };
}

/** Runs one step through the pipeline and keeps what it made. */
async function runStep(
  ctx: HandlerContext,
  dataset: string,
  made: Made,
  step: DemoStep,
): Promise<void> {
  if (made.has(step.key)) return;
  // A paid part, when the demo's payments are not the pretend provider: skipped (said in the
  // result), never paid for real.
  if (step.paid && !made.has(PRETEND_READY)) return;
  if (step.op === PAYMENTS_STEP) return readyPayments(ctx, dataset, made);
  let input: unknown;
  try {
    input = await resolve(ctx, dataset, made, withoutRefused(made, step));
  } catch (error) {
    // A step about a record a tolerated refusal never made (a booking a full class refused).
    if (error instanceof MissingRef && step.tolerate) return;
    throw error;
  }
  if (step.op === FAIL_CHARGE_STEP) return failCharge(ctx, input as { subscriptionId: string });
  // A pause of a subscription whose payment's events are still arriving waits for them.
  if (step.op === "subscription.pause") await started(ctx, input as { id: string });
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
  // Paid through the pretend provider, as its page's Pay does: its verified events then make
  // what a payment makes (the membership, the shipment, the tickets). An order with nothing to pay is
  // booked by its checkout (ADR 2431), whose address is then the way back, not a page to pay on.
  if (step.pay && typeof out.url === "string" && !out.url.startsWith(DEMO_RETURN_ORIGIN)) {
    const ref = /\/fake\/pay\/([^/?#]+)/.exec(out.url)?.[1];
    if (!ref || !(await payPretendCheckout(ctx.integrations, await paymentsTarget(ctx.db), ref))) {
      throw new ValidationError("The pretend payment provider did not take the payment");
    }
  }
  if (step.op === DEMO_RECORDS_STEP) {
    const { results } = out as { results: { key: string; id: string }[] };
    await trackAll(ctx, dataset, made, (step.input as { object: string }).object, results);
    return;
  }
  if (step.op === "record.import") {
    const results = (out.results ?? []) as {
      key: string;
      id: string | null;
      outcome: string;
      problems: string[];
    }[];
    const good: { key: string; id: string }[] = [];
    for (const r of results) {
      if (r.outcome === "invalid" || r.outcome === "conflict") {
        if (r.outcome === "invalid" && step.tolerate?.includes("invalid")) continue;
        // What was made is kept in the list, so Clear finds it.
        if (step.makes) await trackAll(ctx, dataset, made, step.makes.object, good);
        throw new ValidationError(`${r.key}: ${r.problems.join("; ") || r.outcome}`);
      }
      if (r.id) good.push({ key: r.key, id: r.id });
    }
    if (step.makes) await trackAll(ctx, dataset, made, step.makes.object, good);
    return;
  }
  if (!step.makes) return;
  const id = out[step.makes.idField ?? "id"];
  if (typeof id === "string") await track(ctx, dataset, made, step.key, step.makes.object, id);
}

/** Marks the demo keeps (never records): its payments are the pretend provider, or skipped. */
const PRETEND_READY = "payments:pretend";
const PAYMENTS_SKIPPED = "payments:skipped";

/** Where a buyer would come back to (the dataset's): its origin is the return site the demo sets. */
const DEMO_RETURN_ORIGIN = "https://demo.example.com";

/**
 * Readies the demo's payments (issue #610). A real provider connected: the paid parts are skipped.
 * The pretend provider connected already: used as it is. None: the demo connects the pretend
 * provider, on a host that runs it (never live), and sets the order settings a sale needs (the
 * currency, a return site) when unset; each is kept, so Clear undoes exactly what it did.
 */
async function readyPayments(ctx: HandlerContext, dataset: string, made: Made): Promise<void> {
  const nested = { actor: ctx.actor, user: ctx.user, origin: ctx.origin };
  const invoke = <T>(op: string, input: unknown) =>
    ctx.pipeline.invoke(op, input, nested) as Promise<T>;
  const existing = await paymentsTarget(ctx.db).catch(() => null);
  if (existing && existing.provider !== "fake") {
    await track(ctx, dataset, made, PAYMENTS_SKIPPED, "marker", existing.provider);
    return;
  }
  if (!existing) {
    // A business with no payment provider is left as it was (the owner, 2026-12-15): the
    // payments switch as it found it, and no connection where the pretend provider is not run.
    const vendor = await ctx.db
      .selectFrom("core_integration_vendor")
      .select("enabled")
      .where("vendor", "=", "payments")
      .executeTakeFirst();
    let created: string | null = null;
    try {
      if (!flag(vendor?.enabled)) {
        await invoke("integration.setVendor", { vendor: "payments", enabled: true });
      }
      created = (
        await invoke<{ connection: { id: string } }>("connection.create", {
          vendor: "payments",
          scope: "org",
          title: "Pretend payments (demo)",
        })
      ).connection.id;
      await invoke("connection.bindResource", { id: created, url: "payments://merchant/fake" });
    } catch {
      // The pretend provider is not run here: the paid parts are skipped, and nothing is kept.
      if (created) await invoke("connection.disconnect", { id: created }).catch(() => undefined);
      if (!flag(vendor?.enabled)) {
        await invoke("integration.setVendor", { vendor: "payments", enabled: false }).catch(
          () => undefined,
        );
      }
      await track(ctx, dataset, made, PAYMENTS_SKIPPED, "marker", "unavailable");
      return;
    }
    await track(ctx, dataset, made, "payments:connection", "connection", created);
  }
  const settings = await invoke<{ currency: string | null; returnOrigins: string[] }>(
    "order.settings.get",
    {},
  );
  const job = await ctx.db
    .selectFrom("core_demo_job")
    .select("currency")
    .where("dataset", "=", dataset)
    .executeTakeFirst();
  if (!settings.currency) {
    await invoke("order.settings.update", { currency: job?.currency ?? "AUD" });
    await track(ctx, dataset, made, "payments:currency", "orderSetting", "currency");
  }
  if (!settings.returnOrigins.length) {
    await invoke("order.settings.update", { returnOrigins: [DEMO_RETURN_ORIGIN] });
    await track(ctx, dataset, made, "payments:returnOrigins", "orderSetting", "returnOrigins");
  }
  await track(ctx, dataset, made, PRETEND_READY, "marker", "fake");
}

/** How long (ms) a step has waited for what it needs, from the first call it waited on. */
async function waited(ctx: HandlerContext, dataset: string, key: string): Promise<number> {
  const mark = `wait:${key}`;
  await ctx.db
    .insertInto("core_demo_records")
    .values({
      dataset,
      step_key: mark,
      object_type: "marker",
      record_id: new Date().toISOString(),
      position: 0,
      created_at: ctx.now,
    })
    .onConflict((oc) => oc.doNothing())
    .execute();
  const row = await ctx.db
    .selectFrom("core_demo_records")
    .select("record_id")
    .where("dataset", "=", dataset)
    .where("step_key", "=", mark)
    .executeTakeFirst();
  return Date.now() - Date.parse(row?.record_id ?? new Date().toISOString());
}

/**
 * Has the pretend provider fail a subscription's next charge: a payment that failed. The
 * subscription exists once the provider's events for its payment have arrived: until then, the
 * step waits.
 */
async function failCharge(ctx: HandlerContext, input: { subscriptionId: string }): Promise<void> {
  const ref = await started(ctx, { id: input.subscriptionId });
  await stepPretendSubscription(ctx.integrations, await paymentsTarget(ctx.db), ref, "fail");
}

/** The provider's name for a subscription, once the events of its first payment have arrived. */
async function started(ctx: HandlerContext, { id }: { id: string }): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_subscription")
    .select("provider_ref")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row?.provider_ref) throw new NotYet();
  return row.provider_ref;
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
  /** A step waits for something arriving in its own time (a payment's events): call again shortly. */
  waiting: z.boolean().default(false),
});

/** Whether a dataset's paid parts were skipped (a real payment provider is connected). */
async function skipped(ctx: HandlerContext, key: string): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_demo_records")
    .select("step_key")
    .where("dataset", "=", key)
    .where("step_key", "=", PAYMENTS_SKIPPED)
    .executeTakeFirst();
  return Boolean(row);
}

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
    waiting: false,
    gaps: job?.finished_at
      ? [
          ...((await skipped(ctx, key)) && dataset.paidGap ? [dataset.paidGap] : []),
          ...dataset.gaps,
        ]
      : [],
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

/**
 * The datasets a client is offered: its product's (stage 91 Part G), and any other a load left
 * here (its product changed since), so Clear can remove it.
 */
async function offered(ctx: HandlerContext): Promise<string[]> {
  const own = currentProduct()?.id;
  const started = await ctx.db.selectFrom("core_demo_job").select("dataset").execute();
  const loaded = new Set(started.map((r) => r.dataset));
  return Object.keys(DEMO_DATASETS).filter((key) => key === own || loaded.has(key));
}

export const demoStatus = defineOperation({
  name: "demo.status",
  description:
    "The demo dataset this client can load (its product's demo business; none for " +
    "a product without one) and how far it has got: none, loading (steps done of the total) or " +
    "loaded, with how many records it made, and any other product's demo still loaded here " +
    "(to clear). Also whether " +
    "this client may load one: never on a live client, and only with confirm on a client that " +
    "already holds more than a handful of people, and whether a load's paid parts go through a " +
    "pretend payment provider (connected by the demo when none is and the host has one) or are " +
    "skipped (a real one is connected, or the host has no pretend one). Read-only.",
  input: z.object({}),
  output: z.object({
    datasets: z.array(jobOut),
    /** Why a load is refused here, or null. */
    refused: z.enum(["live"]).nullable(),
    /** People on the client that no demo made: more than DEMO_BUSY_PEOPLE asks for confirm. */
    people: z.number().int(),
    busyAt: z.number().int(),
    /**
     * The payments a load meets: none (it connects a pretend provider and pays through it), the
     * pretend provider already, or a real one (its paid parts are skipped).
     */
    payments: z.enum(["none", "pretend", "real"]),
  }),
  permission: "settings:manage",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    return {
      datasets: await Promise.all((await offered(ctx)).map((key) => jobState(ctx, key))),
      refused: !onTestEnvironment() ? ("live" as const) : null,
      people: await othersPeople(ctx),
      busyAt: DEMO_BUSY_PEOPLE,
      payments: await paymentsTarget(ctx.db)
        .catch(() => null)
        .then((t): "none" | "pretend" | "real" =>
          !t ? "none" : t.provider === "fake" ? "pretend" : "real",
        ),
    };
  },
});

export const demoStep = defineOperation({
  name: "demo.step",
  description:
    "Load this client's product's demo dataset (its demo business) a part at a time, on " +
    "top of the product's setup: runs its next steps through the host's own operations, as " +
    "you, for up to about 15 seconds, and says how far it has got; " +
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
    // A product's demo runs on top of its setup: only the client's own product's loads.
    const product = currentProduct();
    if (product?.id !== dataset.key) {
      throw new ValidationError(
        product
          ? `${dataset.label} is the ${dataset.key} product's demo: this business is on ${product.id}.`
          : `${dataset.label} is the ${dataset.key} product's demo: this business has no product.`,
      );
    }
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
    let waiting = false;
    for (let n = 0; cursor < steps.length && n < STEP_MAX && Date.now() < until; n++) {
      // Steps that don't depend on each other go side by side. The cursor passes them together: a
      // call cut off part way takes them all again, and one that made its record makes no second.
      const batch = sideBySide(steps, cursor);
      const ended = await Promise.allSettled(
        batch.map((step) => runStep(ctx, dataset.key, made, step)),
      );
      for (const [i, end] of ended.entries()) {
        if (end.status === "fulfilled") continue;
        const step = batch[i] as DemoStep;
        const e = end.reason as unknown;
        if (!(e instanceof NotYet)) {
          error ??= `${step.key}: ${e instanceof Error ? e.message : String(e)}`;
        } else if ((await waited(ctx, dataset.key, step.key)) < WAIT_MS) {
          waiting = true;
        }
        // Waited long enough: passed over, as a tolerated refusal is.
      }
      if (error !== null || waiting) break;
      cursor += batch.length;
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
    return { ...(await jobState(ctx, dataset.key)), waiting };
  },
});

/** The steps to run now: the next one, or the next few when they may go side by side. */
function sideBySide(steps: readonly DemoStep[], from: number): DemoStep[] {
  const first = steps[from] as DemoStep;
  const batch = [first];
  while (first.together && batch.length < SIDE_BY_SIDE) {
    const next = steps[from + batch.length];
    if (next?.together !== first.together) break;
    batch.push(next);
  }
  return batch;
}

/**
 * Many records of one object written at once, as the host: a demo's history (a past class's
 * bookings, then who came). Through the same writes as any record (its states, places, limits and
 * history), with no run of a pack's code for each.
 */
export const demoRecords = defineOperation({
  name: "demo.records",
  description:
    "Platform use only: make or change many records of one extension object at once for a demo's " +
    "history, as the host, by the object's own rules. One its rules refuse is left out and said. " +
    "Refused on a live client.",
  input: z.object({
    object: z.string().min(1).max(80),
    create: z
      .array(z.object({ key: z.string().max(200), values: z.record(z.string(), z.unknown()) }))
      .max(RECORDS_MAX)
      .default([]),
    update: z
      .array(z.object({ id: z.string().max(64), values: z.record(z.string(), z.unknown()) }))
      .max(RECORDS_MAX)
      .default([]),
  }),
  output: z.object({
    results: z.array(z.object({ key: z.string(), id: z.string() })),
    refused: z.array(z.string()),
  }),
  permission: "records:write",
  risk: "bulk-write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  bulkSize: (input) => input.create.length + input.update.length,
  auditSummary: (output, input) => ({
    object: input.object,
    made: output.results.length,
    changed: input.update.length,
    refused: output.refused.length,
  }),
  async handler(input, ctx) {
    if (!onTestEnvironment() || !(await demoUnderWay(ctx))) {
      throw new ForbiddenError("Only a demo being loaded on a test environment writes this way.");
    }
    const object = requireExtensionObject(input.object);
    const cache = new Map();
    const references = new Map();
    const results: { key: string; id: string }[] = [];
    const refused: string[] = [];
    for (const { key, values } of input.create) {
      try {
        const id = await createRecord(ctx, object, values, { by: "host", cache, references });
        results.push({ key, id });
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        refused.push(`${key}: ${e.message}`);
      }
    }
    for (const { id, values } of input.update) {
      try {
        await updateRecord(ctx, object, id, values, { by: "host" });
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        refused.push(`${id}: ${e.message}`);
      }
    }
    return { results, refused };
  },
});

/** Whether a demo is part way through loading here. */
async function demoUnderWay(ctx: HandlerContext): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_demo_job")
    .select("dataset")
    .where("finished_at", "is", null)
    .limit(1)
    .executeTakeFirst();
  return Boolean(row);
}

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
        Object.entries(rule.call.input).map(([k, v]) => {
          if (v === "$id") return [k, id];
          const field = typeof v === "string" ? /^\$values\.(\w+)$/.exec(v)?.[1] : undefined;
          return [k, field ? record.values[field] : v];
        }),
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
  if (object === "subscription") {
    // Ended now, as staff end one: nothing more is charged.
    await ctx.pipeline.invoke(
      "subscription.cancel",
      { id, now: true, reason: "Demo data cleared" },
      nested,
    );
    return;
  }
  if (object === "location") {
    // Closed, not deleted: what happened there is history. Its name is free for the next load.
    const { name } = (await ctx.pipeline.invoke("location.close", { id }, nested)) as {
      name: string;
    };
    const was = `${name} (demo, ${id.slice(-6)})`;
    await ctx.pipeline.invoke("location.update", { id, name: was }, nested);
    return;
  }
  if (object === "connection") {
    await ctx.pipeline.invoke("connection.disconnect", { id }, nested);
    return;
  }
  if (object === "orderSetting") {
    // Only the return site can be unset (a currency stays with its orders, KEPT).
    if (id === "returnOrigins") {
      await ctx.pipeline.invoke("order.settings.update", { returnOrigins: [] }, nested);
    }
    return;
  }
  if (object === "proofKind") {
    // A kind of proof is stopped, not deleted: what people were given under it is history.
    await ctx.pipeline.invoke("proof.kind.setOpen", { id, open: false }, nested);
    return;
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
  } else if (object === "agreementDocument") {
    // Retired, not deleted, as staff retire one.
    await ctx.pipeline.invoke("agreement.retire", { documentId: id }, nested);
  } else if (object.includes("."))
    await ctx.pipeline.invoke("record.delete", { object, id }, nested);
  else throw new ValidationError(`No way to remove a demo's ${object}`);
}

/** The kinds whose records don't point at each other, so Clear may remove a few at once. */
const CLEARED_TOGETHER = new Set(["subscription", "bookings.booking", "marker", "kept"]);

export const demoClear = defineOperation({
  name: "demo.clear",
  description:
    "Remove a demo dataset: every record it made (and nothing else), newest first, through the " +
    "host's own deletes, a part at a time; call again until it says none. Human admins only.",
  input: z.object({ dataset: datasetKey }),
  output: jobOut.extend({
    failed: z.array(z.string()),
    /** What Clear leaves, and why, in words the admin reads: paid orders stay in the books. */
    kept: z.array(z.string()),
  }),
  permission: "settings:manage",
  risk: "destructive",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const dataset = demoDataset(input.dataset);
    if (!dataset) throw new NotFoundError("demo dataset", input.dataset);
    // The subscriptions it started are ended first, while their payers are there to end them for.
    // Then its people: erasing a person takes what is theirs with them (their bookings, passes,
    // logged sets), which the host keeps as history and would not let go one by one. Then the
    // rest, newest first, so nothing is removed before what points at it.
    const rows = await ctx.db
      .selectFrom("core_demo_records")
      .selectAll()
      .where("dataset", "=", dataset.key)
      .orderBy((eb) =>
        eb
          .case()
          .when("object_type", "=", "subscription")
          .then(0)
          .when("object_type", "=", "person")
          .then(1)
          .else(2)
          .end(),
      )
      .orderBy("position", "desc")
      .limit(STEP_MAX)
      .execute();
    const until = Date.now() + STEP_BUDGET_MS;
    const failed: string[] = [];
    const kept = new Set<string>();
    let waiting = false;
    const clearOne = async (row: (typeof rows)[number]) => {
      // The pretend provider's connection goes once the subscriptions it ended have ended here:
      // disconnecting drops the provider's events still on their way. Waited for, not forever.
      if (
        row.object_type === "connection" &&
        (await subscriptionsEnding(ctx)) &&
        (await waited(ctx, dataset.key, "clear:connection")) < WAIT_MS
      ) {
        waiting = true;
        return;
      }
      // The wait's own mark stays while it waits.
      if (waiting && row.step_key.startsWith("wait:")) return;
      // A mark, a record only used: nothing to remove. What stays is said once, below.
      const leave = row.object_type === "marker" || row.object_type === "kept";
      const keep =
        KEPT[row.object_type] ??
        (row.object_type === "orderSetting"
          ? (KEPT[`orderSetting:${row.record_id}`] ?? null)
          : null);
      if (keep) kept.add(keep);
      const live = !leave && !keep && (await stillThere(ctx, row.object_type, row.record_id));
      if (row.object_type === "subscription" && (await endsAtPeriodEnd(ctx, row.record_id))) {
        kept.add(ENDING);
      }
      if (live) {
        try {
          await removeOne(ctx, dataset, row.object_type, row.record_id);
        } catch (e) {
          // A record paid orders hold places on (an event whose tickets were sold) stays with
          // them, as the orders do: the host's own rule, said once.
          if (
            e instanceof OperationError &&
            (e.details as { rule?: unknown })?.rule === "capacity"
          ) {
            kept.add(HELD_BY_ORDERS);
          } else {
            failed.push(`${row.step_key}: ${e instanceof Error ? e.message : String(e)}`);
          }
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
    };
    // What ends on its own, what was booked and the job's own marks go a few at a time, a run of
    // one kind at once; anything else may be what the next row points at, and goes alone.
    for (let i = 0; i < rows.length && Date.now() < until; ) {
      const kind = rows[i]?.object_type as string;
      const most = CLEARED_TOGETHER.has(kind) ? SIDE_BY_SIDE : 1;
      let end = i + 1;
      while (end < rows.length && end - i < most && rows[end]?.object_type === kind) end++;
      await Promise.all(rows.slice(i, end).map(clearOne));
      i = end;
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
    return { ...(await jobState(ctx, dataset.key)), waiting, failed, kept: [...kept] };
  },
});

/**
 * What Clear leaves where it is, and why, by kind: paid orders and their payments are the books,
 * and the currency they are in stays with them. Its rows go from the demo's list.
 */
const KEPT: Readonly<Record<string, string>> = {
  order:
    "Orders paid through the pretend provider stay, as every paid order does: they are the books.",
  "orderSetting:currency":
    "The order currency the demo set stays: the orders it paid for are in it.",
};

/** What Clear says of a recurring payment already set to end (its payer's erasure ends it so). */
const ENDING =
  "A few recurring payments stay in Payments until their current period ends: nothing more is charged.";

/** Whether a pretend provider's subscription still charges here (its ending not yet heard of). */
async function subscriptionsEnding(ctx: HandlerContext): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_subscription")
    .select("id")
    .where("provider", "=", "fake")
    .where("state", "in", ["active", "trialing", "past_due"])
    .where("cancel_at_period_end", "=", 0)
    .limit(1)
    .executeTakeFirst();
  return Boolean(row);
}

/** Whether a subscription is set to end when its period does, and charges nothing more. */
async function endsAtPeriodEnd(ctx: HandlerContext, id: string): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_subscription")
    .select(["state", "cancel_at_period_end"])
    .where("id", "=", id)
    .executeTakeFirst();
  return Boolean(row && row.state !== "ended" && row.cancel_at_period_end);
}

/** What Clear says of a record paid orders hold places on. */
const HELD_BY_ORDERS =
  "An event whose tickets were sold stays, with its ticket types and tickets: they belong to the paid orders.";

/** Whether a record is still there to remove (a person erased with another, a deleted record). */
async function stillThere(ctx: HandlerContext, object: string, id: string): Promise<boolean> {
  // A waiting change and a checklist: their removal says itself whether there was anything.
  if (
    ["approval", "checklist", "connection", "location", "orderSetting", "proofKind"].includes(
      object,
    )
  )
    return true;
  if (object === "subscription") {
    // Gone with its payer's erasure, ended, or set to end with its period: nothing to end.
    const row = await ctx.db
      .selectFrom("core_subscription")
      .select(["state", "cancel_at_period_end"])
      .where("id", "=", id)
      .executeTakeFirst();
    return Boolean(row) && row?.state !== "ended" && !row?.cancel_at_period_end;
  }
  if (object === "agreementDocument") {
    const row = await ctx.db
      .selectFrom("core_agreement_document")
      .select("state")
      .where("id", "=", id)
      .executeTakeFirst();
    return Boolean(row) && row?.state !== "retired";
  }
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

export const demoOperations = [demoStatus, demoStep, demoRecords, demoClear] as const;
