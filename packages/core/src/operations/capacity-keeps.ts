// What a record keeps back of its places (stage 173, ADR 2333; capacity/keeps.ts):
//
//   capacity.kept      staff: on up to 100 records, how many each takes now and why, how many it is
//                      over by, and how many places only staff can give out
//   capacity.settle    the minute cron's, as the host: one record's kept places settled again, and
//                      what came free handed to whoever waits
//   runKeepsDue        the minute cron: the records still to come whose kept places are out of date
//
// Every write that changes what is kept settles it in its own batch. What is left for the cron is
// what changes by itself: the time staff's places are let go, and a setting a person changed.
import type { CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { EventSink } from "../automations/types.ts";
import {
  type KeepsTarget,
  type Kept,
  keepers,
  keepStatements,
  keepsInUse,
  keepsOf,
  keptNow,
  keptOn,
  keptOnAll,
} from "../capacity/keeps.ts";
import { handOnFree } from "../capacity/waitlist.ts";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { readCache } from "../records/windows.ts";
import { SYSTEM_USER } from "../users.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

type Values = Record<string, unknown>;

const keptOut = z.object({
  id: z.string(),
  places: z.number().describe("Its own places"),
  limit: z.number().describe("The most it takes now: fewer where the people giving it take fewer"),
  over: z.number().describe("How many more have a place than it takes now. Nobody loses theirs"),
  each: z.number().nullable().describe("Places for each person giving it; null when it has none"),
  people: z.number().describe("How many give it, with `each`"),
  staff: z.number().describe("Places only staff can give out now"),
  young: z
    .object({ under: z.number(), each: z.number() })
    .nullable()
    .describe("Those under this age count as this many for each person giving it"),
});

const seen = (id: string, kept: Kept) => ({
  id,
  places: kept.places,
  limit: kept.limit,
  over: kept.over,
  each: kept.each,
  people: kept.people,
  staff: kept.staff,
  young: kept.young,
});

/** A record's values by field name, from a row of its view. */
function valuesOf(t: KeepsTarget, row: Values): Values {
  const values: Values = {};
  for (const field of t.object.fields) {
    const column = viewColumnOf(field);
    if (column && Object.hasOwn(row, column)) values[field.name] = row[column];
  }
  return values;
}

export const capacityKept = defineOperation({
  name: "capacity.kept",
  description:
    "For records whose places depend on who gives them, or that keep some for staff (a class): how " +
    "many each takes now, how many people give it, how many it is over by, and how many places " +
    "only staff can give out. A record with neither is left out. Read-only.",
  input: z.object({
    object: z.string().min(1).max(80).describe("An extension object that keeps places back"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
  }),
  output: z.object({ items: z.array(keptOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const t = keepsOf(getObject(input.object));
    if (!t) return { items: [] };
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const rows = (await (ctx.db as Kysely<any>)
      .selectFrom(visibleSource(ctx, t.object))
      .selectAll()
      .where("id", "in", jsonList(input.ids))
      .execute()) as Values[];
    const records = rows.map((row) => ({ id: String(row.id), values: valuesOf(t, row) }));
    const kept = await keptOnAll(ctx.db, t, records, ctx.now);
    return {
      items: input.ids.flatMap((id) => {
        const one = kept.get(id);
        return one ? [seen(id, one)] : [];
      }),
    };
  },
});

export const capacitySettle = defineOperation({
  name: "capacity.settle",
  description:
    "Platform use only (the minute cron, as the host): settle again how many of a record's places " +
    "are kept back, and hand what came free to whoever waits.",
  input: z.object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) }),
  output: z.object({ id: z.string(), hold: z.number() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError(
        "capacity.settle is the host's own step: only the platform calls it",
        {
          rule: "capacity_kept",
          reason: "host_only",
        },
      );
    }
    const t = keepsOf(getObject(input.object));
    if (!t) {
      throw new ValidationError(`${input.object} keeps no places back`, { field: "object" });
    }
    if (!(await exists(ctx, t, input.id))) throw new NotFoundError(input.object, input.id);
    const hold = (await keptOn(ctx.db, t, input.id, ctx.now))?.hold ?? 0;
    ctx.write(
      ...keepStatements(t.object.name, input.id, hold, ctx.now, { told: true }),
      ...(await handOnFree(ctx, t.claimant, input.id)),
    );
    return { id: input.id, hold };
  },
});

async function exists(ctx: HandlerContext, t: KeepsTarget, id: string): Promise<boolean> {
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = await (ctx.db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(ctx.db), t.object))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  return row !== undefined;
}

