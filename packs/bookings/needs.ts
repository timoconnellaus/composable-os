// What a class type or a one to one needs first, and which plans it is in, in words (stage 157, ADRs
// 2170 to 2172): the line a member reads before they press Book, and the refusal that says what to
// do about it. The rules are the host's; it answers needs.check and refuses the write, and this only
// words what it said.
import {
  type ExtensionContext,
  formatMinuteOfDay,
  formatRate,
  type NeedsRefusal,
  needsFrom,
  needsIn,
  needsList,
  needsRefusalOf,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { plansFor, readClass, readsOf } from "./rules.ts";

type Ctx = ExtensionContext;

const SERVICE = "bookings.service";
const PASS_TYPE = "memberships.passtype";

/** What somebody reads beside a class or a one to one before they book it. */
export const needsLine = z
  .object({
    words: z.string().describe('What it needs: "Needs Reformer Intro"'),
    met: z
      .boolean()
      .nullable()
      .describe(
        "Whether the person asking, or the child they book for, has it; null when not known: " +
          "nobody is signed in, or it depends on an age and no date of birth is held",
      ),
    message: z.string().nullable().describe("When they do not have it: why, and what to do"),
    from: z.array(needsFrom).describe("Where they get it. Empty: they ask the business"),
  })
  .nullable()
  .describe("What somebody needs before they can book it; null when nothing");
export type NeedsLine = z.infer<typeof needsLine>;

interface Checked {
  items: {
    id: string;
    words: string | null;
    people: {
      personId: string;
      met: boolean | null;
      message: string | null;
      from: z.infer<typeof needsFrom>[];
    }[];
  }[];
}

/**
 * The line of each record that needs something, by its id. `values` are the records as the caller
 * reads them; `whose` gives the person it is for, asked only when something is needed.
 */
export async function needsLines(
  ctx: Ctx,
  object: "bookings.classtype" | "bookings.service" | "bookings.room",
  values: ReadonlyMap<string, Record<string, unknown>>,
  whose: () => Promise<string | null>,
): Promise<Map<string, NonNullable<NeedsLine>>> {
  const out = new Map<string, NonNullable<NeedsLine>>();
  const ids = [...values].filter(([, v]) => needsIn(v.needs) !== null).map(([id]) => id);
  if (!ids.length) return out;
  const person = await whose();
  for (let i = 0; i < ids.length; i += 100) {
    const { items } = await ctx.ops.call<Checked>("needs.check", {
      object,
      ids: ids.slice(i, i + 100),
      personIds: person ? [person] : [],
    });
    for (const { id, words, people } of items) {
      if (!words) continue;
      const theirs = people[0];
      out.set(id, {
        words,
        met: theirs?.met ?? null,
        message: theirs?.message ?? null,
        from: theirs?.from ?? [],
      });
    }
  }
  return out;
}

/** Who of `personIds` no longer has what a class type needs, for a class's list. */
export async function withoutNeeds(
  ctx: Ctx,
  classType: string,
  personIds: readonly string[],
): Promise<{ words: string | null; without: Set<string> }> {
  const none = { words: null, without: new Set<string>() };
  if (!personIds.length) return none;
  let items: Checked["items"];
  try {
    ({ items } = await ctx.ops.call<Checked>("needs.check", {
      object: "bookings.classtype",
      ids: [classType],
      personIds: personIds.slice(0, 200),
    }));
  } catch (error) {
    // A list is still a list for staff who may not read what people have: it has no mark.
    if (error instanceof OpsCallError && error.code === "forbidden") return none;
    throw error;
  }
  const people = items[0]?.people ?? [];
  return {
    words: items[0]?.words ?? null,
    without: new Set(people.filter((one) => one.met === false).map((one) => one.personId)),
  };
}

// --- A refusal --------------------------------------------------------------------------------------

/** "It's 45 minutes with a coach and free." of the one to one somebody gets it in. */
async function aboutService(ctx: Ctx, id: string): Promise<string | null> {
  try {
    const service = await ctx.ops.call<{
      values: Record<string, unknown>;
      currency?: string | null;
    }>("public.get", { object: SERVICE, id });
    const minutes = Number(service.values.length ?? 0);
    if (!minutes) return null;
    const price = service.values.price;
    // No price is not free: it is not sold on its own.
    const costs =
      typeof price !== "number"
        ? ""
        : price === 0
          ? " and free"
          : ` and costs ${formatRate(price, service.currency)}`;
    return `It's ${minutes} minutes with a {term:staffmember}${costs}.`;
  } catch (error) {
    // One that customers do not book themselves is not theirs to read: the refusal stands alone.
    if (error instanceof OpsCallError) return null;
    throw error;
  }
}

/**
 * The host's refusal of somebody without what is needed, in words. A customer is told a little of
 * the one to one that gives it to them; staff know theirs.
 */
export async function needsRefused(
  ctx: Ctx,
  error: unknown,
): Promise<{ reason: "needs"; message: string; needs: NeedsRefusal } | null> {
  const refused = needsRefusalOf(error);
  if (!refused || ctx.caller?.kind === "staff") return refused;
  const first = refused.needs.from[0];
  const about = first?.object === SERVICE ? await aboutService(ctx, first.id) : null;
  return about ? { ...refused, message: `${refused.message} ${about}` } : refused;
}

// --- Which plans and passes it is in ----------------------------------------------------------------

/** A plan or a pass on sale that covers what somebody could not pay for. */
export const covering = z
  .object({ kind: z.enum(["plan", "pass"]), id: z.string(), title: z.string() })
  .describe("A plan or a pass on sale that covers it");
export type Covering = z.infer<typeof covering>;

/** How many are named in a sentence; the rest are counted. */
const NAMED = 3;

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const minute = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

/** "Monday to Friday, 9:00 am to 4:00 pm": when a plan covers; null when it covers any time. */
export function coversWhen(values: Record<string, unknown>): string | null {
  const days = (Array.isArray(values.weekdays) ? values.weekdays.map(String) : [])
    .map((day) => WEEKDAYS.indexOf(day))
    .filter((day) => day >= 0)
    .sort((a, b) => a - b);
  const name = (day: number | undefined) => DAY_NAMES[day ?? 0] as string;
  const inARow = days.length > 2 && (days.at(-1) ?? 0) - (days[0] ?? 0) === days.length - 1;
  const on =
    !days.length || days.length === 7
      ? null
      : inARow
        ? `${name(days[0])} to ${name(days.at(-1))}`
        : needsList(days.map(name), "all");
  const from = minute(values.fromMinute);
  const until = minute(values.untilMinute);
  const at =
    from !== null && until !== null
      ? `${formatMinuteOfDay(from)} to ${formatMinuteOfDay(until)}`
      : from !== null
        ? `from ${formatMinuteOfDay(from)}`
        : until !== null
          ? `before ${formatMinuteOfDay(until)}`
          : null;
  return [on, at].filter(Boolean).join(", ") || null;
}

/** The plan or pass that did not cover it, as whoever is told may read it. */
async function heldOf(ctx: Ctx, details: Record<string, unknown>) {
  const { object, record } = details;
  if (typeof object !== "string" || typeof record !== "string") return null;
  try {
    const held = await ctx.ops.call<{ values: Record<string, unknown> }>(
      ctx.caller?.kind === "customer" ? "my.get" : "record.get",
      { object, id: record },
    );
    return held.values;
  } catch (error) {
    if (error instanceof OpsCallError) return null;
    throw error;
  }
}

/**
 * Nothing they hold pays for a class: "Reformer is in Unlimited and Reformer pack.", with each to
 * open. Somebody whose plan covers other times is told which: "Off-peak covers Monday to Friday,
 * 9:00 am to 4:00 pm. Reformer is in Unlimited." Null when nothing on sale covers it.
 */
export async function notCovered(
  ctx: Ctx,
  classId: string,
  details: Record<string, unknown>,
): Promise<{ message: string; offers: Covering[] } | null> {
  const klass = await readClass(ctx, readsOf(ctx).get, classId);
  if (!klass) return null;
  const [plans, passes] = await Promise.all([
    plansFor(ctx, klass),
    plansFor(ctx, klass, PASS_TYPE),
  ]);
  // Only what this person could buy, where the host has said what that is (ADR 2423).
  const buys = Array.isArray(details.covers) ? details.covers.map(String) : null;
  const offers: Covering[] = [
    ...plans.map(({ id, title }) => ({ kind: "plan" as const, id, title })),
    ...passes.map(({ id, title }) => ({ kind: "pass" as const, id, title })),
  ].filter(({ title }) => !buys || buys.includes(title));
  const held = details.reason === "not_covered" ? await heldOf(ctx, details) : null;
  const types = Array.isArray(held?.classTypes) ? held.classTypes.map(String) : [];
  const when =
    held && (!types.length || types.includes(String(klass.classType))) ? coversWhen(held) : null;
  const said = [
    ...(when && held?.title
      ? [`${held.title} covers ${when}.`]
      : details.reason === "not_covered" && typeof details.title === "string"
        ? [`Your ${details.title} doesn't cover this class.`]
        : []),
    ...(offers.length ? [inWords(String(klass.title ?? "This class"), offers)] : []),
  ];
  return said.length ? { message: said.join(" "), offers } : null;
}

function inWords(title: string, offers: readonly Covering[]): string {
  const names = offers.slice(0, NAMED).map((offer) => offer.title);
  const more = offers.length - names.length;
  return `${title} is in ${needsList(more ? [...names, `${more} more`] : names, "all")}.`;
}
