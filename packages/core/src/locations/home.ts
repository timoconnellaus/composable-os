// The location a Person calls home (stage 168, ADR 2282): what a "home location" plan works at,
// whose prices they pay, and what their app opens on. Nobody is asked while a business has one
// location: with no row, home is the main one.
//
// A member moves it themselves when the business lets them, no sooner than the business says after
// the last time they did; staff move it whenever they are asked to. Moving it moves what they pay
// to the new location's price, from the payment the business chose (ADR 2283): never the payment
// already taken, and never by itself, whatever classes they go to.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import { addDaysToDate } from "../automations/cron.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import {
  HOME_DEFAULTS,
  HOME_SETTING,
  type HomeSettings,
  homeSettingsSchema,
} from "./home-settings.ts";

type Db = Kysely<CoreDatabase>;

// --- Reading it: what the business chose, and where home is --------------------------------------

export async function loadHomeSettings(db: Db): Promise<HomeSettings> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", HOME_SETTING)
    .executeTakeFirst();
  const held = row ? homeSettingsSchema.partial().safeParse(jsonColumnOf(db, row.value)) : null;
  return { ...HOME_DEFAULTS, ...(held?.success ? held.data : {}) };
}

/** The main location's id: everybody's home until they have one. */
export async function mainLocation(db: Db): Promise<string | null> {
  const row = await db
    .selectFrom("core_location")
    .select("id")
    .orderBy("main", "desc")
    .limit(1)
    .executeTakeFirst();
  return row?.id ?? null;
}

/** The home location each of some People chose, by Person: nobody there has the main one. */
export async function homesOf(
  db: Db,
  personIds: readonly string[],
): Promise<Map<string, { location: string; movedAt: string | null }>> {
  if (!personIds.length) return new Map();
  const rows = await db
    .selectFrom("core_person_location")
    .select(["person_id", "location_id", "moved_at"])
    .where("person_id", "in", jsonList([...new Set(personIds)]))
    .execute();
  return new Map(
    rows.map((r) => [r.person_id, { location: r.location_id, movedAt: r.moved_at ?? null }]),
  );
}

/** One Person's home location, the main one when they have not chosen. */
export async function homeOf(db: Db, personId: string | null): Promise<string | null> {
  const own = personId ? (await homesOf(db, [personId])).get(personId)?.location : undefined;
  return own ?? mainLocation(db);
}

/** Whether, and from what day, a member may move their own home (or their child's). */
export async function mayMoveHome(
  ctx: Pick<HandlerContext, "db" | "now">,
  personId: string,
): Promise<{ can: boolean; from: string | null }> {
  const settings = await loadHomeSettings(ctx.db);
  if (!settings.membersCanMove) return { can: false, from: null };
  const { timezone } = await loadGeneralSettings(ctx.db);
  const moved = (await homesOf(ctx.db, [personId])).get(personId)?.movedAt ?? null;
  let from: string | null = null;
  if (moved) {
    from = addDaysToDate(localParts(moved, timezone).date, settings.weeksBetween * 7);
  } else if (settings.firstAfterDays) {
    const row = await ctx.db
      .selectFrom("core_person")
      .select("created_at")
      .where("id", "=", personId)
      .executeTakeFirst();
    if (row) {
      from = addDaysToDate(localParts(row.created_at, timezone).date, settings.firstAfterDays);
    }
  }
  const today = localParts(ctx.now, timezone).date;
  return from && from > today ? { can: false, from } : { can: true, from: null };
}

// --- Merged and erased People -------------------------------------------------------------------

/** The survivor keeps their own home, else takes the merged Person's. */
export function queueMergeHome(ctx: HandlerContext, survivorId: string, mergedId: string): void {
  ctx.write(
    ctx.db
      .insertInto("core_person_location")
      .columns(["person_id", "location_id", "moved_at", "set_at", "set_by"])
      .expression((eb) =>
        eb
          .selectFrom("core_person_location")
          .select((s) => [
            s.val(survivorId).as("person_id"),
            "location_id",
            "moved_at",
            "set_at",
            "set_by",
          ])
          .where("person_id", "=", mergedId),
      )
      .onConflict((oc) => oc.column("person_id").doNothing()),
    ctx.db.deleteFrom("core_person_location").where("person_id", "=", mergedId),
  );
}

export function queueEraseHome(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  ctx.write(
    ctx.db.deleteFrom("core_person_location").where("person_id", "in", jsonList(personIds)),
  );
}
