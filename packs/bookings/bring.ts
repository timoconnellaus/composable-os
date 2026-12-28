// What to bring, and the house rules (stage 179; ADRs 2390 to 2392). What a class or a one to one
// needs, what each way of having it costs this person and what they said last time are the host's
// (`bring.options`); so are the price of what they pick and the rule that nobody books without
// saying how they have a must-have. These tools put the house rules beside it, change what somebody
// said, and set it all up. A number in the business's own words ({free cancel time}) is filled by
// the host from its settings (`wording.numbers`).
import {
  defineTool,
  KNOW_LINE_MAX,
  KNOW_MAX,
  KNOW_UNITS,
  knowLinesOf,
  OpsCallError,
  statedNames,
  z,
} from "@composable-os/sdk";
import { gearIn, gearValues, way } from "./gear-said.ts";
import type { Ctx, ListShape, RecordShape } from "./one-to-ones.ts";
import { detailsOf, flag, num, text } from "./tools.ts";

const BOOKING = "bookings.booking";
const APPOINTMENT = "bookings.appointment";
const ROOM_BOOKING = "bookings.roombooking";
const CLASS = "bookings.class";
const CLASS_TYPE = "bookings.classtype";
const SERVICE = "bookings.service";
const ROOM = "bookings.room";
const GEAR = "bookings.gear";
const RULE = "bookings.houserule";

const id = z.string().min(1).max(64);
const rule = z.object({
  id: z.string(),
  rule: z.string(),
  more: z.string().nullable().describe("A sentence more"),
});
type Rule = z.infer<typeof rule>;

/** A record's own values, as whoever asked may read them; null when they may not. */
async function readAs(ctx: Ctx, object: string, recordId: string) {
  const by = ctx.caller?.kind;
  const operations =
    by === "customer"
      ? ["my.list", "public.list"]
      : by === "staff"
        ? ["record.list"]
        : ["public.list"];
  for (const operation of operations) {
    const found = await ctx.ops.call<ListShape>(operation, {
      object,
      filter: { field: "id", op: "eq", value: recordId },
      limit: 1,
    });
    if (found.items[0]) return found.items[0].values;
  }
  return null;
}

/** The house rules `keep` holds for, in their order, their numbers filled in. */
async function rulesOf(
  ctx: Ctx,
  keep: (values: Record<string, unknown>) => boolean,
  classTypeId: string | null = null,
  at: Located | null = null,
): Promise<Rule[]> {
  const found = await ctx.ops.call<ListShape>(
    ctx.caller?.kind === "staff" ? "record.list" : "public.list",
    { object: RULE, sort: { field: "order", direction: "asc" }, limit: 100 },
  );
  const kept = found.items.filter((r) => keep(r.values));
  const said = kept.flatMap((r) => [text(r.values.rule) ?? "", text(r.values.more) ?? ""]);
  const filled = await filledWords(ctx, said, classTypeId, at);
  return kept.map((r, i) => ({
    id: r.id,
    rule: filled[i * 2] ?? "",
    more: filled[i * 2 + 1] || null,
  }));
}

/** Something at a location (a class, a room, a booking), whose own numbers are the ones said. */
interface Located {
  object: string;
  id: string;
}

/** Texts with the business's numbers put in, a class type's own first, as they are where `at` is. */
async function filledWords(
  ctx: Ctx,
  texts: string[],
  classTypeId: string | null,
  at: Located | null,
) {
  if (!texts.some((t) => statedNames(t).length)) return texts;
  const ask = (of: object) =>
    ctx.ops.call<{ texts: string[] }>("wording.numbers", {
      texts,
      ...(at ? { at } : {}),
      ...of,
    });
  if (!classTypeId) return (await ask({})).texts;
  try {
    return (await ask({ of: { object: CLASS_TYPE, id: classTypeId } })).texts;
  } catch (error) {
    // A class type this person may not read: the business's own numbers.
    if (!(error instanceof OpsCallError) || error.code !== "not_found") throw error;
    return (await ask({})).texts;
  }
}

interface HostOptions {
  gear: {
    id: string;
    name: string;
    must: boolean;
    ways: { way: z.infer<typeof way>; price: number; free: boolean }[];
    gone?: z.infer<typeof way>[];
    said: z.infer<typeof way> | null;
    start: z.infer<typeof way> | null;
    last: boolean;
  }[];
  know: string[];
  currency: string | null;
  due: number | null;
  paid: "with_booking" | "at_desk" | null;
}

