// The moments an answer to "may they come in now" could change by the clock (stage 190, ADR 2501),
// from now until the end of what a door is sent. Between two of them the answer is the same, so it
// is asked at each and at nothing else. A rule in may.ts that turns by the clock adds its moment
// here; one that turns by the day needs nothing, as midnight is one.

import { adultsOf } from "../ages/adults.ts";
import { acceptancesOf, attachedDocuments, monthsBefore } from "../agreements/due.ts";
import { addDaysToDate } from "../automations/cron.ts";
import { openVisits } from "../guests/door.ts";
import { openOn, staffedOn, stateAt, type Weekly } from "../opening/hours.ts";
import type { HandlerContext } from "../operation.ts";
import { loadOwingHold } from "../owing/hold-settings.ts";
import { debts } from "../owing/owed.ts";
import { payersFor } from "../person-stops/computed.ts";
import { loadTimezone } from "../settings.ts";
import { pausesPlanned } from "../subscriptions/pauses-planned.ts";
import { localParts, wallClockOf, wallClockToInstant } from "../time/local.ts";
import { type BookedNow, bookedBetween } from "./booked.ts";
import { ALONE_POINT, DOOR_POINT, type PlaceFacts } from "./may.ts";
import { VISIT_HOURS } from "./visits.ts";

const DAY_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

export interface Span {
  from: string;
  until: string;
}

const inside = (span: Span, at: string | null | undefined): at is string =>
  Boolean(at) && String(at) > span.from && String(at) < span.until;

/** Each time a state changes within the span. */
function edges(span: Span, state: (at: number) => string | null): string[] {
  const out: string[] = [];
  for (let at = span.from; ; ) {
    const next = state(Date.parse(at));
    if (!inside(span, next) || next <= at) return out;
    out.push(next);
    at = next;
  }
}

function midnights(span: Span, zone: string): string[] {
  const out: string[] = [];
  const end = Date.parse(span.until);
  for (let day = localParts(span.from, zone).date; ; ) {
    day = addDaysToDate(day, 1);
    const at = wallClockToInstant(wallClockOf(day, 0), zone);
    if (at >= end) return out;
    out.push(iso(at));
  }
}

const weekEdges = (span: Span, open: Weekly, zone: string) =>
  edges(
    span,
    (at) => stateAt({ zone, open, staffed: null, days: new Map() }, at, openOn).changesAt,
  );

/** What changes at a location for everybody: it opens, closes, staff come or go, a day starts. */
export async function placeMoments(
  ctx: HandlerContext,
  here: PlaceFacts,
  span: Span,
): Promise<string[]> {
  const { timezone } = await loadTimezone(ctx.db);
  const { zone } = here.model;
  return [
    ...edges(span, (at) => stateAt(here.model, at, openOn).changesAt),
    ...edges(span, (at) => stateAt(here.model, at, staffedOn).changesAt),
    ...midnights(span, zone),
    ...(timezone === zone ? [] : midnights(span, timezone)),
  ];
}

/** What a person has booked in the span, or in the day after it: what is next decides for some. */
export const bookedInSpan = (ctx: HandlerContext, personId: string, span: Span) =>
  bookedBetween(ctx, personId, span.from, iso(Date.parse(span.until) + DAY_MS));

/** What changes for one person, at any of the locations asked about. */
export async function personMoments(
  ctx: HandlerContext,
  personId: string,
  places: readonly PlaceFacts[],
  booked: readonly BookedNow[],
  span: Span,
): Promise<string[]> {
  const { db } = ctx;
  const [held, stops, health, links, late, documents, adults, guest] = await Promise.all([
    db
      .selectFrom("core_allowance")
      .select(["object_type", "record_id", "valid_from", "valid_until", "zone"])
      .where("person_id", "=", personId)
      .where("live", "=", 1)
      .where("trashed", "=", 0)
      .execute(),
    db
      .selectFrom("core_person_stop")
      .select(["starts_at", "ends_at"])
      .where("person_id", "=", personId)
      .where("ended_at", "is", null)
      .execute(),
    db
      .selectFrom("core_health_check")
      .select(["ends_at", "good_until"])
      .where("person_id", "=", personId)
      .execute(),
    // A link they were sent says what they come as, until it runs out.
    db
      .selectFrom("core_agreement_link")
      .select("expires_at")
      .where("person_id", "=", personId)
      .where("state", "!=", "cancelled")
      .execute(),
    lateMoments(ctx, personId, places, span),
    askedAgain(ctx, personId, span),
    adultsGone(ctx, personId, booked, span),
    guestMoments(ctx, personId, opensMost(places), span),
  ]);
  const pauses = await pausesPlanned(db, held);
  const opens = places.map((p) => p.door.opensBefore);
  const weeks = held.length
    ? places.flatMap((p) =>
        [...p.plans.values()].flatMap((plan) =>
          plan.getsIn === "hours" && plan.hours
            ? weekEdges(span, plan.hours, p.place.timezone)
            : [],
        ),
      )
    : [];
  return [
    ...held.flatMap((h) => [h.valid_from, h.valid_until]),
    ...held.flatMap((h) => midnights(span, h.zone)),
    ...[...pauses.values()].flatMap((p) => [p.from, p.until]),
    ...stops.flatMap((s) => [s.starts_at, s.ends_at]),
    ...health.flatMap((h) => [h.ends_at, h.good_until]),
    ...links.map((l) => l.expires_at),
    ...booked.flatMap((b) => [
      ...opens.map((minutes) => iso(Date.parse(b.startsAt) - minutes * 60_000)),
      iso(Date.parse(b.endsAt)),
      b.closes,
    ]),
    ...late,
    ...documents,
    ...adults,
    ...guest,
    ...weeks,
  ].filter((at) => inside(span, at));
}

