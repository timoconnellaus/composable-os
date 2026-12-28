// Regular reviews (stage 174): a one to one set to "every 5 weeks, for people on these plans". The
// pack keeps one line for each person and service: when the next is due and whether it is booked,
// worked out from the last they came to, or from when they joined the plan. It books nothing.
import {
  addDays,
  dateIn,
  defineAutomation,
  defineTool,
  type ExtensionContext,
  type ObjectSpec,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { CLIENT_COACH } from "./one-to-one-objects.ts";
import { APPOINTMENT, type ListShape, type RecordShape, SERVICE } from "./one-to-ones.ts";
import { nameOf, ownProfile } from "./one-to-ones-coach.ts";
import { byIds, num, text } from "./tools.ts";

type Ctx = ExtensionContext;

export const REVIEW = "bookings.review";
// Read only where Memberships is on (the part planReviews): without it no service names a plan.
const MEMBERSHIP = "memberships.membership";
/** On a plan now: a pause waits, and one that has ended has no reviews. */
const RUNNING = ["trialing", "active", "past_due", "unpaid"];
const BATCH = 50;
/** How long before it is due the coach is reminded, in days. */
const REMIND_DAYS = 7;

/** The Monday of a date's week. */
export const mondayOf = (date: string) =>
  addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));

export const reviewObject = {
  review: {
    label: "Regular review",
    plural: "Regular reviews",
    icon: "calendar-check",
    titleField: "title",
    titleDefault: { from: ["service", "person"] },
    description:
      "When somebody's next regular review is due, for a one to one that comes with their plan " +
      "every few weeks. Kept by the pack: it books nothing.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      person: { type: "relation", label: "Person", to: "person" },
      service: { type: "relation", label: "Service", to: SERVICE, required: true },
      staffMember: {
        type: "relation",
        label: "{Term:staffmember}",
        to: "bookings.staffmember",
        description: "Who is reminded: theirs, else who gave the last one.",
      },
      dueOn: { type: "date", label: "Due on" },
      weekOf: { type: "date", label: "Due the week of" },
      bookedFor: { type: "datetime", label: "Booked for" },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "due", label: "On" },
          { value: "ended", label: "No longer on the plan" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "due",
      moves: [
        { from: "due", to: "ended", by: ["staff", "host"] },
        { from: "ended", to: "due", by: ["staff", "host"] },
      ],
    },
    unique: [{ fields: ["person", "service"] }],
    customer: {
      field: "person",
      read: ["person", "service", "dueOn", "weekOf", "bookedFor", "state"],
      write: [],
      guardians: {},
    },
    indexes: [
      ["state", "dueOn"],
      ["staffMember", "state"],
    ],
  },
} satisfies Record<string, ObjectSpec>;

interface Reviewed {
  id: string;
  weeks: number;
  plans: string[];
}

const idsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/** Every one to one that is a regular review for somebody. */
async function reviewedServices(ctx: Ctx, only?: string): Promise<Reviewed[]> {
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: SERVICE,
    filter: {
      and: [
        { field: "reviewWeeks", op: "gte", value: 1 },
        ...(only ? [{ field: "id", op: "eq", value: only }] : []),
      ],
    },
    limit: 100,
  });
  return found.items
    .map((s) => ({
      id: s.id,
      weeks: num(s.values.reviewWeeks) ?? 0,
      plans: idsIn(s.values.reviewPlans),
    }))
    .filter((s) => s.weeks > 0 && s.plans.length > 0);
}

