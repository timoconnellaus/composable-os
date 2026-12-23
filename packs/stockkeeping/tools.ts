// Stock's tools (stage 105 step 2). They become operations x.stockkeeping.<tool>, run in the sandbox and
// reach the host only through ctx.ops. No tool writes a number of stock: what a place holds is the
// host's ledger and its level for each place (`stock.levels`, `stock.movements`, ADR 1387), and a
// stocktake sets a place by being moved to `finished` (the count lines' `stockMoves`, ADR 0681).
//
// Who may call which:
//   - stockkeeping:count (every admin and member, and the stockroom role): `stockAt`, `stocktakes`,
//     `stocktake`, `startStocktake`, `count`, and, as a person's act an AI's call waits for,
//     `finishStocktake` and `undoFinish`;
//   - every staff account, in person (`anyStaff`): `myPlaces`, `myStockAt`, `myStocktake` and
//     `countMine`, which answer only for a place the caller holds (a `stockkeeping.holder` record names
//     their account). The account is the one the host verified (`ctx.caller`), never an input.
//
// A count that arrives late or twice (a phone with poor signal, stage 105 step 5): every count
// carries a key made once on the phone and the time it was counted there. The same key again
// changes nothing; of two counts of one part the later by its own time is kept, whichever arrived
// first.
//
// A part used after it was counted: the count line keeps what the place held when the part was
// counted (`recorded`); what the place holds now less that is what moved since (`moved`), and the
// place is set to counted plus moved (`final`). Finishing works `final` out again just before
// the move, so a part taken off the van between the count and the finish ends right.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";

export const PLACE = "stockkeeping.place";
export const HOLDER = "stockkeeping.holder";
export const PART = "stockkeeping.part";
export const STOCKTAKE = "stockkeeping.stocktake";
export const LINE = "stockkeeping.countline";
export const USED = "stockkeeping.use";
export const PUTBACK = "stockkeeping.putback";
export const COUNT = "stockkeeping:count";
/** Taking a part off a place you hold as you use it, and putting one back. */
export const USE = "stockkeeping:use";

/** The most parts one stocktake counts: the host moves that many lines in one batch. */
export const STOCKTAKE_MAX_LINES = 500;
/** How long after finishing a stocktake its finish can be undone (U20). */
export const UNDO_MINUTES = 10;
/** How long after using a part it can be put back with Undo (U20). */
export const PUT_BACK_MINUTES = 10;

interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
}
interface Page {
  items: HostRecord[];
  nextCursor?: string | null;
}
type Filter = Record<string, unknown>;

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number => (value === null || value === undefined ? 0 : Number(value));
/** A relation's or a user field's value as an id (either may be read as `{ id }`). */
function idOf(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && "id" in value)
    return text((value as { id: unknown }).id);
  return null;
}
const id = z.string().min(1).max(64);
const instant = z.string().datetime({ offset: true });
const codeOf = (error: unknown) =>
  error instanceof OpsCallError ? error.code : (error as { code?: string })?.code;
const refuse = (rule: string, message: string, extra: Record<string, unknown> = {}) =>
  new OpsCallError("conflict", message, { rule, ...extra });

function staffOf(ctx: ExtensionContext) {
  if (ctx.caller?.kind !== "staff") {
    throw new OpsCallError("forbidden", "Only a staff member uses this tool");
  }
  return ctx.caller;
}

const get = (ctx: ExtensionContext, object: string, recordId: string) =>
  ctx.ops.call<HostRecord>("record.get", { object, id: recordId });

/** Every record of `object` matching `filter`, up to `max`. */
async function all(
  ctx: ExtensionContext,
  object: string,
  filter: Filter,
  max = 1000,
  sort?: { field: string; direction: "asc" | "desc" },
) {
  const found: HostRecord[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await ctx.ops.call<Page>("record.list", {
      object,
      filter,
      limit: 100,
      ...(sort ? { sort } : {}),
      ...(cursor ? { cursor } : {}),
    });
    found.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && found.length < max);
  return found.slice(0, max);
}

/** Records of `object` by id. */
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

interface Levels {
  items: { id: string; onHand: number }[];
  nextCursor: string | null;
}

/** What `place` holds of each part (of `ids`, or of every part it holds any of), by part id. */
async function levelsAt(ctx: ExtensionContext, place: string, ids?: readonly string[]) {
  const held = new Map<string, number>();
  if (ids) {
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 500) {
      const page = await ctx.ops.call<Levels>("stock.levels", {
        object: PART,
        place,
        ids: unique.slice(i, i + 500),
        limit: 500,
      });
      for (const row of page.items) held.set(row.id, row.onHand);
    }
    return held;
  }
  let after: string | null = null;
  do {
    const page: Levels = await ctx.ops.call<Levels>("stock.levels", {
      object: PART,
      place,
      limit: 500,
      ...(after ? { after } : {}),
    });
    for (const row of page.items) held.set(row.id, row.onHand);
    after = page.nextCursor;
  } while (after && held.size < 5000);
  return held;
}

interface Movements {
  items: { id: string; quantity: number; at: string }[];
  nextCursor: string | null;
}

/** What came on or off `place` of `part` after `since`, from the ledger. */
async function movedSince(ctx: ExtensionContext, place: string, part: string, since: string) {
  const from = Date.parse(since);
  let sum = 0;
  let before: string | null = null;
  for (let pages = 0; pages < 5; pages += 1) {
    const page: Movements = await ctx.ops.call<Movements>("stock.movements", {
      object: PART,
      id: part,
      place,
      limit: 100,
      ...(before ? { before } : {}),
    });
    let older = false;
    for (const row of page.items) {
      if (Date.parse(row.at) > from) sum += row.quantity;
      else older = true;
    }
    if (older || !page.nextCursor) break;
    before = page.nextCursor;
  }
  return sum;
}

// ---------------------------------------------------------------------------------------------
// What the tools answer

const partRow = z.object({
  partId: z.string(),
  name: z.string().nullable(),
  code: z.string().nullable(),
  unit: z.string().nullable().describe('What one of it is ("Rolls"); null: each'),
  onHand: z.number().describe("What this place holds"),
});

