// One to ones at the desk and in Class settings (stage 152): taking the money for one booked to be
// paid for when they came, and the screen that sets one up.
import { defineTool, needsIn, needsSchema, needsStored, OpsCallError, z } from "@composable-os/sdk";
import {
  APPOINTMENT,
  allWith,
  EXTRA,
  forTwoOf,
  id,
  LENGTH,
  type ListShape,
  lengthsOf,
  money,
  no,
  type RecordShape,
  ROOM,
  refusalOf,
  refused,
  SERVICE,
  STAFF_MEMBER,
} from "./one-to-ones.ts";
import { flag, num, text } from "./tools.ts";

// --- The desk --------------------------------------------------------------------------------------

export const oneToOnePaid = defineTool({
  description:
    "The desk takes the money for a one to one its client booked to pay for when they came, or, " +
    "with paid false, puts that right. It records that it was paid and when; it charges nothing " +
    "itself. Only one booked to be paid for at the business.",
  input: z.object({
    appointmentId: id,
    paid: z.boolean().default(true),
    second: z
      .boolean()
      .default(false)
      .describe("For two, each paying their own half: the second person's half"),
  }),
  output: z.union([
    z.object({
      result: z.literal("saved"),
      appointmentId: z.string(),
      paidAt: z.string().nullable(),
    }),
    refused,
  ]),
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  recordAction: { object: APPOINTMENT, idInput: "appointmentId", label: "Mark paid" },
  async handler(input, ctx) {
    try {
      const found = await ctx.ops.call<RecordShape>("record.get", {
        object: APPOINTMENT,
        id: input.appointmentId,
      });
      if (text(found.values.paidOrder)) {
        return no("other", "This one is paid for by card in the app, not at the desk.");
      }
      if (flag(found.values.direct)) {
        return no("other", "They pay whoever gives it directly, not at the desk.");
      }
      if (input.second) {
        if (num(found.values.secondOwes) === null) {
          return no("other", "The second person has nothing to pay: one of them pays for both.");
        }
        const had = text(found.values.secondPaidAt);
        const secondPaidAt = input.paid ? (had ?? new Date().toISOString()) : null;
        if (secondPaidAt !== had) {
          await ctx.ops.call("record.update", {
            object: APPOINTMENT,
            id: found.id,
            values: { secondPaidAt },
          });
        }
        return { result: "saved" as const, appointmentId: found.id, paidAt: secondPaidAt };
      }
      if (!flag(found.values.owes)) {
        return no("other", "This one is not paid for at the desk: a pass or membership paid.");
      }
      const already = text(found.values.paidAt);
      const paidAt = input.paid ? (already ?? new Date().toISOString()) : null;
      if (paidAt !== already) {
        await ctx.ops.call("record.update", {
          object: APPOINTMENT,
          id: found.id,
          values: { paidAt },
        });
      }
      return { result: "saved" as const, appointmentId: found.id, paidAt };
    } catch (error) {
      return refusalOf(error, "mark");
    }
  },
});

// --- Setting one up --------------------------------------------------------------------------------

const setupLength = z.object({
  id: z.string().nullable(),
  minutes: z.number(),
  price: money,
  memberPrice: money.describe("What someone on a plan pays; null: the same price"),
  uses: z.number(),
  each: money.describe("What each of two people pays; null: the same as for one"),
});

const stepCost = {
  costs: z
    .enum(["uses", "share", "amount", "no"])
    .describe("uses the session; a share of the price; a set amount; no: it can only be moved"),
  share: z.number().int().min(1).max(100).nullable().default(null).describe("With share: percent"),
  amount: z.number().min(0).nullable().default(null).describe("With amount: what it costs"),
};
const clockAt = z.number().int().min(0).max(1_439).nullable().default(null);
const clockDays = z.number().int().min(0).max(7).nullable().default(null);

