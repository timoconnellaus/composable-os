// stock.* operations (stage 37, ADR 0680): how many of a thing there are, the ledger of why, and
// the two movements a person makes by hand. Staff read the numbers; a customer or the public see
// only what the object's `show` allows, worked out in the host (visibility/stock.ts). Nobody types
// on hand: opening stock and a correction are movements, written with the counter in one batch.
// A sale is an order's (orders/holds.ts); receipts, counts and write-offs are records' (step 2's
// `stockMoves`).
//
// Opening stock and a correction need `stock:adjust` (admins by default, grantable). An AI's call
// always waits for a person who holds it too (approval.ts), so stock is never changed by an AI
// alone. So does counting a thing sold as a record kept at places (stock.countAs, ADR 1930).
import { sql } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { loadLocation } from "../locations/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import {
  assertCountedHere,
  type CountedAs,
  countedGuard,
  liveGuard,
  readCountedAs,
  soldFromStatement,
  tieStatement,
  untieStatement,
} from "../stock/counted-as.ts";
import {
  type MovementInput,
  movementStatements,
  readStockLevels,
  readStockNumbers,
  STOCK_PLACE,
  stockCounterInsert,
} from "../stock/index.ts";
import { watchLow } from "../stock/low.ts";
import { keptAtLocations, placeByLocation } from "../stock/places.ts";
import "../stock/sold.ts";
import { unknownObject } from "../visibility/customer.ts";
import { orgReader, visibleTable } from "../visibility/index.ts";
import { createRecord, loadRecord } from "./record.ts";

const target = {
  object: z.string().min(1).max(80).describe("An extension object that declares stock"),
  id: z.string().min(1).max(64),
};

export const stockViewSchema = z.object({
  object: z.string(),
  id: z.string(),
  status: z
    .enum(["in_stock", "low", "sold_out"])
    .describe("`low` only when the object shows a low-stock warning and few are left"),
  counted: z
    .boolean()
    .optional()
    .describe("Staff only: false for a thing nobody counts, which is always in stock"),
  available: z
    .number()
    .optional()
    .describe("How many can be bought now. Shown to outsiders only when `show` allows"),
  onHand: z.number().optional().describe("Staff only: how many there are, sold ones gone"),
  held: z.number().optional().describe("Staff only: how many unpaid orders hold"),
  reorderAt: z.number().nullable().optional(),
  reorderQty: z.number().nullable().optional(),
  atReorderLevel: z.boolean().optional(),
  show: z.enum(["exact", "low", "availability"]).optional(),
  lowAt: z.number().nullable().optional(),
  places: z
    .array(z.object({ place: z.string(), onHand: z.number() }))
    .optional()
    .describe(
      "Staff only, for a thing kept in several places: how many each place holds, by the " +
        "place's record id; a place holding none is left out",
    ),
  here: z
    .object({
      object: z.string(),
      id: z.string(),
      place: z.string().nullable(),
      onHand: z.number(),
    })
    .optional()
    .describe(
      "Staff only: what stock.adjust takes to correct it (at the location asked for), and how many " +
        "are there. Left out when nobody counts it, or it is not kept at that location",
    ),
  recent: z
    .array(
      z.object({
        id: z.string(),
        kind: z.string(),
        quantity: z.number(),
        place: z.string(),
        at: z.string(),
        note: z.string().nullable(),
      }),
    )
    .optional()
    .describe("Staff only: the last five movements, newest first; the rest is stock.movements"),
  countedAs: z
    .object({ object: z.string(), id: z.string(), soldFrom: z.string() })
    .optional()
    .describe(
      "Staff only, for a thing sold that is counted as another record (stock.countAs): that " +
        "record, whose numbers, places and movements these are, and the place sales come off first",
    ),
});

const movementSchema = z.object({
  id: z.string(),
  place: z.string(),
  quantity: z.number().describe("Signed: in is positive, out negative"),
  kind: z.enum([
    "opening",
    "received",
    "sold",
    "returned",
    "written_off",
    "counted",
    "adjusted",
    "used",
    "moved_out",
    "moved_in",
  ]),
  sourceType: z.string(),
  sourceId: z.string(),
  by: z.string().nullable().describe("The staff account; null when the host made it"),
  at: z.string(),
  note: z.string().nullable(),
  unitCost: z.number().nullable(),
});

const placeInput = z
  .string()
  .min(1)
  .max(63)
  .optional()
  .describe(
    "For a thing kept in several places: the id of the place's record (the warehouse, a van). " +
      "Needed there; left out where there is one place",
  );

