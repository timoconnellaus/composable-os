// A page about each coach (stage 186, ADR 2462): who they are in their own words, what they teach,
// the certificates they chose to show, their next classes and whether they can be booked one to
// one. Members and visitors read it; the coach writes their own words, and the business says
// whether those show straight away or somebody there checks them first.
//
// What is on it is read through the public seam, so a page never says more than the timetable and
// the one to ones already do: a class kept off the website is not on it for a visitor, and a
// certificate is a name the host gives (never its dates, its number or its file).
import { defineTool, z } from "@composable-os/sdk";
import {
  APPOINTMENT,
  type Ctx,
  DAY,
  type FreeShape,
  id,
  type ListShape,
  LOOK_DAYS,
  type RecordShape,
  SERVICE,
  STAFF_MEMBER,
} from "./one-to-ones.ts";
import { everyPage, localDateOf, staffCaller, text } from "./tools.ts";

const CLASS = "bookings.class";
/** What a coach teaches is read from this many days of the timetable: two of each weekday. */
const TEACHES_DAYS = 14;
/** How many of their next classes a page names. */
const NEXT_CLASSES = 3;
/** The most one to ones asked about for one coach. */
const SERVICES_MOST = 20;
/** The most letters of a coach's own words. */
const WORDS_MAX = 1_000;

/** What the business chose about these pages. */
async function chosen(ctx: Ctx): Promise<{ pages: boolean; checked: boolean }> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.shown",
    {},
  );
  return { pages: values.coachPages !== "off", checked: values.coachWords === "checked" };
}

/** The certificates each coach shows, by their profile. */
async function certificatesOf(ctx: Ctx, ids: string[]): Promise<Map<string, string[]>> {
  if (!ids.length) return new Map();
  const found = await ctx.ops.call<{ items: { id: string; names: string[] }[] }>(
    "staffing.certificates.shown",
    { object: STAFF_MEMBER, ids },
  );
  return new Map(found.items.map((item) => [item.id, item.names]));
}

// --- What members read -----------------------------------------------------------------------------

export const coaches = defineTool({
  description:
    "The {term:staffmembers} with a page of their own, by name, each with their photo. Empty when the " +
    "business does not show these pages. One's page is coachPage. Read-only.",
  input: z.object({}),
  output: z.object({
    coaches: z.array(z.object({ id: z.string(), name: z.string(), photo: z.string().nullable() })),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(_input, ctx) {
    if (!(await chosen(ctx)).pages) return { coaches: [] };
    const found = await ctx.ops.call<ListShape>("public.list", {
      object: STAFF_MEMBER,
      filter: { field: "active", op: "eq", value: true },
      sort: { field: "name", direction: "asc" },
      limit: 100,
    });
    return {
      coaches: found.items.map((c) => ({
        id: c.id,
        name: text(c.values.name) ?? "",
        photo: text(c.values.photo),
      })),
    };
  },
});

const slot = z.object({
  weekdays: z.array(z.number().int().min(1).max(7)).describe("1 is Monday, 7 is Sunday"),
  time: z.string().describe("The local time it starts, HH:MM"),
});

const comingClass = z.object({
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  timeZone: z.string().nullable(),
});
type ComingClass = z.infer<typeof comingClass>;

const page = z.object({
  id: z.string(),
  name: z.string(),
  photo: z.string().nullable(),
  words: z.string().nullable().describe("What they say about themselves"),
  certificates: z
    .array(z.string())
    .describe("The names of the certificates they chose to show, checked and in date"),
  teaches: z
    .array(z.object({ title: z.string(), slots: z.array(slot), next: comingClass }))
    .describe("Each kind of class they take in the next two weeks, when, and the next of it"),
  next: z.array(comingClass).describe("Their next classes, soonest first"),
  oneToOnes: z
    .array(z.object({ serviceId: z.string(), title: z.string(), firstAt: z.string() }))
    .describe("What can be booked with them one to one, and their first free time for it"),
});

const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
const clockOf = (at: string, zone: string | null) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: zone ?? "UTC",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(at));

/** Each kind of class among these, soonest first, with its weekdays by the time it starts. */
export function teachesOf(classes: ComingClass[]): z.infer<typeof page>["teaches"] {
  const kinds = new Map<string, { next: ComingClass; times: Map<string, Set<number>> }>();
  for (const klass of classes) {
    const kind = kinds.get(klass.title) ?? { next: klass, times: new Map() };
    const time = clockOf(klass.startsAt, klass.timeZone);
    const days = kind.times.get(time) ?? new Set<number>();
    days.add(weekdayOf(localDateOf(klass.startsAt, klass.timeZone)));
    kind.times.set(time, days);
    kinds.set(klass.title, kind);
  }
  return [...kinds].map(([title, { next, times }]) => ({
    title,
    slots: [...times]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([time, days]) => ({ weekdays: [...days].sort((a, b) => a - b), time })),
    next,
  }));
}