/** What cancelling costs, beside `lateMinutes`: until when it is free, then each step. */
const cancelSetup = z
  .object({
    at: clockAt.describe(
      "Free until a clock time (minutes after midnight) in place of lateMinutes",
    ),
    days: clockDays.describe("With at: how many days before; 1 is the day before"),
    ...stepCost,
    steps: z
      .array(
        z
          .object({
            minutes: z.number().int().min(0).max(10_080).nullable().default(null),
            at: clockAt,
            days: clockDays,
            ...stepCost,
          })
          .refine((s) => (s.minutes === null) !== (s.at === null), {
            message: "Say how long before, or a time of day.",
          }),
      )
      .max(2)
      .default([])
      .describe("Later steps, each closer to the start than the one before"),
    moveMinutes: z
      .number()
      .int()
      .min(0)
      .max(10_080)
      .nullable()
      .default(null)
      .describe("Moving is free until so long before; null: for as long as cancelling is"),
  })
  .refine((c) => [c, ...c.steps].every((s) => s.costs !== "share" || s.share !== null), {
    message: "Say what share of the price it costs.",
  })
  .refine((c) => [c, ...c.steps].every((s) => s.costs !== "amount" || s.amount !== null), {
    message: "Say how much it costs.",
  })
  .refine(
    (c) => !(c.steps[0]?.minutes && c.steps[1]?.minutes) || c.steps[0].minutes > c.steps[1].minutes,
    {
      message: "Each step has to be closer to the start than the one before.",
    },
  );

const extrasSetup = {
  cancel: cancelSetup,
  freeOnUs: z.boolean().describe("Add a free one when the business cancels late"),
  forTwo: z.enum(["no", "may", "only"]),
  pairSplit: z.boolean().describe("Each of two can pay their own half"),
  coachWeekly: z
    .boolean()
    .describe("{Term:staffmembers} can keep a client the same time every week"),
  reviewWeeks: z.number().int().min(1).max(104).nullable(),
  reviewPlans: z.array(z.string()).max(50).describe("The plans a regular review comes with"),
};

type StepValues = { costs: string; share: number | null; amount: number | null };
const COST_NAMES = ["uses", "share", "amount", "no"] as const;
const stepIn = (
  v: Record<string, unknown>,
  name: "late" | "step2" | "step3",
): StepValues & { costs: (typeof COST_NAMES)[number] } => ({
  costs: COST_NAMES.find((c) => c === text(v[`${name}Costs`])) ?? "uses",
  share: num(v[`${name}Share`]),
  amount: num(v[`${name}Amount`]),
});

/** A one to one's own rules, as its record holds them. */
const cancelIn = (v: Record<string, unknown>): z.infer<typeof cancelSetup> => ({
  at: num(v.lateAt),
  days: num(v.lateDays),
  ...stepIn(v, "late"),
  steps: (["step2", "step3"] as const)
    .filter((name) => num(v[`${name}Minutes`]) !== null || num(v[`${name}At`]) !== null)
    .map((name) => ({
      minutes: num(v[`${name}At`]) === null ? num(v[`${name}Minutes`]) : null,
      at: num(v[`${name}At`]),
      days: num(v[`${name}Days`]),
      ...stepIn(v, name),
    })),
  moveMinutes: num(v.moveMinutes),
});

const stepStored = (name: "late" | "step2" | "step3", step: StepValues | undefined) => ({
  [`${name}Costs`]: step && step.costs !== "uses" ? step.costs : null,
  [`${name}Share`]: step?.costs === "share" ? step.share : null,
  [`${name}Amount`]: step?.costs === "amount" ? step.amount : null,
});