const lineOut = z.object({
  id: z.string(),
  partId: z.string(),
  name: z.string().nullable(),
  code: z.string().nullable(),
  unit: z.string().nullable(),
  counted: z.number(),
  recorded: z.number().describe("What the place held when the part was counted"),
  moved: z.number().describe("What came on or off the place after the part was counted"),
  final: z.number().describe("Counted with what moved since: what finishing sets the place to"),
  difference: z.number().describe("Counted less recorded: negative is short, positive is over"),
  countedBy: z.string().nullable(),
  countedByName: z.string().nullable(),
  countedAt: z.string().nullable(),
  firstCountedByName: z
    .string()
    .nullable()
    .describe("Who counted it first, when someone else counted it again"),
});
type LineOut = z.infer<typeof lineOut>;

const takeOut = z.object({
  id: z.string(),
  place: z.object({ id: z.string(), name: z.string().nullable() }),
  state: z.enum(["counting", "finished"]),
  startedBy: z.string().nullable(),
  startedByName: z.string().nullable(),
  startedAt: z.string().nullable(),
  finishedBy: z.string().nullable(),
  finishedByName: z.string().nullable(),
  finishedAt: z.string().nullable(),
  undone: z.boolean().describe("Its finish was undone: the place was put back"),
  continues: z.string().nullable().describe("The undone stocktake whose counts this carries on"),
  partsCounted: z.number().describe("Parts with a count"),
  partsLeft: z
    .number()
    .nullable()
    .describe("While it is counted: parts the place holds that nobody has counted. Else null"),
  differences: z
    .number()
    .nullable()
    .describe("Once finished: parts counted above or below what was recorded. Else null"),
});
type TakeOut = z.infer<typeof takeOut>;

const takeDetail = takeOut.extend({
  lines: z.array(lineOut),
  notCounted: z
    .array(partRow)
    .describe("Parts the place holds that nobody has counted: left as recorded"),
  short: z.number().describe("Parts counted below what was recorded"),
  over: z.number().describe("Parts counted above what was recorded"),
  undoUntil: z.string().nullable().describe("Until when the finish can be undone; null: it cannot"),
});

function takeOf(
  record: HostRecord,
  placeName: string | null,
  undone: boolean,
  progress?: { counted: number; left: number },
): TakeOut {
  const v = record.values;
  const finished = v.state === "finished";
  return {
    id: record.id,
    place: { id: idOf(v.place) ?? "", name: placeName },
    state: v.state === "finished" ? "finished" : "counting",
    startedBy: idOf(v.startedBy),
    startedByName: text(v.startedByName),
    startedAt: text(v.startedAt),
    finishedBy: idOf(v.finishedBy),
    finishedByName: text(v.finishedByName),
    finishedAt: text(v.finishedAt),
    undone,
    continues: idOf(v.continues),
    partsCounted: finished ? num(v.partsCounted) : (progress?.counted ?? 0),
    partsLeft: finished ? null : (progress?.left ?? 0),
    differences: finished ? num(v.differences) : null,
  };
}

function lineOf(record: HostRecord, part: HostRecord | undefined, movedNow?: number): LineOut {
  const v = record.values;
  const counted = num(v.counted);
  const recorded = num(v.recorded);
  const moved = movedNow ?? num(v.moved);
  return {
    id: record.id,
    partId: idOf(v.part) ?? "",
    name: text(part?.values.name),
    code: text(part?.values.code),
    unit: text(part?.values.unit),
    counted,
    recorded,
    moved,
    final: movedNow === undefined ? num(v.final) : Math.max(0, counted + moved),
    difference: counted - recorded,
    countedBy: idOf(v.countedBy),
    countedByName: text(v.countedByName),
    countedAt: text(v.countedAt),
    firstCountedByName:
      text(v.firstCountedByName) && idOf(v.firstCountedBy) !== idOf(v.countedBy)
        ? text(v.firstCountedByName)
        : null,
  };
}

const rowOf = (part: HostRecord, onHand: number): z.infer<typeof partRow> => ({
  partId: part.id,
  name: text(part.values.name),
  code: text(part.values.code),
  unit: text(part.values.unit),
  onHand,
});
const byName = (a: { name: string | null }, b: { name: string | null }) =>
  (a.name ?? "").localeCompare(b.name ?? "");

const linesOf = (ctx: ExtensionContext, stocktakeId: string) =>
  all(ctx, LINE, { field: "stocktake", op: "eq", value: stocktakeId }, STOCKTAKE_MAX_LINES);

