// One to ones a member books (stage 49 step 6, stage 152; ADRs 2120 to 2123): the tools behind the
// phone's and the website's screens, a coach's own day and the gym's set-up screen. They become
// operations x.bookings.<tool>, as those in tools.ts do, and hold no rule: who gives a service, when
// a coach is free, how far ahead it is booked, what pays, how many sessions it uses, until when a
// cancel or a move is free and who may owe are all the host's (index.ts). A tool asks, and reports
// what the host answered.
//
// A refusal the host makes that these do not know (a rule a later stage adds) goes back with the host's own code and sentence.
import {
  AGE_RULES,
  agesRefusal,
  agesRefusalOf,
  defineTool,
  type ExtensionContext,
  heldFields,
  holdToPay,
  needsRefusal,
  needsRefusalOf,
  OpsCallError,
  payNowInput,
  z,
} from "@composable-os/sdk";
import { gearIn, gearValues } from "./gear-said.ts";
import { needsLine, needsLines } from "./needs.ts";
import {
  APPOINTMENT,
  cancelCostOut,
  cancelStepsOut,
  costNow,
  costWords,
  oneToOneCost,
  shortMoney,
  termsFor,
} from "./one-to-one-cost.ts";
import { CLIENT_COACH } from "./one-to-one-objects.ts";
import { secondKept } from "./one-to-one-rules.ts";
import {
  byIds,
  detailsOf,
  familyOf,
  flag,
  locationsOf,
  num,
  personRuleOf,
  placeIn,
  text,
} from "./tools.ts";

export { APPOINTMENT };
export const SERVICE = "bookings.service";
export const LENGTH = "bookings.servicelength";
export const EXTRA = "bookings.serviceextra";
export const STAFF_MEMBER = "bookings.staffmember";
export const ROOM = "bookings.room";
export const MINUTE = 60_000;
export const DAY = 86_400_000;
/** The furthest one read of free times looks (the host's own limit is 31). */
export const LOOK_DAYS = 28;
/** How many people free at one time are tried when anyone will do. */
const TRY_MOST = 5;

export type Ctx = ExtensionContext;

export interface RecordShape {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}
export interface ListShape {
  items: RecordShape[];
  nextCursor?: string | null;
  currency?: string | null;
}
export interface FreeShape {
  zone: string;
  times: {
    startsAt: string;
    endsAt: string;
    providers: string[];
    room: string | null;
    until?: string | null;
  }[];
}
export interface OptionsShape {
  uses: number;
  items: {
    object: string;
    id: string;
    title: string | null;
    reason: string | null;
    left: number | null;
    /** How many of its uses this one takes (ADR 2421). */
    uses: number;
    /** Its days have not begun: what begins them (ADR 2420). */
    starts: "booking" | "visit" | "staff" | null;
    until: string | null;
  }[];
}

export const id = z.string().min(1).max(64);
export const instant = z.string().datetime();
const personIn = id.optional().describe("A child of theirs (see family); left out, themselves");
const lengthIn = id
  .optional()
  .describe("Which of its other lengths (lengths[].id); left out, its first length");

const locationIn = id
  .optional()
  .describe("The location it is at; left out, the customer's own, else the main one");

/**
 * Some records as they are at a location (stage 168): the one named, else the caller's home. A
 * price that location has of its own stands in for the usual one.
 */
export async function atLocation(
  ctx: Ctx,
  object: string,
  items: RecordShape[],
  where: { location?: string | undefined; personId?: string | undefined },
): Promise<{ items: RecordShape[]; location: string | null }> {
  const found = await ctx.ops.call<{
    location: string | null;
    items: { id: string; values: Record<string, unknown> }[];
  }>("location.values.at", {
    object,
    ids: items.map((i) => i.id),
    ...(where.location ? { location: where.location } : {}),
    ...(where.personId ? { personId: where.personId } : {}),
  });
  const own = new Map(found.items.map((i) => [i.id, i.values]));
  return {
    location: found.location,
    items: items.map((i) => ({ ...i, values: { ...i.values, ...own.get(i.id) } })),
  };
}

export const money = z.number().nullable();
const currency = z
  .string()
  .nullable()
  .describe("The currency prices are in (ISO 4217); null until the business has set it");

const lengthOut = z.object({
  id: z.string().nullable().describe("Pass it as lengthId; null is the first length"),
  minutes: z.number(),
  price: money.describe(
    "Paid on its own, in the major unit of `currency`: this person's price; null: not sold alone",
  ),
  usual: money.describe("What everybody else pays, when this person's price is another; else null"),
  uses: z.number().describe("How many sessions of a pass or membership it uses"),
  each: money.describe(
    "What each of two people pays, where two can come: one price for everybody, on a plan or not",
  ),
});
export type LengthOut = z.infer<typeof lengthOut>;

const picture = z
  .object({ media: z.string() })
  .passthrough()
  .nullable()
  .describe("Its photo, as the host gives it");

/** What one of these costs: with `member`, the price for people on a plan, where it has one. */
const pricesOf = (values: Record<string, unknown>, member: boolean) => {
  const usual = num(values.price);
  const own = member ? num(values.memberPrice) : null;
  return own === null || own === usual ? { price: usual, usual: null } : { price: own, usual };
};

export const lengthsOf = (
  service: Record<string, unknown>,
  others: RecordShape[],
  member = false,
): LengthOut[] =>
  [
    {
      id: null,
      minutes: num(service.length) ?? 0,
      ...pricesOf(service, member),
      uses: num(service.uses) ?? 1,
      each: num(service.pairPrice) ?? num(service.price),
    },
    ...others.map((l) => ({
      id: l.id,
      minutes: num(l.values.minutes) ?? 0,
      ...pricesOf(l.values, member),
      uses: num(l.values.uses) ?? 1,
      each: num(l.values.pairPrice) ?? num(l.values.price),
    })),
  ].sort((a, b) => a.minutes - b.minutes);

/**
 * Whether somebody pays a service's price for people on a plan (ADR 2430). The host is asked only
 * where there is such a price.
 */
export async function paysAsMember(
  ctx: Ctx,
  service: RecordShape,
  others: RecordShape[],
  personId: string | undefined,
): Promise<boolean> {
  if (![service, ...others].some((one) => num(one.values.memberPrice) !== null)) return false;
  const { on } = await ctx.ops.call<{ on: boolean }>("order.onPlan", {
    object: SERVICE,
    id: service.id,
    ...(personId ? { personId } : {}),
  });
  return on;
}

/** Whether it may be booked now and paid for when they come, as the service says (`owable`). */
export const paysThere = (service: Record<string, unknown>) =>
  flag(service.payThere) && text(service.whoBooks) !== "members";

/** Whether it is sold on its own in the app (stage 171): one by video is used online, so is not. */
const sellsNow = (service: Record<string, unknown>) =>
  !flag(service.video) && text(service.whoBooks) !== "members";

/** Whether two people can come, or must. */
export const forTwoOf = (service: Record<string, unknown>) => {
  const said = text(service.forTwo);
  return said === "may" ? ("may" as const) : said === "only" ? ("only" as const) : ("no" as const);
};

/** Every record of `object` with `field` among `ids`, through a read the caller may use. */
export async function allWith(
  ctx: Ctx,
  operation: "public.list" | "record.list",
  object: string,
  field: string,
  ids: readonly string[],
): Promise<RecordShape[]> {
  return (await listWith(ctx, operation, object, field, ids)).items;
}

