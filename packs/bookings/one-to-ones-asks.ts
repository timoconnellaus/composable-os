// "Your coach", and asking about one (stage 174, ADR 2344). Staff say who somebody's coach is; the
// person sees it, and may ask for one to be theirs, or for somebody else, without giving a reason.
// Whoever manages the coaches answers. The coach a request is about is never shown it: not on Today,
// not in a notice, and not when they manage coaches themselves.
import {
  defineAutomation,
  defineTool,
  type ExtensionContext,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { CLIENT_COACH, COACH_ASK } from "./one-to-one-objects.ts";
import {
  APPOINTMENT,
  id,
  type ListShape,
  no,
  type RecordShape,
  refused,
  STAFF_MEMBER,
} from "./one-to-ones.ts";
import { nameOf, ownProfile } from "./one-to-ones-coach.ts";
import { REVIEW } from "./one-to-ones-reviews.ts";
import { byIds, familyOf, staffCaller, text } from "./tools.ts";

type Ctx = ExtensionContext;

const coachOut = z.object({ id: z.string(), name: z.string().nullable() });
const askOut = z.object({
  id: z.string(),
  kind: z.enum(["different", "mine"]),
  appointmentId: z.string().nullable(),
  staffMember: coachOut.nullable().describe("Who they would like; null: anyone else"),
});

export const myCoach = defineTool({
  description:
    "Who staff set as the {term:staffmember} of the signed-in customer and of each of their " +
    "children, what they have asked about one that nobody has answered yet, and when each is due " +
    "their next regular review. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string().nullable(),
        coach: coachOut.nullable(),
        asks: z.array(askOut),
        reviews: z
          .array(
            z.object({
              serviceId: z.string(),
              service: z.string().nullable(),
              weekOf: z.string().describe("The Monday of the week it is due, YYYY-MM-DD"),
              bookedFor: z.string().nullable().describe("When the next is booked (ISO 8601)"),
            }),
          )
          .describe("Reviews that come with their plan"),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const mine = (object: string, state?: unknown) =>
      ctx.ops.call<ListShape>("my.list", {
        object,
        ...(state ? { filter: state } : {}),
        limit: 50,
      });
    const [family, coaches, asks, reviews] = await Promise.all([
      familyOf(ctx),
      mine(CLIENT_COACH),
      mine(COACH_ASK, { field: "state", op: "eq", value: "open" }),
      mine(REVIEW, { field: "state", op: "eq", value: "due" }),
    ]);
    const [staff, services] = await Promise.all([
      byIds(
        ctx,
        "public.list",
        STAFF_MEMBER,
        [...coaches.items, ...asks.items].map((r) => text(r.values.staffMember)),
      ),
      byIds(
        ctx,
        "public.list",
        "bookings.service",
        reviews.items.map((r) => text(r.values.service)),
      ),
    ]);
    const coach = (staffId: string | null) =>
      staffId ? { id: staffId, name: text(staff.get(staffId)?.name) } : null;
    return {
      people: [family.self, ...family.dependants].map(({ personId, name }) => {
        const theirs = (list: ListShape) =>
          list.items.filter((r) => text(r.values.person) === personId);
        return {
          personId,
          name,
          coach: coach(text(theirs(coaches)[0]?.values.staffMember)),
          asks: theirs(asks).map((a) => ({
            id: a.id,
            kind: text(a.values.kind) === "mine" ? ("mine" as const) : ("different" as const),
            appointmentId: text(a.values.appointment),
            staffMember: coach(text(a.values.staffMember)),
          })),
          reviews: theirs(reviews).map(({ values: v }) => ({
            serviceId: text(v.service) ?? "",
            service: text(services.get(text(v.service) ?? "")?.title),
            weekOf: text(v.weekOf) ?? "",
            bookedFor: text(v.bookedFor),
          })),
        };
      }),
    };
  },
});

export const askAboutCoach = defineTool({
  description:
    "The signed-in customer asks, for themselves or their child, for a different " +
    "{term:staffmember} (kind different, on a booking or in general), or for one to be theirs " +
    "(kind mine). No reason is asked for. It goes to whoever manages the {term:staffmembers}, " +
    "never to the {term:staffmember}. One of each kind can be waiting at a time.",
  input: z.object({
    kind: z.enum(["different", "mine"]),
    staffMemberId: id
      .optional()
      .describe("Who they would like. With different, left out: anyone else"),
    appointmentId: id.optional().describe("With different: the booking they ask it on"),
    personId: id.optional().describe("A child of theirs; left out, themselves"),
  }),
  output: z.union([
    z.object({ result: z.literal("asked"), askId: z.string(), message: z.string() }),
    refused,
  ]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    if (input.kind === "mine" && !input.staffMemberId) {
      return no("not_offered", "Pick who you would like first.");
    }
    try {
      const made = await ctx.ops.call<RecordShape>("my.create", {
        object: COACH_ASK,
        values: {
          kind: input.kind,
          ...(input.staffMemberId ? { staffMember: input.staffMemberId } : {}),
          ...(input.appointmentId ? { appointment: input.appointmentId } : {}),
        },
        ...(input.personId ? { forPersonId: input.personId } : {}),
      });
      return {
        result: "asked" as const,
        askId: made.id,
        message: "Asked. The {term:business} will get back to you.",
      };
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "conflict") {
        return no("taken", "You have already asked. The {term:business} will get back to you.");
      }
      if (error instanceof OpsCallError && error.code === "not_found") {
        return no("not_found", "That is not there any more. Go back and look again.");
      }
      throw error;
    }
  },
});