/** The stocktake that undid `stocktakeId`'s finish, if one did. */
async function undoOf(ctx: ExtensionContext, stocktakeId: string) {
  const page = await ctx.ops.call<Page>("record.list", {
    object: STOCKTAKE,
    filter: { field: "undoes", op: "eq", value: stocktakeId },
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** The stocktake of `place` not finished, if there is one. */
async function openAt(ctx: ExtensionContext, place: string) {
  const page = await ctx.ops.call<Page>("record.list", {
    object: STOCKTAKE,
    filter: {
      and: [
        { field: "place", op: "eq", value: place },
        { field: "state", op: "eq", value: "counting" },
        { field: "undoes", op: "is_null" },
      ],
    },
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** How long an undo's own stocktake may stand open before it is taken for one that died. */
const UNDO_LEFT_MS = 60_000;

/**
 * Clears what an undo that died halfway left at `place`: its own stocktake, made and never
 * finished, which no list shows and which would hold the place against every new stocktake. It
 * goes to Trash (the place's stock was never moved by it). One made in the last minute is an undo
 * still running, and is refused as that.
 */
async function clearDeadUndo(ctx: ExtensionContext, place: string) {
  const left = await all(
    ctx,
    STOCKTAKE,
    {
      and: [
        { field: "place", op: "eq", value: place },
        { field: "state", op: "eq", value: "counting" },
        { field: "undoes", op: "is_not_null" },
      ],
    },
    5,
  );
  for (const take of left) {
    if (Date.parse(text(take.values.startedAt) ?? "") + UNDO_LEFT_MS > Date.now()) {
      throw refuse("undo_running", "A finish of this place is being undone: try again in a minute");
    }
    await ctx.ops.call("record.delete", { object: STOCKTAKE, id: take.id });
  }
}

/** Refuses unless the caller holds `place`. */
async function mustHold(ctx: ExtensionContext, place: string) {
  const staff = staffOf(ctx);
  const page = await ctx.ops.call<Page>("record.list", {
    object: HOLDER,
    filter: {
      and: [
        { field: "place", op: "eq", value: place },
        { field: "staff", op: "eq", value: staff.userId },
      ],
    },
    limit: 1,
  });
  if (!page.items.length) throw new OpsCallError("forbidden", "You do not hold this place");
  return staff;
}

// ---------------------------------------------------------------------------------------------
// A place's stock

const stockAtInput = z.object({
  placeId: id,
  search: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .optional()
    .describe("Part of a part's name: finds parts the place holds none of too"),
  after: z.string().max(63).optional().describe("nextCursor of the last page"),
});
const stockAtOutput = z.object({
  place: z.object({ id: z.string(), name: z.string().nullable() }),
  parts: z.array(partRow),
  nextCursor: z.string().nullable(),
});

async function readStockAt(ctx: ExtensionContext, input: z.infer<typeof stockAtInput>) {
  const place = await get(ctx, PLACE, input.placeId);
  const head = { id: place.id, name: text(place.values.name) };
  if (input.search) {
    const page = await ctx.ops.call<Page>("record.list", {
      object: PART,
      filter: { field: "name", op: "contains", value: input.search },
      limit: 50,
    });
    const held = page.items.length
      ? await levelsAt(
          ctx,
          place.id,
          page.items.map((p) => p.id),
        )
      : new Map<string, number>();
    return {
      place: head,
      parts: page.items.map((p) => rowOf(p, held.get(p.id) ?? 0)).sort(byName),
      nextCursor: null,
    };
  }
  const page = await ctx.ops.call<Levels>("stock.levels", {
    object: PART,
    place: place.id,
    limit: 200,
    ...(input.after ? { after: input.after } : {}),
  });
  const parts = await byIds(
    ctx,
    PART,
    page.items.map((row) => row.id),
  );
  return {
    place: head,
    parts: page.items
      .flatMap((row) => {
        const part = parts.get(row.id);
        return part ? [rowOf(part, row.onHand)] : [];
      })
      .sort(byName),
    nextCursor: page.nextCursor,
  };
}

export const stockAt = defineTool({
  description:
    "What one stock place (the warehouse, a van) holds: each part it holds any of, with how " +
    "many, 200 a page. With search, the parts whose name contains it, held there or not. The " +
    "numbers are the host's, from the stock ledger. Read-only.",
  input: stockAtInput,
  output: stockAtOutput,
  risk: "read",
  permission: COUNT,
  handler: (input, ctx) => readStockAt(ctx, input),
});

export const myStockAt = defineTool({
  description:
    "What a stock place you hold (your van) has in it: each part with how many. Refused for a " +
    "place you do not hold. A person's own read.",
  input: stockAtInput,
  output: stockAtOutput,
  risk: "read",
  anyStaff: true,
  humanOnly: true,
  async handler(input, ctx) {
    await mustHold(ctx, input.placeId);
    return readStockAt(ctx, input);
  },
});

export const myPlaces = defineTool({
  description:
    "The stock places you hold (your van), each with the stocktake of it that is not finished, " +
    "if there is one. A person's own read.",
  input: z.object({}),
  output: z.object({
    places: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        kind: z.string().nullable(),
        stocktakeId: z.string().nullable().describe("The stocktake of it being counted"),
      }),
    ),
  }),
  risk: "read",
  anyStaff: true,
  humanOnly: true,
  async handler(_input, ctx) {
    const staff = staffOf(ctx);
    const held = await all(ctx, HOLDER, { field: "staff", op: "eq", value: staff.userId }, 100);
    const ids = held.flatMap((h) => idOf(h.values.place) ?? []);
    if (!ids.length) return { places: [] };
    const places = await byIds(ctx, PLACE, ids);
    const open = await all(
      ctx,
      STOCKTAKE,
      {
        and: [
          { field: "place", op: "in", value: ids },
          { field: "state", op: "eq", value: "counting" },
          { field: "undoes", op: "is_null" },
        ],
      },
      100,
    );
    const openBy = new Map(open.map((t) => [idOf(t.values.place), t.id]));
    return {
      places: [...places.values()]
        .filter((p) => p.values.inUse !== false)
        .map((p) => ({
          id: p.id,
          name: text(p.values.name),
          kind: text(p.values.kind),
          stocktakeId: openBy.get(p.id) ?? null,
        }))
        .sort(byName),
    };
  },
});

/** The most parts the stock list answers in one call. */
export const STOCK_LIST_MAX = 1000;
/** The most places one stock list answers for. */
export const STOCK_LIST_PLACES = 200;

export const stockList = defineTool({
  description:
    "Every part in use with how many each stock place holds and the total, by name: the " +
    "business's stock at a glance. With search, the parts whose name contains it. The numbers " +
    "are the host's, from the stock ledger. Read-only.",
  input: z.object({ search: z.string().trim().min(2).max(80).optional() }),
  output: z.object({
    places: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
    parts: z.array(
      z.object({
        partId: z.string(),
        name: z.string().nullable(),
        code: z.string().nullable(),
        unit: z.string().nullable(),
        total: z.number().describe("In all places"),
        at: z
          .array(z.object({ placeId: z.string(), onHand: z.number() }))
          .describe("Each place that holds any, in the order of places"),
      }),
    ),
    truncated: z.boolean().describe("There are more parts than one call answers: search"),
    morePlaces: z
      .boolean()
      .describe("There are more places than one call answers for: the totals leave them out"),
  }),
  risk: "read",
  permission: COUNT,
  async handler(input, ctx) {
    const inUse: Filter = { field: "inUse", op: "neq", value: false };
    const [everyPlace, found] = await Promise.all([
      all(ctx, PLACE, inUse, STOCK_LIST_PLACES + 1),
      all(
        ctx,
        PART,
        input.search
          ? { and: [inUse, { field: "name", op: "contains", value: input.search }] }
          : inUse,
        STOCK_LIST_MAX + 1,
      ),
    ]);
    const sorted = everyPlace
      .slice(0, STOCK_LIST_PLACES)
      .map((p) => ({ id: p.id, name: text(p.values.name) }))
      .sort(byName);
    const levels = await Promise.all(sorted.map((place) => levelsAt(ctx, place.id)));
    return {
      places: sorted,
      parts: found
        .slice(0, STOCK_LIST_MAX)
        .map((part) => {
          const at = sorted.flatMap((place, i) => {
            const onHand = levels[i]?.get(part.id) ?? 0;
            return onHand ? [{ placeId: place.id, onHand }] : [];
          });
          return {
            partId: part.id,
            name: text(part.values.name),
            code: text(part.values.code),
            unit: text(part.values.unit),
            total: at.reduce((sum, row) => sum + row.onHand, 0),
            at,
          };
        })
        .sort(byName),
      truncated: found.length > STOCK_LIST_MAX,
      morePlaces: everyPlace.length > STOCK_LIST_PLACES,
    };
  },
});

export const places = defineTool({
  description:
    "The stock places in use (the warehouse, each van), by name: each with the stocktake of it " +
    "that is not finished, if there is one, and when its last stocktake finished. For choosing " +
    "the place to count. Read-only.",
  input: z.object({}),
  output: z.object({
    places: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        kind: z.string().nullable(),
        stocktakeId: z.string().nullable().describe("The stocktake of it being counted"),
        lastFinishedAt: z.string().nullable().describe("When its last stocktake finished"),
      }),
    ),
  }),
  risk: "read",
  permission: COUNT,
  async handler(_input, ctx) {
    // The open ones are read on their own (one for a place at most), and the finished newest
    // first, so neither is lost behind a long history.
    const mine = { field: "undoes", op: "is_null" };
    const [every, counting, done] = await Promise.all([
      all(ctx, PLACE, { field: "inUse", op: "neq", value: false }, 500),
      all(ctx, STOCKTAKE, { and: [mine, { field: "state", op: "eq", value: "counting" }] }, 500),
      all(ctx, STOCKTAKE, { and: [mine, { field: "state", op: "eq", value: "finished" }] }, 1000, {
        field: "finishedAt",
        direction: "desc",
      }),
    ]);
    const open = new Map(counting.map((take) => [idOf(take.values.place) ?? "", take.id]));
    const last = new Map<string, string>();
    for (const take of done) {
      const place = idOf(take.values.place) ?? "";
      const finishedAt = text(take.values.finishedAt);
      if (finishedAt && finishedAt > (last.get(place) ?? "")) last.set(place, finishedAt);
    }
    return {
      places: every
        .map((p) => ({
          id: p.id,
          name: text(p.values.name),
          kind: text(p.values.kind),
          stocktakeId: open.get(p.id) ?? null,
          lastFinishedAt: last.get(p.id) ?? null,
        }))
        .sort(byName),
    };
  },
});

