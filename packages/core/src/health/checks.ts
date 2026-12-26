// What a health check says now (stage 177, ADR 2370): one thing to look at about one Person, and
// whether it holds them. Migration 2570 opens one when a yes is recorded, whoever recorded it.
//
// Everything is by the clock: days off are over on their minute, and an OK with a date holds again
// once it has passed, with no job run. Turned off in Settings, no check holds anybody.
import { type CoreDatabase, type CoreHealthCheckTable, jsonColumn } from "@composable-os/db";
import type { Kysely, Selectable } from "kysely";
import type { StopReason, StopStep } from "../person-stops/may.ts";
import { jsonList } from "../records/common.ts";
import { loadHealthSettings } from "./settings.ts";

export type HealthCheckRow = Selectable<CoreHealthCheckTable>;

export interface HeldThing {
  object: string;
  id: string;
}

/** What it waits for: the person's letter or words, staff to read, or only the days to pass. */
export type HealthWants = "letter" | "words" | "staff" | "days";

/** Whether a check holds its Person at `now`. */
export function isHolding(
  check: Pick<HealthCheckRow, "state" | "ends_at" | "good_until">,
  now: string,
): boolean {
  return check.state === "open"
    ? check.ends_at === null || check.ends_at > now
    : check.good_until !== null && check.good_until <= now;
}

export function wantsOf(
  check: Pick<HealthCheckRow, "need" | "waiting_since" | "ends_at">,
): HealthWants {
  if (check.waiting_since) return "staff";
  if (check.need === "days") return "days";
  return check.need === "letter" ? "letter" : "words";
}

export const onlyOf = (check: Pick<HealthCheckRow, "only_records">): HeldThing[] =>
  jsonColumn<HeldThing[]>(check.only_records);

const WORDS: Record<HealthWants, { words: string; step: StopStep }> = {
  letter: { words: "We need a letter from your doctor.", step: "letter" },
  words: { words: "Tell us how you are now.", step: "tell" },
  staff: { words: "We're reading your health answers.", step: "read" },
  days: { words: "It's time off to get better.", step: "rest" },
};

/** What a holding check is, as a reason: `only` when it holds some things and not the rest. */
export function healthReason(check: HealthCheckRow): StopReason {
  const only = onlyOf(check);
  return {
    id: null,
    kind: "health",
    covers: only.length ? "bookings" : "both",
    ...WORDS[wantsOf(check)],
    ...(check.asked && !check.waiting_since ? { words: "We need a little more from you." } : {}),
    until: check.state === "open" && !check.waiting_since ? check.ends_at : null,
    private: true,
    ...(only.length ? { only } : {}),
  };
}

export interface HealthStops {
  reasons: StopReason[];
  /** Raised by every change to any check of theirs, for the write's guard. */
  mark: number;
}

/** What health checks say about each of `personIds` now. */
export async function healthStops(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, HealthStops>> {
  const rows = await db
    .selectFrom("core_health_check")
    .selectAll()
    .where("person_id", "in", jsonList(personIds))
    .execute();
  const out = new Map<string, HealthStops>();
  if (!rows.length) return out;
  const { on } = await loadHealthSettings(db);
  for (const row of rows) {
    const had = out.get(row.person_id as string) ?? { reasons: [], mark: 0 };
    had.mark += 1 + Number(row.rev);
    if (on && isHolding(row, now)) had.reasons.push(healthReason(row));
    out.set(row.person_id as string, had);
  }
  return out;
}

/**
 * What coaches read beside each of these People's names: the line of a check that is OK now and
 * has one. Never the answers, and nothing once its date has passed.
 */
export async function coachLines(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!personIds.length || !(await loadHealthSettings(db)).on) return out;
  const rows = await db
    .selectFrom("core_health_check")
    .select(["person_id", "coach_line"])
    .where("person_id", "in", jsonList(personIds))
    .where("state", "=", "ok")
    .where("coach_line", "is not", null)
    .where((eb) => eb.or([eb("good_until", "is", null), eb("good_until", ">", now)]))
    .orderBy("decided_at")
    .execute();
  for (const row of rows) {
    const id = row.person_id as string;
    const had = out.get(id);
    out.set(id, had ? `${had} ${row.coach_line}` : (row.coach_line as string));
  }
  return out;
}

/** Those of `personIds` whom a health check holds from everything now. */
export async function loadHealthHolds(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Set<string>> {
  if (!personIds.length) return new Set();
  const stops = await healthStops(db, personIds, now);
  return new Set(
    [...stops].filter(([, s]) => s.reasons.some((r) => !r.only)).map(([personId]) => personId),
  );
}
