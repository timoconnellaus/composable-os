// The one question about a Person (stage 146, ADR 2060): may they book now, may they come in, and
// if not, why, each reason with the sentence they read and the step that fixes it.
//
// Every rule that stops a person adds a reason here and never refuses on its own: a hold staff set
// (`core_person_stop`), or one the host works out as it is asked (`addComputedReason`: money owed,
// computed.ts). A hold is live by the clock (started, not ended, its end not come), so it is over
// on its minute with no job. Several may be live: the latest end wins, and one with no end is later
// than any date.
//
// The private note is never read here: not one answer below can carry it.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { inProductWords } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { localParts } from "../time/local.ts";

type Db = Kysely<CoreDatabase>;

export const STOP_KINDS = ["staff", "health", "suspended", "missed", "owing", "other"] as const;
export type StopKind = (typeof STOP_KINDS)[number];
export const STOP_COVERS = ["bookings", "door", "both"] as const;
export type StopCovers = (typeof STOP_COVERS)[number];

/** What puts a reason right: `message` the business, `pay` what is owed. */
export type StopStep = "message" | "pay";

export interface StopReason {
  /** The hold's id, or null for a reason the host works out. */
  id: string | null;
  kind: StopKind;
  covers: StopCovers;
  /** What the person reads. Shown to them and to staff with `people:hold`, nobody else. */
  words: string | null;
  /** When it ends by itself; null when something must happen first. */
  until: string | null;
  step: StopStep;
}

/** Hours one person may book in, in the zone of what is booked: ISO weekdays, `HH:MM` to `HH:MM`. */
export interface LimitHours {
  days: number[];
  from: string;
  to: string;
}

/** What one person can book, until a moment (`core_person_limit`). */
export interface PersonLimit {
  only: { object: string; id: string }[];
  hours: LimitHours[];
  until: string | null;
}

export interface PersonMay {
  book: boolean;
  comeIn: boolean;
  /** When they may book again; null when they may now, or when no date is known. */
  bookFrom: string | null;
  comeInFrom: string | null;
  reasons: StopReason[];
  limit: PersonLimit | null;
  /** What this was judged by, for `unchangedGuard`. */
  mark: PersonMark;
}

export interface PersonMark {
  stops: number;
  limit: number;
}

export type ComputedReason = (
  db: Db,
  personIds: readonly string[],
  now: string,
) => Promise<Map<string, StopReason[]>>;

const computed: ComputedReason[] = [];

/** Adds a reason the host works out whenever the question is asked. Platform code, at load. */
export function addComputedReason(reason: ComputedReason): void {
  computed.push(reason);
}

const coversBookings = (r: StopReason) => r.covers !== "door";
const coversDoor = (r: StopReason) => r.covers !== "bookings";

/** The latest end of `reasons`: null when one of them has none. */
function latestEnd(reasons: readonly StopReason[]): string | null {
  if (!reasons.length || reasons.some((r) => r.until === null)) return null;
  return (
    reasons
      .map((r) => String(r.until))
      .sort()
      .at(-1) ?? null
  );
}

/** Whether `a` ends after `b`, one with no end being the latest. */
const endsLater = (a: StopReason, b: StopReason) =>
  a.until === b.until
    ? 0
    : a.until === null
      ? -1
      : b.until === null
        ? 1
        : a.until > b.until
          ? -1
          : 1;