const cancelStored = (cancel: z.infer<typeof cancelSetup>): Record<string, unknown> => ({
  lateAt: cancel.at,
  lateDays: cancel.at === null ? null : cancel.days,
  ...stepStored("late", cancel),
  ...Object.fromEntries(
    (["step2", "step3"] as const).flatMap((name, i) => {
      const step = cancel.steps[i];
      return Object.entries({
        [`${name}Minutes`]: step?.minutes ?? null,
        [`${name}At`]: step?.at ?? null,
        [`${name}Days`]: step && step.at !== null ? step.days : null,
        ...stepStored(name, step),
        // A later step says its cost: empty would be read as using the session anyway.
        ...(step ? { [`${name}Costs`]: step.costs } : {}),
      });
    }),
  ),
  moveMinutes: cancel.moveMinutes,
});

/** What somebody needs first, as a set-up screen holds it. */
export const needsOut = z.object({
  match: z.enum(["all", "any"]),
  under: z.number().nullable(),
  items: z.array(z.object({ of: z.string(), id: z.string(), upTo: z.string().optional() })),
});

const setupService = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  online: z.boolean().describe("Customers can book it themselves"),
  offered: z.boolean(),
  lengths: z.array(setupLength).describe("The first is the service's own"),
  staff: z.array(z.object({ staffMemberId: z.string(), extra: z.number() })),
  roomIds: z.array(z.string()),
  gapAfter: z.number(),
  opensDays: z.number().nullable().describe("Null: the business's setting"),
  closesMinutes: z.number().nullable(),
  lateMinutes: z.number().nullable(),
  whoBooks: z.enum(["members_visitors", "members", "staff"]),
  payThere: z.boolean(),
  video: z.boolean(),
  videoLink: z.string().nullable(),
  needs: needsOut.nullable().describe("A level or a skill somebody has first; null: nothing"),
  ...extrasSetup,
});

const DEFAULTS = { opensDays: 28, closesMinutes: 720, lateMinutes: 1_440 };