/** The same, with the currency the host gives beside a list a customer reads. */
export async function listWith(
  ctx: Ctx,
  operation: "public.list" | "record.list",
  object: string,
  field: string,
  ids: readonly string[],
): Promise<ListShape> {
  if (!ids.length) return { items: [] };
  return ctx.ops.call<ListShape>(operation, {
    object,
    filter: { field, op: "in", value: [...ids] },
    limit: 200,
  });
}

// --- What is offered -------------------------------------------------------------------------------

const serviceOut = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  photo: picture,
  video: z.boolean().describe("Held over a video call"),
  membersOnly: z.boolean().describe("Only a pass or membership that covers it pays"),
  payThere: z.boolean().describe("Can be booked now and paid for at the business"),
  lengths: z.array(lengthOut).describe("Shortest first"),
  forTwo: z
    .enum(["no", "may", "only"])
    .describe("may: they can bring a second person. only: it is for two people, both named"),
  split: z.boolean().describe("For two: each can pay their own half, the second when they come"),
  needs: needsLine,
});

export const oneToOnes = defineTool({
  description:
    "The one to ones a customer can book themselves (personal training, an assessment, a massage): " +
    "each with its words, photo, lengths and prices, whether it is by video and whether it can be " +
    "paid for at the business. Only those a person has opened to customers, at the location asked " +
    "about, with what they cost there. Who gives one, and when, is oneToOneTimes. Each says what somebody needs first (a level or a skill) and " +
    "whether the person asking, or the child they book for (personId), has it. Read-only.",
  input: z.object({ location: locationIn, personId: personIn }),
  output: z.object({ currency, services: z.array(serviceOut) }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const services = await ctx.ops.call<ListShape>("public.list", {
      object: SERVICE,
      sort: { field: "title", direction: "asc" },
      limit: 100,
    });
    const usual = await allWith(
      ctx,
      "public.list",
      LENGTH,
      "service",
      services.items.map((s) => s.id),
    );
    const [{ items: here }, { items: others }] = await Promise.all([
      atLocation(ctx, SERVICE, services.items, input),
      atLocation(ctx, LENGTH, usual, input),
    ]);
    // Asked about no one place, all of them: another location may offer what this one does not.
    const offered = input.location ? here.filter((s) => !flag(s.values.notHere)) : here;
    const needs = await needsLines(
      ctx,
      SERVICE,
      new Map(services.items.map((s) => [s.id, s.values])),
      async () =>
        ctx.caller?.kind === "customer"
          ? (input.personId ?? (await familyOf(ctx)).self.personId)
          : null,
    );
    const lengthsFor = (id: string) => others.filter((l) => text(l.values.service) === id);
    const members = new Set(
      (
        await Promise.all(
          offered.map(async (s) =>
            (await paysAsMember(ctx, s, lengthsFor(s.id), input.personId)) ? [s.id] : [],
          ),
        )
      ).flat(),
    );
    return {
      currency: services.currency ?? null,
      services: offered.map((s) => ({
        id: s.id,
        title: text(s.values.title) ?? "",
        description: text(s.values.description),
        photo: (s.values.photo as z.infer<typeof picture> | undefined) ?? null,
        video: flag(s.values.video),
        membersOnly: text(s.values.whoBooks) === "members",
        payThere: paysThere(s.values),
        lengths: lengthsOf(s.values, lengthsFor(s.id), members.has(s.id)),
        forTwo: forTwoOf(s.values),
        split: flag(s.values.pairSplit),
        needs: needs.get(s.id) ?? null,
      })),
    };
  },
});

// --- Free times ------------------------------------------------------------------------------------

/** The local date of an instant in a zone, YYYY-MM-DD. */
export const dateOf = (at: string, zone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(at));

const staffOut = z.object({
  id: z.string(),
  name: z.string().nullable(),
  photo: z.string().nullable(),
  extra: z.number().describe("On top of the price with them, in the major unit; 0 for none"),
  direct: z
    .boolean()
    .describe("Clients pay them directly: no pass, and nothing paid to the business"),
  yours: z.boolean().describe("The one staff set as this person's own"),
});

/** Whose coach is whose, of the signed-in customer and their children: coach by person. */
export async function ownCoaches(ctx: Ctx): Promise<Map<string, string>> {
  if (ctx.caller?.kind !== "customer") return new Map();
  const found = await ctx.ops.call<ListShape>("my.list", { object: CLIENT_COACH, limit: 50 });
  return new Map(
    found.items.map((c) => [text(c.values.person) ?? "", text(c.values.staffMember) ?? ""]),
  );
}

/** The coach staff set as this person's own: the one asking about, else whoever is signed in. */
async function coachOf(ctx: Ctx, personId: string | undefined): Promise<string | null> {
  const own = await ownCoaches(ctx);
  if (!own.size) return null;
  return own.get(personId ?? (await familyOf(ctx)).self.personId) ?? null;
}

export const timeOut = z.object({
  startsAt: z.string(),
  endsAt: z.string(),
  staffMemberIds: z.array(z.string()).describe("Who is free then"),
});

/** What each member of staff costs on top of a service's price. */
export async function extrasOf(
  ctx: Ctx,
  operation: "public.list" | "record.list",
  serviceId: string,
): Promise<Map<string, number>> {
  const found = await allWith(ctx, operation, EXTRA, "service", [serviceId]);
  return new Map(
    found.map((e) => [text(e.values.staffMember) ?? "", num(e.values.extra) ?? 0] as const),
  );
}