// ---------------------------------------------------------------------------------------------
// Stocktakes

export const stocktakes = defineTool({
  description:
    "The stocktakes, newest first: each with its place, whether it is being counted or " +
    "finished, who started and finished it and when, and whether its finish was undone. " +
    "Narrow it with placeId or state. Read-only.",
  input: z.object({
    placeId: id.optional(),
    state: z.enum(["counting", "finished"]).optional(),
  }),
  output: z.object({ stocktakes: z.array(takeOut) }),
  risk: "read",
  permission: COUNT,
  async handler(input, ctx) {
    const filter: Filter[] = [{ field: "undoes", op: "is_null" }];
    if (input.placeId) filter.push({ field: "place", op: "eq", value: input.placeId });
    // Every one being counted (one for a place at most), then the newest finished: a long
    // history drops its oldest, never one still open.
    const read = (state: "counting" | "finished", max: number) =>
      all(ctx, STOCKTAKE, { and: [...filter, { field: "state", op: "eq", value: state }] }, max, {
        field: "startedAt",
        direction: "desc",
      });
    const takes = [
      ...(input.state === "finished" ? [] : await read("counting", 500)),
      ...(input.state === "counting" ? [] : await read("finished", 200)),
    ];
    const places = await byIds(
      ctx,
      PLACE,
      takes.flatMap((t) => idOf(t.values.place) ?? []),
    );
    const finished = takes.filter((t) => t.values.state === "finished").map((t) => t.id);
    const undone = new Set<string>();
    for (let i = 0; i < finished.length; i += 100) {
      const undos = await all(ctx, STOCKTAKE, {
        field: "undoes",
        op: "in",
        value: finished.slice(i, i + 100),
      });
      for (const u of undos) undone.add(idOf(u.values.undoes) ?? "");
    }
    // A stocktake being counted says how far it is: one for a place at most, so a few reads.
    const progress = new Map<string, { counted: number; left: number }>();
    for (const take of takes) {
      if (take.values.state === "finished") continue;
      const [lines, held] = await Promise.all([
        linesOf(ctx, take.id),
        levelsAt(ctx, idOf(take.values.place) ?? ""),
      ]);
      const counted = new Set(lines.flatMap((l) => idOf(l.values.part) ?? []));
      progress.set(take.id, {
        counted: counted.size,
        left: [...held.keys()].filter((part) => !counted.has(part)).length,
      });
    }
    return {
      stocktakes: takes
        .map((t) =>
          takeOf(
            t,
            text(places.get(idOf(t.values.place) ?? "")?.values.name),
            undone.has(t.id),
            progress.get(t.id),
          ),
        )
        .sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? "")),
    };
  },
});

async function readStocktake(ctx: ExtensionContext, take: HostRecord) {
  const placeId = idOf(take.values.place) ?? "";
  const counting = take.values.state !== "finished";
  const [place, lines, undo] = await Promise.all([
    get(ctx, PLACE, placeId),
    linesOf(ctx, take.id),
    counting ? null : undoOf(ctx, take.id),
  ]);
  const held = counting ? await levelsAt(ctx, placeId) : new Map<string, number>();
  const counted = new Set(lines.flatMap((l) => idOf(l.values.part) ?? []));
  const missing = [...held.keys()].filter((part) => !counted.has(part));
  const parts = await byIds(ctx, PART, [...counted, ...missing]);
  const out = lines
    .map((line) => {
      const part = idOf(line.values.part) ?? "";
      // While it is counted, what moved since is read now; once finished, what finishing kept.
      const moved = counting ? (held.get(part) ?? 0) - num(line.values.recorded) : undefined;
      return lineOf(line, parts.get(part), moved);
    })
    .sort(byName);
  const finishedAt = text(take.values.finishedAt);
  const until = finishedAt ? new Date(Date.parse(finishedAt) + UNDO_MINUTES * 60_000) : null;
  return {
    ...takeOf(take, text(place.values.name), undo !== null, {
      counted: out.length,
      left: missing.length,
    }),
    lines: out,
    notCounted: missing
      .flatMap((part) => {
        const record = parts.get(part);
        return record ? [rowOf(record, held.get(part) ?? 0)] : [];
      })
      .sort(byName),
    short: out.filter((l) => l.difference < 0).length,
    over: out.filter((l) => l.difference > 0).length,
    undoUntil:
      until && !undo && !take.values.undoes && until.getTime() > Date.now()
        ? until.toISOString()
        : null,
  };
}

