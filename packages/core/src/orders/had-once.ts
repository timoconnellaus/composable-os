// Whether a Person may have one of something sold once a person, now (ADRs 0512 and 2471): what they
// had, when they may have another, and letting go of what they had long enough ago. Read by an
// order's hold (`once.ts`), by what is given by hand (`grants.ts`) and by what is taken free
// (`free.ts`).
import type { samePeople } from "../customers/accounts.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { addLocalLength } from "../subscriptions/terms.ts";
import { localDay } from "../time/local.ts";

/** After how many months a Person may have another of an item sold once a person; null: never. */
export function onceEveryOf(
  item: ObjectDefinition,
  read: (field: string) => unknown,
): number | null {
  const field = item.sellable?.onceEvery;
  const months = field ? Number(read(field) ?? 0) : 0;
  return Number.isInteger(months) && months > 0 ? months : null;
}

/** What stands in the way of a Person having one now. */
export interface HadOnce {
  state: "held" | "used";
  personId: string;
  /** The first day they may have another (`YYYY-MM-DD`); null: never, or one waits to be paid. */
  again: string | null;
}

/**
 * Whether `people` may have one of `object` now: null when they may, with the rows it lets go of
 * (had so long ago that `every` allows another) for the caller's batch to release.
 */
export async function hadOnce(
  ctx: Pick<HandlerContext, "db" | "now">,
  people: ReturnType<typeof samePeople> | string[],
  object: string,
  every: number | null,
): Promise<{ had: HadOnce | null; over: string[] }> {
  const rows = await ctx.db
    .selectFrom("core_sellable_once as o")
    .leftJoin("core_order as r", "r.id", "o.order_id")
    .select(["o.id", "o.state", "o.person_id", "o.created_at", "r.state as order_state"])
    .where("o.person_id", "in", people)
    .where("o.object_type", "=", object)
    .orderBy("o.created_at", "desc")
    .execute();
  const live = rows.filter((row) => row.state !== "released");
  const held = live.find((row) => row.state === "held");
  if (held) return { had: { state: "held", personId: held.person_id, again: null }, over: [] };
  // One let go of when its order was never paid was not had; any other was.
  const last = rows.find(
    (row) =>
      row.state === "used" || (row.order_state !== "expired" && row.order_state !== "cancelled"),
  );
  if (!last) return { had: null, over: [] };
  const again = every ? await nextFrom(ctx, last.created_at, every) : null;
  if (again?.now) return { had: null, over: live.map((row) => row.id) };
  return { had: { state: "used", personId: last.person_id, again: again?.day ?? null }, over: [] };
}

/** The day another may be had, `every` months after one had at `at`, and whether it has come. */
export async function nextFrom(
  ctx: Pick<HandlerContext, "db" | "now">,
  at: string,
  every: number,
): Promise<{ day: string; now: boolean }> {
  const zone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  const length = { unit: "months", count: every } as const;
  const day = localDay(addLocalLength(at, length, null, zone), zone).date;
  return { day, now: day <= localDay(ctx.now, zone).date };
}

/** Queues letting go of rows had long enough ago: before the new one, for the database's index. */
export function releaseOver(ctx: HandlerContext, ids: readonly string[]): void {
  if (!ids.length) return;
  ctx.write(
    ctx.db
      .updateTable("core_sellable_once")
      .set({ state: "released", updated_at: ctx.now })
      .where("id", "in", [...ids]),
  );
}