export const oneToOneSetup = defineTool({
  description:
    "Everything the One to ones set-up screen shows: each one to one with its lengths and prices, " +
    "who gives it and what they cost on top, its booking and cancelling times, whether customers " +
    "book it themselves and what pays; who could give one, and whether they have set the hours " +
    "they take them; and the business's own times that apply where one sets none. Read-only.",
  input: z.object({}),
  output: z.object({
    services: z.array(setupService),
    staffMembers: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        account: z.boolean().describe("Has a staff account, which giving one to ones needs"),
        hours: z.boolean().describe("Has hours set that they take one to ones"),
        direct: z.boolean().describe("Their clients pay them directly"),
      }),
    ),
    plans: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .nullable()
      .describe("Plans a regular review can come with; null: this business sells none"),
    rooms: z.array(z.object({ id: z.string(), name: z.string() })),
    defaults: z.object({
      opensDays: z.number(),
      closesMinutes: z.number(),
      lateMinutes: z.number(),
    }),
  }),
  risk: "read",
  permission: "bookings:appointments",
  async handler(_input, ctx) {
    const list = (object: string, field: string, limit = 200) =>
      ctx.ops.call<ListShape>("record.list", {
        object,
        sort: { field, direction: "asc" },
        limit,
      });
    const [services, lengths, extras, staff, rooms, gives, hours, settings, plans] =
      await Promise.all([
        list(SERVICE, "title"),
        list(LENGTH, "minutes"),
        list(EXTRA, "id"),
        list(STAFF_MEMBER, "name"),
        list(ROOM, "name"),
        ctx.ops.call<{ items: { account: string; kind: { id: string } }[] }>(
          "staffing.qualifications",
          { kindObject: SERVICE },
        ),
        ctx.ops.call<{ items: { account: string }[] }>("staffing.hours.list", {}),
        ctx.ops.call<{ items: { extension: string; values: Record<string, unknown> }[] }>(
          "extensionSettings.list",
          { extension: "bookings" },
        ),
        // Only where Memberships is on.
        list("memberships.plan", "title").catch(() => null),
      ]);
    const set = settings.items.find((s) => s.extension === "bookings")?.values ?? {};
    const live = staff.items.filter((s) => s.values.active !== false);
    const byAccount = new Map(live.map((s) => [text(s.values.user) ?? "", s.id]));
    const open = new Set(hours.items.map((h) => h.account));
    return {
      services: services.items.map((s) => {
        const v = s.values;
        const extraOf = new Map(
          extras.items
            .filter((e) => text(e.values.service) === s.id)
            .map((e) => [text(e.values.staffMember) ?? "", num(e.values.extra) ?? 0]),
        );
        const own = lengthsOf(v, []).map(({ usual: _usual, ...length }) => ({
          ...length,
          memberPrice: num(v.memberPrice),
        }));
        return {
          id: s.id,
          title: text(v.title) ?? "",
          description: text(v.description),
          online: text(v.bookable) === "online",
          offered: v.active !== false,
          lengths: [
            ...own.map((l) => ({ ...l, each: num(v.pairPrice) })),
            ...lengths.items
              .filter((l) => text(l.values.service) === s.id)
              .map((l) => ({
                id: l.id,
                minutes: num(l.values.minutes) ?? 0,
                price: num(l.values.price),
                memberPrice: num(l.values.memberPrice),
                uses: num(l.values.uses) ?? 1,
                each: num(l.values.pairPrice),
              })),
          ],
          staff: gives.items
            .filter((g) => g.kind.id === s.id && byAccount.has(g.account))
            .map((g) => {
              const staffMemberId = byAccount.get(g.account) as string;
              return { staffMemberId, extra: extraOf.get(staffMemberId) ?? 0 };
            }),
          roomIds: Array.isArray(v.rooms) ? v.rooms.map(String) : [],
          gapAfter: num(v.bufferAfter) ?? 0,
          opensDays: num(v.opensDays),
          closesMinutes: num(v.closesMinutes),
          lateMinutes: num(v.lateMinutes),
          whoBooks: (text(v.whoBooks) ?? "members_visitors") as z.infer<
            typeof setupService
          >["whoBooks"],
          payThere: flag(v.payThere),
          video: flag(v.video),
          videoLink: text(v.videoLink),
          needs: needsIn(v.needs),
          cancel: cancelIn(v),
          freeOnUs: flag(v.freeOnUs),
          forTwo: forTwoOf(v),
          pairSplit: flag(v.pairSplit),
          coachWeekly: v.coachWeekly !== false,
          reviewWeeks: num(v.reviewWeeks),
          reviewPlans: Array.isArray(v.reviewPlans) ? v.reviewPlans.map(String) : [],
        };
      }),
      staffMembers: live.map((s) => {
        const account = text(s.values.user);
        return {
          id: s.id,
          name: text(s.values.name) ?? "",
          account: account !== null,
          hours: account !== null && open.has(account),
          direct: flag(s.values.paysDirect),
        };
      }),
      plans:
        plans?.items
          .filter((p) => p.values.active !== false)
          .map((p) => ({ id: p.id, name: text(p.values.title) ?? "" })) ?? null,
      rooms: rooms.items.map((r) => ({ id: r.id, name: text(r.values.name) ?? "" })),
      defaults: {
        opensDays: num(set.appointmentOpensDays) ?? DEFAULTS.opensDays,
        closesMinutes: num(set.appointmentClosesMinutes) ?? DEFAULTS.closesMinutes,
        lateMinutes: num(set.appointmentLateMinutes) ?? DEFAULTS.lateMinutes,
      },
    };
  },
});

/** The fields of an input that were given. */
const given = <T extends object, K extends keyof T>(input: T, fields: readonly K[]) =>
  Object.fromEntries(fields.filter((f) => input[f] !== undefined).map((f) => [f, input[f]]));

const minutesIn = z.number().int().min(5).max(480).multipleOf(5);