export const takeBackCoachAsk = defineTool({
  description:
    "The signed-in customer takes back what they asked about a {term:staffmember}, before it is " +
    "answered.",
  input: z.object({ askId: id }),
  output: z.union([z.object({ result: z.literal("withdrawn"), askId: z.string() }), refused]),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      await ctx.ops.call("my.update", {
        object: COACH_ASK,
        id: input.askId,
        from: "open",
        values: { state: "withdrawn" },
      });
      return { result: "withdrawn" as const, askId: input.askId };
    } catch (error) {
      if (error instanceof OpsCallError && ["not_found", "conflict"].includes(error.code)) {
        return no("not_found", "It has been answered already. Look at your bookings.");
      }
      throw error;
    }
  },
});

// --- Staff -----------------------------------------------------------------------------------------

const wantedOut = askOut.omit({ appointmentId: true }).extend({
  person: coachOut.nullable(),
  now: coachOut.nullable().describe("Who they have now: on that booking, else as theirs"),
  startsAt: z.string().nullable().describe("The booking they asked it on"),
  timeZone: z.string().nullable(),
  askedAt: z.string().nullable(),
});

/** Who somebody's coach is, by person. */
async function coachesOf(ctx: Ctx, people: readonly string[]): Promise<Map<string, RecordShape>> {
  if (!people.length) return new Map();
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: CLIENT_COACH,
    filter: { field: "person", op: "in", value: [...new Set(people)] },
    limit: 200,
  });
  return new Map(found.items.map((c) => [text(c.values.person) ?? "", c]));
}

/** What is waiting for an answer, without any that ask for somebody other than the caller. */
async function waiting(ctx: Ctx) {
  const [open, me] = await Promise.all([
    ctx.ops.call<ListShape & { items: { createdAt?: string }[] }>("record.list", {
      object: COACH_ASK,
      filter: { field: "state", op: "eq", value: "open" },
      sort: { field: "createdAt", direction: "asc" },
      limit: 100,
    }),
    ownProfile(ctx),
  ]);
  const [bookings, coaches] = await Promise.all([
    byIds(
      ctx,
      "record.list",
      APPOINTMENT,
      open.items.map((a) => text(a.values.appointment)),
    ),
    coachesOf(
      ctx,
      open.items.map((a) => text(a.values.person)).filter((p): p is string => p !== null),
    ),
  ]);
  const about = open.items.map((ask) => {
    const booking = bookings.get(text(ask.values.appointment) ?? "");
    const now =
      text(booking?.staffMember) ??
      text(coaches.get(text(ask.values.person) ?? "")?.values.staffMember);
    return { ask, booking, now };
  });
  const seen = about.filter(
    ({ ask, now }) => !(me && text(ask.values.kind) === "different" && now === me.id),
  );
  return { seen, hidden: about.length - seen.length };
}

export const coachAsks = defineTool({
  description:
    "What people have asked about their {term:staffmember} that nobody has answered: a different " +
    "one, or one to be theirs. One that asks for somebody other than whoever is reading is not " +
    "shown to them, only counted (hidden). Read-only.",
  input: z.object({}),
  output: z.object({ asks: z.array(wantedOut), hidden: z.number().int() }),
  risk: "read",
  permission: "bookings:appointments",
  async handler(_input, ctx) {
    const { seen, hidden } = await waiting(ctx);
    const staff = await byIds(
      ctx,
      "record.list",
      STAFF_MEMBER,
      seen.flatMap(({ ask, now }) => [now, text(ask.values.staffMember)]),
    );
    const coach = (staffId: string | null) =>
      staffId ? { id: staffId, name: text(staff.get(staffId)?.name) } : null;
    return {
      hidden,
      asks: await Promise.all(
        seen.map(async ({ ask, booking, now }) => {
          const person = text(ask.values.person);
          return {
            id: ask.id,
            kind: text(ask.values.kind) === "mine" ? ("mine" as const) : ("different" as const),
            staffMember: coach(text(ask.values.staffMember)),
            person: person ? { id: person, name: await nameOf(ctx, person) } : null,
            now: coach(now),
            startsAt: text(booking?.startsAt),
            timeZone: text(booking?.timezone),
            askedAt: text((ask as { createdAt?: unknown }).createdAt),
          };
        }),
      ),
    };
  },
});

