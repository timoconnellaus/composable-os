// Reading warnings (stage 180, ADR 2400): which time this is, whose they are, and the house rules
// there are to pick from. What staff read and what the person reads are two shapes, made in
// operations/warning.ts and operations/me-warnings.ts.
import type {
  CoreDatabase,
  CoreWarningBookingTable,
  CoreWarningMessageTable,
  CoreWarningTable,
} from "@composable-os/db";
import type { Kysely, Selectable } from "kysely";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { isManager } from "../operations/user-places.ts";
import { personMay } from "../person-stops/may.ts";
import { jsonList } from "../records/common.ts";
import type { WarningSettings } from "./settings.ts";

type Db = Kysely<CoreDatabase>;
export type WarningRow = Selectable<CoreWarningTable>;
export type WarningMessage = Selectable<CoreWarningMessageTable>;
export type WarningBooking = Selectable<CoreWarningBookingTable>;

/** `months` before `now`: the same day of that month, or its last day. */
export function monthsBefore(now: string, months: number): string {
  const at = new Date(now);
  const day = at.getUTCDate();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() - months);
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  at.setUTCDate(Math.min(day, last));
  return at.toISOString();
}

/**
 * The warnings of theirs that count now: warned, suspended or ended inside the months set, and not
 * taken back. What was only written down and fees do not count.
 */
export async function countingWarnings(
  db: Db,
  personId: string,
  now: string,
  months: number | null,
): Promise<string[]> {
  const rows = await db
    .selectFrom("core_warning")
    .select("id")
    .where("person_id", "=", personId)
    .where("does", "in", ["warn", "suspend", "end"])
    .where("taken_back_at", "is", null)
    .$if(months !== null, (q) => q.where("given_at", ">", monthsBefore(now, months as number)))
    .execute();
  return rows.map((r) => r.id);
}

function byWarning<T extends { warning_id: string }>(rows: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) out.set(row.warning_id, [...(out.get(row.warning_id) ?? []), row]);
  return out;
}

export async function loadWarning(db: Db, id: string): Promise<WarningRow> {
  const row = await db
    .selectFrom("core_warning")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("warning", id);
  return row;
}

/** What was said about each of `ids`, oldest first. */
export async function messagesOf(
  db: Db,
  ids: readonly string[],
): Promise<Map<string, WarningMessage[]>> {
  const rows = ids.length
    ? await db
        .selectFrom("core_warning_message")
        .selectAll()
        .where("warning_id", "in", jsonList(ids))
        .orderBy("at")
        .orderBy("id")
        .execute()
    : [];
  return byWarning(rows);
}

export async function bookingsOf(
  db: Db,
  ids: readonly string[],
): Promise<Map<string, WarningBooking[]>> {
  const rows = ids.length
    ? await db
        .selectFrom("core_warning_booking")
        .selectAll()
        .where("warning_id", "in", jsonList(ids))
        .orderBy("starts_at")
        .orderBy("record_id")
        .execute()
    : [];
  return byWarning(rows);
}

/**
 * Suspending, ending a membership, taking a step back and letting someone back are an owner's,
 * unless the business says managers may too. Whoever asks has `people:hold` already, which others may
 * have been given: being a manager is asked by itself (ADR 2461).
 */
export const mayDecide = async (
  ctx: HandlerContext,
  settings: Pick<WarningSettings, "who">,
): Promise<boolean> =>
  ctx.user.role === "admin" ||
  (settings.who === "managers" && (await isManager(ctx.db, ctx.user.id)));

export async function assertMayDecide(ctx: HandlerContext, settings: WarningSettings) {
  if (await mayDecide(ctx, settings)) return;
  throw new ForbiddenError("Only an owner can do this. Ask one.", { rule: "warning_owner" });
}

/** What `personId` may do once the holds `without` are over: another may still stop them. */
export async function mayWithout(
  db: Db,
  personId: string,
  now: string,
  without: readonly (string | null)[],
): Promise<{ book: boolean; comeIn: boolean }> {
  const { reasons } = await personMay(db, personId, now);
  const left = reasons.filter((r) => r.id === null || !without.includes(r.id));
  return {
    book: !left.some((r) => r.covers !== "door"),
    comeIn: !left.some((r) => r.covers !== "bookings"),
  };
}

/** The objects whose records are the business's house rules (`houseRules` in their manifest). */
export const ruleObjects = () => listObjects().filter((object) => object.houseRules);

/** The words of a house rule staff picked, read as they may read it. */
export async function ruleWords(
  ctx: HandlerContext,
  rule: { object: string; id: string },
): Promise<string> {
  const object = getObject(rule.object);
  if (!object?.houseRules || !object.titleField) {
    throw new ValidationError("That is not a house rule", { field: "rule" });
  }
  const record = await loadRecord(ctx, object, rule.id);
  if (!record) throw new NotFoundError(object.name, rule.id);
  return String(record.values[object.titleField] ?? object.label);
}