export const oneToOneTimes = defineTool({
  description:
    "When a one to one can be booked: its free start times for the next 28 days (or from a time), " +
    "by day in the business's time zone, each with who is free, and who gives it with what they " +
    "cost on top. The host works them out from open hours, time off, everything else each " +
    "person is on, rooms and closures, for the length chosen; nothing outside the booking window " +
    "and nothing over the customer's own. Days without a time are left out, so the first day " +
    "after one asked for is the next that has one. Read-only.",
  input: z.object({
    serviceId: id,
    lengthId: lengthIn,
    staffMemberId: id.optional().describe("Only this person's; left out, anyone's"),
    from: instant.optional().describe("From this time (ISO 8601). Default: now"),
    personId: personIn,
    appointmentId: id
      .optional()
      .describe(
        "One of theirs being moved: times as long as it was booked for, at its own location " +
          "(lengthId and location are not read)",
      ),
    location: locationIn,
  }),
  output: z.object({
    timeZone: z.string(),
    staffMembers: z.array(staffOut).describe("Who has a time, by name"),
    days: z.array(z.object({ date: z.string(), times: z.array(timeOut) })),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const from = input.from ? Date.parse(input.from) : Date.now();
    const location = input.appointmentId
      ? text(
          (
            await ctx.ops.call<RecordShape>("my.get", {
              object: APPOINTMENT,
              id: input.appointmentId,
            })
          ).values.location,
        )
      : (await atLocation(ctx, SERVICE, [], input)).location;
    const free = await ctx.ops.call<FreeShape>("staffing.free", {
      object: APPOINTMENT,
      kind: input.serviceId,
      ...(input.appointmentId
        ? { moving: input.appointmentId }
        : input.lengthId
          ? { length: input.lengthId }
          : {}),
      ...(input.staffMemberId ? { providers: [input.staffMemberId] } : {}),
      ...(input.personId ? { client: input.personId } : {}),
      ...(location ? { location } : {}),
      from: new Date(from).toISOString(),
      to: new Date(from + LOOK_DAYS * DAY).toISOString(),
    });
    const ids = [...new Set(free.times.flatMap((t) => t.providers))];
    const [staff, extras, theirs] = await Promise.all([
      byIds(ctx, "public.list", STAFF_MEMBER, ids),
      extrasOf(ctx, "public.list", input.serviceId),
      coachOf(ctx, input.personId),
    ]);
    const days = new Map<string, z.infer<typeof timeOut>[]>();
    for (const t of free.times) {
      const date = dateOf(t.startsAt, free.zone);
      const times = days.get(date) ?? [];
      times.push({ startsAt: t.startsAt, endsAt: t.endsAt, staffMemberIds: t.providers });
      days.set(date, times);
    }
    return {
      timeZone: free.zone,
      staffMembers: ids
        .map((staffId) => ({
          id: staffId,
          name: text(staff.get(staffId)?.name),
          photo: text(staff.get(staffId)?.photo),
          extra: extras.get(staffId) ?? 0,
          direct: flag(staff.get(staffId)?.paysDirect),
          yours: staffId === theirs,
        }))
        // Their own coach first, then by name.
        .sort(
          (a, b) => Number(b.yours) - Number(a.yours) || (a.name ?? "").localeCompare(b.name ?? ""),
        ),
      days: [...days].map(([date, times]) => ({ date, times })),
    };
  },
});

// --- Refusals --------------------------------------------------------------------------------------

export const refused = z.object({
  result: z.literal("refused"),
  reason: z
    .enum([
      "taken",
      "nobody_free",
      "not_open",
      "closed",
      "not_offered",
      "nothing_pays",
      "price_changed",
      "being_paid",
      "too_late",
      "late_now",
      "move_only",
      "second_person",
      "not_booked",
      "same_time",
      "not_found",
      "not_started",
      "not_today",
      "changed",
      ...AGE_RULES,
      "needs",
      "on_hold",
      "limited",
      "gear",
      "other",
    ])
    .describe(
      "gear: it needs something they have not said how they have (see whatToBring): ask again " +
        "with gear. " +
        "taken: someone else has that time now; `times` are what is left that day. nobody_free: " +
        "nobody who gives it is free then. not_open, closed: outside when it may be booked. " +
        "nothing_pays: nothing they hold covers it (detail says why). price_changed: it costs " +
        "something else now. being_paid: their payment for another is going through. too_late: past when it is free to cancel or move, or started. " +
        "late_now: a cancel costs something else than they were told. move_only: it can only be " +
        "moved now. second_person: it is for two people, so say who else is coming. ages: it is for other ages. " +
        "birth_date_needed: it has ages and no date of birth is held; the customer gives it once " +
        "(see ages), then tries again. needs: they need a level or a skill first (see needs). " +
        "on_hold: their bookings are on hold, until when in " +
        "message. limited: outside what this one person can book. other: another of the " +
        "business's rules, in `code` and `message` as the host gave them.",
    ),
  message: z.string().describe("What to do next, in words the person can be shown"),
  code: z.string().nullable().describe("The host's own code for the rule"),
  detail: z.string().nullable(),
  times: z.array(timeOut).describe("With taken: the times left that day"),
  ages: agesRefusal.optional(),
  needs: needsRefusal.optional(),
});
export type Refused = z.infer<typeof refused>;

export const no = (
  reason: Refused["reason"],
  message: string,
  extra: { code?: string | null; detail?: string | null; times?: Refused["times"] } = {},
): Refused => ({
  result: "refused",
  reason,
  message,
  code: extra.code ?? null,
  detail: extra.detail ?? null,
  times: extra.times ?? [],
});

/** Whether the host refused because the time is gone: taken, or never free. */
const TAKEN = new Set(["not_free_time", "double_booked", "room_taken", "client_busy"]);

/** A host refusal as the person can be told it; anything that is not one is thrown. */
export function refusalOf(error: unknown, what: "book" | "move" | "cancel" | "mark"): Refused {
  if (!(error instanceof OpsCallError)) throw error;
  const details = detailsOf(error);
  const code = typeof details.rule === "string" ? details.rule : null;
  // What must be agreed first goes back as it is, for the app to show (stage 44, ADR 0644).
  if (code === "agreements_due" || code === "agreements_changed") throw error;
  // A parent or guardian signs first (ADR 2232): back as it is too, and their screen answers it.
  if (code === "guardian_signs") throw error;
  // About the person, not the time: on hold, outside what they can book, or their age. A booking
  // being moved is not touched by it, and they are told so.
  const stays = what === "move" ? " This booking stays as it is." : "";
  const person = personRuleOf(error);
  if (person) return no(person.reason, `${person.message}${stays}`, { code });
  const aged = agesRefusalOf(error);
  if (aged) return { ...no(aged.reason, `${aged.message}${stays}`, { code }), ages: aged.ages };
  const needs = needsRefusalOf(error);
  if (needs) {
    return { ...no(needs.reason, `${needs.message}${stays}`, { code }), needs: needs.needs };
  }
  if (error.code === "not_found") {
    return details.object === "person"
      ? no("not_found", "You cannot book for that person.", { code })
      : no("not_found", "That is not there any more. Go back and look again.", { code });
  }
  if (code && TAKEN.has(code)) {
    return no("taken", "That time has just been taken. Pick another.", { code });
  }
  if (code === "role_today") {
    return no("not_today", "You can mark a session on its own day. Ask at the desk.", { code });
  }
  if (code === "state_window_not_open") {
    return what === "mark"
      ? no("not_started", "It can be marked once it has started.", { code })
      : no("not_open", "That day is not open for booking yet. Pick a closer one.", { code });
  }
  if (code === "state_window_closed" || code === "state_window_unknown") {
    if (what === "book") {
      return no("closed", "It is too late to book that time. Pick a later one.", { code });
    }
    return no(
      "too_late",
      what === "move"
        ? "It is too late to move it. Call the {term:business} if you cannot come."
        : what === "mark"
          ? "It is too late to change it here. Ask at the desk."
          : "It is too late to cancel it. Call the {term:business} if you cannot come.",
      { code },
    );
  }
  if (code === "state_request_refused") {
    return no("too_late", "It can no longer be cancelled. Call the {term:business}.", { code });
  }
  if (code === "state_closed" || code === "state_staff_only") {
    return no("not_offered", "This is not open for booking now. Ask at the desk.", { code });
  }
  if (code === "allowance") {
    const reason = text(details.reason);
    if (reason === "not_owed") {
      return no("nothing_pays", "This one cannot be paid for when you come. Pick a pass.", {
        code,
        detail: reason,
      });
    }
    return no(
      "nothing_pays",
      reason === "no_uses_left"
        ? "There are not enough sessions left on it for this one. Pick another way to pay."
        : "Nothing you have covers this one. Ask at the desk for a pass that does.",
      { code, detail: reason },
    );
  }
  if (code === "state_requires_one") {
    return no("second_person", "This one is for two people. Add who else is coming.", { code });
  }
  if (code === "gear") return no("gear", error.message, { code });
  if (code === "being_paid") return no("being_paid", error.message, { code });
  if (details.reason === "payments_not_connected") {
    return no("nothing_pays", "Card payments are not set up here yet. Ask at the desk.", {
      code: "payments_not_connected",
    });
  }
  if (code === "state_final" || (!code && error.code === "conflict")) {
    return no("changed", "It has changed since you opened it. Go back and look again.", { code });
  }
  // A rule these screens do not know: the host's own words, which say what to do next.
  if (error.code === "conflict" || error.code === "invalid_input" || error.code === "forbidden") {
    return no("other", error.message, { code, detail: text(details.reason) });
  }
  throw error;
}

/** The times left on the local day of `startsAt`, for someone who has just missed one. */
async function leftThatDay(
  ctx: Ctx,
  ask: {
    serviceId: string;
    lengthId: string | null;
    staffMemberId: string | null;
    location: string | null;
    /** The one being moved: times as long as it was booked for. */
    moving?: string;
  },
  startsAt: string,
  client: string | null,
): Promise<Refused["times"]> {
  const at = Date.parse(startsAt);
  const free = await ctx.ops
    .call<FreeShape>("staffing.free", {
      object: APPOINTMENT,
      kind: ask.serviceId,
      ...(ask.moving ? { moving: ask.moving } : ask.lengthId ? { length: ask.lengthId } : {}),
      ...(ask.staffMemberId ? { providers: [ask.staffMemberId] } : {}),
      ...(client ? { client } : {}),
      ...(ask.location ? { location: ask.location } : {}),
      from: new Date(Math.max(at - DAY, Date.now())).toISOString(),
      to: new Date(at + DAY).toISOString(),
    })
    .catch(() => null);
  if (!free) return [];
  const day = dateOf(startsAt, free.zone);
  return free.times
    .filter((t) => dateOf(t.startsAt, free.zone) === day)
    .map((t) => ({ startsAt: t.startsAt, endsAt: t.endsAt, staffMemberIds: t.providers }));
}

// --- Check and book --------------------------------------------------------------------------------

/**
 * A service a caller outside the business may book and the length they chose, with where it is and
 * what it costs there.
 */
async function chosen(
  ctx: Ctx,
  serviceId: string,
  lengthId: string | undefined,
  where: { location?: string | undefined; personId?: string | undefined },
) {
  const [service, length] = await Promise.all([
    ctx.ops.call<RecordShape & { currency?: string | null }>("public.get", {
      object: SERVICE,
      id: serviceId,
    }),
    lengthId
      ? ctx.ops.call<RecordShape>("public.get", { object: LENGTH, id: lengthId })
      : Promise.resolve(null),
  ]);
  const [here, others] = await Promise.all([
    atLocation(ctx, SERVICE, [service], where),
    length ? atLocation(ctx, LENGTH, [length], where).then((l) => l.items) : [],
  ]);
  const priced = { ...service, values: here.items[0]?.values ?? service.values };
  const member = await paysAsMember(ctx, priced, others, where.personId);
  const lengths = lengthsOf(priced.values, others, member);
  const one = lengths.find((l) => l.id === (lengthId ?? null)) as LengthOut;
  return { service, length: one, location: here.location };
}

/** What one costs paid for on its own, with who gives it; null when it is not sold alone. */
export const costOf = (length: LengthOut, extra: number) =>
  length.price === null ? null : length.price + extra;

/**
 * What the one who books pays, and what the second person pays when they come: for two, both parts,
 * or, `split`, each their own. The coach's extra is once for the session, and the booker's.
 */
export function priceFor(
  length: LengthOut,
  extra: number,
  two: { split: boolean } | null,
): { amount: number | null; second: number | null } {
  if (!two) return { amount: costOf(length, extra), second: null };
  if (length.each === null) return { amount: null, second: null };
  return two.split
    ? { amount: length.each + extra, second: length.each }
    : { amount: length.each * 2 + extra, second: null };
}

export const secondIn = z
  .object({
    personId: id.optional().describe("One of their family (see family)"),
    name: z.string().trim().min(1).max(80).optional().describe("Anybody else, by name"),
    split: z
      .boolean()
      .default(false)
      .describe("Each pays their own half, where the service allows it"),
  })
  .refine((s) => (s.personId === undefined) !== (s.name === undefined), {
    message: "Give a person of theirs, or a name",
  });
type SecondIn = z.infer<typeof secondIn>;

/** Why a second person cannot be on this one, or null. A person has to be one of their family. */
async function secondRefused(
  ctx: Ctx,
  service: Record<string, unknown>,
  second: SecondIn | undefined,
  personId: string | undefined,
): Promise<Refused | null> {
  const how = forTwoOf(service);
  if (!second) {
    return how === "only"
      ? no("second_person", "This one is for two people. Add who else is coming.")
      : null;
  }
  if (how === "no") return no("not_offered", "This one is for one person.");
  if (second.personId) {
    const { self, dependants } = await familyOf(ctx);
    const booker = personId ?? self.personId;
    const family = [self.personId, ...dependants.map((d) => d.personId)];
    if (second.personId === booker || !family.includes(second.personId)) {
      return no("second_person", "Pick somebody else in your family, or type their name.");
    }
  }
  return null;
}

export const oneToOneCheck = defineTool({
  description:
    "What a customer is shown before they book a one to one: what they hold that pays for it (each " +
    "pass or membership with how many sessions are left now and after), whether it can be paid " +
    "for at the business and how much, how many sessions it uses, and until when it can be " +
    "cancelled or moved for free. The first way to pay is the one the host would use. Nothing " +
    "is held: another person may still take the time. Read-only.",
  input: z.object({
    serviceId: id,
    lengthId: lengthIn,
    startsAt: instant,
    staffMemberId: id.optional().describe("Left out: anyone free then"),
    personId: personIn,
    location: locationIn,
    two: z.boolean().default(false).describe("A second person comes too"),
    split: z.boolean().default(false).describe("With two: each pays their own half"),
  }),
  output: z.union([
    z.object({
      result: z.literal("check"),
      startsAt: z.string(),
      endsAt: z.string(),
      timeZone: z.string(),
      staffMember: staffOut.nullable(),
      location: z
        .object({ id: z.string(), name: z.string().nullable() })
        .nullable()
        .describe("Where it would be; null when the business has one location"),
      uses: z.number().describe("How many sessions of a pass or membership it uses"),
      holders: z.array(
        z.object({
          id: z.string().describe("Pass it as holderId"),
          title: z.string().nullable(),
          left: z.number().nullable().describe("Sessions left now; null is unlimited"),
          after: z.number().nullable().describe("Sessions left once this is booked"),
        }),
      ),
      cannot: z
        .array(z.object({ title: z.string().nullable(), reason: z.string() }))
        .describe("What they hold that does not pay for it, and why"),
      there: z
        .object({ amount: z.number() })
        .nullable()
        .describe(
          "Paid for when they come, and how much: at the business, or, when staffMember.direct, " +
            "to that person; null when it cannot be",
        ),
      now: z
        .object({ amount: z.number() })
        .nullable()
        .describe(
          "Paid for by card in the phone app (order.inApp says whether that is on), and how " +
            "much; null when it is not sold on its own, or is by video",
        ),
      second: money.describe("With split: what the second person pays when they come"),
      currency,
      freeUntil: z
        .string()
        .nullable()
        .describe("Until when cancelling it is free; null: never free"),
      cancel: z.object({
        holder: cancelStepsOut.describe("When a pass or membership pays"),
        alone: cancelStepsOut.describe("When it is paid for on its own"),
      }),
    }),
    refused,
  ]),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      const { service, length, location } = await chosen(
        ctx,
        input.serviceId,
        input.lengthId,
        input,
      );
      const at = Date.parse(input.startsAt);
      const free = await ctx.ops.call<FreeShape>("staffing.free", {
        object: APPOINTMENT,
        kind: input.serviceId,
        ...(input.lengthId ? { length: input.lengthId } : {}),
        ...(input.staffMemberId ? { providers: [input.staffMemberId] } : {}),
        ...(input.personId ? { client: input.personId } : {}),
        ...(location ? { location } : {}),
        from: new Date(at).toISOString(),
        to: new Date(at + MINUTE).toISOString(),
        until: "cancel",
      });
      const slot = free.times.find((t) => Date.parse(t.startsAt) === at);
      const staffMemberId = slot?.providers[0] ?? null;
      if (!slot || !staffMemberId) {
        return no("taken", "That time has just been taken. Pick another.", {
          times: await leftThatDay(
            ctx,
            {
              serviceId: input.serviceId,
              lengthId: input.lengthId ?? null,
              staffMemberId: input.staffMemberId ?? null,
              location,
            },
            input.startsAt,
            input.personId ?? null,
          ),
        });
      }
      const [options, staff, extras, locations] = await Promise.all([
        ctx.ops.call<OptionsShape>("allowance.options", {
          object: APPOINTMENT,
          values: {
            service: input.serviceId,
            ...(input.lengthId ? { lengthOption: input.lengthId } : {}),
            staffMember: staffMemberId,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            timezone: free.zone,
            ...(location ? { location } : {}),
          },
          ...(input.personId ? { personId: input.personId } : {}),
        }),
        byIds(ctx, "public.list", STAFF_MEMBER, [staffMemberId]),
        extrasOf(ctx, "public.list", input.serviceId),
        locationsOf(ctx, "public.list", [{ id: "", values: { location } }]),
      ]);
      const extra = extras.get(staffMemberId) ?? 0;
      const direct = flag(staff.get(staffMemberId)?.paysDirect);
      const two = input.two && forTwoOf(service.values) !== "no";
      const { amount, second } = priceFor(
        length,
        extra,
        two ? { split: input.split && flag(service.values.pairSplit) } : null,
      );
      const until = slot.until ?? null;
      // A pass pays for one person: two on one that is also for one is paid for on its own.
      const passes = !direct && (!two || forTwoOf(service.values) === "only");
      const would = {
        service: input.serviceId,
        ...(input.lengthId ? { lengthOption: input.lengthId } : {}),
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        timezone: free.zone,
        ...(location ? { location } : {}),
      };
      const [holderSteps, aloneSteps] = await Promise.all([
        termsFor(ctx, would),
        amount === null ? null : termsFor(ctx, { ...would, amount, owes: true }),
      ]);
      return {
        result: "check" as const,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        timeZone: free.zone,
        staffMember: {
          id: staffMemberId,
          name: text(staff.get(staffMemberId)?.name),
          photo: text(staff.get(staffMemberId)?.photo),
          extra,
          direct,
          yours: false,
        },
        location: placeIn(locations, location),
        uses: options.uses,
        holders: options.items
          .filter((o) => passes && o.reason === null)
          .map((o) => ({
            id: o.id,
            title: o.title,
            left: o.left,
            after: o.left === null ? null : Math.max(o.left - options.uses, 0),
          })),
        cannot: options.items
          .filter((o) => o.reason !== null)
          .map((o) => ({ title: o.title, reason: o.reason as string })),
        there: (direct || paysThere(service.values)) && amount !== null ? { amount } : null,
        now:
          !direct && sellsNow(service.values) && amount !== null && amount > 0 ? { amount } : null,
        second,
        currency: service.currency ?? null,
        freeUntil: until !== null && Date.parse(until) > Date.now() ? until : null,
        cancel: { holder: holderSteps, alone: aloneSteps ?? holderSteps },
      };
    } catch (error) {
      return refusalOf(error, "book");
    }
  },
});