/** Their classes over the next two weeks, as whoever asks may read the timetable. */
async function comingClasses(ctx: Ctx, staffMemberId: string): Promise<ComingClass[]> {
  const now = Date.now();
  const found = await everyPage(ctx, "public.list", {
    object: CLASS,
    filter: {
      and: [
        { field: "staffMember", op: "eq", value: staffMemberId },
        { field: "state", op: "eq", value: "scheduled" },
        { field: "startsAt", op: "gte", value: new Date(now).toISOString() },
        {
          field: "startsAt",
          op: "lt",
          value: new Date(now + TEACHES_DAYS * DAY).toISOString(),
        },
      ],
    },
    sort: { field: "startsAt", direction: "asc" },
  });
  return found.flatMap((c) => {
    const startsAt = text(c.values.startsAt);
    const title = text(c.values.title) ?? text(c.title);
    return startsAt && title
      ? [{ id: c.id, title, startsAt, timeZone: text(c.values.timezone) }]
      : [];
  });
}

/** The one to ones with a free time with them, by the host's own answer. */
async function oneToOnesWith(ctx: Ctx, staffMemberId: string) {
  const services = await ctx.ops.call<ListShape>("public.list", {
    object: SERVICE,
    sort: { field: "title", direction: "asc" },
    limit: SERVICES_MOST,
  });
  const from = Date.now();
  const found = await Promise.all(
    services.items.map(async (service) => {
      const free = await ctx.ops.call<FreeShape>("staffing.free", {
        object: APPOINTMENT,
        kind: service.id,
        providers: [staffMemberId],
        from: new Date(from).toISOString(),
        to: new Date(from + LOOK_DAYS * DAY).toISOString(),
      });
      const first = free.times[0];
      return first
        ? [
            {
              serviceId: service.id,
              title: text(service.values.title) ?? "",
              firstAt: first.startsAt,
            },
          ]
        : [];
    }),
  );
  return found.flat();
}

export const coachPage = defineTool({
  description:
    "One {term:staffmember}'s page: their photo and words, the certificates they chose to show (names " +
    "only), what they teach and when, their next classes, and what can be booked with them one to " +
    "one. Not found when the business does not show these pages, or they no longer work there. Read-only.",
  input: z.object({ staffMemberId: id }),
  output: z.object({ page: page.nullable().describe("Null: there is no such page") }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler({ staffMemberId }, ctx) {
    if (!(await chosen(ctx)).pages) return { page: null };
    const found = await ctx.ops.call<ListShape>("public.list", {
      object: STAFF_MEMBER,
      filter: {
        and: [
          { field: "id", op: "eq", value: staffMemberId },
          { field: "active", op: "eq", value: true },
        ],
      },
      limit: 1,
    });
    const coach = found.items[0];
    if (!coach) return { page: null };
    const [certificates, classes, oneToOnes] = await Promise.all([
      certificatesOf(ctx, [coach.id]),
      comingClasses(ctx, coach.id),
      oneToOnesWith(ctx, coach.id),
    ]);
    return {
      page: {
        id: coach.id,
        name: text(coach.values.name) ?? "",
        photo: text(coach.values.photo),
        words: text(coach.values.bio),
        certificates: certificates.get(coach.id) ?? [],
        teaches: teachesOf(classes),
        next: classes.slice(0, NEXT_CLASSES),
        oneToOnes,
      },
    };
  },
});

// --- The coach's own words, and the business's yes --------------------------------------------------

const wordsPage = z.object({
  id: z.string(),
  name: z.string(),
  photo: z.string().nullable(),
  words: z.string().nullable().describe("What customers read now"),
  waiting: z.string().nullable().describe("Words they wrote that nobody has checked yet"),
  certificates: z.array(z.string()).describe("The names of the certificates shown on the page"),
  shown: z.boolean().describe("Customers can open this page"),
});

async function wordsPageOf(ctx: Ctx, coach: RecordShape, pages: boolean) {
  return {
    id: coach.id,
    name: text(coach.values.name) ?? "",
    photo: text(coach.values.photo),
    words: text(coach.values.bio),
    waiting: text(coach.values.bioWaiting),
    certificates: (await certificatesOf(ctx, [coach.id])).get(coach.id) ?? [],
    shown: pages && coach.values.active !== false,
  };
}

/** The caller's own profile, or null when their staff account has none. */
async function own(ctx: Ctx): Promise<RecordShape | null> {
  const caller = staffCaller(ctx);
  if (!caller?.userId) return null;
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: STAFF_MEMBER,
    filter: { field: "user", op: "eq", value: caller.userId },
    limit: 1,
  });
  return found.items[0] ?? null;
}

