// When someone may book and how much they may hold (stage 153, ADRs 2130 and 2131), in words: the
// sentence a member is refused with, which says what to do next, and the line staff read before
// they book somebody anyway. The rules are the host's; it answers capacity.entry and refuses the
// write, and this only words what it said.
import {
  type Anyway,
  type ExtensionContext,
  formatClock,
  formatDay,
  type LimitRule,
  OpsCallError,
  throughAnyway,
  z,
} from "@composable-os/sdk";

const CLASS = "bookings.class";
const PLAN = "memberships.plan";

type Ctx = ExtensionContext;

/** A rule's code, as a refusal and a booking made anyway name it. */
export const RULE_CODES = [
  "not_open",
  "closed",
  "overlap",
  "in_row",
  "most_in_day",
  "most_at_once",
] as const;
export type RuleCode = (typeof RULE_CODES)[number];

const LIMIT_CODES: Record<LimitRule, RuleCode> = {
  overlap: "overlap",
  in_row: "in_row",
  in_day: "most_in_day",
  at_once: "most_at_once",
};

/** A limit as the host names it: its number, how many count, and the class it meets. */
export interface LimitPassed {
  rule: LimitRule;
  most: number;
  count: number;
  other?: { title: string | null; startsAt: string; endsAt: string } | undefined;
}

/** What the host answers of one class for one person (capacity.entry). */
export interface Entry {
  id: string;
  opensAt: string | null;
  closesAt: string | null;
  opens: { holds: boolean; days: number | null; holderDays: number | null };
  limits: LimitPassed[];
}

/** One rule a booking passes, in words. */
export const rulePassed = z.object({
  code: z.enum(RULE_CODES),
  message: z.string().describe("The rule in words, for the person booking them in"),
});

/** Staff are told what a booking passes before it is made. */
export const passesRules = z.object({
  result: z.literal("confirm"),
  rules: z
    .array(rulePassed)
    .describe(
      "What stops a customer booking this. A person on the staff may go on: ask again with these " +
        "codes in anyway.rules",
    ),
});

/** The plan that covers more than theirs, offered when its visits are used up. */
export const planOffer = z
  .object({ planId: z.string(), title: z.string() })
  .describe("For used_up: the plan on sale that covers the next most");

const classes = (n: number) => (n === 1 ? "1 class" : `${n} classes`);
const days = (n: number) => (n === 1 ? "1 day" : n < 2 ? `${n * 24} hours` : `${n} days`);

/** "Thu 4 Feb, 8:00 am", in the class's zone. */
export function moment(iso: string, zone: string | null): string {
  const day = formatDay(iso, { zone, weekday: "short", year: false });
  return `${day}, ${formatClock(iso, zone)}`;
}

/** Whom a sentence is to: the member themselves, or about somebody else (a child, for staff). */
export type Told = "you" | "them";

/** A limit's sentence. `next` says what to do about it, for the person who can. */
function limitSentence(passed: LimitPassed, told: Told, next: boolean): string {
  const [who, are] = told === "you" ? ["You", "You're"] : ["They", "They're"];
  const other = passed.other?.title ?? null;
  const full = (said: string) => (next ? `${said} Cancel one to book this.` : said);
  // Refused at the last moment with no numbers read: said without them.
  if (!passed.count && (passed.rule === "in_day" || passed.rule === "at_once")) {
    return full(
      passed.rule === "in_day"
        ? `${who} have the most classes booked in a day.`
        : `${who} have the most classes booked at once.`,
    );
  }
  switch (passed.rule) {
    case "overlap":
      return other ? `${are} in ${other} at the same time.` : `${are} in a class at the same time.`;
    case "in_row":
      return other
        ? `${are} in ${other} right before or after, and two in a row isn't allowed.`
        : "Two classes in a row isn't allowed.";
    case "in_day":
      return full(
        passed.count > passed.most
          ? `${who} have ${classes(passed.count)} that day, and the most is ${passed.most}.`
          : `${who} have ${classes(passed.count)} that day, the most in a day.`,
      );
    default:
      return full(
        passed.count > passed.most
          ? `${who} have ${classes(passed.count)} booked, and the most at once is ${passed.most}.`
          : `${who} have ${classes(passed.count)} booked, the most at once.`,
      );
  }
}

const opensSentence = (at: string, zone: string | null) => `Booking opens ${moment(at, zone)}.`;
const closedSentence = (at: string, zone: string | null) => `Booking closed ${moment(at, zone)}.`;

