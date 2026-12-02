// Today by slice (stage 86 Part D, ADR 1080): which slice each item sits in, and how much waits in
// each slice, for Today's groups and the dots on the links across the top. Both come from the
// client's product: a pack's items sit in its pack's slice (`packSlices`: the slice holding its
// settings, else most of its screens and lists), the host's own where the product's `today` puts
// them, else across the business (null).
//
// A slice's waiting count is its home queue's records in their waiting states (`queue.waiting`:
// states, a select field's values, or a staged object's stage types and stages) that the caller
// may list, read as `record.list` reads them (the visibility scope and a pack
// role's limits): one count statement per slice with a queue the caller may list. A slice with
// no queue, or whose queue the caller may not list, counts its items that need attention.
import { ACROSS, type Menu, packSlices } from "@composable-os/products";
import { type ExtensionManifest, STAGE_TYPES } from "@composable-os/sdk";
import { type RawBuilder, type SqlBool, sql } from "kysely";
import { seedRecordId } from "../extensions/seed.ts";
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
 * read for them: the pack is not installed, the object has no `queue` or no field it waits on, or
 * the caller may not call `record.list` on it.
 */
export async function queueWaiting(viewer: Viewer, ref: string): Promise<number | null> {
  const [pack, name] = ref.split(".");
  const manifest = viewer.packs.find((p) => p.id === pack)?.manifest;
  const spec = name ? manifest?.objects?.[name] : undefined;
  if (!manifest || !spec?.queue?.waiting.length) return null;
  if (!mayCall(viewer, recordList as AnyOperation, { object: ref })) return null;
  const object = getObject(ref);
  if (!object) return null;
  const alias = object.source;
  const { ctx } = viewer;
  const waits = waitingWhere(manifest.id, spec, object, alias, (o) => visibleSource(ctx, o));
  if (!waits) return null;
  const where = [
    waits,
    looksAfterWhere(ctx.roleLooksAfter, object.name, alias),
    mineWhere(ctx.roleMine, object.name, alias, Date.parse(ctx.now)),
    writesWhere(ctx.roleWrites, object.name, alias),
  ].filter((w) => w !== undefined);
  const result = await sql<{ n: number }>`
    SELECT count(*) AS n FROM ${visibleSource(ctx, object)} WHERE ${sql.join(where, sql` AND `)}
  `.execute(ctx.db);
  return Number(result.rows[0]?.n ?? 0);
}

type ObjectSpec = NonNullable<ExtensionManifest["objects"][string]>;

/**
 * Which records wait in `spec`'s queue, as the SQL `record.list`'s filter on its field would read
 * (the values its `queue.waiting` may name, `queueValues` in the SDK): its state field's states
 * (`states`), its select field's values (`queue.field`, a lead's status), or for an object with
 * stages (a deal) the stage types (`open`), read from its status field when it keeps one, else from
 * its stage's type (the stages read through `source`, the visibility seam's for the caller), and
 * the seed keys of its stages. Null when it waits on no field it has.
 */
export function waitingWhere(
  pack: string,
  spec: ObjectSpec,
  object: NonNullable<ReturnType<typeof getObject>>,
  alias: string,
  source: (object: NonNullable<ReturnType<typeof getObject>>) => unknown,
) {
  const waiting = [...(spec.queue?.waiting ?? [])];
  const columnOf = (field: string | undefined) =>
    field ? object.fields.find((f) => f.name === field)?.column : undefined;
  const queueField = spec.queue?.field;
  const stages = spec.stages;
  if (stages && !spec.states && (!queueField || queueField === stages.field)) {
    const stageColumn = columnOf(stages.field);
    if (!stageColumn) return null;
    const types = waiting.filter((v) => (STAGE_TYPES as readonly string[]).includes(v));
    const keys = waiting.filter((v) => !types.includes(v));
    const stageRef = spec.fields[stages.field]?.to;
    const any: RawBuilder<SqlBool>[] = [];
    if (types.length) {
      const statusColumn = columnOf(stages.status);
      const stage = stageRef ? getObject(stageRef) : undefined;
      const typeColumn = stage?.fields.find((f) => f.name === stages.stage.type)?.column;
      if (statusColumn) {
        any.push(sql<SqlBool>`${sql.ref(`${alias}.${statusColumn}`)} IN (${sql.join(types)})`);
      } else if (stage && typeColumn) {
        any.push(
          sql<SqlBool>`${sql.ref(`${alias}.${stageColumn}`)} IN (SELECT id FROM ${source(stage)} WHERE ${sql.ref(typeColumn)} IN (${sql.join(types)}))`,
        );
      }
    }
    if (keys.length && stageRef?.startsWith(`${pack}.`)) {
      const local = stageRef.slice(pack.length + 1);
      const ids = keys.map((key) => seedRecordId(pack, local, key));
      any.push(sql<SqlBool>`${sql.ref(`${alias}.${stageColumn}`)} IN (${sql.join(ids)})`);
    }
    return any.length ? sql<SqlBool>`(${sql.join(any, sql` OR `)})` : null;
  }
  const column = columnOf(queueField ?? spec.states?.field);
  return column ? sql<SqlBool>`${sql.ref(`${alias}.${column}`)} IN (${sql.join(waiting)})` : null;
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