/**
 * The place a movement of `object` is at: the record named, live, of the object's places; the one
 * default place for an object that names none. A place where there are none, or none where there
 * are some, is refused.
 */
async function placeOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  place: string | undefined,
): Promise<string> {
  const places = object.stock?.places;
  if (!places) {
    if (place !== undefined) {
      throw new ValidationError(`${object.label} is kept in one place: name no place`, {
        rule: "stock",
        field: "place",
      });
    }
    return STOCK_PLACE;
  }
  if (place === undefined) {
    throw new ValidationError(`Say which place: ${object.label} is kept in several`, {
      rule: "stock",
      field: "place",
    });
  }
  const of = getObject(places);
  if (!of) throw unknownObject(places);
  const row = await orgReader(ctx.db)
    .db.selectFrom(visibleTable(orgReader(ctx.db), of, "t"))
    .select("t.deleted_at")
    .where("t.id", "=", place)
    .executeTakeFirst();
  if (!row || row.deleted_at !== null) throw new NotFoundError(places, place);
  return place;
}

/** Refuses taking more from a named place than it holds, with the numbers (the database does too). */
async function judgePlace(
  ctx: HandlerContext,
  object: string,
  id: string,
  place: string,
  quantity: number,
): Promise<void> {
  if (place === STOCK_PLACE || quantity >= 0) return;
  const held = (await readStockLevels(ctx.db, object, id)).find((l) => l.place === place);
  const there = held?.onHand ?? 0;
  if (there + quantity < 0) {
    throw new ValidationError(`That place holds ${there}: ${-quantity} cannot come off it`, {
      rule: "stock",
      reason: "place_short",
      object,
      record: id,
      place,
      onHand: there,
      quantity,
    });
  }
}

const expectedInput = z
  .number()
  .int()
  .min(0)
  .max(10_000_000)
  .optional()
  .describe(
    "How many the caller last saw at that place. Given, the call is refused (stock_changed, " +
      "with how many there are now) when the number has changed since, so a total typed over " +
      "an old number never lands on a new one",
  );

/**
 * Holds a movement to the number its caller saw at the place: refused now when it has changed,
 * and by a guard in the write's batch when it changes before the commit (an `unmoved` guard that
 * can never hold, inserted only when the level differs: the same shape as a stocktake's lines).
 */
