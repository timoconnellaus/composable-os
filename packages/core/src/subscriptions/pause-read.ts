// What `subscription.pausing` answers (stage 162, ADR 2221): whether somebody can pause, the rule that
// stops them and when it lifts, and what every pause they could choose comes to.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { HandlerContext } from "../operation.ts";
import type { SubscriptionPausing } from "../operations/subscription-pausing.ts";
import { bookedTitle } from "../person-stops/upcoming.ts";
import { bookingsPaidBy } from "./cooling-off.ts";
import type { SubscriptionRow } from "./events.ts";
import { LEAVING_BOOKINGS } from "./leaving.ts";
import { readsWords } from "./leaving-read.ts";
import { askStop, openPauseAsk } from "./pause-asks.ts";
import {
  dayIn,
  figuresOf,
  figuresToEnd,
  holdDays,
  judgedFrom,
  leftOf,
  momentsOf,
  type PauseFigures,
  type PauseRefusal,
  type PauseStanding,
  pauseStanding,
  pauseStart,
  plannedEnd,
  refusalOf,
  rulesBroken,
  stateStop,
} from "./pause-standing.ts";
import {
  type Day,
  dateOf,
  dayAt,
  firstDay,
  LOOK_AHEAD_DAYS,
  lengthsFrom,
  type PauseSpan,
  type PauseTerms,
  plusUnits,
} from "./pause-terms.ts";
import { chargedFor, givenFor, reasonGiven, reasonOf, termsFor, whoStops } from "./pausing.ts";

type Db = Kysely<CoreDatabase>;

export interface PausingQuestion {
  startsOn?: string | undefined;
  backOn?: string | undefined;
  /** Staff: judged and priced for this special reason. */
  special?: string | undefined;
  /** Staff: priced with no fee. */
  free?: boolean | undefined;
  /** The bookings it would cancel: read for one subscription only. */
  withBookings: boolean;
}

const told = (f: PauseFigures) => ({
  backOn: f.backOn,
  until: f.until,
  length: f.length,
  fee: f.fee,
  feeAt: f.feeAt,
  nextPayment: f.nextPayment,
  contractEndsOn: f.contractEndsOn,
  left: f.left,
});

/** The soonest day the rules about notice, the first weeks and payment days allow. */
function soonest(s: PauseStanding, terms: PauseTerms): Day {
  const { facts } = s;
  const day = Math.max(facts.today + terms.noticeDays, firstDay(terms, facts) ?? 0);
  return terms.starts === "payment" ? (facts.payments.find((p) => p >= day) ?? day) : day;
}

/** The rule that keeps the soonest day from being today, said to the person; null when it is today. */
function soonestWhy(s: PauseStanding, terms: PauseTerms): string | null {
  const { today } = s.facts;
  if (soonest(s, terms) <= today) return null;
  const span = { from: today, back: plusUnits(today, terms.unit, Math.max(1, terms.min)) };
  const rule = rulesBroken(s, terms, span).find((r) => STARTS.has(r));
  return rule ? refusalOf(s, terms, span, rule).message : null;
}
const STARTS: ReadonlySet<string> = new Set(["pause_first", "pause_notice", "pause_day"]);

