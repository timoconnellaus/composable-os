// What the Stock pack's tools share (stage 105): the objects' and permissions' names, and reading
// the host through ctx.ops. No tool writes a number of stock; see tools.ts.
import { type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";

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

export interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
}
export interface Page {
  items: HostRecord[];
  nextCursor?: string | null;
}
export type Filter = Record<string, unknown>;

export const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
export const num = (value: unknown): number =>
  value === null || value === undefined ? 0 : Number(value);
/** A relation's or a user field's value as an id (either may be read as `{ id }`). */
export function idOf(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && "id" in value)
    return text((value as { id: unknown }).id);
  return null;
}
export const id = z.string().min(1).max(64);
export const instant = z.string().datetime({ offset: true });
export const codeOf = (error: unknown) =>
  error instanceof OpsCallError ? error.code : (error as { code?: string })?.code;
export const refuse = (rule: string, message: string, extra: Record<string, unknown> = {}) =>
  new OpsCallError("conflict", message, { rule, ...extra });

export function staffOf(ctx: ExtensionContext) {
  if (ctx.caller?.kind !== "staff") {
    throw new OpsCallError("forbidden", "Only a staff member uses this tool");
  }
  return ctx.caller;
}

/** Refuses unless the caller holds `place`. */
export async function mustHold(ctx: ExtensionContext, place: string) {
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

export const get = (ctx: ExtensionContext, object: string, recordId: string) =>
  ctx.ops.call<HostRecord>("record.get", { object, id: recordId });

/** Every record of `object` matching `filter`, up to `max`. */
export async function all(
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
export async function byIds(ctx: ExtensionContext, object: string, ids: readonly string[]) {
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

export interface Levels {
  items: { id: string; onHand: number }[];
  nextCursor: string | null;
}

/** What `place` holds of each part (of `ids`, or of every part it holds any of), by part id. */
export async function levelsAt(ctx: ExtensionContext, place: string, ids?: readonly string[]) {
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
