// Today by slice (stage 86 Part D, ADR 1080): which slice each item sits in, and how much waits in
// each slice, for Today's groups and the dots on the links across the top. Both come from the
// client's product: a pack's items sit in its pack's slice (`packSlices`: the slice holding its
// settings, else most of its screens and lists), the host's own where the product's `today` puts
// them, else across the business (null).
//
// A slice's waiting count is its home queue's records in their waiting states (`queue.waiting`)
// that the caller may list, read as `record.list` reads them (the visibility scope and a pack
// role's limits): one count statement per slice with a queue the caller may list. A slice with
// no queue, or whose queue the caller may not list, counts its items that need attention.
import { ACROSS, type Menu, packSlices } from "@composable-os/products";
import { type SqlBool, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { AnyOperation } from "../operation.ts";
import { recordList } from "../operations/record.ts";
import { looksAfterWhere } from "../pack-role-looks-after.ts";
import { mineWhere } from "../pack-role-mine.ts";
import { writesWhere } from "../pack-role-writes.ts";
import { visibleSource } from "../visibility/index.ts";
import { mayCall, type TodayItem, type Viewer } from "./items.ts";

/** An item with the slice it sits in: a slice key, or null for across the business. */
export type SlicedItem = TodayItem & { slice: string | null };

/** Each item's slice under `menu` (none: every item is across). */
export function sliceItems(menu: Menu | null, items: readonly TodayItem[]): SlicedItem[] {
  if (!menu) return items.map((item) => ({ ...item, slice: null }));
  const packs = packSlices(menu);
  const slices = new Set(menu.slices.map((s) => s.key));
  return items.map((item) => {
    const placed = item.key.startsWith("host.")
      ? menu.today?.[item.key]
      : packs[item.key.split(".")[0] ?? ""];
    const slice = placed && placed !== ACROSS && slices.has(placed) ? placed : null;
    return { ...item, slice };
  });
}

/**
 * How many of the queue's records wait, among those the caller may list, or null when it cannot be
 * read for them: the pack is not installed, the object has no states or no `queue`, or the caller
 * may not call `record.list` on it.
 */
export async function queueWaiting(viewer: Viewer, ref: string): Promise<number | null> {
  const [pack, name] = ref.split(".");
  const manifest = viewer.packs.find((p) => p.id === pack)?.manifest;
  const spec = name ? manifest?.objects?.[name] : undefined;
  const waiting = (spec as { queue?: { waiting?: readonly string[] } } | undefined)?.queue?.waiting;
  if (!spec?.states || !waiting?.length) return null;
  if (!mayCall(viewer, recordList as AnyOperation, { object: ref })) return null;
  const object = getObject(ref);
  // The state field's column in the object's source, as `record.list`'s filters read it.
  const column = object?.fields.find((f) => f.name === spec.states?.field)?.column;
  if (!object || !column) return null;
  const { ctx } = viewer;
  const alias = object.source;
  const where = [
    sql<SqlBool>`${sql.ref(`${alias}.${column}`)} IN (${sql.join([...waiting])})`,
    looksAfterWhere(ctx.roleLooksAfter, object.name, alias),
    mineWhere(ctx.roleMine, object.name, alias, Date.parse(ctx.now)),
    writesWhere(ctx.roleWrites, object.name, alias),
  ].filter((w) => w !== undefined);
  const result = await sql<{ n: number }>`
    SELECT count(*) AS n FROM ${visibleSource(ctx, object)} WHERE ${sql.join(where, sql` AND `)}
  `.execute(ctx.db);
  return Number(result.rows[0]?.n ?? 0);
}

/**
 * What waits in each of the product's slices, in its order: the home queue's waiting records the
 * caller may list, else the slice's items that need attention and count something.
 */
export async function waitingBySlice(
  viewer: Viewer,
  menu: Menu | null,
  items: readonly SlicedItem[],
): Promise<{ key: string; waiting: number }[]> {
  if (!menu) return [];
  return Promise.all(
    menu.slices.map(async (slice) => {
      const queue = slice.home?.queue ? await queueWaiting(viewer, slice.home.queue) : null;
      const waiting =
        queue ??
        items
          .filter((i) => i.slice === slice.key && i.state === "attention" && i.format === "count")
          .reduce((sum, i) => sum + i.value, 0);
      return { key: slice.key, waiting };
    }),
  );
}