export async function pausingAnswer(
  ctx: HandlerContext,
  row: SubscriptionRow,
  question: PausingQuestion,
): Promise<SubscriptionPausing> {
  const db = ctx.db as Db;
  const s = await pauseStanding(ctx, row);
  const { facts, pause, running } = s;
  const own = s.terms;
  const reason = question.special ? reasonOf(s, question.special) : null;
  const terms = own ? termsFor(own, reason) : null;
  if (terms && question.free) terms.fee = null;
  const words = readsWords(ctx);
  const staff = ctx.principal.kind === "staff";
  const stopped = stateStop(s, ctx.now);

  // A pause they could start.
  const from = terms
    ? question.startsOn
      ? dayIn(question.startsOn, "startsOn")
      : soonest(s, terms)
    : facts.today;
  const back = question.backOn ? dayIn(question.backOn, "backOn") : null;
  // While paused, the days are the running pause's: it started when it did.
  holdDays(
    running && pause ? { from: judgedFrom(pause, s.zone), back } : { from, back },
    facts.today,
    running,
  );
  const lengths = terms && !stopped ? lengthsFrom(terms, from, facts) : [];
  const first = lengths[0];
  const tried: PauseSpan | null = terms
    ? {
        from,
        back: first?.back ?? plusUnits(from, terms.unit, Math.max(1, terms.min)),
      }
    : null;
  const refusals = (at: PauseSpan | null): PauseRefusal[] =>
    terms && at ? rulesBroken(s, terms, at).map((rule) => refusalOf(s, terms, at, rule)) : [];
  const who = own ? whoStops(ctx, own, { special: reason !== null }) : null;
  const refusal: PauseRefusal | null = running
    ? null
    : (stopped ??
      (own && tried && who
        ? // Nobody is sent to ask for a pause while they owe money.
          (refusals(tried).find((r) => r.rule === "pause_owes") ?? refusalOf(s, own, tried, who))
        : (refusals(tried)[0] ?? null)));
  const chosen: PauseSpan | null = terms && !stopped && back !== null ? { from, back } : null;

  const longest = lengths.at(-1) ?? null;
  const window = chosen ?? (longest ? { from, back: longest.back } : null);
  const bookings =
    question.withBookings && window && !running
      ? await bookingsIn(ctx, s, window)
      : question.withBookings && running && pause && own
        ? await bookingsAfterEnd(ctx, s, pause)
        : [];

  const ask = await openPauseAsk(db, row.id);
  const last = ask
    ? null
    : await db
        .selectFrom("core_subscription_pause_ask")
        .select(["state", "decided_at", "answer"])
        .where("subscription_id", "=", row.id)
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(1)
        .executeTakeFirst();
  const canAsk = askStop(s, ctx.now) === null && !ask && s.owed === null;
  return {
    id: row.id,
    terms: own && {
      who: own.who,
      allowed: own.allowed,
      unit: own.unit,
      min: own.min,
      max: own.max,
      step: own.step,
      most: own.most,
      noticeDays: own.noticeDays,
      fee: own.fee,
      starts: own.starts,
      notFirst: own.notFirst,
      adds: own.adds,
    },
    can: !running && refusal === null && lengths.length > 0,
    refusal,
    reasons: canAsk || staff ? s.reasons : [],
    canAsk:
      canAsk && own !== null && own.who !== "staff" && (own.who === "ask" || s.reasons.length > 0),
    soonest: dateOf(terms ? soonest(s, terms) : facts.today),
    soonestWhy: terms && !stopped ? soonestWhy(s, terms) : null,
    latest: dateOf(facts.today + LOOK_AHEAD_DAYS),
    paymentDays: facts.payments.slice(0, 60).map(dateOf),
    startsOn: dateOf(from),
    lengths:
      terms && !running
        ? lengths.map(({ back, count }) => ({
            count,
            ...told(figuresOf(s, terms, { from, back }, ctx.now)),
          }))
        : [],
    chosen:
      running && pause && own && back !== null
        ? await movedTo(
            ctx,
            s,
            own,
            givenFor(s, pause, ctx.now, { reason, free: question.free }).pause,
            back,
          )
        : terms && chosen && chosen.back > chosen.from
          ? {
              ...told(figuresOf(s, terms, chosen, ctx.now)),
              refusals: [
                ...(who && own ? [refusalOf(s, own, chosen, who)] : []),
                ...refusals(chosen),
              ],
            }
          : null,
    left: own && tried ? leftOf(own, tried, facts.others, "before") : null,
    bookings,
    pause: pause ? await pauseTold(ctx, s, pause, words, staff) : null,
    ask: ask
      ? {
          id: ask.id,
          askedAt: ask.asked_at,
          special: words ? ask.special_title : null,
          why: words ? ask.why : null,
          proof: words ? ask.proof_file : null,
          startsOn: ask.from_day,
          backOn: ask.until_day,
        }
      : null,
    answered:
      last?.state === "declined" && last.decided_at
        ? { at: last.decided_at, answer: words ? last.answer : null }
        : null,
  };
}