async function holdToExpected(
  ctx: HandlerContext,
  object: string,
  id: string,
  place: string,
  expected: number | undefined,
): Promise<void> {
  if (expected === undefined) return;
  const there =
    (await readStockLevels(ctx.db, object, id)).find((l) => l.place === place)?.onHand ?? 0;
  if (there !== expected) {
    throw new ConflictError(`That place holds ${there} now, not ${expected}: look again`, {
      rule: "stock",
      reason: "stock_changed",
      object,
      record: id,
      place,
      onHand: there,
      expected,
    });
  }
  ctx.write(
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object} AS text), CAST(${id} AS text), -1 WHERE coalesce((SELECT on_hand FROM core_stock_level WHERE object_type = ${object} AND record_id = ${id} AND place = ${place}), 0) <> ${expected}`.compile(
      ctx.db,
    ),
  );
}

/** The stock object and a live record of it, or not found. */
async function stockRecord(ctx: HandlerContext, name: string, id: string) {
  const object = getObject(name);
  if (!object?.stock) throw unknownObject(name);
  const row = await orgReader(ctx.db)
    .db.selectFrom(visibleTable(orgReader(ctx.db), object, "t"))
    .select("t.deleted_at")
    .where("t.id", "=", id)
    .executeTakeFirst();
  if (!row || row.deleted_at !== null) throw new NotFoundError(name, id);
  return object as ObjectDefinition;
}

export const stockGet = defineOperation({
  name: "stock.get",
  description:
    "How many of a thing in stock there are (a variant of an item in a shop). Staff get on " +
    "hand (sold ones gone), held (by orders being paid for), available (on hand less held) and " +
    "the reorder level, and the last five movements. A thing counted as another record (stock.countAs) has that record's " +
    "numbers, and countedAs names it. Customers and the public get only what the object shows: in stock or " +
    "sold out, a low-stock warning, or the number available. Read-only; holds nothing.",
  input: z.object({
    ...target,
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "What one location has, for a thing kept in places that are at locations: available is " +
          "then no more than its places hold",
      ),
  }),
  output: stockViewSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return ctx.records.stock(input.object, input.id, input.location);
  },
});

export const stockMovements = defineOperation({
  name: "stock.movements",
  description:
    "The stock ledger of one record, newest first: every movement with its kind (opening, " +
    "received, sold, returned, written_off, counted, adjusted, used, moved_out, moved_in), " +
    "signed quantity, place, " +
    "what made it (an order line, a record or a person), who and when. With place, only that " +
    "place's movements. Movements are never changed or deleted. A thing counted as another record " +
    "(stock.countAs) keeps only those from before: read that record's for the rest. Staff only.",
  input: z.object({
    ...target,
    place: z.string().min(1).max(63).optional().describe("Only the movements at this place"),
    limit: z.number().int().min(1).max(100).default(50),
    before: z
      .string()
      .max(64)
      .optional()
      .describe("A movement id from the last page: the movements older than it"),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    items: z.array(movementSchema),
    nextCursor: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await stockRecord(ctx, input.object, input.id);
    let query = ctx.db
      .selectFrom("core_stock_movement")
      .selectAll()
      .where("object_type", "=", input.object)
      .where("record_id", "=", input.id);
    if (input.place) query = query.where("place", "=", input.place);
    if (input.before) {
      const cursor = await ctx.db
        .selectFrom("core_stock_movement")
        .select(["at", "id"])
        .where("id", "=", input.before)
        .executeTakeFirst();
      if (!cursor) throw new ValidationError("Unknown cursor", { field: "before" });
      query = query.where((eb) =>
        eb.or([
          eb("at", "<", cursor.at),
          eb.and([eb("at", "=", cursor.at), eb("id", "<", cursor.id)]),
        ]),
      );
    }
    const rows = await query
      .orderBy("at", "desc")
      .orderBy("id", "desc")
      .limit(input.limit + 1)
      .execute();
    const page = rows.slice(0, input.limit);
    return {
      object: input.object,
      id: input.id,
      items: page.map((r) => ({
        id: r.id,
        place: r.place,
        quantity: r.quantity,
        kind: r.kind,
        sourceType: r.source_type,
        sourceId: r.source_id,
        by: r.by_user,
        at: r.at,
        note: r.note,
        unitCost: r.unit_cost,
      })),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  },
});

export const stockLevels = defineOperation({
  name: "stock.levels",
  description:
    "What one place holds of a thing kept in several places (a van's parts): each record of " +
    "the object the place holds any of, with how many, by record id. With ids, only those " +
    "records (one the place holds none of is left out). At most 500 a call; pass nextCursor " +
    "back as after for the rest. Staff only. Read-only.",
  input: z.object({
    object: target.object,
    place: z.string().min(1).max(63).describe("The id of the place's record"),
    ids: z.array(z.string().min(1).max(63)).min(1).max(500).optional(),
    limit: z.number().int().min(1).max(500).default(200),
    after: z.string().max(63).optional().describe("nextCursor of the last page"),
  }),
  output: z.object({
    object: z.string(),
    place: z.string(),
    items: z.array(z.object({ id: z.string(), onHand: z.number() })),
    nextCursor: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.stock) throw unknownObject(input.object);
    const place = await placeOf(ctx, object, input.place);
    let query = ctx.db
      .selectFrom("core_stock_level")
      .select(["record_id", "on_hand"])
      .where("object_type", "=", input.object)
      .where("place", "=", place)
      .where("on_hand", "<>", 0);
    if (input.ids) query = query.where("record_id", "in", input.ids);
    if (input.after) query = query.where("record_id", ">", input.after);
    const rows = await query
      .orderBy("record_id")
      .limit(input.limit + 1)
      .execute();
    const page = rows.slice(0, input.limit);
    return {
      object: input.object,
      place,
      items: page.map((row) => ({ id: row.record_id, onHand: Number(row.on_hand) })),
      nextCursor: rows.length > input.limit ? (page.at(-1)?.record_id ?? null) : null,
    };
  },
});

const changed = z.object({
  object: z.string(),
  id: z.string(),
  movementId: z.string(),
  onHand: z.number().describe("On hand once the movement is written"),
});

/** In the approval queue's dry run nothing is written: refuse now what the counter would. */
async function judgeNow(ctx: HandlerContext, object: string, id: string, quantity: number) {
  const now = await readStockNumbers(ctx.db, object, id);
  if (now.onHand + quantity < now.held) {
    throw new ValidationError(
      `Stock cannot go below what unpaid orders hold: ${now.onHand} on hand, ${now.held} held`,
      { rule: "stock", object, record: id, onHand: now.onHand, held: now.held, quantity },
    );
  }
  return now;
}

export const stockOpening = defineOperation({
  name: "stock.opening",
  description:
    "Records a record's opening stock: how many there are when it is first counted (also by an " +
    "import). Once per record, or once at each place for a thing kept in several (name the " +
    "place); a later change is stock.adjust, a delivery a receipt. Written in the ledger as " +
    "`opening`. Needs stock:adjust. An assistant's or MCP client's call always waits for a " +
    "person who holds it too.",
  input: z.object({
    ...target,
    place: placeInput,
    quantity: z.number().int().min(1).max(1_000_000),
    note: z.string().trim().max(500).optional(),
    expected: expectedInput,
  }),
  output: changed,
  permission: "stock:adjust",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const object = await stockRecord(ctx, input.object, input.id);
    const place = await placeOf(ctx, object, input.place);
    await assertCountedHere(ctx, object, input.id);
    const opened = await ctx.db
      .selectFrom("core_stock_movement")
      .select("id")
      .where("object_type", "=", input.object)
      .where("record_id", "=", input.id)
      .where("place", "=", place)
      .where("kind", "=", "opening")
      .executeTakeFirst();
    if (opened) {
      throw new ConflictError(
        "This record already has its opening stock; correct it with stock.adjust",
        { rule: "stock", reason: "opening_exists", movementId: opened.id },
      );
    }
    await holdToExpected(ctx, input.object, input.id, place, input.expected);
    const now = await judgeNow(ctx, input.object, input.id, input.quantity);
    const movement = movementStatements(
      {
        object: input.object,
        record: input.id,
        quantity: input.quantity,
        kind: "opening",
        source: { type: "user", id: ctx.user.id },
        by: ctx.user.id,
        note: input.note || null,
        place,
      },
      ctx.now,
    );
    ctx.write(...movement.statements);
    watchLow(ctx, input.object, [input.id]);
    ctx.recordChange({
      object: "stock_movement",
      id: movement.id,
      action: "create",
      after: {
        object: input.object,
        record: input.id,
        place,
        kind: "opening",
        quantity: input.quantity,
      },
    });
    return {
      object: input.object,
      id: input.id,
      movementId: movement.id,
      onHand: now.onHand + input.quantity,
    };
  },
});

export const stockAdjust = defineOperation({
  name: "stock.adjust",
  description:
    "Corrects how many of a record there are, by a signed quantity with a reason (found two " +
    "more, one broken in the stockroom). Written in the ledger as `adjusted`, at the place " +
    "named for a thing kept in several. Refused when it would leave fewer on hand than unpaid " +
    "orders hold, or take more from a place than it holds, with the numbers. Not for deliveries, counts or write-offs, which are records of their own. Needs " +
    "stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.",
  input: z.object({
    ...target,
    place: placeInput,
    quantity: z
      .number()
      .int()
      .min(-1_000_000)
      .max(1_000_000)
      .refine((n) => n !== 0, "A correction is not 0")
      .describe("Signed: positive adds, negative removes"),
    reason: z.string().trim().min(1).max(500).describe("Why: kept in the ledger"),
    expected: expectedInput,
  }),
  output: changed,
  permission: "stock:adjust",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const object = await stockRecord(ctx, input.object, input.id);
    const place = await placeOf(ctx, object, input.place);
    await assertCountedHere(ctx, object, input.id);
    const now = await judgeNow(ctx, input.object, input.id, input.quantity);
    await judgePlace(ctx, input.object, input.id, place, input.quantity);
    await holdToExpected(ctx, input.object, input.id, place, input.expected);
    const movement = movementStatements(
      {
        object: input.object,
        record: input.id,
        quantity: input.quantity,
        kind: "adjusted",
        source: { type: "user", id: ctx.user.id },
        by: ctx.user.id,
        note: input.reason,
        place,
      },
      ctx.now,
    );
    ctx.write(...movement.statements);
    watchLow(ctx, input.object, [input.id]);
    ctx.recordChange({
      object: "stock_movement",
      id: movement.id,
      action: "create",
      after: {
        object: input.object,
        record: input.id,
        place,
        kind: "adjusted",
        quantity: input.quantity,
        reason: input.reason,
      },
    });
    return {
      object: input.object,
      id: input.id,
      movementId: movement.id,
      onHand: now.onHand + input.quantity,
    };
  },
});

/** The record to count for itself again: in the Trash too, so what it was counted as may go. */
async function countedRecord(ctx: HandlerContext, name: string, id: string) {
  const object = getObject(name);
  // Its pack is hidden: the tie still keeps the part out of the Trash, so it can still be ended.
  if (!object && (await readCountedAs(ctx.db, name, id))) return;
  if (!object?.stock) throw unknownObject(name);
  const row = await orgReader(ctx.db)
    .db.selectFrom(visibleTable(orgReader(ctx.db), object, "t"))
    .select("t.id")
    .where("t.id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError(name, id);
}

/** Whether a record's own counter has any held by unpaid orders, and what is on hand there. */
async function ownCounter(ctx: HandlerContext, object: string, id: string) {
  const row = await ctx.db
    .selectFrom("core_capacity")
    .select(["places", "held", "taken"])
    .where("object_type", "=", object)
    .where("record_id", "=", id)
    .executeTakeFirst();
  return {
    held: Number(row?.held ?? 0),
    onHand: Number(row?.places ?? row?.taken ?? 0) - Number(row?.taken ?? 0),
    counted: !row || row.places !== null,
  };
}

export const stockCountAs = defineOperation({
  name: "stock.countAs",
  description:
    "Counts a thing sold as a record kept in several places, so there is one number for both: a " +
    "shop's variant that is also a part in the store and on the vans. Its sales then come off " +
    "that record, first at the place named, then wherever most is held, and buyers are told of " +
    "the total. What it has on hand moves there, to the place named. Its own opening stock and " +
    "corrections are refused from then on: they are made on that record. Several things may be " +
    "counted as one record. Called again with another place, only the place sales come off " +
    "first changes. With `as: null` it is counted by itself again, starting at none: what was " +
    "there stays with the other record. Refused while an unpaid order holds any. Needs " +
    "stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.",
  input: z.object({
    ...target,
    as: z
      .object({
        object: z.string().min(1).max(80).describe("An object whose stock is kept in places"),
        id: z.string().min(1).max(63),
      })
      .nullable()
      .describe("The record it is counted as; null to count it by itself again"),
    place: z
      .string()
      .min(1)
      .max(63)
      .optional()
      .describe(
        "The id of the place's record its sales come off first (the shop's own shelf), and where " +
          "what it has on hand goes. Needed with `as`",
      ),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    countedAs: z
      .object({ object: z.string(), id: z.string(), soldFrom: z.string() })
      .nullable()
      .describe("What it is counted as now"),
    moved: z.number().describe("How many moved to the record it is counted as"),
  }),
  permission: "stock:adjust",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const { object: name, id } = input;
    const object = input.as ? await stockRecord(ctx, name, id) : null;
    if (!object) await countedRecord(ctx, name, id);
    const before = await readCountedAs(ctx.db, name, id);
    const own = await ownCounter(ctx, name, id);
    const done = (countedAs: CountedAs | null, moved = 0) => ({
      object: name,
      id,
      countedAs,
      moved,
    });
    const record = (after: CountedAs | null) =>
      ctx.recordChange({
        object: name,
        id,
        action: "update",
        before: { countedAs: before?.id ?? null, soldFrom: before?.soldFrom ?? null },
        after: { countedAs: after?.id ?? null, soldFrom: after?.soldFrom ?? null },
      });
    const assertNoneHeld = () => {
      if (!own.held) return;
      throw new ConflictError(
        `Unpaid orders hold ${own.held}: try again once they are paid or have run out`,
        { rule: "stock", reason: "held", object: name, record: id, held: own.held },
      );
    };

    if (!input.as) {
      if (input.place !== undefined) {
        throw new ValidationError("Counted by itself, it is in one place: name no place", {
          rule: "stock",
          field: "place",
        });
      }
      if (!before) return done(null);
      assertNoneHeld();
      ctx.write(untieStatement(name, id, ctx.now), countedGuard(ctx.db, name, id, null));
      watchLow(ctx, name, [id]);
      record(null);
      return done(null);
    }

    if (object?.stock?.places) {
      throw new ValidationError(
        `${object.label} is kept in several places itself: it cannot be counted as another record`,
        { rule: "stock", field: "object" },
      );
    }
    const part = await stockRecord(ctx, input.as.object, input.as.id);
    if (!part.stock?.places) {
      throw new ValidationError(
        `${part.label} is kept in one place: only what is kept in several can be shared`,
        { rule: "stock", field: "as" },
      );
    }
    const place = await placeOf(ctx, part, input.place);
    const as: CountedAs = { ...input.as, soldFrom: place };
    if (before && (before.object !== as.object || before.id !== as.id)) {
      throw new ConflictError(
        "It is already counted as another record: count it by itself first (as: null)",
        { rule: "stock", reason: "counted_as", object: name, record: id, countedAs: before },
      );
    }
    if (before) {
      if (before.soldFrom === place) return done(as);
      ctx.write(soldFromStatement(name, id, as, ctx.now), countedGuard(ctx.db, name, id, as));
      record(as);
      return done(as);
    }

    assertNoneHeld();
    const move = (to: Pick<MovementInput, "object" | "record" | "place">, quantity: number) => {
      const movement = movementStatements(
        {
          ...to,
          quantity,
          kind: quantity < 0 ? "moved_out" : "moved_in",
          source: { type: name, id },
          by: ctx.user.id,
        },
        ctx.now,
      );
      ctx.write(...movement.statements);
      ctx.recordChange({
        object: "stock_movement",
        id: movement.id,
        action: "create",
        after: {
          object: to.object,
          record: to.record,
          place: to.place ?? STOCK_PLACE,
          kind: quantity < 0 ? "moved_out" : "moved_in",
          quantity,
        },
      });
    };
    if (own.onHand > 0) {
      move({ object: name, record: id }, -own.onHand);
      move({ object: as.object, record: as.id, place }, own.onHand);
    } else {
      ctx.write(
        stockCounterInsert(name, id, ctx.now),
        stockCounterInsert(as.object, as.id, ctx.now),
      );
    }
    ctx.write(
      tieStatement(name, id, as, ctx.now),
      countedGuard(ctx.db, name, id, as),
      liveGuard(ctx, as.object, as.id),
    );
    watchLow(ctx, name, [id]);
    watchLow(ctx, as.object, [as.id]);
    record(as);
    return done(as, Math.max(own.onHand, 0));
  },
});

const LOCK = (object: string, id: string) =>
  sql`SELECT 1 FROM core_capacity WHERE object_type = ${object} AND record_id = ${id} FOR UPDATE`;

/** `stock.count` with `at`: from here on it is one thing kept at a place of each location. */
async function countAtLocations(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  input: { counted: boolean; at?: { location: string; onHand: number }[] | undefined },
  now: { tied: CountedAs | null; own: Awaited<ReturnType<typeof ownCounter>> },
) {
  const name = object.name;
  const refuse = (message: string, reason: string) => {
    throw new ValidationError(message, { rule: "stock", reason, object: name, record: id });
  };
  const kept = keptAtLocations();
  const at = input.at ?? [];
  if (!input.counted) refuse("Counting stops everywhere at once: name no location", "at");
  if (!kept) return refuse("No pack here keeps stock at locations", "no_places");
  if (now.own.held) refuse("Somebody is paying for one now: try again in a few minutes", "held");
  if (new Set(at.map((a) => a.location)).size !== at.length) refuse("Name a location once", "at");
  const places = await placeByLocation(ctx.db, kept.object);
  // Counted at places already: a location that has none yet joins, and the others are corrected.
  if (
    now.tied &&
    (now.tied.object !== kept.object.name || at.some((a) => places.has(a.location)))
  ) {
    refuse("It is counted there already: correct it with stock.adjust", "tied");
  }
  const title = await recordTitle(ctx, object, id);
  const part =
    now.tied?.id ??
    (await createRecord(
      ctx,
      kept.object,
      { [kept.object.titleField as string]: title },
      { by: "host" },
    ));
  const placed: { place: string; onHand: number }[] = [];
  for (const { location, onHand } of at) {
    let place = places.get(location);
    if (!place) {
      const row = await loadLocation(ctx, location);
      if (!row) throw new NotFoundError("location", location);
      place = await createRecord(
        ctx,
        kept.places,
        {
          [kept.places.titleField as string]: row.name,
          [kept.object.stock?.placesAt as string]: location,
        },
        { by: "host" },
      );
    }
    placed.push({ place, onHand });
  }
  const move = (to: Pick<MovementInput, "object" | "record" | "place">, quantity: number) => {
    if (!quantity) return;
    const movement = movementStatements(
      {
        ...to,
        quantity,
        kind: quantity < 0 ? "moved_out" : "counted",
        source: { type: "user", id: ctx.user.id },
        by: ctx.user.id,
      },
      ctx.now,
    );
    ctx.write(...movement.statements);
  };
  move({ object: name, record: id }, -now.own.onHand);
  for (const { place, onHand } of placed) {
    move({ object: kept.object.name, record: part, place }, onHand);
  }
  if (now.tied) {
    const { onHand } = await readStockNumbers(ctx.db, name, id);
    ctx.recordChange({ object: name, id, action: "update", before: { onHand }, after: { at } });
    return { object: name, id, counted: true, onHand: at.reduce((n, a) => n + a.onHand, onHand) };
  }
  const as = { object: kept.object.name, id: part, soldFrom: placed[0]?.place as string };
  ctx.write(tieStatement(name, id, as, ctx.now), countedGuard(ctx.db, name, id, as));
  watchLow(ctx, name, [id]);
  ctx.recordChange({
    object: name,
    id,
    action: "update",
    before: { countedAs: null },
    after: { countedAs: part, at },
  });
  return { object: name, id, counted: true, onHand: at.reduce((n, a) => n + a.onHand, 0) };
}

/** What a record is called. */
async function recordTitle(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const stored = await loadRecord(ctx, object, id);
  const title = stored?.values[object.titleField ?? ""];
  return typeof title === "string" && title ? title : object.label;
}

export const stockCount = defineOperation({
  name: "stock.count",
  description:
    "Starts or stops counting one thing that is sold. A thing nobody counts is always in stock and " +
    "its sales write nothing in the ledger. Starting takes how many are there now; from then on it " +
    "sells out. Stopping forgets the count (the ledger keeps what moved), and ends counting it as " +
    "another record. Counted already, or not counted already, it changes nothing: correct a count " +
    "with stock.adjust. Needs stock:adjust. An assistant's or MCP client's call always waits for a " +
    "person who holds it too.",
  input: z.object({
    ...target,
    counted: z.boolean(),
    onHand: z
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .default(0)
      .describe("How many there are now, when counting starts"),
    at: z
      .array(
        z.object({
          location: z.string().min(1).max(64),
          onHand: z.number().int().min(0).max(1_000_000),
        }),
      )
      .min(1)
      .max(100)
      .optional()
      .describe(
        "Instead of onHand, how many each location has: it is then counted as a thing of the pack " +
          "that keeps stock at places (stock.countAs), made with a place for each location",
      ),
  }),
  output: z.object({
    object: z.string(),
    id: z.string(),
    counted: z.boolean(),
    onHand: z.number().nullable().describe("Null while nobody counts it"),
  }),
  permission: "stock:adjust",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const { object: name, id } = input;
    const object = await stockRecord(ctx, name, id);
    if (!object.sellable || object.stock?.places) {
      throw new ValidationError(`${object.label} is always counted: only what is sold can stop`, {
        rule: "stock",
        field: "object",
      });
    }
    const tied = await readCountedAs(ctx.db, name, id);
    const own = await ownCounter(ctx, name, id);
    const is = Boolean(tied) || own.counted;
    const now = await readStockNumbers(ctx.db, name, id);
    if (input.at) return countAtLocations(ctx, object, id, input, { tied, own });
    if (is === input.counted) {
      return { object: name, id, counted: is, onHand: is ? now.onHand : null };
    }
    if (tied && own.held) {
      throw new ConflictError(
        `Unpaid orders hold ${own.held}: try again once they are paid or have run out`,
        { rule: "stock", reason: "held", object: name, record: id, held: own.held },
      );
    }
    if (input.counted && input.onHand < own.held) {
      throw new ValidationError(
        `Somebody is paying for ${own.held} now: count those too, or try again in a few minutes`,
        { rule: "stock", reason: "held", object: name, record: id, held: own.held },
      );
    }
    ctx.write(LOCK(name, id).compile(ctx.db));
    if (tied) ctx.write(untieStatement(name, id, ctx.now));
    // Another press got there first: this one changes nothing (an `unmoved` guard that never holds).
    ctx.write(
      sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${name} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM core_capacity WHERE object_type = ${name} AND record_id = ${id} AND pool_record_id IS NULL AND places ${sql.raw(input.counted ? "IS NULL" : "IS NOT NULL")})`.compile(
        ctx.db,
      ),
    );
    if (input.counted) {
      ctx.write(
        sql`UPDATE core_capacity SET places = taken, updated_at = ${ctx.now} WHERE object_type = ${name} AND record_id = ${id} AND held = 0`.compile(
          ctx.db,
        ),
      );
      if (input.onHand > 0) {
        const movement = movementStatements(
          {
            object: name,
            record: id,
            quantity: input.onHand,
            kind: "counted",
            source: { type: "user", id: ctx.user.id },
            by: ctx.user.id,
          },
          ctx.now,
        );
        ctx.write(...movement.statements);
      }
      watchLow(ctx, name, [id]);
    } else {
      const movement = newId("stockMovement");
      // What it had leaves the ledger, so the sum of a thing nobody counts is 0.
      ctx.write(
        sql`INSERT INTO core_stock_movement (id, object_type, record_id, place, quantity, kind, source_type, source_id, by_user, at, note, unit_cost) SELECT ${movement}, object_type, record_id, ${STOCK_PLACE}, taken - places, 'counted', 'user', ${ctx.user.id}, ${ctx.user.id}, CAST(${ctx.now} AS timestamptz), NULL, NULL FROM core_capacity WHERE object_type = ${name} AND record_id = ${id} AND places <> taken`.compile(
          ctx.db,
        ),
        sql`UPDATE core_capacity SET places = NULL, updated_at = ${ctx.now} WHERE object_type = ${name} AND record_id = ${id}`.compile(
          ctx.db,
        ),
        sql`DELETE FROM core_stock_low WHERE object_type = ${name} AND record_id = ${id}`.compile(
          ctx.db,
        ),
      );
    }
    ctx.recordChange({
      object: name,
      id,
      action: "update",
      before: { counted: is, ...(is ? { onHand: now.onHand } : {}) },
      after: { counted: input.counted, ...(input.counted ? { onHand: input.onHand } : {}) },
    });
    return {
      object: name,
      id,
      counted: input.counted,
      onHand: input.counted ? input.onHand : null,
    };
  },
});

