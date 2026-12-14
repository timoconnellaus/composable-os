// The schedule list and its firings (stage 68 step 5): one list in code (a name, a cron expression
// in UTC, a handler) in place of the three cron triggers, fired by the worker for each client
// served, once a minute. A firing is a row keyed by schedule and minute (`core_schedule_firings`),
// inserted before the handler runs: a repeated tick, or a second worker, finds the row and does not
// run the schedule again for that minute. The expression is matched by the matcher in
// `automations/cron.ts`.
import type { CrmDb } from "@composable-os/db";
import { cronMatches, parseCron, zonedTime } from "../automations/cron.ts";

/** One schedule: its name, when (a 5-field cron expression, UTC) and what it runs. */
export interface Schedule<C = unknown> {
  name: string;
  cron: string;
  handler(context: C, minute: Date): Promise<void>;
}

/** The minute `at` falls in, as a Date at its first millisecond. */
export function minuteOf(at: Date): Date {
  return new Date(Math.floor(at.getTime() / 60_000) * 60_000);
}

/** The schedules of `list` whose expression matches the minute of `at` (UTC). */
export function dueSchedules<C>(list: readonly Schedule<C>[], at: Date): Schedule<C>[] {
  const time = zonedTime(minuteOf(at), "UTC");
  return list.filter((schedule) => cronMatches(parseCron(schedule.cron), time));
}

/** Refuses a list with two schedules of one name or an expression that does not parse. */
export function checkSchedules(list: readonly Schedule<never>[]): void {
  const names = new Set<string>();
  for (const schedule of list) {
    if (names.has(schedule.name)) throw new Error(`two schedules are named ${schedule.name}`);
    names.add(schedule.name);
    parseCron(schedule.cron);
  }
}

export interface FireResult {
  /** The schedules this call fired. */
  fired: string[];
  /** Due, but fired already for this minute (by an earlier tick or another worker). */
  skipped: string[];
  /** Fired, and its handler threw. */
  failed: { name: string; error: unknown }[];
}

/**
 * Fires, in one client's schema, every schedule of `list` due in the minute of `at` that has not
 * fired for that minute: its firing row first (one statement for all of them), then its handler.
 * A handler that throws is reported and does not stop the others; its minute stays fired.
 */
export async function fireSchedules<C>(
  db: CrmDb,
  list: readonly Schedule<C>[],
  at: Date,
  context: C,
): Promise<FireResult> {
  const result: FireResult = { fired: [], skipped: [], failed: [] };
  const due = dueSchedules(list, at);
  if (due.length === 0) return result;
  const minute = minuteOf(at).toISOString();
  const firedAt = new Date().toISOString();
  const inserted = await db.query
    .insertInto("core_schedule_firings")
    .values(due.map((schedule) => ({ schedule: schedule.name, minute, fired_at: firedAt })))
    .onConflict((conflict) => conflict.columns(["schedule", "minute"]).doNothing())
    .returning("schedule")
    .execute();
  const ours = new Set(inserted.map((row) => row.schedule));
  for (const schedule of due) {
    if (!ours.has(schedule.name)) {
      result.skipped.push(schedule.name);
      continue;
    }
    result.fired.push(schedule.name);
    try {
      await schedule.handler(context, minuteOf(at));
    } catch (error) {
      result.failed.push({ name: schedule.name, error });
      console.error(`queue: schedule ${schedule.name} failed`, error);
    }
  }
  return result;
}