export const booked = z.object({
  result: z.literal("booked"),
  appointmentId: z.string(),
  staffMember: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().nullable(),
  uses: z.number(),
  owes: z.number().nullable().describe("What to pay at the business; null when a pass paid"),
  message: z.string(),
});

const oneToOneHeld = z.object({
  result: z.literal("pending"),
  appointmentId: z.string(),
  ...heldFields,
});

/** A booking just made, as its client is told it. */
export async function bookedAnswer(
  ctx: Ctx,
  made: RecordShape,
  say: (name: string | null) => string,
  reads: "public.list" | "record.list" = "public.list",
): Promise<z.infer<typeof booked>> {
  const v = made.values;
  const staffMemberId = text(v.staffMember);
  const staff = await byIds(ctx, reads, STAFF_MEMBER, [staffMemberId]);
  const name = text(staff.get(staffMemberId ?? "")?.name);
  return {
    result: "booked",
    appointmentId: made.id,
    staffMember: staffMemberId ? { id: staffMemberId, name } : null,
    startsAt: text(v.startsAt) ?? "",
    endsAt: text(v.endsAt) ?? "",
    timeZone: text(v.timezone),
    uses: num(v.uses) ?? 1,
    owes: flag(v.owes) && !text(v.paidAt) ? num(v.amount) : null,
    message: say(name),
  };
}