/** When a debt has been owed for as long as a location, or the business, lets it be. */
async function lateMoments(
  ctx: HandlerContext,
  personId: string,
  places: readonly PlaceFacts[],
  span: Span,
): Promise<string[]> {
  const { owingDays } = await loadOwingHold(ctx.db);
  const days = [...places.map((p) => p.door.owingDays), owingDays].filter((d) => d !== null);
  if (!days.length) return [];
  const { payers } = await payersFor(ctx.db, [personId], ctx.now);
  // Asked as at the end, so a debt that starts within the span counts from its start.
  const owed = await debts(ctx.db, span.until, payers);
  return owed.flatMap((debt) =>
    // More than so many days, so a moment after them; at once, on the moment.
    days.map((d) => iso(Date.parse(debt.since) + (d === 0 ? 0 : d * DAY_MS + 1))),
  );
}

/**
 * When an adult who checked in no longer lets a child in after them: their visit is over. That they
 * check in is no moment: it is a change, which the doors hear of within a minute (changed.ts).
 */
async function adultsGone(
  ctx: HandlerContext,
  personId: string,
  booked: readonly BookedNow[],
  span: Span,
): Promise<string[]> {
  const linked = await adultsOf(ctx.db, personId, null);
  const adults = [
    ...linked.map((a) => a.personId),
    ...booked.flatMap((b) => b.adult?.personId ?? []),
  ];
  if (!adults.length) return [];
  const long = VISIT_HOURS * 3_600_000;
  const visits = await ctx.db
    .selectFrom("core_visit")
    .select("at")
    .where("person_id", "in", adults)
    .where("at", ">", iso(Date.parse(span.from) - long))
    .execute();
  return visits.map((v) => iso(Date.parse(v.at) + long));
}

const opensMost = (places: readonly PlaceFacts[]) => [
  ...new Set(places.map((p) => p.door.opensBefore)),
];

/** When a visit a member brings them to opens a door, when it ends, when that member has left, and any hold of theirs. */
async function guestMoments(
  ctx: HandlerContext,
  personId: string,
  opens: readonly number[],
  span: Span,
): Promise<string[]> {
  const until = Date.parse(span.until) + DAY_MS;
  const visits = (await openVisits(ctx, personId)).filter(
    (v) => Date.parse(v.ends_at) > Date.parse(span.from) && Date.parse(v.starts_at) < until,
  );
  if (!visits.length) return [];
  const members = [...new Set(visits.flatMap((v) => v.member_id ?? []))];
  const long = VISIT_HOURS * 3_600_000;
  const [came, stops] = members.length
    ? await Promise.all([
        ctx.db
          .selectFrom("core_visit")
          .select("at")
          .where("person_id", "in", members)
          .where("at", ">", iso(Date.parse(span.from) - long))
          .execute(),
        ctx.db
          .selectFrom("core_person_stop")
          .select(["starts_at", "ends_at"])
          .where("person_id", "in", members)
          .where("ended_at", "is", null)
          .execute(),
      ])
    : [[], []];
  return [
    ...visits.flatMap((v) => [
      ...opens.map((minutes) => iso(Date.parse(v.starts_at) - minutes * 60_000)),
      iso(Date.parse(v.ends_at)),
    ]),
    ...came.map((v) => iso(Date.parse(v.at) + long)),
    ...stops.flatMap((s) => [s.starts_at, s.ends_at]).flatMap((at) => at ?? []),
  ];
}

/** When something signed is to be signed again, within the span. */
async function askedAgain(ctx: HandlerContext, personId: string, span: Span): Promise<string[]> {
  const docs = (
    await Promise.all([DOOR_POINT, ALONE_POINT].map((p) => attachedDocuments(ctx.db, p)))
  )
    .flat()
    .filter((d) => d.askAgainMonths);
  if (!docs.length) return [];
  const signed = await acceptancesOf(
    ctx.db,
    [personId],
    docs.map((d) => d.id),
  );
  return [...signed.values()].flat().flatMap((a) => {
    const months = docs.find((d) => d.id === a.documentId)?.askAgainMonths ?? 0;
    const ran = (ms: number) => monthsBefore(iso(ms), months) >= a.countsFrom;
    let from = Date.parse(span.from);
    let until = Date.parse(span.until);
    if (ran(from) || !ran(until)) return [];
    while (until - from > 1) {
      const middle = Math.floor((from + until) / 2);
      if (ran(middle)) until = middle;
      else from = middle;
    }
    return [iso(until)];
  });
}
