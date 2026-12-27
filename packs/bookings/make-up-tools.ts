// The make-ups' tools (stage 182): a person's own make-ups and the classes that take one, and staff
// adding one or taking it off with a reason. What a make-up pays for, for whom and until when is the
// host's (ADR 2422).
import { dateIn, defineTool, momentAt, OpsCallError, z } from "@composable-os/sdk";
import { MAKEUP } from "./make-ups.ts";
import {
  byIds,
  CLASS,
  CLASS_TYPE,
  type Ctx,
  classOutput,
  DAY,
  describeClasses,
  familyOf,
  type ListShape,
  type RecordShape,
  text,
} from "./tools.ts";

const BOOKING = "bookings.booking";

const listed = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const number = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

// --- Theirs ---------------------------------------------------------------------------------------

const makeUp = z.object({
  id: z.string(),
  until: z.string().nullable().describe("The end of its last day; null: no last day"),
  lastDay: z.string().nullable().describe("Its last day, YYYY-MM-DD where the business is"),
  withinHours: z
    .number()
    .nullable()
    .describe("A class can be booked with it only this many hours before; null: at any time"),
  classTypes: z.array(z.object({ id: z.string(), name: z.string() })),
  missed: z
    .object({ title: z.string().nullable(), startsAt: z.string().nullable() })
    .nullable()
    .describe("The class it is for missing; null when staff added it"),
});
export type MakeUp = z.infer<typeof makeUp>;

interface AllowanceView {
  id: string;
  payable: boolean;
  period?: { left?: number | null } | null;
}

/** The make-ups of these people still to use, with whose each is, the one that ends first first. */
async function readyOf(
  ctx: Ctx,
  read: "my.list" | "record.list",
  people: readonly string[],
): Promise<(MakeUp & { personId: string | null; reason: string | null })[]> {
  const { items } = await ctx.ops.call<ListShape>(read, {
    object: MAKEUP,
    filter: {
      and: [
        { field: "person", op: "in", value: people },
        { field: "state", op: "eq", value: "ready" },
      ],
    },
    sort: { field: "until", direction: "asc" },
    limit: 100,
  });
  if (!items.length) return [];
  const counts = await ctx.ops.call<{ items: AllowanceView[] }>("allowance.list", {
    object: MAKEUP,
    ids: items.map((r) => r.id),
  });
  const unused = new Set(
    counts.items.filter((c) => c.payable && c.period?.left !== 0).map((c) => c.id),
  );
  const now = Date.now();
  const ready = items.filter((r) => {
    const until = text(r.values.until);
    return unused.has(r.id) && (!until || Date.parse(until) > now);
  });
  const [types, missed] = await Promise.all([
    byIds(
      ctx,
      read,
      CLASS_TYPE,
      ready.flatMap((r) => listed(r.values.classTypes)),
    ),
    byIds(
      ctx,
      read,
      BOOKING,
      ready.map((r) => text(r.values.missed)),
    ),
  ]);
  const classes = await byIds(
    ctx,
    read,
    CLASS,
    [...missed.values()].map((b) => text(b.class)),
  );
  // Their last days, by the business's own clock.
  const zone = ready.some((r) => r.values.until)
    ? (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone
    : null;
  // In the order they end, one with no last day after the rest, whatever the database's order.
  const ends = (r: RecordShape) => Date.parse(text(r.values.until) ?? "") || Number.MAX_VALUE;
  ready.sort((a, b) => ends(a) - ends(b));
  return ready.map((r) => {
    const booking = missed.get(text(r.values.missed) ?? "");
    const klass = classes.get(text(booking?.class) ?? "");
    return {
      id: r.id,
      personId: text(r.values.person),
      until: text(r.values.until),
      lastDay: r.values.until ? dateIn(text(r.values.until), zone) : null,
      withinHours: number(r.values.withinHours),
      classTypes: listed(r.values.classTypes).flatMap((id) => {
        const name = text(types.get(id)?.name);
        return name ? [{ id, name }] : [];
      }),
      missed: klass ? { title: text(klass.title), startsAt: text(klass.startsAt) } : null,
      reason: read === "record.list" ? text(r.values.reason) : null,
    };
  });
}

const id = z.string().min(1).max(64);

export const makeUps = defineTool({
  description:
    "The make-up classes the signed-in customer, and each child linked to them, still has to use: " +
    "whose each is, its last day, the class types it can be used in, and the class it was for missing. A make-up is " +
    "used by booking a class it is for (`book`, naming it as holderId, or left to the host), and " +
    "only for the person whose it is, never a brother or sister. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z
      .array(
        z.object({
          personId: z.string(),
          name: z.string(),
          self: z.boolean(),
          makeUps: z.array(makeUp),
        }),
      )
      .describe("Only those with one still to use"),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const { self, dependants } = await familyOf(ctx);
    const everyone = [{ ...self, self: true }, ...dependants.map((d) => ({ ...d, self: false }))];
    const found = await readyOf(
      ctx,
      "my.list",
      everyone.map((one) => one.personId),
    );
    return {
      people: everyone.flatMap((one) => {
        const theirs = found
          .filter((m) => m.personId === one.personId)
          .map(({ reason: _reason, personId: _personId, ...rest }) => rest);
        return theirs.length ? [{ ...one, makeUps: theirs }] : [];
      }),
    };
  },
});

/** How far ahead classes are looked for, for a make-up with a later last day or none. */
const AHEAD = 56 * DAY;
const CLASSES = 100;