export const stocktake = defineTool({
  description:
    "One stocktake: its place and state, every part counted (counted, what the place held, " +
    "what moved since and the difference), the parts the place holds that nobody has counted, " +
    "how many are short and over, and until when a finish can be undone. Read-only.",
  input: z.object({ stocktakeId: id }),
  output: takeDetail,
  risk: "read",
  permission: COUNT,
  handler: async (input, ctx) => readStocktake(ctx, await get(ctx, STOCKTAKE, input.stocktakeId)),
});

export const myStocktake = defineTool({
  description:
    "The stocktake being counted at a place you hold (your van), with what is counted and what " +
    "is not; null when none is open. Refused for a place you do not hold. A person's own read.",
  input: z.object({ placeId: id }),
  output: z.object({ stocktake: takeDetail.nullable() }),
  risk: "read",
  anyStaff: true,
  humanOnly: true,
  async handler(input, ctx) {
    await mustHold(ctx, input.placeId);
    const open = await openAt(ctx, input.placeId);
    return { stocktake: open ? await readStocktake(ctx, open) : null };
  },
});

async function makeStocktake(
  ctx: ExtensionContext,
  place: HostRecord,
  extra: Record<string, unknown> = {},
) {
  const staff = staffOf(ctx);
  return ctx.ops.call<HostRecord>("record.create", {
    object: STOCKTAKE,
    values: {
      name: text(place.values.name) ?? "Stocktake",
      place: place.id,
      startedBy: staff.userId,
      startedByName: staff.name,
      startedAt: new Date().toISOString(),
      ...extra,
    },
  });
}

/** The refusal for a place that has a stocktake not finished, naming who started it. */
const openRefusal = (open: HostRecord) =>
  refuse(
    "stocktake_open",
    `A stocktake of this place is not finished: ${
      text(open.values.startedByName) ?? "someone"
    } started it`,
    {
      stocktakeId: open.id,
      startedBy: idOf(open.values.startedBy),
      startedByName: text(open.values.startedByName),
      startedAt: text(open.values.startedAt),
    },
  );

export const startStocktake = defineTool({
  description:
    "Starts a stocktake of one stock place (the warehouse, a van). A place has one stocktake " +
    "not finished at a time: a second is refused, naming who started the first and when. " +
    "Changes no stock: counting and finishing do the rest. A person's act: an assistant's " +
    "call waits for one.",
  input: z.object({
    placeId: id,
    requestId: z
      .string()
      .trim()
      .min(8)
      .max(64)
      .optional()
      .describe("A key made once for this start and sent again on a retry"),
  }),
  output: z.object({ stocktakeId: z.string() }),
  permission: COUNT,
  // It may send an undo's own stocktake, left by an undo that died halfway, to Trash: leaving
  // that state is a person's act, as finishing is.
  personApproves: true,
  async handler(input, ctx) {
    const place = await get(ctx, PLACE, input.placeId);
    if (place.values.inUse === false) {
      throw refuse("place_not_in_use", "This place is not in use");
    }
    const mine = async () => {
      if (!input.requestId) return null;
      const page = await ctx.ops.call<Page>("record.list", {
        object: STOCKTAKE,
        filter: { field: "requestKey", op: "eq", value: input.requestId },
        limit: 1,
      });
      return page.items[0] ?? null;
    };
    const before = await mine();
    if (before) return { stocktakeId: before.id };
    const open = await openAt(ctx, place.id);
    if (open) throw openRefusal(open);
    await clearDeadUndo(ctx, place.id);
    try {
      const made = await makeStocktake(
        ctx,
        place,
        input.requestId ? { requestKey: input.requestId } : {},
      );
      return { stocktakeId: made.id };
    } catch (error) {
      // Two starts at once: the host keeps one (its unique rule), and this one is told whose.
      if (codeOf(error) !== "conflict") throw error;
      const again = await mine();
      if (again) return { stocktakeId: again.id };
      const other = await openAt(ctx, place.id);
      if (other) throw openRefusal(other);
      throw error;
    }
  },
});

// ---------------------------------------------------------------------------------------------
// Counting

const countInput = z.object({
  stocktakeId: id,
  partId: id,
  counted: z.number().int().min(0).max(1_000_000).describe("Whole units, zero or more"),
  countId: z
    .string()
    .trim()
    .min(8)
    .max(64)
    .describe("A key made once for this count where it was entered: sent again, nothing changes"),
  countedAt: instant
    .optional()
    .describe("When it was counted, on the phone's clock. Left out: now. Of two the later is kept"),
});
const countOutput = z.object({
  line: lineOut,
  kept: z
    .enum(["this", "same", "later"])
    .describe(
      "this: the count was kept. same: it was sent before. later: a later count of the part " +
        "was already kept, so this one was not",
    ),
});

async function enterCount(
  ctx: ExtensionContext,
  take: HostRecord,
  input: z.infer<typeof countInput>,
) {
  const staff = staffOf(ctx);
  // (A stocktake that puts a place back after an undo is the tool's own: nobody counts in it.)
  if (take.values.state !== "counting" || take.values.undoes) {
    throw refuse("stocktake_finished", "This stocktake is finished: the count was not kept");
  }
  const place = idOf(take.values.place) ?? "";
  const part = await get(ctx, PART, input.partId);
  // A phone's clock ahead of the host's counts as now, so no count beats every later one; and
  // one behind counts as when the stocktake started, so "moved since" never reaches back past it
  // (a count dated years ago would take the place's whole history for movements since).
  const now = Date.now();
  const started = Date.parse(text(take.values.startedAt) ?? "") || now;
  const asked = input.countedAt ? Date.parse(input.countedAt) : now;
  const at = new Date(Math.min(Math.max(asked, Math.min(started, now)), now));
  const find = async () =>
    (
      await ctx.ops.call<Page>("record.list", {
        object: LINE,
        filter: {
          and: [
            { field: "stocktake", op: "eq", value: take.id },
            { field: "part", op: "eq", value: part.id },
          ],
        },
        limit: 1,
      })
    ).items[0] ?? null;
  const judge = (line: HostRecord) => {
    if (text(line.values.countKey) === input.countId) return "same" as const;
    const kept = text(line.values.countedAt);
    return kept && Date.parse(kept) >= at.getTime() ? ("later" as const) : null;
  };
  let existing = await find();
  const settled = existing ? judge(existing) : null;
  if (existing && settled) return { line: lineOf(existing, part), kept: settled };

  const [held, moved] = await Promise.all([
    levelsAt(ctx, place, [part.id]),
    movedSince(ctx, place, part.id, at.toISOString()),
  ]);
  const values = {
    counted: input.counted,
    recorded: (held.get(part.id) ?? 0) - moved,
    moved,
    final: Math.max(0, input.counted + moved),
    countedBy: staff.userId,
    countedByName: staff.name,
    countedAt: at.toISOString(),
    countKey: input.countId,
  };
  if (!existing) {
    const lines = await ctx.ops.call<{ count: number }>("record.count", {
      object: LINE,
      filter: { field: "stocktake", op: "eq", value: take.id },
    });
    if (lines.count >= STOCKTAKE_MAX_LINES) {
      throw refuse(
        "stocktake_full",
        `A stocktake counts at most ${STOCKTAKE_MAX_LINES} parts: finish this one and start another`,
      );
    }
    try {
      const made = await ctx.ops.call<HostRecord>("record.create", {
        object: LINE,
        values: {
          name: text(part.values.name) ?? "Count",
          stocktake: take.id,
          part: part.id,
          firstCountedBy: staff.userId,
          firstCountedByName: staff.name,
          ...values,
        },
      });
      return { line: lineOf(made, part), kept: "this" as const };
    } catch (error) {
      // Two people counted the part at once: the host kept one line, and this count joins it.
      if (codeOf(error) !== "conflict") throw error;
      existing = await find();
      if (!existing) throw error;
      const again = judge(existing);
      if (again) return { line: lineOf(existing, part), kept: again };
    }
  }
  const changed = await ctx.ops.call<HostRecord>("record.update", {
    object: LINE,
    id: existing.id,
    values,
  });
  return { line: lineOf(changed, part), kept: "this" as const };
}