export const myCoachPage = defineTool({
  description:
    "The signed-in {term:staffmember}'s own page: the words customers read, any they wrote that wait to " +
    "be checked, and the certificates shown on it. Never another's. Read-only.",
  input: z.object({}),
  output: z.object({
    page: wordsPage.nullable().describe("Null: their staff account has no profile"),
    checked: z.boolean().describe("Somebody at the business checks their words before they show"),
  }),
  risk: "read",
  permission: "bookings:staffmember",
  async handler(_input, ctx) {
    const { pages, checked } = await chosen(ctx);
    const me = await own(ctx);
    return { page: me ? await wordsPageOf(ctx, me, pages) : null, checked };
  },
});

export const myCoachPageSave = defineTool({
  description:
    "The signed-in {term:staffmember} changes what their own page says about them. It shows at once, or " +
    "waits for somebody at the business to check it, as the business chose; the words customers read " +
    "stay until then. Never another's.",
  input: z.object({ words: z.string().trim().max(WORDS_MAX) }),
  output: z.object({
    result: z.enum(["shown", "waiting", "no_profile"]),
  }),
  risk: "write",
  permission: "bookings:staffmember",
  async handler({ words }, ctx) {
    const me = await own(ctx);
    if (!me) return { result: "no_profile" as const };
    const { checked } = await chosen(ctx);
    const now = text(me.values.bio) ?? "";
    // Back to the words that show already: nothing is left to check. Taking them off needs no yes.
    const waits = checked && words !== "" && words !== now;
    await ctx.ops.call("record.update", {
      object: STAFF_MEMBER,
      id: me.id,
      values: waits ? { bioWaiting: words } : { bio: words || null, bioWaiting: null },
    });
    return { result: waits ? ("waiting" as const) : ("shown" as const) };
  },
});

export const coachWords = defineTool({
  description:
    "One {term:staffmember}'s page as the business sees it: the words customers read, and any the " +
    "{term:staffmember} wrote that wait to be checked. Read-only.",
  input: z.object({ staffMemberId: id }),
  output: z.object({ page: wordsPage }),
  risk: "read",
  async handler({ staffMemberId }, ctx) {
    const [coach, { pages }] = await Promise.all([
      ctx.ops.call<RecordShape>("record.get", { object: STAFF_MEMBER, id: staffMemberId }),
      chosen(ctx),
    ]);
    return { page: await wordsPageOf(ctx, coach, pages) };
  },
});

export const coachWordsCheck = defineTool({
  description:
    "Somebody at the business answers the words a {term:staffmember} wrote for their page: show them to " +
    "customers, or keep the ones that show now. `seen` is what they read: words changed since are " +
    "not shown.",
  input: z.object({
    staffMemberId: id,
    show: z.boolean().describe("True shows them; false keeps the page as it is"),
    seen: z.string().max(WORDS_MAX).describe("The waiting words, as they were read"),
  }),
  output: z.object({ result: z.enum(["shown", "kept", "changed"]) }),
  risk: "write",
  personApproves: true,
  async handler({ staffMemberId, show, seen }, ctx) {
    const coach = await ctx.ops.call<RecordShape>("record.get", {
      object: STAFF_MEMBER,
      id: staffMemberId,
    });
    if (text(coach.values.bioWaiting) !== seen) return { result: "changed" as const };
    await ctx.ops.call("record.update", {
      object: STAFF_MEMBER,
      id: coach.id,
      values: { ...(show ? { bio: seen } : {}), bioWaiting: null },
    });
    return { result: show ? ("shown" as const) : ("kept" as const) };
  },
});

export const coachPageTools = {
  coaches,
  coachPage,
  myCoachPage,
  myCoachPageSave,
  coachWords,
  coachWordsCheck,
};