export const bookOneToOne = defineTool({
  description:
    "Book a one to one for the signed-in customer, or a child the business linked to them " +
    "(personId): what it is, how long, when, and who with (left out: someone free then). It is " +
    "paid for by a pass or membership they hold that covers it (holderId, or the one whose " +
    "session would end first), or, with payThere, at the business when they come, where the " +
    "business allows that, or, with payNow, by card in the phone app. The host refuses a time that is taken, off shift, away or outside the " +
    "booking window, and says what is left that day. Of two people booking the same time at " +
    "once one gets it. No money moves here.",
  input: z.object({
    serviceId: id,
    lengthId: lengthIn,
    startsAt: instant,
    staffMemberId: id.optional().describe("Left out: anyone free then"),
    personId: personIn,
    location: locationIn,
    holderId: id.optional().describe("A pass or membership of theirs (oneToOneCheck's holders)"),
    payThere: z.boolean().default(false).describe("Pay at the business when they come"),
    payNow: payNowInput,
    amount: z
      .number()
      .min(0)
      .optional()
      .describe("Paid on its own: what they were told it costs; refused when it has changed"),
    second: secondIn.optional().describe("Who else comes, where it is for two"),
    gear: gearIn,
  }),
  output: z.union([booked, oneToOneHeld, refused]),
  risk: "write",
  audiences: ["customer"],
  customerFields: {
    [APPOINTMENT]: [
      "lengthOption",
      "location",
      "owes",
      "amount",
      "secondPerson",
      "secondName",
      "secondOwes",
      "direct",
    ],
  },
  async handler(input, ctx) {
    const ask = {
      serviceId: input.serviceId,
      lengthId: input.lengthId ?? null,
      staffMemberId: input.staffMemberId ?? null,
      location: input.location ?? null,
    };
    try {
      const { service, length, location } = await chosen(
        ctx,
        input.serviceId,
        input.lengthId,
        input,
      );
      ask.location = location;
      if (input.payNow && !sellsNow(service.values)) {
        return no("nothing_pays", "This one is not sold in the app. Pick another way to pay.");
      }
      const wrong = await secondRefused(ctx, service.values, input.second, input.personId);
      if (wrong) return wrong;
      const two = input.second
        ? { split: input.second.split && flag(service.values.pairSplit) }
        : null;
      const alone = input.payThere || input.payNow;
      const starts = new Date(input.startsAt).toISOString();
      const ends = new Date(Date.parse(starts) + length.minutes * MINUTE).toISOString();
      let staff = input.staffMemberId ? [input.staffMemberId] : [];
      if (!staff.length) {
        const free = await ctx.ops.call<FreeShape>("staffing.free", {
          object: APPOINTMENT,
          kind: input.serviceId,
          ...(input.lengthId ? { length: input.lengthId } : {}),
          ...(input.personId ? { client: input.personId } : {}),
          ...(location ? { location } : {}),
          from: starts,
          to: new Date(Date.parse(starts) + MINUTE).toISOString(),
        });
        staff = (free.times.find((t) => t.startsAt === starts)?.providers ?? []).slice(0, TRY_MOST);
      }
      const [extras, profiles] = await Promise.all([
        alone
          ? extrasOf(ctx, "public.list", input.serviceId)
          : Promise.resolve(new Map<string, number>()),
        byIds(ctx, "public.list", STAFF_MEMBER, staff),
      ]);
      // The first is asked once more at the end: of two people booking at once, the one who missed
      // the first free room may still have the next.
      const tries = [...staff, ...staff.slice(0, 1)];
      for (const [i, staffMemberId] of tries.entries()) {
        const { amount, second } = priceFor(length, extras.get(staffMemberId) ?? 0, two);
        const coach = profiles.get(staffMemberId);
        const direct = flag(coach?.paysDirect);
        if (direct && !input.payThere) {
          return no(
            "nothing_pays",
            `You pay ${text(coach?.name) ?? "this {term:staffmember}"} directly. Choose that to book.`,
          );
        }
        if (!alone && two && forTwoOf(service.values) !== "only") {
          return no("nothing_pays", "A pass pays for one person. Pick another way to pay for two.");
        }
        if (alone && amount === null) {
          return no(
            "nothing_pays",
            input.payNow
              ? "This one is not sold on its own. Pick a pass."
              : "This one cannot be paid for when you come. Pick a pass.",
          );
        }
        if (alone && input.amount !== undefined && amount !== input.amount) {
          return no("price_changed", "The price has changed. Check it and book again.");
        }
        const what = {
          service: input.serviceId,
          ...(input.lengthId ? { lengthOption: input.lengthId } : {}),
          staffMember: staffMemberId,
          startsAt: starts,
          endsAt: ends,
          ...(location ? { location } : {}),
          ...(input.second?.personId ? { secondPerson: input.second.personId } : {}),
          ...(input.second?.name ? { secondName: input.second.name } : {}),
          ...(alone && second !== null ? { secondOwes: second } : {}),
          ...(direct ? { direct: true } : {}),
          ...gearValues(input.gear),
        };
        try {
          if (input.payNow) {
            const whose = input.personId ?? (await familyOf(ctx)).self.personId;
            const held = await holdToPay(ctx, {
              object: APPOINTMENT,
              values: what,
              price: amount as number,
              forPersonId: input.personId,
              instead: [{ field: "person", op: "eq", value: whose }],
            });
            return { ...held.said, appointmentId: held.recordId };
          }
          const made = await ctx.ops.call<RecordShape>("my.create", {
            object: APPOINTMENT,
            values: {
              ...what,
              ...(input.payThere
                ? { owes: true, amount }
                : input.holderId
                  ? { holder: input.holderId }
                  : {}),
            },
            ...(input.personId ? { forPersonId: input.personId } : {}),
          });
          return await bookedAnswer(ctx, made, (name) =>
            name ? `Booked with ${name}.` : "Booked.",
          );
        } catch (error) {
          // Just taken: the next who was free then.
          const rule = detailsOf(error).rule;
          if (i < tries.length - 1 && typeof rule === "string" && TAKEN.has(rule)) continue;
          throw error;
        }
      }
      return no("nobody_free", "Nobody is free then any more. Pick another time.", {
        times: await leftThatDay(ctx, ask, starts, input.personId ?? null),
      });
    } catch (error) {
      const refusal = refusalOf(error, "book");
      return refusal.reason === "taken"
        ? {
            ...refusal,
            times: await leftThatDay(ctx, ask, input.startsAt, input.personId ?? null),
          }
        : refusal;
    }
  },
});