export const capacityKeepsOperations = [capacityKept, capacitySettle] as const;

export interface KeepsDueOptions {
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
  /** The most records one tick settles. Default 200; the rest on the next. */
  maxSettled?: number;
}

export interface KeepsDueResult {
  settled: number;
  failed: number;
}

/** How far ahead a minute looks, and once an hour: everything still to come. */
const NEAR_DAYS = 14;
const PAGE = 500;

/**
 * The minute cron's kept places (ADR 2333): for each object that keeps some back, the records still
 * to come whose counter holds another number than it should. With nothing set anywhere it is one
 * look for the numbers and one for what is still held.
 */
export async function runKeepsDue(
  db: CrmDb,
  { floor, clock, events, maxSettled = 200 }: KeepsDueOptions = {},
): Promise<KeepsDueResult> {
  const result: KeepsDueResult = { settled: 0, failed: 0 };
  const at = clock?.() ?? new Date();
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.capacity" },
    db,
    ...(floor ? { floor } : {}),
    ...(clock ? { clock } : {}),
    ...(events ? { events } : {}),
  };
  for (const t of keepers()) {
    try {
      const ids = await outOfDate(db, t, at, maxSettled - result.settled);
      for (const id of ids) {
        try {
          await invoke("capacity.settle", { object: t.object.name, id }, ctx);
          result.settled += 1;
        } catch (error) {
          result.failed += 1;
          console.error("kept places: a record could not be settled", {
            object: t.object.name,
            id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    } catch (error) {
      result.failed += 1;
      console.error("kept places: the records to settle could not be read", {
        object: t.object.name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return result;
}

/** The records still to come whose counter holds another number than it should, soonest first. */
async function outOfDate(db: CrmDb, t: KeepsTarget, at: Date, limit: number): Promise<string[]> {
  const starts = t.object.fields.find(
    (f) => f.name === t.claimant.personRules?.at.split(".").at(-1),
  );
  const column = starts ? viewColumnOf(starts) : null;
  if (!column || limit <= 0) return [];
  if (!(await keepsInUse(db.query, t))) {
    const held = await db.query
      .selectFrom("core_capacity_claim")
      .select("id")
      .where("object_type", "=", t.object.name)
      .where("for_type", "=", "kept")
      .where("state", "=", "held")
      .limit(1)
      .executeTakeFirst();
    if (!held) return [];
  }
  const now = at.toISOString();
  const days = at.getUTCMinutes() === 0 ? 400 : NEAR_DAYS;
  const until = new Date(at.getTime() + days * 86_400_000).toISOString();
  const cache = readCache();
  const out: string[] = [];
  for (let page = 0; out.length < limit; page++) {
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const rows = (await (db.query as Kysely<any>)
      .selectFrom(visibleSource(orgReader(db.query), t.object))
      .selectAll()
      .where(column, ">", now)
      .where(column, "<=", until)
      .orderBy(column)
      .orderBy("id")
      .limit(PAGE)
      .offset(page * PAGE)
      .execute()) as Values[];
    if (!rows.length) break;
    const ids = rows.map((row) => String(row.id));
    const [kept, holding, counters] = await Promise.all([
      keptOnAll(
        db.query,
        t,
        rows.map((row) => ({ id: String(row.id), values: valuesOf(t, row) })),
        now,
        { cache },
      ),
      keptNow(db.query, t.object.name, ids),
      db.query
        .selectFrom("core_capacity")
        .select(["record_id", "places", "held", "taken"])
        .where("object_type", "=", t.object.name)
        .where("record_id", "in", jsonList(ids))
        .execute(),
    ]);
    for (const counter of counters) {
      if (counter.places === null) continue;
      const was = holding.get(counter.record_id) ?? 0;
      const others = Number(counter.held) + Number(counter.taken) - was;
      const hold = kept.get(counter.record_id)?.hold ?? 0;
      if (was !== Math.max(0, Math.min(hold, counter.places - others))) out.push(counter.record_id);
    }
    if (rows.length < PAGE) break;
  }
  return out.slice(0, limit);
}