/** The answer for each of `personIds`, read together. */
export async function peopleMay(
  db: Db,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, PersonMay>> {
  const ids = [...new Set(personIds)];
  const out = new Map<string, PersonMay>();
  if (!ids.length) return out;
  const people = jsonList(ids);
  const [stops, limits, ...worked] = await Promise.all([
    db
      .selectFrom("core_person_stop")
      .select([
        "id",
        "person_id",
        "kind",
        "covers",
        "words",
        "starts_at",
        "ends_at",
        "ended_at",
        "rev",
      ])
      .where("person_id", "in", people)
      .execute(),
    db
      .selectFrom("core_person_limit")
      .select(["person_id", "only_records", "hours", "ends_at", "ended_at", "rev"])
      .where("person_id", "in", people)
      .execute(),
    ...computed.map((reason) => reason(db, ids, now)),
  ]);
  for (const id of ids) {
    const rows = stops.filter((s) => s.person_id === id);
    const reasons: StopReason[] = rows
      .filter((s) => !s.ended_at && s.starts_at <= now && (!s.ends_at || s.ends_at > now))
      .map((s) => ({
        id: s.id,
        kind: s.kind,
        covers: s.covers,
        words: s.words,
        until: s.ends_at,
        step: "message" as const,
      }));
    for (const map of worked) reasons.push(...(map.get(id) ?? []));
    reasons.sort(endsLater);
    const limit = limits.find((l) => l.person_id === id);
    const limited = limit && !limit.ended_at && (!limit.ends_at || limit.ends_at > now);
    const booking = reasons.filter(coversBookings);
    const door = reasons.filter(coversDoor);
    out.set(id, {
      book: !booking.length,
      comeIn: !door.length,
      bookFrom: latestEnd(booking),
      comeInFrom: latestEnd(door),
      reasons,
      limit: limited
        ? {
            only: jsonColumn<PersonLimit["only"]>(limit.only_records),
            hours: jsonColumn<LimitHours[]>(limit.hours),
            until: limit.ends_at,
          }
        : null,
      mark: {
        stops: rows.length + rows.reduce((n, s) => n + Number(s.rev), 0),
        limit: Number(limit?.rev ?? 0),
      },
    });
  }
  return out;
}

export async function personMay(db: Db, personId: string, now: string): Promise<PersonMay> {
  return (await peopleMay(db, [personId], now)).get(personId) as PersonMay;
}

/**
 * The statement that fails a write's batch at commit when a hold or a limit on this Person was set,
 * changed, ended, merged or moved since `mark` was read (a conflict: look again). As
 * `stillInStateGuard` does, it inserts an `unmoved` guard that can never hold.
 */
export function unchangedGuard(db: Db, personId: string, mark: PersonMark): CompiledQuery {
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
    SELECT 'unmoved', 'person', CAST(${personId} AS text), -1
    WHERE (SELECT count(*) + coalesce(sum(rev), 0) FROM core_person_stop
        WHERE person_id = ${personId}) <> ${mark.stops}
      OR coalesce((SELECT rev FROM core_person_limit WHERE person_id = ${personId}), 0) <> ${mark.limit}`.compile(
    db,
  );
}

// --- The words -----------------------------------------------------------------------------------

/** `Tue 16 Feb`, in the business's time; with its year when it is not this year. */
export function untilDay(until: string, now: string, zone: string): string {
  const year = (at: string) => localParts(at, zone).year;
  return formatDay(until, { zone, weekday: "short", year: year(until) !== year(now) });
}

const sentence = (words: string) => (/[.!?]$/.test(words) ? words : `${words}.`);

const STEP_WORDS: Record<StopStep, string> = {
  message: "Message the {term:business}.",
  pay: "Pay it in your account and you can book again.",
};

/**
 * The one sentence a held person reads wherever they try to book: until when, why, and what to do.
 * `why: false` leaves the reason out, for anyone who may not see it.
 */
export function heldWords(
  may: PersonMay,
  options: { now: string; zone: string; why: boolean; what?: "bookings" | "door" },
): string {
  const door = options.what === "door";
  const reasons = may.reasons.filter(door ? coversDoor : coversBookings);
  const until = door ? may.comeInFrom : may.bookFrom;
  const start = door ? "You can't come in" : "Bookings are on hold";
  const first = until
    ? `${start} until ${untilDay(until, options.now, options.zone)}.`
    : door
      ? "You can't come in for now."
      : `${start}.`;
  if (!options.why) return first;
  // Too many missed (stage 164): why first, then when it is over by itself. Nothing to do about it.
  const missed = reasons.every((r) => r.kind === "missed") ? reasons[0]?.words?.trim() : undefined;
  if (missed && until && !door) {
    return `${sentence(missed)} You can book ahead again on ${untilDay(until, options.now, options.zone)}.`;
  }
  const said = [
    ...new Set(reasons.flatMap((r) => (r.words?.trim() ? [sentence(r.words.trim())] : []))),
  ];
  const steps = new Set(reasons.map((r) => r.step));
  const step = steps.has("message") || !steps.size ? STEP_WORDS.message : STEP_WORDS.pay;
  return inProductWords([first, ...said, step].join(" "));
}

/** What a person reads when a limit keeps one thing from them, never which rule did. */
export const LIMITED_WORDS = "Talk to the desk before you book this one.";

export async function heldWordsNow(
  db: Db,
  may: PersonMay,
  now: string,
  why: boolean,
  what?: "bookings" | "door",
): Promise<string> {
  const { timezone } = await loadTimezone(db);
  return heldWords(may, { now, zone: timezone, why, ...(what ? { what } : {}) });
}
