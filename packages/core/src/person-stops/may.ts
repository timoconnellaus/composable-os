// The one question about a Person (stage 146, ADR 2060): may they book now, may they come in, and
// if not, why, each reason with the sentence they read and the step that fixes it.
//
// Every rule that stops a person adds a reason here and never refuses on its own: a hold staff set
// (`core_person_stop`), or one the host works out as it is asked (`addComputedReason`: money owed,
// computed.ts). A hold is live by the clock (started, not ended, its end not come), so it is over
// on its minute with no job. Several may be live: the latest end wins, and one with no end is later
// than any date.
//
// A health check (stage 177, ADR 2371) is a reason too, with two differences: only the person, whoever
// answers for them and staff who read health answers may be told of it (`private`), and it may hold
// some things and not the rest (`some`), which stops a booking of those and nothing else.
//
// The private note is never read here: not one answer below can carry it.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { healthStops } from "../health/checks.ts";
import { inProductWords } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { localParts } from "../time/local.ts";

type Db = Kysely<CoreDatabase>;

export const STOP_KINDS = ["staff", "health", "suspended", "missed", "owing", "other"] as const;
export type StopKind = (typeof STOP_KINDS)[number];
export const STOP_COVERS = ["bookings", "door", "both"] as const;
export type StopCovers = (typeof STOP_COVERS)[number];

/**
 * What puts a reason right: `message` the business, `pay` what is owed. For a health check: send a
 * `letter`, `tell` us how you are, wait while we `read` it, or `rest` until the day.
 */
export const STOP_STEPS = ["message", "pay", "letter", "tell", "read", "rest"] as const;
export type StopStep = (typeof STOP_STEPS)[number];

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
  /** Health: for the person and staff who read health answers. Anyone else hears "on hold". */
  private?: true;
  /** It holds only these; left out, everything. */
  only?: { object: string; id: string }[];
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
  /** Reasons that hold only some things: `book` stays true beside them. */
  some: StopReason[];
  limit: PersonLimit | null;
  /** What this was judged by, for `unchangedGuard`. */
  mark: PersonMark;
}

export interface PersonMark {
  stops: number;
  limit: number;
  health: number;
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
  const [stops, limits, health, ...worked] = await Promise.all([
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
    healthStops(db, ids, now),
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
    const checks = health.get(id);
    reasons.push(...(checks?.reasons.filter((r) => !r.only) ?? []));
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
      some: checks?.reasons.filter((r) => r.only) ?? [],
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
        health: checks?.mark ?? 0,
      },
    });
  }
  return out;
}

export async function personMay(db: Db, personId: string, now: string): Promise<PersonMay> {
  return (await peopleMay(db, [personId], now)).get(personId) as PersonMay;
}

/**
 * The statement that fails a write's batch at commit when a hold, a limit or a health check on this
 * Person was set, changed, ended, merged or moved since `mark` was read (a conflict: look again). As
 * `stillInStateGuard` does, it inserts an `unmoved` guard that can never hold.
 */
export function unchangedGuard(db: Db, personId: string, mark: PersonMark): CompiledQuery {
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
    SELECT 'unmoved', 'person', CAST(${personId} AS text), -1
    WHERE (SELECT count(*) + coalesce(sum(rev), 0) FROM core_person_stop
        WHERE person_id = ${personId}) <> ${mark.stops}
      OR coalesce((SELECT rev FROM core_person_limit WHERE person_id = ${personId}), 0) <> ${mark.limit}
      OR (SELECT count(*) + coalesce(sum(rev), 0) FROM core_health_check
        WHERE person_id = ${personId}) <> ${mark.health}`.compile(db);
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
  letter: "Send it under Your health in your account. Booking opens when we've read it.",
  tell: "You can do that under Your health in your account. Booking opens when we've read it.",
  read: "Booking opens when we've read them.",
  rest: "",
};

/** Who is being told: `why`, the reasons that are not health; `health`, those that are. */
export interface Hears {
  why: boolean;
  health?: boolean;
}

/** The reasons someone may be told of. */
export const toldOf = (reasons: readonly StopReason[], hears: Hears): StopReason[] =>
  reasons.filter((r) => (r.private ? hears.health === true : hears.why));

/** Each reason's words and the steps that fix them, each said once. */
function because(reasons: readonly StopReason[]): string[] {
  const words = reasons.flatMap((r) => (r.words?.trim() ? [sentence(r.words.trim())] : []));
  const steps = new Set(reasons.map((r) => r.step));
  // Asked to message the business, nobody is asked to pay in the same breath.
  if (steps.has("message")) steps.delete("pay");
  return [...new Set([...words, ...[...steps].map((step) => STEP_WORDS[step])])].filter(Boolean);
}

/**
 * The one sentence a held person reads wherever they try to book: until when, why, and what to do.
 * `why: false` leaves the reasons out, for anyone who may not see them; health is asked apart.
 */
export function heldWords(
  may: PersonMay,
  options: Hears & { now: string; zone: string; what?: "bookings" | "door" },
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
  const told = toldOf(reasons, options);
  if (!told.length && !options.why) return first;
  // Too many missed (stage 164): why first, then when it is over by itself. Nothing to do about it.
  const missed = told.length && reasons.every((r) => r.kind === "missed") ? told[0]?.words : null;
  if (missed?.trim() && until && !door) {
    return `${sentence(missed.trim())} You can book ahead again on ${untilDay(until, options.now, options.zone)}.`;
  }
  return inProductWords([first, ...(told.length ? because(told) : [STEP_WORDS.message])].join(" "));
}

/** What is said of one thing a health check holds, when it holds only some. */
export const heldThingWords = (reasons: readonly StopReason[], hears: Hears): string =>
  inProductWords(["You can't book this one yet.", ...because(toldOf(reasons, hears))].join(" "));

/** The reasons in `may.some` that hold any of `what`. */
export const holdingThese = (
  may: Pick<PersonMay, "some">,
  what: readonly { object: string; id: string }[],
): StopReason[] =>
  may.some.filter((r) =>
    r.only?.some((o) => what.some((w) => w.object === o.object && w.id === o.id)),
  );

/** What a person reads when a limit keeps one thing from them, never which rule did. */
export const LIMITED_WORDS = "Talk to the desk before you book this one.";

export async function heldWordsNow(
  db: Db,
  may: PersonMay,
  now: string,
  hears: Hears,
  what?: "bookings" | "door",
): Promise<string> {
  const { timezone } = await loadTimezone(db);
  return heldWords(may, { ...hears, now, zone: timezone, ...(what ? { what } : {}) });
}