export const count = defineTool({
  description:
    "Enters how many of one part were counted in a stocktake that is being counted. Counting " +
    "a part again replaces its count. Safe to send twice (countId), and of two counts of one " +
    "part the later by countedAt is kept. Changes no stock until the stocktake is finished. " +
    "Refused once the stocktake is finished.",
  input: countInput,
  output: countOutput,
  permission: COUNT,
  handler: async (input, ctx) =>
    enterCount(ctx, await get(ctx, STOCKTAKE, input.stocktakeId), input),
});

export const countMine = defineTool({
  description:
    "Enters how many of one part you counted in the stocktake of a place you hold (your van). " +
    "As count: safe to send twice, the later count kept. Refused for a place you do not hold " +
    "and once the stocktake is finished. A person's own act.",
  input: countInput,
  output: countOutput,
  anyStaff: true,
  humanOnly: true,
  async handler(input, ctx) {
    const take = await get(ctx, STOCKTAKE, input.stocktakeId);
    await mustHold(ctx, idOf(take.values.place) ?? "");
    return enterCount(ctx, take, input);
  },
});

// ---------------------------------------------------------------------------------------------
// Finishing, and undoing a finish

/** Moves a stocktake to finished, by the caller: the host sets the place in that batch. */
function finish(
  ctx: ExtensionContext,
  stocktakeId: string,
  lines: { counted: number; recorded: number }[],
) {
  const staff = staffOf(ctx);
  return ctx.ops.call<HostRecord>("record.update", {
    object: STOCKTAKE,
    id: stocktakeId,
    from: "counting",
    values: {
      state: "finished",
      finishedBy: staff.userId,
      finishedByName: staff.name,
      finishedAt: new Date().toISOString(),
      partsCounted: lines.length,
      differences: lines.filter((line) => line.counted !== line.recorded).length,
    },
  });
}

export const finishStocktake = defineTool({
  description:
    "Finishes a stocktake: the place's stock becomes what was counted, one ledger row for each " +
    "part that differs, and nothing else can be counted in it. A part used after it was counted " +
    "ends at counted less what was used. Parts nobody counted are left as recorded. Can be " +
    "undone for a short while (undoFinish). A person's act: an assistant's call waits for one.",
  input: z.object({ stocktakeId: id }),
  output: takeDetail,
  permission: COUNT,
  personApproves: true,
  async handler(input, ctx) {
    const take = await get(ctx, STOCKTAKE, input.stocktakeId);
    if (take.values.state !== "counting") {
      throw refuse("stocktake_finished", "This stocktake is finished already");
    }
    // An undo's own stocktake is finished by the undo and nobody else.
    if (take.values.undoes) {
      throw refuse("undo_stocktake", "This stocktake undoes another: it finishes with the undo");
    }
    const lines = await linesOf(ctx, take.id);
    if (!lines.length) throw refuse("nothing_counted", "Nothing has been counted yet");
    const held = await levelsAt(
      ctx,
      idOf(take.values.place) ?? "",
      lines.flatMap((l) => idOf(l.values.part) ?? []),
    );
    for (const line of lines) {
      const moved = (held.get(idOf(line.values.part) ?? "") ?? 0) - num(line.values.recorded);
      const final = Math.max(0, num(line.values.counted) + moved);
      if (moved === num(line.values.moved) && final === num(line.values.final)) continue;
      await ctx.ops.call("record.update", { object: LINE, id: line.id, values: { moved, final } });
    }
    return readStocktake(
      ctx,
      await finish(
        ctx,
        take.id,
        lines.map((l) => ({ counted: num(l.values.counted), recorded: num(l.values.recorded) })),
      ),
    );
  },
});

/**
 * Opens the stocktake that carries on from `take` after its finish was undone, with the same
 * counts, and answers its id. Safe to run again after it died halfway: the stocktake already made
 * is found and only the counts it lacks are written. Null when there is nothing to do: the
 * carry-on is complete or finished, or another stocktake has taken the place.
 */