/**
 * How the caller reads records: the public's reading is for customers and visitors only, and a
 * refusal is worded for staff too.
 */
export const readsOf = (ctx: Ctx) =>
  ctx.caller?.kind === "staff"
    ? ({ get: "record.get", list: "record.list" } as const)
    : ({ get: "public.get", list: "public.list" } as const);

/** A class as the caller may read it; null when it is not theirs to read. */
export async function readClass(
  ctx: Ctx,
  operation: "public.get" | "record.get",
  classId: string,
): Promise<Record<string, unknown> | null> {
  try {
    const klass = await ctx.ops.call<{ values: Record<string, unknown> }>(operation, {
      object: CLASS,
      id: classId,
    });
    return klass.values;
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

/** The host's entry for each class, for the caller or `person`; empty when it gives none. */
export async function entriesOf(
  ctx: Ctx,
  ids: readonly string[],
  options: { person?: string | undefined; leaving?: string | undefined } = {},
): Promise<Map<string, Entry>> {
  if (!ids.length) return new Map();
  const { entries } = await ctx.ops.call<{ entries: Entry[] }>("capacity.entry", {
    object: CLASS,
    ids,
    ...(options.person ? { person: options.person } : {}),
    ...(options.leaving ? { leaving: options.leaving } : {}),
  });
  return new Map(entries.map((entry) => [entry.id, entry]));
}

/** What stops a member booking this class now, for staff to read before they go on. */
export async function rulesPassed(
  ctx: Ctx,
  classId: string,
  person: string,
  leaving?: string,
): Promise<z.infer<typeof rulePassed>[]> {
  const values = await readClass(ctx, "record.get", classId);
  // Nobody is booked into a class that was cancelled or is over: that refusal comes first.
  if (values?.state !== "scheduled") return [];
  const entry = (await entriesOf(ctx, [classId], { person, leaving })).get(classId);
  if (!entry) return [];
  const zone = typeof values.timezone === "string" ? values.timezone : null;
  const now = Date.now();
  const out: z.infer<typeof rulePassed>[] = [];
  if (entry.opensAt && Date.parse(entry.opensAt) > now) {
    out.push({ code: "not_open", message: opensSentence(entry.opensAt, zone) });
  } else if (
    entry.closesAt &&
    Date.parse(entry.closesAt) <= now &&
    // Someone who walks in as a class starts is an everyday thing, not a rule passed.
    Date.parse(String(values.startsAt)) > now
  ) {
    out.push({ code: "closed", message: closedSentence(entry.closesAt, zone) });
  }
  for (const passed of entry.limits) {
    out.push({ code: LIMIT_CODES[passed.rule], message: limitSentence(passed, "them", false) });
  }
  return out;
}

/**
 * Books someone in, or answers with the rules staff were not shown yet (ADR 2131). Their bookings
 * being on hold is said first, as the host says it first (ADR 2060). `make` takes the values the
 * booking keeps of what it passed: these rules, and those the host refused with that staff named.
 */
export async function pastRules<T>(
  ctx: Ctx,
  booking: { classId: string; person: string | null; leaving?: string },
  anyway: Anyway | undefined,
  make: (past: { anywayRules?: string[]; anywayReason?: string }) => Promise<T>,
): Promise<{ made: T } | { asks: z.infer<typeof passesRules> } | { held: HeldNow }> {
  const { classId, person, leaving } = booking;
  const rules = person ? await rulesPassed(ctx, classId, person, leaving) : [];
  const shown = (code: string) => anyway?.rules.some((rule) => rule === code) === true;
  const unshown = rules.filter((rule) => !shown(rule.code));
  if (person && unshown.length) {
    const { items } = await ctx.ops.call<{
      items: { book: boolean; bookFrom: string | null; message: string | null }[];
    }>("person.may", { personIds: [person] });
    const may = items[0];
    if (may && !may.book && !shown("person_on_hold")) {
      return {
        held: { message: may.message ?? "Their bookings are on hold.", until: may.bookFrom },
      };
    }
    return { asks: { result: "confirm", rules: unshown } };
  }
  const codes = rules.map((rule) => rule.code);
  const made = await throughAnyway(anyway, (past) =>
    make(
      codes.length
        ? {
            anywayRules: [...codes, ...(past.anywayRules ?? [])],
            ...(anyway?.reason ? { anywayReason: anyway.reason } : {}),
          }
        : past,
    ),
  );
  return { made };
}

/** Someone's bookings are on hold, as `person.may` says it to a pack: never why. */
export interface HeldNow {
  message: string;
  until: string | null;
}

// --- A member's refusal -----------------------------------------------------------------------------

export interface MemberRefusal {
  reason: RuleCode | "used_up";
  message: string;
  offer?: z.infer<typeof planOffer>;
}

/** The host's refusal of one of these rules, in words; null for any other. */
export function limitRefusal(details: Record<string, unknown>, told: Told): MemberRefusal | null {
  const rule = String(details.rule ?? "").replace(/^limit_/, "") as LimitRule;
  if (!String(details.rule ?? "").startsWith("limit_") || !Object.hasOwn(LIMIT_CODES, rule)) {
    return null;
  }
  const passed: LimitPassed = {
    rule,
    most: Number(details.most ?? 1),
    count: Number(details.count ?? 0),
    other: details.other as LimitPassed["other"],
  };
  return { reason: LIMIT_CODES[rule], message: limitSentence(passed, told, true) };
}

interface PlanShape {
  id: string;
  title: string;
  uses: number | null;
  per: string | null;
  opensDays: number | null;
}

const number = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

/**
 * The plans, or passes, on sale that pay for a class of this kind at its time and place; none
 * without Memberships. `named` is what the host said pays for it for this person. Without it, one
 * for people whose home is where the class is is left out: whose home that is, only the host knows.
 */
export async function plansFor(
  ctx: Ctx,
  klass: Record<string, unknown> | null,
  object: typeof PLAN | "memberships.passtype" = PLAN,
  named?: ReadonlySet<string>,
): Promise<PlanShape[]> {
  let items: { id: string; values: Record<string, unknown> }[];
  try {
    ({ items } = await ctx.ops.call<{ items: typeof items }>("public.list", {
      object,
      limit: 100,
    }));
  } catch (error) {
    // A product without Memberships has no plans to offer, and Bookings reads none for staff: the
    // refusal says why, without naming them.
    if (error instanceof OpsCallError && error.code !== "internal") return [];
    throw error;
  }
  const type = klass?.classType;
  const at = typeof klass?.startsAt === "string" ? klass.startsAt : null;
  const zone = typeof klass?.timezone === "string" ? klass.timezone : null;
  const local = at ? localParts(at, zone) : null;
  const listed = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  const works = (id: string, v: Record<string, unknown>) =>
    named
      ? named.has(id)
      : !v.worksAt || v.worksAt === "every"
        ? true
        : v.worksAt !== "home" && listed(v.locations).includes(String(klass?.location));
  return items
    .filter(({ id, values: v }) => {
      const covers = listed(v.covers);
      const types = listed(v.classTypes);
      const weekdays = listed(v.weekdays);
      const from = number(v.fromMinute);
      const until = number(v.untilMinute);
      return (
        works(id, v) &&
        (!covers.length || covers.includes("classes")) &&
        (!types.length || types.includes(String(type))) &&
        (!local ||
          ((!weekdays.length || weekdays.includes(local.weekday)) &&
            (from === null || local.minute >= from) &&
            (until === null || local.minute < until)))
      );
    })
    .map(({ id, values: v }) => ({
      id,
      title: String(v.title ?? ""),
      uses: number(v.uses),
      per: typeof v.per === "string" ? v.per : null,
      opensDays: number(v.opensDays),
    }));
}

function localParts(iso: string, zone: string | null): { weekday: string; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone ?? "UTC",
    hourCycle: "h23",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday").toLowerCase(),
    minute: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/**
 * Not open yet: when it opens for them, and, for someone paying per class, how far ahead a plan
 * books: "Booking opens Thu 4 Feb, 8:00 am. On a plan you can book 30 days before."
 */
export async function notOpen(
  ctx: Ctx,
  classId: string,
  opensAt: string,
  person: string | undefined,
): Promise<MemberRefusal> {
  const klass = await readClass(ctx, readsOf(ctx).get, classId);
  const zone = typeof klass?.timezone === "string" ? klass.timezone : null;
  const said = opensSentence(opensAt, zone);
  const entry = (await entriesOf(ctx, [classId], { person })).get(classId);
  if (!entry || entry.opens.holds) return { reason: "not_open", message: said };
  const usual = entry.opens.holderDays ?? 0;
  const plans = await plansFor(ctx, klass);
  const most = plans.length ? Math.max(...plans.map((p) => p.opensDays ?? usual)) : 0;
  return {
    reason: "not_open",
    message:
      most > (entry.opens.days ?? 0)
        ? `${said} On a plan you can book ${days(most)} before.`
        : said,
  };
}

/**
 * A plan's visits used up (the allowance's refusal, with its numbers): "Your plan covers 3 a week.
 * You've used them. See Unlimited." The plan offered covers the class and gives the next most in
 * the same period, or any number.
 */
export async function usedUp(
  ctx: Ctx,
  classId: string,
  details: Record<string, unknown>,
  told: Told,
): Promise<MemberRefusal> {
  const uses = Number(details.uses ?? 0);
  const per = String(details.period ?? "").split(":")[0];
  const [your, you] = told === "you" ? ["Your", "You've"] : ["Their", "They've"];
  if (per !== "week" && per !== "month") {
    return {
      reason: "used_up",
      message: `${you} used ${uses === 1 ? "the class" : `all ${uses} classes`} on ${your.toLowerCase()} pass.`,
    };
  }
  const said = `${your} plan covers ${uses} a ${per}. ${you} used ${uses === 1 ? "it" : "them"}.`;
  const named = Array.isArray(details.plans)
    ? new Set(details.plans.map((plan) => String((plan as { id?: unknown }).id)))
    : undefined;
  const more = (await plansFor(ctx, await readClass(ctx, readsOf(ctx).get, classId), PLAN, named))
    .filter((p) => p.uses === null || (p.per === per && p.uses > uses))
    .sort((a, b) => (a.uses ?? Number.POSITIVE_INFINITY) - (b.uses ?? Number.POSITIVE_INFINITY));
  const next = more[0];
  return next
    ? {
        reason: "used_up",
        message: `${said} See ${next.title}.`,
        offer: { planId: next.id, title: next.title },
      }
    : { reason: "used_up", message: said };
}

/**
 * Why nothing they hold pays for a class, with what to do next (stage 182, ADR 2423): their pass by
 * its name, and what is on sale that would pay, both the host's.
 */
export function cannotPayWords(details: Record<string, unknown>): string {
  const pass = typeof details.title === "string" && details.title ? details.title : null;
  const your = pass ? `Your ${pass}` : "Your pass";
  const covers = Array.isArray(details.covers) ? details.covers.map(String) : [];
  switch (details.reason) {
    case "no_uses_left":
      return "There are no classes left on your membership or pass for that week or period.";
    case "not_covered":
      return `${your} doesn't cover this class.${covers.length ? ` What does: ${covers.join(", ")}.` : ""}`;
    case "not_started":
      return `${your} hasn't started. The {term:business} starts it for you.`;
    case "past_days":
    case "ended":
      return `This class is after the last day of ${pass ? `your ${pass}` : "your pass"}.`;
    case "too_early":
      return "It's too early to use a make-up for this class. Try again closer to the time.";
    case "not_theirs":
      return "A pass or a make-up is only for the person it belongs to, not for someone else in the family.";
    default:
      return "Nothing you hold can pay for this class.";
  }
}

// --- A class moved over another booking -----------------------------------------------------------

/** Someone a class's new time puts in two classes at once; both bookings are kept. */
export const clash = z.object({
  personId: z.string(),
  name: z.string(),
  className: z.string().nullable().describe("The other class they are in at that time"),
  startsAt: z.string(),
});
export type Clash = z.infer<typeof clash>;

export const clashes = z
  .array(clash)
  .describe(
    "Who the new time puts in two classes at once: their bookings are all kept, so tell the person " +
      "who moved it. Left out of a confirm answer when every week is asked about.",
  );

/** Who is on the classes and in another at the same time: as they are, or at a new time. */
export async function clashesOf(
  ctx: Ctx,
  ids: readonly string[],
  times?: { startsAt: string; endsAt: string },
): Promise<Clash[]> {
  if (!ids.length) return [];
  const found = await ctx.ops.call<{
    clashes: {
      person: { id: string; name: string };
      other: { title: string | null; startsAt: string };
    }[];
  }>("capacity.clashes", { object: CLASS, ids, ...times });
  return found.clashes.map(({ person, other }) => ({
    personId: person.id,
    name: person.name,
    className: other.title,
    startsAt: other.startsAt,
  }));
}