export const makeUpClasses = defineTool({
  description:
    "The classes that take one of the signed-in customer's make-ups (or a child's): of its class " +
    "types, with room, up to its last day, soonest first. `takesFrom` is when each can be booked " +
    "with it, where that is only shortly before. Booking one is `book` with the make-up as " +
    "holderId; the host decides. Read-only.",
  input: z.object({ makeUpId: id }),
  output: z.object({
    classes: z.array(
      classOutput.extend({
        takesFrom: z
          .string()
          .nullable()
          .describe("When it can be booked with a make-up; null: once booking is open"),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const own = await ctx.ops.call<RecordShape>("my.get", { object: MAKEUP, id: input.makeUpId });
    const types = listed(own.values.classTypes);
    const now = Date.now();
    const until = text(own.values.until);
    const last = Math.min(until ? Date.parse(until) : Number.POSITIVE_INFINITY, now + AHEAD);
    if (!types.length || last <= now) return { classes: [] };
    const { items } = await ctx.ops.call<ListShape>("public.list", {
      object: CLASS,
      filter: {
        and: [
          { field: "classType", op: "in", value: types },
          { field: "state", op: "eq", value: "scheduled" },
          { field: "startsAt", op: "gt", value: new Date(now).toISOString() },
          { field: "startsAt", op: "lte", value: new Date(last).toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: CLASSES,
    });
    const hours = number(own.values.withinHours);
    const described = await describeClasses(ctx, items, text(own.values.person) ?? undefined);
    return {
      classes: described
        .filter((c) => c.places?.status !== "sold_out")
        .map((c) => {
          const from =
            hours !== null && c.startsAt ? Date.parse(c.startsAt) - hours * 3_600_000 : null;
          return {
            ...c,
            takesFrom: from !== null && from > now ? new Date(from).toISOString() : null,
          };
        }),
    };
  },
});

// --- Staff ----------------------------------------------------------------------------------------

export const makeUpsFor = defineTool({
  description:
    "For staff: one person's make-up classes still to use, each with its last day, what it can be " +
    "used in, the class it was for missing, and why staff added it. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({
    makeUps: z.array(makeUp.extend({ reason: z.string().nullable() })),
    on: z.boolean().describe("Whether the business gives make-ups by itself"),
    classTypes: z
      .array(z.object({ id: z.string(), name: z.string(), has: z.boolean() }))
      .describe("Every class type; `has`: its missed classes can be made up"),
  }),
  risk: "read",
  permission: "bookings:desk",
  async handler(input, ctx) {
    const [found, settings, types] = await Promise.all([
      readyOf(ctx, "record.list", [input.personId]),
      ctx.ops.call<{ items: { extension: string; values: Record<string, unknown> }[] }>(
        "extensionSettings.list",
        { extension: "bookings" },
      ),
      ctx.ops.call<ListShape>("record.list", {
        object: CLASS_TYPE,
        sort: { field: "name", direction: "asc" },
        limit: 200,
      }),
    ]);
    const given = settings.items.find((s) => s.extension === "bookings")?.values.makeUps ?? "off";
    return {
      makeUps: found.map(({ personId: _personId, ...rest }) => rest),
      on: given !== "off",
      classTypes: types.items.map((r) => ({
        id: r.id,
        name: text(r.values.name) ?? "",
        has: given === "all" || (given === "chosen" && r.values.makeUps === true),
      })),
    };
  },
});

/** Kept with who did it, as a pass given by hand is. */
const signed = (reason: string, ctx: Ctx): string =>
  ctx.caller?.kind === "staff" && ctx.caller.name ? `${reason} (${ctx.caller.name})` : reason;

export const makeUpGive = defineTool({
  description:
    "Give a person a make-up class by hand, with the reason: one class of the class types named, " +
    "until the end of `lastDay`. Not counted against the most one person gets by themselves. A " +
    "person on the staff only, with the bookings:desk permission. Returns the make-up.",
  input: z.object({
    personId: id,
    classTypeIds: z.array(id).min(1).max(50),
    lastDay: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .describe("YYYY-MM-DD, that day included; null: no last day"),
    reason: z.string().trim().min(3).max(500),
  }),
  output: z.object({ makeUpId: z.string(), until: z.string().nullable() }),
  risk: "write",
  permission: "bookings:desk",
  humanOnly: true,
  async handler(input, ctx) {
    let until: string | null = null;
    if (input.lastDay) {
      const { timezone } = await ctx.ops.call<{ timezone: string }>("settings.timezone", {});
      const next = new Date(Date.parse(`${input.lastDay}T00:00:00.000Z`) + DAY)
        .toISOString()
        .slice(0, 10);
      const end = Date.parse(momentAt(next, 0, 0, timezone)) - 1;
      if (end <= Date.now()) {
        throw new OpsCallError("invalid_input", "Choose a last day that hasn't passed", {
          rule: "last_day",
          field: "lastDay",
        });
      }
      until = new Date(end).toISOString();
    }
    const made = await ctx.ops.call<RecordShape>("record.create", {
      object: MAKEUP,
      values: {
        title: "Make-up class",
        person: input.personId,
        uses: 1,
        classTypes: input.classTypeIds,
        until,
        reason: signed(input.reason, ctx),
      },
    });
    return { makeUpId: made.id, until };
  },
});

export const makeUpTakeOff = defineTool({
  description:
    "Take a make-up class off a person, with the reason: it pays for nothing more. A class already " +
    "booked with it stays booked. A person on the staff only, with the bookings:desk permission.",
  input: z.object({ makeUpId: id, reason: z.string().trim().min(3).max(500) }),
  output: z.object({ makeUpId: z.string() }),
  risk: "write",
  permission: "bookings:desk",
  humanOnly: true,
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: MAKEUP,
      id: input.makeUpId,
      from: "ready",
      values: { state: "taken_off", reason: signed(input.reason, ctx) },
    });
    return { makeUpId: input.makeUpId };
  },
});

export const makeUpTools = { makeUps, makeUpClasses, makeUpsFor, makeUpGive, makeUpTakeOff };