async function carryOn(
  ctx: ExtensionContext,
  place: HostRecord,
  take: HostRecord,
  lines: HostRecord[],
): Promise<string | null> {
  const found = await ctx.ops.call<Page>("record.list", {
    object: STOCKTAKE,
    filter: { field: "continues", op: "eq", value: take.id },
    limit: 1,
  });
  let next = found.items[0] ?? null;
  if (next && next.values.state !== "counting") return null;
  const existed = next !== null;
  if (!next) {
    try {
      next = await makeStocktake(ctx, place, { continues: take.id });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      return null;
    }
  }
  const have = new Set(
    existed ? (await linesOf(ctx, next.id)).map((l) => idOf(l.values.part) ?? "") : [],
  );
  const missing = lines.filter((line) => !have.has(idOf(line.values.part) ?? ""));
  if (existed && !missing.length) return null;
  // What the place holds now that it is back: each count's "moved since" is against that.
  const held = await levelsAt(
    ctx,
    place.id,
    missing.flatMap((l) => idOf(l.values.part) ?? []),
  );
  for (let i = 0; i < missing.length; i += 50) {
    await ctx.ops.call("record.createMany", {
      object: LINE,
      records: missing.slice(i, i + 50).map((line) => {
        const v = line.values;
        const part = idOf(v.part) ?? "";
        const moved = (held.get(part) ?? 0) - num(v.recorded);
        return {
          name: text(v.name) ?? "Count",
          stocktake: next.id,
          part,
          counted: num(v.counted),
          recorded: num(v.recorded),
          moved,
          final: Math.max(0, num(v.counted) + moved),
          countedBy: idOf(v.countedBy),
          countedByName: text(v.countedByName),
          countedAt: text(v.countedAt),
          firstCountedBy: idOf(v.firstCountedBy),
          firstCountedByName: text(v.firstCountedByName),
          countKey: text(v.countKey),
        };
      }),
    });
  }
  return next.id;
}

export const undoFinish = defineTool({
  description:
    `Undoes a stocktake's finish, within ${UNDO_MINUTES} minutes of it: the place goes back to ` +
    "what it held before, by ledger rows of their own (nothing in the ledger is changed), and " +
    "a new stocktake of the place opens with the same counts to carry on from. Refused when a " +
    "part has been used since so the place cannot go back, or another stocktake of the place " +
    "has started. A person's act: an assistant's call waits for one.",
  input: z.object({ stocktakeId: id }),
  output: z.object({ stocktakeId: z.string().describe("The new stocktake, being counted") }),
  permission: COUNT,
  personApproves: true,
  async handler(input, ctx) {
    const take = await get(ctx, STOCKTAKE, input.stocktakeId);
    const finishedAt = text(take.values.finishedAt);
    if (take.values.state !== "finished" || !finishedAt || take.values.undoes) {
      throw refuse("not_finished", "Only a finished stocktake is undone");
    }
    const undone = () => refuse("already_undone", "This stocktake's finish was undone already");
    const placeId = idOf(take.values.place) ?? "";
    const prior = await undoOf(ctx, take.id);
    if (prior?.values.state === "finished") {
      // The place is back already. An undo that died before the counts were carried over is
      // completed here; one that was completed is refused.
      const [place, lines] = await Promise.all([get(ctx, PLACE, placeId), linesOf(ctx, take.id)]);
      const next = await carryOn(ctx, place, take, lines);
      if (!next) throw undone();
      return { stocktakeId: next };
    }
    // An undo that died before it put the place back left its own stocktake: cleared, and the
    // undo starts again (one still running is refused).
    if (prior) await clearDeadUndo(ctx, placeId);
    if (Date.parse(finishedAt) + UNDO_MINUTES * 60_000 < Date.now()) {
      throw refuse(
        "undo_too_late",
        `A finish is undone within ${UNDO_MINUTES} minutes: start a new stocktake to correct it`,
      );
    }
    const open = await openAt(ctx, placeId);
    if (open) throw openRefusal(open);
    const [place, lines] = await Promise.all([get(ctx, PLACE, placeId), linesOf(ctx, take.id)]);
    const held = await levelsAt(
      ctx,
      placeId,
      lines.flatMap((l) => idOf(l.values.part) ?? []),
    );
    // What each part goes back to: what the place holds now, less what finishing changed.
    const back = lines.flatMap((line) => {
      const part = idOf(line.values.part) ?? "";
      const changed = num(line.values.final) - (num(line.values.recorded) + num(line.values.moved));
      if (changed === 0) return [];
      const now = held.get(part) ?? 0;
      return [{ part, name: text(line.values.name), now, to: now - changed }];
    });
    const gone = back.find((b) => b.to < 0);
    if (gone) {
      throw refuse(
        "used_since",
        `${gone.name ?? "A part"} has been used since: the place cannot go back to what it held`,
        { partId: gone.part },
      );
    }
    const staff = staffOf(ctx);
    const stamp = {
      countedBy: staff.userId,
      countedByName: staff.name,
      countedAt: new Date().toISOString(),
    };
    let undo: HostRecord;
    try {
      undo = await makeStocktake(ctx, place, { undoes: take.id });
    } catch (error) {
      // Two undos at once, or a start that took the place meanwhile: the host keeps one.
      if (codeOf(error) !== "conflict") throw error;
      const other = await openAt(ctx, placeId);
      throw other ? openRefusal(other) : undone();
    }
    for (let i = 0; i < back.length; i += 50) {
      await ctx.ops.call("record.createMany", {
        object: LINE,
        records: back.slice(i, i + 50).map((b) => ({
          name: b.name ?? "Count",
          stocktake: undo.id,
          part: b.part,
          counted: b.to,
          recorded: b.now,
          moved: 0,
          final: b.to,
          ...stamp,
        })),
      });
    }
    await finish(
      ctx,
      undo.id,
      back.map((b) => ({ counted: b.to, recorded: b.now })),
    );
    // The counts carry on in a stocktake of their own: a finished one is never counted again.
    const next = await carryOn(ctx, place, take, lines);
    if (next) return { stocktakeId: next };
    // The place is back, and another stocktake of it started before the counts could carry over:
    // that one is the place's stocktake now.
    const other = await openAt(ctx, placeId);
    if (!other) throw undone();
    return { stocktakeId: other.id };
  },
});

// ---------------------------------------------------------------------------------------------
// Using a part from a place you hold, and putting one back

const one = async (ctx: ExtensionContext, object: string, filter: Filter) =>
  (await ctx.ops.call<Page>("record.list", { object, filter, limit: 1 })).items[0] ?? null;

/** The host's refusal of a removal past what the place holds, said in the pack's words. */
const tooFew = (part: HostRecord, place: HostRecord, onHand: number) =>
  refuse(
    "not_enough",
    `${text(place.values.name) ?? "This place"} has ${onHand} of ${
      text(part.values.name) ?? "this part"
    }`,
    { onHand },
  );