/** Who is on one of some plans now, and since when; of a few people, or everyone. */
async function onPlans(ctx: Ctx, plans: string[], people?: string[]): Promise<Map<string, string>> {
  const since = new Map<string, string>();
  let cursor: string | null | undefined;
  do {
    const page: ListShape = await ctx.ops.call<ListShape>("record.list", {
      object: MEMBERSHIP,
      filter: {
        and: [
          { field: "plan", op: "in", value: plans },
          { field: "status", op: "in", value: RUNNING },
          ...(people ? [{ field: "person", op: "in", value: people }] : []),
        ],
      },
      sort: { field: "createdAt", direction: "asc" },
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    for (const { values: v } of page.items) {
      const person = text(v.person);
      const from = text(v.from);
      if (person && from && !(since.get(person) && (since.get(person) as string) < from)) {
        since.set(person, from);
      }
    }
    cursor = page.nextCursor;
  } while (cursor);
  return since;
}

/** Works out the line of some people for one service again, and writes only what changed. */
async function refresh(ctx: Ctx, service: Reviewed, people: string[]): Promise<number> {
  if (!people.length) return 0;
  const inPeople = { field: "person", op: "in", value: people };
  const ofService = { field: "service", op: "eq", value: service.id };
  const appointments = (more: unknown[], direction: "asc" | "desc") =>
    ctx.ops.call<ListShape>("record.list", {
      object: APPOINTMENT,
      filter: { and: [ofService, inPeople, ...more] },
      sort: { field: "startsAt", direction },
      limit: 200,
    });
  const nowIso = new Date().toISOString();
  const [since, came, coming, had, coaches] = await Promise.all([
    onPlans(ctx, service.plans, people),
    appointments([{ field: "state", op: "eq", value: "attended" }], "desc"),
    appointments(
      [
        { field: "state", op: "eq", value: "booked" },
        { field: "startsAt", op: "gte", value: nowIso },
      ],
      "asc",
    ),
    ctx.ops.call<ListShape>("record.list", {
      object: REVIEW,
      filter: { and: [ofService, inPeople] },
      limit: 200,
    }),
    ctx.ops.call<ListShape>("record.list", { object: CLIENT_COACH, filter: inPeople, limit: 200 }),
  ]);
  const of = (list: ListShape, person: string) =>
    list.items.find((r) => text(r.values.person) === person);
  // A full page may have left out somebody whose last was long ago: they are asked for by name.
  const missed = came.items.length < 200 ? [] : people.filter((p) => !of(came, p));
  for (const person of missed) {
    const own = await ctx.ops.call<ListShape>("record.list", {
      object: APPOINTMENT,
      filter: {
        and: [
          ofService,
          { field: "person", op: "eq", value: person },
          { field: "state", op: "eq", value: "attended" },
        ],
      },
      sort: { field: "startsAt", direction: "desc" },
      limit: 1,
    });
    came.items.push(...own.items);
  }
  let written = 0;
  for (const person of people) {
    const from = since.get(person);
    const line = of(had, person);
    if (!from) {
      if (line && text(line.values.state) === "due") {
        await ctx.ops.call("record.update", {
          object: REVIEW,
          id: line.id,
          values: { state: "ended" },
        });
        written++;
      }
      continue;
    }
    const last = of(came, person)?.values;
    // From the last they came to; for somebody new, or back on the plan since, from when they joined.
    const started = text(last?.startsAt);
    const counted = started && started > from ? started : from;
    const zone = text(last?.timezone) ?? undefined;
    const dueOn = addDays(dateIn(counted, zone), service.weeks * 7);
    const next: Record<string, unknown> = {
      state: "due",
      dueOn,
      weekOf: mondayOf(dueOn),
      bookedFor: text(of(coming, person)?.values.startsAt),
      staffMember: text(of(coaches, person)?.values.staffMember) ?? text(last?.staffMember),
    };
    if (!line) {
      await ctx.ops.call("record.create", {
        object: REVIEW,
        values: {
          person,
          service: service.id,
          ...Object.fromEntries(Object.entries(next).filter(([, value]) => value !== null)),
        },
      });
      written++;
      continue;
    }
    const changed = Object.entries(next).filter(
      ([field, value]) => (text(line.values[field]) ?? null) !== (value ?? null),
    );
    if (!changed.length) continue;
    await ctx.ops.call("record.update", {
      object: REVIEW,
      id: line.id,
      values: Object.fromEntries(changed),
    });
    written++;
  }
  return written;
}

export const reviewsDue = defineAutomation({
  label: "Regular reviews worked out",
  description:
    "Each morning, works out when everybody on a plan with a regular review is due their next one.",
  trigger: { type: "schedule", cron: "20 4 * * *" },
  steps: [
    {
      name: "refresh",
      label: "Work out each review",
      reads: [SERVICE, APPOINTMENT, CLIENT_COACH],
      writes: [{ object: REVIEW }],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("refresh", async () => {
      const services = await reviewedServices(ctx);
      let written = 0;
      let failed = 0;
      for (const service of services) {
        const lines = new Set<string>();
        let cursor: string | null | undefined;
        do {
          const page: ListShape = await ctx.ops.call<ListShape>("record.list", {
            object: REVIEW,
            filter: {
              and: [
                { field: "service", op: "eq", value: service.id },
                { field: "state", op: "eq", value: "due" },
              ],
            },
            sort: { field: "createdAt", direction: "asc" },
            limit: 200,
            ...(cursor ? { cursor } : {}),
          });
          for (const r of page.items)
            if (text(r.values.person)) lines.add(text(r.values.person) as string);
          cursor = page.nextCursor;
        } while (cursor);
        const people = [...new Set([...(await onPlans(ctx, service.plans)).keys(), ...lines])];
        for (let i = 0; i < people.length; i += BATCH) {
          // One person's that can't be written (theirs is being merged, say) leaves the rest.
          const some = people.slice(i, i + BATCH);
          try {
            written += await refresh(ctx, service, some);
          } catch (error) {
            if (!(error instanceof OpsCallError)) throw error;
            for (const one of some) {
              try {
                written += await refresh(ctx, service, [one]);
              } catch (alone) {
                if (!(alone instanceof OpsCallError)) throw alone;
                failed++;
              }
            }
          }
        }
      }
      return { services: services.length, written, failed };
    });
  },
});

export const reviewBooked = defineAutomation({
  label: "Regular review booked or done",
  description:
    "When a one to one that is a regular review is booked, moved, cancelled or done, works out " +
    "when that person's next is due.",
  trigger: { type: "record", object: APPOINTMENT, on: ["created", "updated"] },
  steps: [
    {
      name: "refresh",
      label: "Work out their next review",
      reads: [SERVICE, APPOINTMENT, CLIENT_COACH],
      writes: [{ object: REVIEW }],
    },
  ],
  async run(event, step, ctx) {
    const data = event.record?.data ?? {};
    const person = text(data.person);
    const serviceId = text(data.service);
    const changed = event.change?.action !== "updated" || event.change.diff.state;
    if (!person || !serviceId || !changed) return { skipped: "nothing to work out" };
    return step.do("refresh", async () => {
      const [service] = await reviewedServices(ctx, serviceId);
      return { written: service ? await refresh(ctx, service, [person]) : 0 };
    });
  },
});

export const coachReviews = defineTool({
  description:
    "Who the signed-in {term:staffmember} should see for a regular review: due within a week or " +
    "overdue, and not booked. Theirs, else those they gave the last one to. Read-only.",
  input: z.object({}),
  output: z.object({
    reviews: z.array(
      z.object({
        id: z.string(),
        person: z.object({ id: z.string(), name: z.string().nullable() }),
        service: z.string().nullable(),
        weekOf: z.string(),
        overdue: z.boolean(),
      }),
    ),
  }),
  risk: "read",
  permission: "bookings:staffmember",
  async handler(_input, ctx) {
    const me = await ownProfile(ctx);
    if (!me) return { reviews: [] };
    // The business's own day, as the coach's list of the day reads it (coachOneToOnes).
    // utc-day: only asks for a week near now, which answers with the business's zone.
    const around = new Date().toISOString().slice(0, 10);
    const { zone } = await ctx.ops.call<{ zone: string }>("staffing.week", {
      from: around,
      to: around,
    });
    const today = dateIn(new Date(), zone);
    const found = await ctx.ops.call<ListShape>("record.list", {
      object: REVIEW,
      filter: {
        and: [
          { field: "staffMember", op: "eq", value: me.id },
          { field: "state", op: "eq", value: "due" },
          { field: "bookedFor", op: "is_null" },
          { field: "dueOn", op: "lte", value: addDays(today, REMIND_DAYS) },
        ],
      },
      sort: { field: "dueOn", direction: "asc" },
      limit: 50,
    });
    const services = await byIds(
      ctx,
      "record.list",
      SERVICE,
      found.items.map((r) => text(r.values.service)),
    );
    const theirs = found.items.filter((r): r is RecordShape => text(r.values.person) !== null);
    return {
      reviews: await Promise.all(
        theirs.map(async ({ id, values: v }) => {
          const person = text(v.person) as string;
          return {
            id,
            person: { id: person, name: await nameOf(ctx, person) },
            service: text(services.get(text(v.service) ?? "")?.title),
            weekOf: text(v.weekOf) ?? "",
            overdue: (text(v.weekOf) ?? "") < mondayOf(today),
          };
        }),
      ),
    };
  },
});

export const reviewTools = { coachReviews };
export const reviewAutomations = { reviewsDue, reviewBooked };