export const oneToOneSave = defineTool({
  description:
    "Save a one to one from its set-up screen, or make a new one (no serviceId): its name, words, " +
    "lengths with prices, who gives it and what each costs on top, room, gap, when it is booked " +
    "and until when it is free to cancel, what pays, by video, and whether customers book it " +
    "themselves (`online`). What is already booked keeps the length, price and sessions it was " +
    "booked with. A person at the screen only: prices, booking rules and who is qualified are " +
    "never set by the assistant or other code.",
  input: z.object({
    serviceId: id.optional(),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).nullable().default(null),
    lengths: z
      .array(
        z.object({
          id: id
            .nullable()
            .default(null)
            .describe("One of its other lengths; null for the first or a new one"),
          minutes: minutesIn,
          price: z.number().min(0).nullable(),
          memberPrice: z
            .number()
            .min(0.01)
            .nullable()
            .optional()
            .describe("What someone on a plan pays; null: the same price. Left out, it stays"),
          uses: z.number().int().min(1).max(20).default(1),
          each: z
            .number()
            .min(0)
            .nullable()
            .optional()
            .describe("What each of two pays; null: the same as for one. Left out, it stays"),
        }),
      )
      .min(1)
      .max(8)
      .refine((all) => new Set(all.map((l) => l.minutes)).size === all.length, {
        message: "Two of them are the same length. Change one.",
      })
      .describe("The first is the service's own"),
    staff: z
      .array(z.object({ staffMemberId: id, extra: z.number().min(0).default(0) }))
      .max(50)
      .default([]),
    roomIds: z.array(id).max(20).default([]),
    gapAfter: z.number().int().min(0).max(240).multipleOf(5).default(0),
    opensDays: z.number().int().min(0).max(365).nullable().default(null),
    closesMinutes: z.number().int().min(0).max(10_080).nullable().default(null),
    lateMinutes: z.number().int().min(0).max(10_080).nullable().default(null),
    whoBooks: z.enum(["members_visitors", "members"]).default("members_visitors"),
    payThere: z.boolean().default(false),
    video: z.boolean().default(false),
    videoLink: z.string().url().max(500).startsWith("https://").nullable().default(null),
    online: z.boolean().describe("Customers can book it themselves"),
    needs: needsSchema
      .nullable()
      .optional()
      .describe("A level or a skill somebody has first; null: nothing. Left out, it stays"),
    // Each left out stays as it is.
    cancel: extrasSetup.cancel.optional(),
    freeOnUs: extrasSetup.freeOnUs.optional(),
    forTwo: extrasSetup.forTwo.optional(),
    pairSplit: extrasSetup.pairSplit.optional(),
    coachWeekly: extrasSetup.coachWeekly.optional(),
    reviewWeeks: extrasSetup.reviewWeeks.optional(),
    reviewPlans: extrasSetup.reviewPlans.optional(),
  }),
  output: z.object({
    result: z.literal("saved"),
    serviceId: z.string(),
    online: z.boolean(),
    lengthIds: z
      .array(z.string().nullable())
      .describe("Each length's id, in the order given: null for the first, the service's own"),
  }),
  risk: "write",
  humanOnly: true,
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const [first, ...more] = input.lengths;
    if (!first) throw new OpsCallError("invalid_input", "Add a length first.", {});
    const values = {
      title: input.title,
      description: input.description,
      length: first.minutes,
      price: first.price,
      ...(first.memberPrice === undefined ? {} : { memberPrice: first.memberPrice }),
      uses: first.uses,
      rooms: input.roomIds,
      bufferAfter: input.gapAfter,
      opensDays: input.opensDays,
      closesMinutes: input.closesMinutes,
      lateMinutes: input.lateMinutes,
      whoBooks: input.whoBooks,
      payThere: input.payThere,
      video: input.video,
      videoLink: input.videoLink,
      ...(input.needs === undefined ? {} : { needs: needsStored(input.needs) }),
      ...(input.cancel ? cancelStored(input.cancel) : {}),
      ...(first.each === undefined ? {} : { pairPrice: first.each }),
      ...given(input, [
        "freeOnUs",
        "forTwo",
        "pairSplit",
        "coachWeekly",
        "reviewWeeks",
        "reviewPlans",
      ]),
    };
    // Closed to customers until everything below is saved, so nobody books one half set up.
    const serviceId = input.serviceId
      ? input.serviceId
      : (
          await ctx.ops.call<RecordShape>("record.create", {
            object: SERVICE,
            values: { ...values, bookable: "desk" },
          })
        ).id;
    if (input.serviceId) {
      await ctx.ops.call("record.update", {
        object: SERVICE,
        id: serviceId,
        values: { ...values, ...(input.online ? {} : { bookable: "desk" }) },
      });
    }

    const kept = await allWith(ctx, "record.list", LENGTH, "service", [serviceId]);
    const lengthIds: (string | null)[] = [null];
    for (const length of more) {
      const { id: lengthId, each, ...own } = length;
      const of = { ...own, ...(each === undefined ? {} : { pairPrice: each }) };
      if (lengthId && kept.some((k) => k.id === lengthId)) {
        await ctx.ops.call("record.update", { object: LENGTH, id: lengthId, values: of });
        lengthIds.push(lengthId);
      } else {
        const made = await ctx.ops.call<RecordShape>("record.create", {
          object: LENGTH,
          values: { ...of, service: serviceId, title: `${input.title}, ${of.minutes} min` },
        });
        lengthIds.push(made.id);
      }
    }
    for (const gone of kept.filter((k) => !more.some((l) => l.id === k.id))) {
      await ctx.ops.call("record.delete", { object: LENGTH, id: gone.id });
    }

    // Who gives it is the host's (a qualification of their staff account); what they cost on top
    // is a record here.
    const [profiles, gives, extras] = await Promise.all([
      ctx.ops.call<ListShape>("record.list", { object: STAFF_MEMBER, limit: 200 }),
      ctx.ops.call<{ items: { account: string; kind: { id: string } }[] }>(
        "staffing.qualifications",
        { kindObject: SERVICE },
      ),
      allWith(ctx, "record.list", EXTRA, "service", [serviceId]),
    ]);
    for (const profile of profiles.items) {
      const account = text(profile.values.user);
      if (!account) continue;
      const wanted = input.staff.some((s) => s.staffMemberId === profile.id);
      const has = gives.items.some((g) => g.account === account && g.kind.id === serviceId);
      if (wanted === has) continue;
      await ctx.ops.call("staffing.qualify", {
        account,
        kind: { object: SERVICE, id: serviceId },
        qualified: wanted,
      });
    }
    for (const { staffMemberId, extra } of input.staff) {
      const has = extras.find((e) => text(e.values.staffMember) === staffMemberId);
      if (has && extra > 0) {
        await ctx.ops.call("record.update", { object: EXTRA, id: has.id, values: { extra } });
      } else if (extra > 0) {
        await ctx.ops.call("record.create", {
          object: EXTRA,
          values: { service: serviceId, staffMember: staffMemberId, extra },
        });
      }
    }
    const stays = new Set(input.staff.filter((s) => s.extra > 0).map((s) => s.staffMemberId));
    for (const gone of extras.filter((e) => !stays.has(text(e.values.staffMember) ?? ""))) {
      await ctx.ops.call("record.delete", { object: EXTRA, id: gone.id });
    }

    if (input.online) {
      await ctx.ops.call("record.update", {
        object: SERVICE,
        id: serviceId,
        values: { bookable: "online", active: true },
      });
    }
    return { result: "saved" as const, serviceId, online: input.online, lengthIds };
  },
});

/** The desk's and the set-up screen's tools, as the pack registers them. */
export const oneToOneSetupTools = { oneToOnePaid, oneToOneSetup, oneToOneSave };