export const useMine = defineTool({
  description:
    "Takes some of one part off a stock place you hold (your van) because you used it: the " +
    "host takes it off the place as the use is made. usedOn says what it was used on, in " +
    "words (a job's address). Refused for a place you do not hold, and for more than the " +
    "place has. Safe to send twice (requestId): a use already made is answered as it was " +
    "made, so read quantity, which is what came off the place. A person's own act.",
  input: z.object({
    placeId: id,
    partId: id,
    quantity: z.number().int().min(1).max(100_000).describe("Whole units, one or more"),
    usedOn: z.string().trim().max(200).optional(),
    requestId: z
      .string()
      .trim()
      .min(8)
      .max(64)
      .describe("A key made once for this use where it was pressed: sent again, nothing changes"),
  }),
  output: z.object({
    useId: z.string(),
    quantity: z
      .number()
      .describe("How many came off the place: the first call's, if this one asked for another"),
    onHand: z.number().describe("What the place has of the part now"),
    putBackUntil: z.string().describe("Until when putBackMine takes it back (ISO)"),
  }),
  risk: "write",
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const staff = await mustHold(ctx, input.placeId);
    const [place, part] = await Promise.all([
      get(ctx, PLACE, input.placeId),
      get(ctx, PART, input.partId),
    ]);
    const now = async () => (await levelsAt(ctx, place.id, [part.id])).get(part.id) ?? 0;
    const mine = () => one(ctx, USED, { field: "requestKey", op: "eq", value: input.requestId });
    const done = async (use: HostRecord) => ({
      useId: use.id,
      quantity: num(use.values.quantity) || input.quantity,
      onHand: await now(),
      putBackUntil: new Date(
        Date.parse(String(use.values.usedAt ?? "")) + PUT_BACK_MINUTES * 60_000,
      ).toISOString(),
    });
    const take = async (use: HostRecord) => {
      if (use.values.state === "used") return done(use);
      // Nothing has come off the place for a use still being taken (the host refused it, or the
      // call died), so the number asked for now is the one taken.
      const asked = num(use.values.quantity) === input.quantity ? {} : { quantity: input.quantity };
      try {
        const moved = await ctx.ops.call<HostRecord>("record.update", {
          object: USED,
          id: use.id,
          from: "taking",
          // Used now, not when the first try was made: the time to put it back starts here.
          values: { ...asked, state: "used", usedAt: new Date().toISOString() },
        });
        return done({ ...use, values: { ...use.values, ...moved.values } });
      } catch (error) {
        // Sent twice at once: the other call made the move, with its own number.
        const again = await mine();
        if (again?.values.state === "used") return done(again);
        // The host refuses to take more than the place has, in the batch of the move.
        if ((error as { details?: { rule?: string } })?.details?.rule === "stock") {
          throw tooFew(part, place, await now());
        }
        throw error;
      }
    };
    const before = await mine();
    if (before) {
      // The key is the phone's; a use it names is finished only for the one who made it, and
      // only as the same part off the same place.
      if (idOf(before.values.usedBy) !== staff.userId) {
        throw new OpsCallError("forbidden", "This use is someone else's");
      }
      if (idOf(before.values.place) !== place.id || idOf(before.values.part) !== part.id) {
        throw new OpsCallError("invalid_input", "This key was used for another part or place");
      }
      return take(before);
    }
    const onHand = await now();
    if (onHand < input.quantity) throw tooFew(part, place, onHand);
    let made: HostRecord;
    try {
      made = await ctx.ops.call<HostRecord>("record.create", {
        object: USED,
        values: {
          name: text(part.values.name) ?? "Part",
          part: part.id,
          place: place.id,
          quantity: input.quantity,
          ...(input.usedOn ? { usedOn: input.usedOn } : {}),
          usedBy: staff.userId,
          usedByName: staff.name,
          usedAt: new Date().toISOString(),
          requestKey: input.requestId,
        },
      });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      const again = await mine();
      if (
        !again ||
        idOf(again.values.usedBy) !== staff.userId ||
        idOf(again.values.place) !== place.id ||
        idOf(again.values.part) !== part.id
      ) {
        throw error;
      }
      made = again;
    }
    return take(made);
  },
});

export const putBackMine = defineTool({
  description:
    `Puts back a part you took off your place by mistake, within ${PUT_BACK_MINUTES} minutes ` +
    "of using it: the host adds it to the place again, by a ledger row of its own. Once for " +
    "a use; sent again, nothing changes. Refused for a use that is not yours, and once you no " +
    "longer hold the place. A person's own act.",
  input: z.object({ useId: id }),
  output: z.object({
    putBackId: z.string(),
    onHand: z.number().describe("What the place has of the part now"),
  }),
  risk: "write",
  permission: USE,
  humanOnly: true,
  async handler(input, ctx) {
    const staff = staffOf(ctx);
    const use = await get(ctx, USED, input.useId);
    if (idOf(use.values.usedBy) !== staff.userId) {
      throw new OpsCallError("forbidden", "This use is someone else's");
    }
    if (use.values.state !== "used") throw refuse("not_used", "This part was not taken");
    const place = idOf(use.values.place) ?? "";
    const part = idOf(use.values.part) ?? "";
    // Their place still: someone taken off the van no longer changes what it has.
    await mustHold(ctx, place);
    const mine = () => one(ctx, PUTBACK, { field: "use", op: "eq", value: use.id });
    const now = async () => (await levelsAt(ctx, place, [part])).get(part) ?? 0;
    const put = async (back: HostRecord) => {
      if (back.values.state !== "back") {
        try {
          await ctx.ops.call<HostRecord>("record.update", {
            object: PUTBACK,
            id: back.id,
            from: "putting",
            values: { state: "back" },
          });
        } catch (error) {
          const again = await mine();
          if (again?.values.state !== "back") throw error;
        }
      }
      return { putBackId: back.id, onHand: await now() };
    };
    const before = await mine();
    if (before) return put(before);
    const usedAt = Date.parse(String(use.values.usedAt ?? ""));
    if (!(Date.now() - usedAt <= PUT_BACK_MINUTES * 60_000)) {
      throw refuse(
        "too_late",
        `A part can be put back for ${PUT_BACK_MINUTES} minutes after it is used. Ask the office to correct the stock.`,
      );
    }
    let made: HostRecord;
    try {
      made = await ctx.ops.call<HostRecord>("record.create", {
        object: PUTBACK,
        values: {
          name: text(use.values.name) ?? "Part",
          use: use.id,
          part,
          place,
          quantity: num(use.values.quantity),
          putBackBy: staff.userId,
          putBackByName: staff.name,
          putBackAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      if (codeOf(error) !== "conflict") throw error;
      const again = await mine();
      if (!again) throw error;
      made = again;
    }
    return put(made);
  },
});