export const whatToBring = defineTool({
  description:
    "What a class, a one to one or a room booked for itself needs, before it is booked (classId, " +
    "serviceId or roomId) or once it is (bookingId, appointmentId or roomBookingId): the gear, must-haves first, each with the ways to have it " +
    "(their own, borrow, buy), what each costs this person, free with a plan they hold included, " +
    "and what they said, or said last time; what is good to know; and the house rules for that " +
    "room or class type. Prices are in the major unit of `currency`. A customer asks for " +
    "themselves or a child the business linked to them (forPersonId). Read-only.",
  input: z.object({
    classId: id.optional(),
    serviceId: id.optional(),
    roomId: id.optional(),
    bookingId: id.optional(),
    appointmentId: id.optional(),
    roomBookingId: id.optional(),
    forPersonId: id.optional().describe("A child of theirs (see family); left out, themselves"),
  }),
  output: z.object({
    gear: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        must: z.boolean(),
        ways: z.array(z.object({ way, price: z.number(), free: z.boolean() })),
        gone: z
          .array(way)
          .optional()
          .describe("Ways usually offered that there are none left for: all lent, or sold out"),
        said: way.nullable(),
        start: way.nullable(),
        last: z.boolean().describe("The start is what they said last time"),
      }),
    ),
    know: z.array(z.string()),
    rules: z.array(rule),
    currency: z.string().nullable(),
    due: z.number().nullable().describe("Null: a pack role alone is told no money"),
    paid: z.enum(["with_booking", "at_desk"]).nullable(),
  }),
  risk: "read",
  audiences: ["staff", "customer", "public"],
  permission: ["bookings:desk", "bookings:staffmember"],
  // The desk's grant opens it with no coach limit, as it opens the rest of the desk.
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    // Each kind: something to book by what it is of, or a booking there is.
    const kinds = [
      { object: BOOKING, field: "class", of: input.classId, booked: input.bookingId },
      { object: APPOINTMENT, field: "service", of: input.serviceId, booked: input.appointmentId },
      { object: ROOM_BOOKING, field: "room", of: input.roomId, booked: input.roomBookingId },
    ];
    const [kind, ...others] = kinds.flatMap((k) => [k.of, k.booked].filter(Boolean).map(() => k));
    if (!kind || others.length) {
      throw new OpsCallError("invalid_input", "Give one thing to book, or one booking");
    }
    const { object, booked } = kind;
    const options = await ctx.ops.call<HostOptions>("bring.options", {
      object,
      ...(booked ? { id: booked } : { values: { [kind.field]: kind.of } }),
      ...(input.forPersonId && !booked ? { personId: input.forPersonId } : {}),
    });
    const own = booked ? await readAs(ctx, object, booked) : null;
    let roomId = input.roomId ?? text(own?.room);
    let classTypeId: string | null = null;
    let notes: string | null = null;
    const classId = input.classId ?? text(own?.class);
    if (classId) {
      const klass = await readAs(ctx, CLASS, classId);
      roomId = text(klass?.room);
      classTypeId = text(klass?.classType);
      notes = text(klass?.notes);
    }
    const rules = await rulesOf(
      ctx,
      (r) => {
        const room = text(r.room);
        const type = text(r.classType);
        return (room !== null && room === roomId) || (type !== null && type === classTypeId);
      },
      classTypeId,
      classId
        ? { object: CLASS, id: classId }
        : booked
          ? { object, id: booked }
          : input.roomId
            ? { object: ROOM, id: input.roomId }
            : null,
    );
    // What was written on this one class goes first.
    return { ...options, know: [...(notes ? [notes] : []), ...options.know], rules };
  },
});