// --- Their own -------------------------------------------------------------------------------------

export const STATES = [
  "booked",
  "pending",
  "unpaid",
  "cancelled",
  "late_cancelled",
  "excused",
  "attended",
  "no_show",
  "cancelled_by_us",
  "moved",
  "expired",
] as const;

const mineOut = z.object({
  id: z.string(),
  personId: z.string().nullable(),
  state: z.enum(STATES).nullable(),
  serviceId: z.string().nullable(),
  lengthId: z.string().nullable(),
  title: z.string().nullable(),
  minutes: z.number(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().nullable(),
  staffMember: z
    .object({ id: z.string(), name: z.string().nullable(), photo: z.string().nullable() })
    .nullable(),
  room: z.string().nullable(),
  location: z
    .object({ id: z.string(), name: z.string().nullable() })
    .nullable()
    .describe("The location it is at; null when the business has one"),
  uses: z.number().nullable().describe("Sessions of a pass or membership it used; null: none"),
  owes: z
    .number()
    .nullable()
    .describe("Still to pay when they come: at the business, or, `direct`, to who gives it"),
  direct: z.boolean().describe("Paid straight to who gives it, not to the business"),
  second: z
    .object({
      name: z.string().nullable(),
      owes: money.describe("Their half, still to pay when they come; null for nothing"),
    })
    .nullable()
    .describe("Who comes with them, where it is for two"),
  weekly: z.string().nullable().describe("The weekly time that booked it (see myWeeklyTimes)"),
  cover: z
    .object({
      kind: z.enum(["stand_in", "asked"]),
      away: z.string().nullable().describe("Who is away"),
    })
    .nullable()
    .describe(
      "stand_in: someone else takes it now. asked: nobody can. Either way they may cancel it for " +
        "nothing until it starts",
    ),
  paid: money.describe("Paid by card in the app: goes back to the card when cancelled in time"),
  orderId: z
    .string()
    .nullable()
    .describe("While it is held to be paid for (pending): its order; null otherwise"),
  freeUntil: z
    .string()
    .nullable()
    .describe("While booked: until when cancelling it is free; null once it is not"),
  moveUntil: z.string().nullable().describe("While booked: until when it can be moved; else null"),
  video: z.boolean(),
  videoLink: z
    .string()
    .nullable()
    .describe("Where to meet, for one by video that is booked: from 15 minutes before"),
  linkFrom: z.string().nullable().describe("When that link shows; null when there is none to show"),
});

/** A link the member's phone may open: https only, whatever a profile was given. */
const safeLink = (value: unknown): string | null => {
  const link = text(value);
  return link && /^https:\/\/[^\s/]/i.test(link) ? link : null;
};

/** The host's answer to a cancel or a move now: the state it would enter, and until when. */
async function resolveNow(ctx: Ctx, appointmentId: string, request: "cancel" | "move") {
  const resolved = await ctx.ops.call<{ state: string; until: string | null }>("state.resolve", {
    object: APPOINTMENT,
    id: appointmentId,
    request,
  });
  return { late: resolved.state === "late_cancelled", until: resolved.until };
}

/** Until when they can move it, or null once it is too late. */
const movableUntil = (ctx: Ctx, appointmentId: string) =>
  resolveNow(ctx, appointmentId, "move")
    .then((now) => now.until)
    .catch(() => null);

/** Where to meet by video, as the host gives it: from shortly before until it ends (ADR 2141). */
async function linkOf(ctx: Ctx, appointmentId: string) {
  const given = await ctx.ops
    .call<{ value: string | null; opensAt: string | null }>("my.given", {
      object: APPOINTMENT,
      id: appointmentId,
      key: "videoLink",
    })
    .catch(() => null);
  return { link: safeLink(given?.value), from: given?.opensAt ?? null };
}

export const minutesOf = (v: Record<string, unknown>) =>
  Math.round((Date.parse(text(v.endsAt) ?? "") - Date.parse(text(v.startsAt) ?? "")) / MINUTE);

export const myOneToOnes = defineTool({
  description:
    "The signed-in customer's own one to ones, soonest first (or, with upcoming false, the latest " +
    "first): what, when, who with, the room, what it used or what is still to pay, until when " +
    "it can be cancelled or moved for free, and where to meet when it is by video. With " +
    "personId, a child's the business linked to them; with everyone, theirs and their children's " +
    "together. Nobody else's exist here. Read-only.",
  input: z.object({
    personId: personIn,
    everyone: z.boolean().default(false).describe("Theirs and their children's, in one list"),
    appointmentId: id.optional().describe("Only this one"),
    upcoming: z
      .boolean()
      .default(true)
      .describe("Only those booked, or held while they are paid for, and not over yet"),
    limit: z.number().int().min(1).max(50).default(30),
  }),
  output: z.object({ currency, oneToOnes: z.array(mineOut) }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const whose =
      (input.appointmentId || input.everyone) && !input.personId
        ? null
        : (input.personId ?? (await familyOf(ctx)).self.personId);
    const page = await ctx.ops.call<ListShape>("my.list", {
      object: APPOINTMENT,
      filter: {
        and: [
          ...(whose ? [{ field: "person", op: "eq", value: whose }] : []),
          ...(input.appointmentId
            ? [{ field: "id", op: "eq", value: input.appointmentId }]
            : input.upcoming
              ? [
                  { field: "state", op: "in", value: ["pending", "booked"] },
                  { field: "endsAt", op: "gte", value: new Date().toISOString() },
                ]
              : []),
        ],
      },
      sort: { field: "startsAt", direction: input.upcoming ? "asc" : "desc" },
      limit: input.limit,
    });
    const items = page.items;
    const ahead = (a: RecordShape) =>
      a.values.state === "booked" && Date.parse(text(a.values.startsAt) ?? "") > Date.now();
    const [services, staff, rooms, locations, cancels, moves] = await Promise.all([
      // Their own booking's service, still offered or not (`customerVia`), and its link.
      byIds(
        ctx,
        "my.list",
        SERVICE,
        items.map((a) => text(a.values.service)),
      ),
      byIds(
        ctx,
        "my.list",
        STAFF_MEMBER,
        items.flatMap((a) => [text(a.values.staffMember), text(a.values.coverFor)]),
      ),
      byIds(
        ctx,
        "public.list",
        ROOM,
        items.map((a) => text(a.values.room)),
      ),
      locationsOf(ctx, "public.list", items),
      Promise.all(
        items.map((a) => (ahead(a) ? resolveNow(ctx, a.id, "cancel").catch(() => null) : null)),
      ),
      Promise.all(items.map((a) => (ahead(a) ? movableUntil(ctx, a.id) : null))),
    ]);
    const links = await Promise.all(
      items.map((a) =>
        a.values.state === "booked" && flag(services.get(text(a.values.service) ?? "")?.video)
          ? linkOf(ctx, a.id)
          : null,
      ),
    );
    const family = items.some((a) => text(a.values.secondPerson)) ? await familyOf(ctx) : null;
    const nameIn = (personId: string | null) =>
      [family?.self, ...(family?.dependants ?? [])].find((p) => p?.personId === personId)?.name ??
      null;
    return {
      currency: page.currency ?? null,
      oneToOnes: items.map((a, i) => {
        const v = a.values;
        const service = services.get(text(v.service) ?? "") ?? {};
        const staffMemberId = text(v.staffMember);
        const coach = staff.get(staffMemberId ?? "") ?? {};
        const cancel = cancels[i] ?? null;
        const spends = !flag(v.owes) && !flag(v.paidOtherwise);
        const video = flag(service.video);
        const cover = text(v.cover);
        const second = text(v.secondPerson) ? nameIn(text(v.secondPerson)) : text(v.secondName);
        return {
          id: a.id,
          personId: text(v.person),
          state: (text(v.state) as (typeof STATES)[number] | null) ?? null,
          serviceId: text(v.service),
          lengthId: text(v.lengthOption),
          title: text(service.title),
          minutes: minutesOf(v),
          startsAt: text(v.startsAt) ?? "",
          endsAt: text(v.endsAt) ?? "",
          timeZone: text(v.timezone),
          staffMember: staffMemberId
            ? { id: staffMemberId, name: text(coach.name), photo: text(coach.photo) }
            : null,
          room: text(rooms.get(text(v.room) ?? "")?.name),
          location: placeIn(locations, v.location),
          uses: spends ? (num(v.uses) ?? 1) : null,
          owes: flag(v.owes) && !text(v.paidAt) ? num(v.amount) : null,
          direct: flag(v.direct),
          second:
            text(v.secondPerson) || text(v.secondName)
              ? { name: second, owes: text(v.secondPaidAt) ? null : num(v.secondOwes) }
              : null,
          weekly: text(v.weekly),
          cover: cover
            ? {
                kind: cover === "asked" ? ("asked" as const) : ("stand_in" as const),
                away: text(staff.get(text(v.coverFor) ?? "")?.name),
              }
            : null,
          paid: text(v.paidOrder) && text(v.paidAt) ? num(v.amount) : null,
          orderId: v.state === "pending" ? text(v.paidOrder) : null,
          freeUntil: cancel && !cancel.late ? cancel.until : null,
          moveUntil: moves[i] ?? null,
          video,
          videoLink: links[i]?.link ?? null,
          linkFrom: links[i]?.from ?? null,
        };
      }),
    };
  },
});

export const cancelOneToOne = defineTool({
  description:
    "Cancel one of the signed-in customer's own one to ones, or a child's of theirs. First without " +
    "`confirm`: what a cancel costs now, by the host's rule and clock: nothing, the session, or an " +
    "amount in place of it, and until when moving it is free. Then with `confirm: true`, `expect` " +
    "and `charge` set to that answer: cancelled as said, or refused when it costs something else " +
    "by now, so nobody pays what they were not told. Where someone else is to take it, or nobody " +
    "can, it costs nothing until it starts. Once it has started it cannot be cancelled.",
  input: z.object({
    appointmentId: id,
    confirm: z.boolean().default(false),
    expect: z.enum(["free", "late"]).optional().describe("What the preview said (`late`)"),
    charge: money.optional().describe("What the preview said it costs (`now.charge`)"),
  }),
  output: z.union([
    z.object({
      result: z.enum(["preview", "cancelled"]),
      late: z.boolean().describe("It is not free"),
      now: cancelCostOut,
      uses: z.number().nullable().describe("Sessions given back, or used when late; null: none"),
      paid: money.describe("Paid by card in the app; null: not"),
      owes: z.number().nullable().describe("Late: what is still to pay when due"),
      freeUntil: z.string().nullable().describe("When it stopped, or stops, being free"),
      moveUntil: z
        .string()
        .nullable()
        .describe("Until when it can be moved instead; null: no more"),
      currency,
      message: z.string().describe("What it costs, in words"),
    }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      const own = await ctx.ops.call<RecordShape>("my.get", {
        object: APPOINTMENT,
        id: input.appointmentId,
      });
      const v = own.values;
      if (text(v.state) !== "booked") {
        return no("not_booked", "This one is not booked any more.");
      }
      const cost = await oneToOneCost(ctx, own.id);
      const covered = text(v.cover) !== null;
      const moveUntil = covered && !input.confirm ? null : await movableUntil(ctx, own.id);
      if (cost.cost === "refused" && !covered) {
        return moveUntil
          ? no("move_only", "It can only be moved now. Pick another time for it.")
          : no(
              "too_late",
              "It is too late to cancel it. Call the {term:business} if you cannot come.",
            );
      }
      const now = covered
        ? { cost: "free" as const, charge: null, back: null, backTo: null, on: null }
        : costNow(cost);
      const late = now.cost !== "free";
      const paidBy = {
        uses: flag(v.owes) || flag(v.paidOtherwise) ? null : (num(v.uses) ?? 1),
        byCard: Boolean(text(v.paidOrder) && text(v.paidAt)),
        atDesk: flag(v.paidOtherwise),
        price: num(v.amount),
        direct: flag(v.direct)
          ? (text(
              (await byIds(ctx, "my.list", STAFF_MEMBER, [text(v.staffMember)])).get(
                text(v.staffMember) ?? "",
              )?.name,
            ) ?? "them")
          : null,
      };
      const owed = flag(v.owes) && !text(v.paidAt) ? num(v.amount) : null;
      const say = (done: boolean) => ({
        result: done ? ("cancelled" as const) : ("preview" as const),
        late,
        now,
        uses: paidBy.uses,
        paid: paidBy.byCard ? paidBy.price : null,
        owes: late ? (now.charge !== null && owed !== null ? now.charge : owed) : null,
        freeUntil: cost.freeUntil,
        moveUntil,
        currency: cost.currency,
        message: `${done ? "Cancelled. " : ""}${costWords(now, paidBy, cost.currency)}`,
      });
      if (!input.confirm) return say(false);
      if (input.expect && (input.expect === "late") !== late) {
        return late
          ? no("late_now", "It is not free to cancel any more.")
          : no("changed", "It is still free to cancel. Look again.");
      }
      if (input.charge !== undefined && input.charge !== now.charge) {
        return no(
          "late_now",
          now.charge === null
            ? "It costs something else to cancel now. Look again."
            : `It costs ${shortMoney(now.charge, cost.currency)} to cancel now. Look again.`,
        );
      }
      const free = covered && cost.cost !== "free" ? "excused" : "cancelled";
      await ctx.ops.call<RecordShape>("my.update", {
        object: APPOINTMENT,
        id: own.id,
        from: "booked",
        values: { state: late ? "late_cancelled" : free },
      });
      return say(true);
    } catch (error) {
      const refusal = refusalOf(error, "cancel");
      if (refusal.reason === "too_late" && input.expect === "free") {
        return {
          ...refusal,
          reason: "late_now" as const,
          message: "It is not free to cancel any more.",
        };
      }
      return refusal;
    }
  },
});

/**
 * The length a booking being moved names, or null when the business has taken that length away
 * since: the host keeps how long it is and what it uses either way (ADR 2120).
 */
export async function stillThere(
  ctx: Ctx,
  operation: "my.list" | "record.list",
  lengthId: string | null,
): Promise<string | null> {
  if (!lengthId) return null;
  return (await byIds(ctx, operation, LENGTH, [lengthId])).has(lengthId) ? lengthId : null;
}

export const moveOneToOne = defineTool({
  description:
    "Move one of the signed-in customer's own one to ones, or a child's of theirs, to another " +
    "free time, as long as it was booked for though the business has changed its lengths since, " +
    "with the same person or another who is free (staffMemberId). " +
    "Free for as long as a cancel is, or as the business says, and refused after it. What paid, and how " +
    "many sessions it uses, move with it, it stays at the same location, and when it stops being free to cancel stays counted from the first time it was " +
    "booked for. All in one step: refused whole, the booking as it was, when the time is taken.",
  input: z.object({
    appointmentId: id,
    startsAt: instant,
    staffMemberId: id.optional().describe("Left out: the same person"),
  }),
  output: z.union([booked.extend({ fromAppointmentId: z.string() }), refused]),
  risk: "write",
  audiences: ["customer"],
  customerFields: {
    [APPOINTMENT]: [
      "lengthOption",
      "location",
      "amount",
      "paidAt",
      "movedFrom",
      "secondPerson",
      "secondName",
      "secondOwes",
      "secondPaidAt",
      "direct",
    ],
  },
  async handler(input, ctx) {
    let ask: Parameters<typeof leftThatDay>[1] | null = null;
    let whose: string | null = null;
    try {
      const old = await ctx.ops.call<RecordShape>("my.get", {
        object: APPOINTMENT,
        id: input.appointmentId,
      });
      const v = old.values;
      if (text(v.state) !== "booked") return no("not_booked", "This one is not booked any more.");
      const before = text(v.staffMember);
      const staffMember = input.staffMemberId ?? before;
      const starts = new Date(input.startsAt).toISOString();
      if (Date.parse(starts) === Date.parse(text(v.startsAt) ?? "") && staffMember === before) {
        return no("same_time", "It is already at that time. Pick another.");
      }
      const serviceId = text(v.service) as string;
      whose = text(v.person);
      const location = text(v.location);
      ask = { serviceId, lengthId: null, staffMemberId: staffMember, location, moving: old.id };
      const lengthId = await stillThere(ctx, "my.list", text(v.lengthOption));
      if (staffMember !== before) {
        const coaches = await byIds(ctx, "public.list", STAFF_MEMBER, [staffMember]);
        const coach = coaches.get(staffMember ?? "");
        if (flag(coach?.paysDirect) !== flag(v.direct)) {
          return no(
            "other",
            `${text(coach?.name) ?? "They"} ${coach?.name ? "is" : "are"} paid another way. Cancel this one and book a new one.`,
          );
        }
      }
      // Someone else may cost more or less: what is still to pay follows who gives it.
      let amount = num(v.amount);
      if (amount !== null && staffMember !== before && !text(v.paidAt)) {
        const extras = await extrasOf(ctx, "public.list", serviceId);
        amount += (extras.get(staffMember ?? "") ?? 0) - (extras.get(before ?? "") ?? 0);
      }
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: APPOINTMENT,
        values: {
          service: serviceId,
          ...(lengthId ? { lengthOption: lengthId } : {}),
          staffMember,
          startsAt: starts,
          endsAt: new Date(Date.parse(starts) + minutesOf(v) * MINUTE).toISOString(),
          movedFrom: old.id,
          ...(location ? { location } : {}),
          ...(amount !== null ? { amount } : {}),
          ...(text(v.paidAt) ? { paidAt: text(v.paidAt) } : {}),
          ...secondKept(v),
        },
        ...(whose ? { forPersonId: whose } : {}),
      });
      return {
        ...(await bookedAnswer(ctx, made, () => "Moved.")),
        fromAppointmentId: old.id,
      };
    } catch (error) {
      const refusal = refusalOf(error, "move");
      return refusal.reason === "taken" && ask
        ? { ...refusal, times: await leftThatDay(ctx, ask, input.startsAt, whose) }
        : refusal;
    }
  },
});

/** The member's tools, as the pack registers them. */
export const memberOneToOneTools = {
  oneToOnes,
  oneToOneTimes,
  oneToOneCheck,
  bookOneToOne,
  myOneToOnes,
  cancelOneToOne,
  moveOneToOne,
};