/** Sets, changes or clears whose coach somebody has. */
async function setCoach(ctx: Ctx, personId: string, staffMemberId: string | null): Promise<void> {
  const had = (await coachesOf(ctx, [personId])).get(personId);
  if (!staffMemberId) {
    if (had) await ctx.ops.call("record.delete", { object: CLIENT_COACH, id: had.id });
  } else if (had) {
    if (text(had.values.staffMember) === staffMemberId) return;
    await ctx.ops.call("record.update", {
      object: CLIENT_COACH,
      id: had.id,
      values: { staffMember: staffMemberId },
    });
  } else {
    await ctx.ops.call("record.create", {
      object: CLIENT_COACH,
      values: { person: personId, staffMember: staffMemberId },
    });
  }
}

export const answerCoachAsk = defineTool({
  description:
    "Staff answer what somebody asked about their {term:staffmember}. Yes to one asked for as " +
    "theirs, or to a different one with staffMemberId, makes that {term:staffmember} theirs. A " +
    "booking already made is changed apart, with a stand-in (coverSave), so nobody busy is put " +
    "on it. Whoever they asked not to have can't answer it.",
  input: z.object({
    askId: id,
    yes: z.boolean(),
    staffMemberId: id.optional().describe("Who it is now; left out, who they asked for"),
  }),
  output: z.union([
    z.object({ result: z.literal("answered"), askId: z.string(), message: z.string() }),
    refused,
  ]),
  risk: "write",
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const { seen } = await waiting(ctx);
    const asked = seen.find(({ ask }) => ask.id === input.askId);
    const found = asked?.ask;
    if (!found) return no("not_found", "That has been answered or taken back.");
    const person = text(found.values.person);
    const staffMember = input.staffMemberId ?? text(found.values.staffMember);
    await ctx.ops.call("record.update", {
      object: COACH_ASK,
      id: found.id,
      from: "open",
      values: {
        state: input.yes ? "done" : "declined",
        answeredAt: new Date().toISOString(),
        answeredBy: staffCaller(ctx)?.userId ?? null,
      },
    });
    if (input.yes && person && staffMember) await setCoach(ctx, person, staffMember);
    const name = person ? await nameOf(ctx, person) : null;
    return {
      result: "answered" as const,
      askId: found.id,
      message: [
        `Answered. Tell ${name ?? "them"} when you next speak: no message is sent.`,
        // What is booked stays with who it is with until somebody is put on it.
        input.yes && asked?.booking && Date.parse(text(asked.booking.startsAt) ?? "") > Date.now()
          ? "Their booking is still with the same {term:staffmember}: change it under Cover a {term:staffmember}."
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  },
});

export const personCoach = defineTool({
  description:
    "Who somebody's {term:staffmember} is, as staff set it, and who could be. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({
    coach: coachOut.nullable(),
    choices: z.array(coachOut).describe("Every {term:staffmember} who has not left"),
  }),
  risk: "read",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    const [had, staff] = await Promise.all([
      coachesOf(ctx, [input.personId]),
      ctx.ops.call<ListShape>("record.list", {
        object: STAFF_MEMBER,
        sort: { field: "name", direction: "asc" },
        limit: 200,
      }),
    ]);
    const now = text(had.get(input.personId)?.values.staffMember);
    const shown = (s: RecordShape) => ({ id: s.id, name: text(s.values.name) });
    const coach = staff.items.find((s) => s.id === now);
    return {
      coach: coach ? shown(coach) : null,
      // One who has left is still said to be theirs until somebody else is, and is no choice.
      choices: staff.items.filter((s) => s.values.active !== false).map(shown),
    };
  },
});

export const personCoachSave = defineTool({
  description:
    "Staff say who somebody's {term:staffmember} is, or that nobody is (null). The person sees " +
    'it as "Your {term:staffmember}". It gives the {term:staffmember} nothing more to see.',
  input: z.object({ personId: id, staffMemberId: id.nullable() }),
  output: z.object({ result: z.literal("saved"), personId: z.string() }),
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    await setCoach(ctx, input.personId, input.staffMemberId);
    return { result: "saved" as const, personId: input.personId };
  },
});

export const coachAsked = defineAutomation({
  label: "Asked about a {term:staffmember}",
  description:
    "When somebody asks for a different {term:staffmember}, or for one to be theirs, tells the " +
    "admins in the app that there is something to answer. The notice names nobody, so a " +
    "{term:staffmember} who is an admin does not learn it is about them.",
  trigger: { type: "record", object: COACH_ASK, on: ["created"] },
  steps: [
    {
      name: "notify",
      label: "Tell the admins",
      notifies: [
        {
          to: "admins",
          message: "Somebody asked about their {term:staffmember}",
          body: "Whoever manages the {term:staffmembers} answers it on Today.",
        },
      ],
    },
  ],
  async run(event, step, ctx) {
    if (!event.record?.id) return { skipped: "nothing asked" };
    await step.do("notify", () =>
      ctx.notify("admins", {
        title: "Somebody asked about their {term:staffmember}",
        body: "Whoever manages the {term:staffmembers} answers it on Today.",
      }),
    );
    return { notified: true };
  },
});

export const coachAskTools = {
  myCoach,
  askAboutCoach,
  takeBackCoachAsk,
  coachAsks,
  answerCoachAsk,
  personCoach,
  personCoachSave,
};
export const coachAskAutomations = { coachAsked };