export const houseRules = defineTool({
  description:
    "The business's house rules, as its customers read them in Account: the ones for everywhere, " +
    "then the ones for one room and for one class type, each under its name. The numbers in them " +
    "are the business's settings now. Read-only.",
  input: z.object({}),
  output: z.object({
    groups: z.array(
      z.object({
        where: z.string().nullable().describe("The room or class type; null: everywhere"),
        rules: z.array(rule),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(_input, ctx) {
    const list = (object: string) => ctx.ops.call<ListShape>("public.list", { object, limit: 200 });
    const [rules, rooms, types] = await Promise.all([list(RULE), list(ROOM), list(CLASS_TYPE)]);
    const places = [
      ...rooms.items.map((r) => ({ field: "room", id: r.id, name: text(r.values.name) })),
      ...types.items.map((r) => ({ field: "classType", id: r.id, name: text(r.values.name) })),
    ].filter((p) => rules.items.some((r) => text(r.values[p.field]) === p.id));
    const everywhere = await rulesOf(ctx, (r) => !text(r.room) && !text(r.classType));
    const groups = [{ where: null as string | null, rules: everywhere }];
    for (const place of places) {
      groups.push({
        where: place.name,
        rules: await rulesOf(
          ctx,
          (r) => text(r[place.field]) === place.id,
          place.field === "classType" ? place.id : null,
        ),
      });
    }
    return { groups: groups.filter((g) => g.rules.length) };
  },
});

// --- Changing what somebody said -------------------------------------------------------------------

const gearRefused = z.object({
  result: z.literal("refused"),
  reason: z
    .enum(["gear", "paid", "too_late", "not_found"])
    .describe(
      "gear: a must-have is not answered, or something is no longer offered. paid: it is paid " +
        "for already, the desk changes it. too_late: it has started, or is not booked.",
    ),
  message: z.string(),
});

const saved = z.object({
  result: z.literal("saved"),
  due: z
    .number()
    .nullable()
    .describe(
      "What the gear comes to now, in the currency's major unit. Null: a pack role alone is told " +
        "no money",
    ),
  paid: z.enum(["with_booking", "at_desk"]).nullable(),
});

const REASONS: Record<string, z.infer<typeof gearRefused>["reason"]> = {
  gear: "gear",
  gear_paid: "paid",
  gear_closed: "too_late",
};

async function saveGear(ctx: Ctx, input: { object: string; id: string }, values: object) {
  try {
    await ctx.ops.call<RecordShape>(
      ctx.caller?.kind === "customer" ? "my.update" : "record.update",
      { object: input.object, id: input.id, values },
    );
    // The host says what of the money whoever asked may be told.
    const { due, paid } = await ctx.ops.call<HostOptions>("bring.options", input);
    return { result: "saved" as const, due, paid };
  } catch (error) {
    if (!(error instanceof OpsCallError)) throw error;
    const reason =
      error.code === "not_found" ? "not_found" : REASONS[String(detailsOf(error).rule)];
    if (!reason) throw error;
    return {
      result: "refused" as const,
      reason,
      message: reason === "not_found" ? "No such booking." : error.message,
    };
  }
}

const one = {
  bookingId: id.optional().describe("A booking of a class"),
  appointmentId: id.optional().describe("Or a one to one"),
  roomBookingId: id.optional().describe("Or a room booked for itself"),
};
const which = (input: { [K in keyof typeof one]?: string | undefined }) => {
  const [found, ...others] = [
    { object: BOOKING, id: input.bookingId },
    { object: APPOINTMENT, id: input.appointmentId },
    { object: ROOM_BOOKING, id: input.roomBookingId },
  ].flatMap((o) => (o.id ? [{ object: o.object, id: o.id }] : []));
  if (!found || others.length) {
    throw new OpsCallError("invalid_input", "Give one of bookingId, appointmentId, roomBookingId");
  }
  return found;
};

export const changeGear = defineTool({
  description:
    "Change how somebody has the things their booking needs: their own, borrow or buy (see " +
    "whatToBring). A customer changes their own booking, or a child's the business linked to " +
    "them, until it starts and while nothing is paid; staff change anyone's. The host prices " +
    "it. No money moves.",
  input: z.object({ ...one, gear: gearIn.unwrap() }),
  output: z.union([saved, gearRefused]),
  risk: "write",
  audiences: ["staff", "customer"],
  permission: ["bookings:desk", "bookings:staffmember"],
  // The desk's grant opens it with no coach limit, as it opens the rest of the desk.
  grantLiftsRoleLimits: true,
  handler: (input, ctx) => saveGear(ctx, which(input), gearValues(input.gear)),
});

export const gearPaid = defineTool({
  description:
    "The desk takes the money for the gear somebody borrows or buys with a booking, or, with paid " +
    "false, puts that right. It records that it was paid; it charges nothing itself. Gear paid " +
    "for with the booking online is refused.",
  input: z.object({ ...one, paid: z.boolean().default(true) }),
  output: z.union([saved, gearRefused]),
  risk: "write",
  permission: "bookings:desk",
  async handler(input, ctx) {
    const target = which(input);
    const found = await ctx.ops.call<RecordShape>("record.get", target);
    const due = num(found.values.gearDue) ?? 0;
    const now = text(found.values.gearPaid);
    if (now === "with_booking") {
      return {
        result: "refused" as const,
        reason: "paid" as const,
        message: "This gear was paid for with the booking.",
      };
    }
    if (input.paid && due <= 0) {
      return {
        result: "refused" as const,
        reason: "gear" as const,
        message: "There is no gear to pay for on this booking.",
      };
    }
    return saveGear(ctx, target, { gearPaid: input.paid ? "at_desk" : null });
  },
});

// --- Setting it up ---------------------------------------------------------------------------------

const knowLine = z
  .object({
    text: z.string().trim().min(1).max(KNOW_LINE_MAX),
    when: z
      .enum(["before", "early"])
      .optional()
      .describe("before: 'in the 12 hours before'. early: '10 minutes early'"),
    amount: z.number().int().min(1).max(999).optional(),
    unit: z.enum(KNOW_UNITS).optional(),
  })
  .refine((l) => !l.when || (l.amount !== undefined && l.unit !== undefined), {
    message: "A line with a time needs how long.",
  });

const KINDS = { classType: CLASS_TYPE, service: SERVICE, room: ROOM } as const;
const kind = z.enum(["classType", "service", "room"]);

const setupRule = z.object({
  id: z.string(),
  rule: z.string(),
  more: z.string().nullable(),
  roomId: z.string().nullable(),
  classTypeId: z.string().nullable(),
});

const setupGear = z.object({
  id: z.string(),
  name: z.string(),
  must: z.boolean(),
  borrow: z.boolean(),
  borrowPrice: z.number().nullable().describe("Null: free"),
  start: z.enum(["none", "borrow", "buy"]).describe("What everybody starts on until they say"),
  buyId: z.string().nullable().describe("The shop product they can buy"),
  freeWith: z.array(z.string()).describe("The plans it is free with"),
  lendId: z
    .string()
    .nullable()
    .default(null)
    .describe("The shop's hire it is borrowed from, so none is offered once they are all out"),
});

/** A list another pack holds, where it is installed; null where it is not. */
async function ifInstalled(ctx: Ctx, object: string, field: string): Promise<RecordShape[] | null> {
  try {
    const found = await ctx.ops.call<ListShape>("record.list", {
      object,
      sort: { field, direction: "asc" },
      limit: 200,
    });
    return found.items;
  } catch (error) {
    if (error instanceof OpsCallError && ["not_found", "forbidden"].includes(error.code)) {
      return null;
    }
    throw error;
  }
}

const listIn = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);

export const bringSetup = defineTool({
  description:
    "Everything the House rules and gear screen shows: the house rules and where each shows; the " +
    "gear, whether it is a must-have, and how it can be borrowed or bought; what each class type, " +
    "one to one and room needs and what is good to know before it; the shop products and plans " +
    "gear can be tied to (null where that pack is not installed); and the numbers of the " +
    "business's settings its words may state, each as {name}. Read-only.",
  input: z.object({}),
  output: z.object({
    rules: z.array(setupRule),
    gear: z.array(setupGear),
    places: z.array(
      z.object({
        kind,
        id: z.string(),
        name: z.string(),
        gearIds: z.array(z.string()),
        know: z.array(
          z.object({
            text: z.string(),
            when: z.enum(["before", "early"]).optional(),
            amount: z.number().optional(),
            unit: z.enum(KNOW_UNITS).optional(),
          }),
        ),
      }),
    ),
    products: z
      .array(z.object({ id: z.string(), name: z.string(), price: z.number().nullable() }))
      .nullable(),
    hires: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .nullable()
      .describe("What the shop lends, which borrowed gear can be taken from"),
    plans: z.array(z.object({ id: z.string(), name: z.string() })).nullable(),
    numbers: z.array(z.object({ name: z.string(), words: z.string(), label: z.string() })),
  }),
  risk: "read",
  async handler(_input, ctx) {
    const list = async (object: string, field: string) =>
      (
        await ctx.ops.call<ListShape>("record.list", {
          object,
          sort: { field, direction: "asc" },
          limit: 200,
        })
      ).items;
    const [rules, gear, types, services, rooms, variants, items, hires, plans, said] =
      await Promise.all([
        list(RULE, "order"),
        list(GEAR, "name"),
        list(CLASS_TYPE, "name"),
        list(SERVICE, "title"),
        list(ROOM, "name"),
        ifInstalled(ctx, "shop.variant", "name"),
        ifInstalled(ctx, "shop.item", "name"),
        ifInstalled(ctx, "shop.hire", "name"),
        ifInstalled(ctx, "memberships.plan", "title"),
        ctx.ops.call<{ numbers: { name: string; words: string; label: string }[] }>(
          "wording.numbers",
          {},
        ),
      ]);
    const places = [
      ...types.map((r) => ({ kind: "classType" as const, r, name: text(r.values.name) })),
      ...services.map((r) => ({ kind: "service" as const, r, name: text(r.values.title) })),
      ...rooms.map((r) => ({ kind: "room" as const, r, name: text(r.values.name) })),
    ];
    const itemName = new Map((items ?? []).map((i) => [i.id, text(i.values.name)]));
    return {
      rules: rules.map((r) => ({
        id: r.id,
        rule: text(r.values.rule) ?? "",
        more: text(r.values.more),
        roomId: text(r.values.room),
        classTypeId: text(r.values.classType),
      })),
      gear: gear.map(({ id: gearId, values: v }) => ({
        id: gearId,
        name: text(v.name) ?? "",
        must: flag(v.must),
        borrow: flag(v.borrow),
        borrowPrice: num(v.borrowPrice),
        start: (text(v.start) ?? "none") as z.infer<typeof setupGear>["start"],
        buyId: text(v.buy),
        freeWith: listIn(v.freeWith),
        lendId: text(v.lend),
      })),
      places: places.map(({ kind: k, r, name }) => ({
        kind: k,
        id: r.id,
        name: name ?? "",
        gearIds: listIn(r.values.gear),
        know: knowLinesOf(r.values.goodToKnow),
      })),
      products:
        variants?.map((v) => {
          const item = itemName.get(text(v.values.item) ?? "");
          const own = text(v.values.name) ?? "";
          return {
            id: v.id,
            name: item && !own.startsWith(item) ? `${item}, ${own}` : own,
            price: num(v.values.price),
          };
        }) ?? null,
      hires:
        hires
          ?.filter((h) => h.values.state !== "retired")
          .map((h) => ({ id: h.id, name: text(h.values.name) ?? "" })) ?? null,
      plans:
        plans?.map((p) => ({
          id: p.id,
          name: text(p.values.title) ?? "",
        })) ?? null,
      numbers: said.numbers,
    };
  },
});

export const houseRulesSave = defineTool({
  description:
    "Save house rules: new ones (no id) and changed ones. Each is one line, with a sentence more " +
    "when it needs one, shown everywhere, or only in one room (roomId) or on one class type " +
    "(classTypeId). A number of the business's settings is written as its name in braces (see " +
    "bringSetup's numbers), so it changes with the setting. Customers read them at once.",
  input: z.object({
    rules: z
      .array(
        z
          .object({
            id: id.optional(),
            rule: z.string().trim().min(1).max(140),
            more: z.string().trim().max(300).nullable().default(null),
            roomId: id.nullable().default(null),
            classTypeId: id.nullable().default(null),
          })
          .refine((r) => !(r.roomId && r.classTypeId), {
            message: "A rule shows in one room or on one class type, not both.",
          }),
      )
      .min(1)
      .max(40),
  }),
  output: z.object({ ids: z.array(z.string()).describe("Each rule's id, in the order given") }),
  risk: "write",
  async handler(input, ctx) {
    const last = await ctx.ops.call<ListShape>("record.list", {
      object: RULE,
      sort: { field: "order", direction: "desc" },
      limit: 1,
    });
    let order = num(last.items[0]?.values.order) ?? 0;
    const ids: string[] = [];
    for (const { id: ruleId, rule: line, more, roomId, classTypeId } of input.rules) {
      const values = { rule: line, more: more || null, room: roomId, classType: classTypeId };
      if (ruleId) {
        await ctx.ops.call("record.update", { object: RULE, id: ruleId, values });
        ids.push(ruleId);
        continue;
      }
      order += 1;
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: RULE,
        values: { ...values, order },
      });
      ids.push(made.id);
    }
    return { ids };
  },
});

export const gearSave = defineTool({
  description:
    "Save a thing people need (grip socks), or make a new one (no gearId): whether they must have " +
    "it, whether it can be borrowed and for how much, what they can buy from the shop, the plans " +
    "it is free with, and what everybody starts on until they say. What is already booked keeps " +
    "the price it was booked at. A person only: prices are never set by the assistant.",
  input: setupGear.omit({ id: true }).extend({
    gearId: id.optional(),
    name: z.string().trim().min(1).max(60),
    borrowPrice: z.number().min(0).max(10_000).nullable().default(null),
    start: z.enum(["none", "borrow", "buy"]).default("none"),
    buyId: id.nullable().default(null),
    freeWith: z.array(id).max(50).default([]),
  }),
  output: z.object({ gearId: z.string() }),
  risk: "write",
  humanOnly: true,
  // A permission of its own, so a price set here is the person's own act (ADR 0513).
  permission: "bookings:gear",
  async handler({ gearId, buyId, lendId, freeWith, ...rest }, ctx) {
    if (rest.start === "borrow" && !rest.borrow) {
      throw new OpsCallError("invalid_input", "Let people borrow it, or start them on nothing.");
    }
    if (rest.start === "buy" && !buyId) {
      throw new OpsCallError("invalid_input", "Pick what they buy, or start them on nothing.");
    }
    const existing = gearId
      ? (await ctx.ops.call<RecordShape>("record.get", { object: GEAR, id: gearId })).values
      : {};
    // These two are there only with the shop and with plans.
    const values = {
      ...rest,
      ...(buyId || text(existing.buy) ? { buy: buyId } : {}),
      ...(lendId || text(existing.lend) ? { lend: rest.borrow ? lendId : null } : {}),
      ...(freeWith.length || listIn(existing.freeWith).length ? { freeWith } : {}),
    };
    if (gearId) {
      await ctx.ops.call("record.update", { object: GEAR, id: gearId, values });
      return { gearId };
    }
    const made = await ctx.ops.call<RecordShape>("record.create", { object: GEAR, values });
    return { gearId: made.id };
  },
});

export const bringSave = defineTool({
  description:
    "Save what a class type, a one to one or a room needs (gearIds, in the order asked) and what " +
    "is good to know before it: short lines, some with a time ('No shaving', before, 12 hours; " +
    "'Arrive', early, 10 minutes). People read them before they book, on their booking and in " +
    "the reminder.",
  input: z.object({
    kind,
    id,
    gearIds: z.array(id).max(20),
    know: z
      .object({ lines: z.array(knowLine).max(KNOW_MAX) })
      .describe("Good to know, as it is kept: whole, in order"),
  }),
  output: z.object({ result: z.literal("saved") }),
  risk: "write",
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: KINDS[input.kind],
      id: input.id,
      values: {
        gear: input.gearIds,
        goodToKnow: input.know.lines.length ? input.know : null,
      },
    });
    return { result: "saved" as const };
  },
});

export const bringRemove = defineTool({
  description:
    "Remove a house rule (ruleId), or a thing people need (gearId): nobody is asked for it any " +
    "more. What is already booked keeps what was said. It goes to Trash.",
  input: z.object({ ruleId: id.optional(), gearId: id.optional() }),
  output: z.object({ result: z.literal("removed") }),
  risk: "write",
  async handler(input, ctx) {
    const gone = input.ruleId ?? input.gearId;
    if (!gone || (input.ruleId && input.gearId)) {
      throw new OpsCallError("invalid_input", "Give ruleId or gearId");
    }
    await ctx.ops.call("record.delete", { object: input.ruleId ? RULE : GEAR, id: gone });
    return { result: "removed" as const };
  },
});

export const bringTools = {
  whatToBring,
  houseRules,
  changeGear,
  gearPaid,
  bringSetup,
  houseRulesSave,
  gearSave,
  bringSave,
  bringRemove,
};