/** What the pause they are in comes to with another end, whether the rules allow it or not. */
async function movedTo(
  ctx: HandlerContext,
  s: PauseStanding,
  own: PauseTerms,
  pause: NonNullable<PauseStanding["pause"]>,
  back: Day,
): Promise<SubscriptionPausing["chosen"]> {
  if (back <= s.facts.today || s.suspended) return null;
  const terms = termsFor(own, reasonGiven(s, pause));
  const span = { from: judgedFrom(pause, s.zone), back };
  const { taken } = await chargedFor(ctx.db as Db, pause.id);
  return {
    ...told(await figuresToEnd(ctx, s, pause, back, taken)),
    refusals: rulesBroken(s, terms, span, { running: true }).map((rule) =>
      refusalOf(s, terms, span, rule),
    ),
  };
}

/** The pause they are in or have planned, and what ending it now or making it longer comes to. */
async function pauseTold(
  ctx: HandlerContext,
  s: PauseStanding,
  pause: NonNullable<PauseStanding["pause"]>,
  words: boolean,
  staff: boolean,
): Promise<SubscriptionPausing["pause"]> {
  const { zone, terms, facts, running } = s;
  const from = dayAt(pauseStart(pause), zone);
  const end = dayAt(plannedEnd(pause), zone);
  const { taken } = await chargedFor(ctx.db as Db, pause.id);
  const own = terms !== null && !s.suspended && (staff || terms.who !== "staff");
  // Whoever agreed to a special reason's days agrees to more of them.
  const lengths =
    running && terms && own && !pause.pause_special && !pause.pause_no_end
      ? lengthsFrom(terms, from, facts, true).filter((l) => l.back > end && l.back > facts.today)
      : [];
  const figures = (back: Day) => figuresToEnd(ctx, s, pause, back, taken);
  return {
    changeId: pause.id,
    state: running ? "paused" : "planned",
    startsOn: dateOf(from),
    // When payments start again is the suspension's to say, whatever day they had chosen.
    suspended: pause.suspended,
    backOn: pause.pause_no_end || pause.suspended ? null : dateOf(end),
    special: words ? pause.pause_special : null,
    pastRules: staff && words ? pastRules(pause.pause_let_past) : null,
    // What came of asking for it, for its end, and for another end.
    asked: pause.end_outcome ?? pause.move_outcome ?? pause.call_outcome,
    atEnd:
      running && own && !pause.pause_no_end && !pause.suspended ? told(await figures(end)) : null,
    endNow: running && own ? told(await figures(facts.today)) : null,
    canEnd: own,
    longer: await Promise.all(
      lengths.map(async ({ back, count }) => ({ count, ...told(await figures(back)) })),
    ),
  };
}

function pastRules(kept: unknown): { rules: string[]; reason: string } | null {
  const value = typeof kept === "string" ? (JSON.parse(kept) as unknown) : kept;
  return value && typeof value === "object" ? (value as { rules: string[]; reason: string }) : null;
}

async function bookingsIn(ctx: HandlerContext, s: PauseStanding, span: PauseSpan) {
  const { from, until } = momentsOf(s, span, ctx.now);
  return named(ctx, s, from ?? ctx.now, until);
}

/** Bookings after the day they are back now, which a longer pause would cancel. */
async function bookingsAfterEnd(
  ctx: HandlerContext,
  s: PauseStanding,
  pause: NonNullable<PauseStanding["pause"]>,
) {
  return named(ctx, s, plannedEnd(pause), null);
}

async function named(ctx: HandlerContext, s: PauseStanding, from: string, until: string | null) {
  const { bookings } = await bookingsPaidBy(ctx, s.row, LEAVING_BOOKINGS, from, until);
  return Promise.all(
    bookings.slice(0, LEAVING_BOOKINGS).map(async (b) => ({
      title: await bookedTitle(ctx, b),
      startsAt: b.time,
    })),
  );
}