export const stockReturn = defineOperation({
  name: "stock.return",
  description:
    "Puts back on the shelf what somebody brought back from an order: some or all of one line, up " +
    "to what it sold less what came back already. Written in the ledger as `returned`, at the place " +
    "it was sold from unless another is named. It moves no money: a refund is order.refund. What is " +
    "broken is not put back. Needs stock:adjust. An assistant's or MCP client's call always waits " +
    "for a person who holds it too.",
  input: z.object({
    order: z.string().min(1).max(64),
    line: z.string().min(1).max(64).describe("The order line's id"),
    quantity: z.number().int().min(1).max(1_000).default(1),
    place: placeInput,
    note: z.string().trim().max(500).optional(),
  }),
  output: z.object({
    movementId: z.string(),
    returned: z.number().describe("How many of the line have come back in all"),
    left: z.number().describe("How many more of it could"),
  }),
  permission: "stock:adjust",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const line = await ctx.db
      .selectFrom("core_order_line")
      .select(["id", "title"])
      .where("id", "=", input.line)
      .where("order_id", "=", input.order)
      .executeTakeFirst();
    if (!line) throw new NotFoundError("order line", input.line);
    const rows = await ctx.db
      .selectFrom("core_stock_movement")
      .select(["object_type", "record_id", "place", "quantity", "kind"])
      .where("source_type", "=", "order_line")
      .where("source_id", "=", input.line)
      .where("kind", "in", ["sold", "returned"])
      .orderBy("id")
      .execute();
    const from = rows.find((r) => r.kind === "sold");
    if (!from) {
      throw new ValidationError(`${line.title} was not counted when it was sold`, {
        rule: "stock",
        reason: "not_counted",
        line: input.line,
      });
    }
    const sum = (kind: string) =>
      rows.filter((r) => r.kind === kind).reduce((n, r) => n + Number(r.quantity), 0);
    const left = -sum("sold") - sum("returned");
    if (input.quantity > left) {
      throw new ValidationError(
        left > 0 ? `Only ${left} of ${line.title} can come back` : `All of ${line.title} came back`,
        { rule: "stock", reason: "returned", line: input.line, left },
      );
    }
    const object = await stockRecord(ctx, from.object_type, from.record_id);
    const { counted } = await ownCounter(ctx, from.object_type, from.record_id);
    if (!counted) {
      throw new ValidationError(
        `Nobody counts ${line.title} any more: there is nothing to add to`,
        {
          rule: "stock",
          reason: "not_counted",
          line: input.line,
        },
      );
    }
    const place = input.place ? await placeOf(ctx, object, input.place) : from.place;
    const movement = movementStatements(
      {
        object: from.object_type,
        record: from.record_id,
        quantity: input.quantity,
        kind: "returned",
        source: { type: "order_line", id: input.line },
        by: ctx.user.id,
        note: input.note || null,
        place,
      },
      ctx.now,
    );
    ctx.write(
      LOCK(from.object_type, from.record_id).compile(ctx.db),
      // Two presses at once: the second sees the first's row once it holds the counter.
      sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${from.object_type} AS text), CAST(${from.record_id} AS text), -1 WHERE (SELECT -sum(quantity) FROM core_stock_movement WHERE source_type = 'order_line' AND source_id = ${input.line} AND kind IN ('sold', 'returned')) < ${input.quantity}`.compile(
        ctx.db,
      ),
      ...movement.statements,
    );
    watchLow(ctx, from.object_type, [from.record_id]);
    ctx.recordChange({
      object: "stock_movement",
      id: movement.id,
      action: "create",
      after: {
        object: from.object_type,
        record: from.record_id,
        place,
        kind: "returned",
        quantity: input.quantity,
        order: input.order,
      },
    });
    return {
      movementId: movement.id,
      returned: sum("returned") + input.quantity,
      left: left - input.quantity,
    };
  },
});

export const stockOperations = [
  stockGet,
  stockMovements,
  stockLevels,
  stockOpening,
  stockAdjust,
  stockCountAs,
  stockCount,
  stockReturn,
] as const;
