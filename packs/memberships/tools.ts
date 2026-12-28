// The Memberships tools but the plans' own (plan-tools.ts). They become operations x.memberships.<tool>, run in the sandbox, and reach
// the host only through ctx.ops. None holds a rule: a plan's price, the trial, a pass's price, its
// uses and expiry, the intro offer's one per person, and what a membership or a pass may be spent
// on are the host's (`sellable`, `recurring.grants`, `allowance`). What is left is the host's
// count (`allowance.get`). A tool asks, and reports what the host answered.
import {
  ageRange,
  ageWords,
  anywaySchema,
  defineTool,
  type ExtensionContext,
  needsFrom,
  needsIn,
  OpsCallError,
  offerOut,
  offersOn,
  promoCode,
  throughAnyway,
  whoFor,
  whoOut,
  z,
} from "@composable-os/sdk";

export const PLAN = "memberships.plan";
const MEMBERSHIP = "memberships.membership";
const PASSTYPE = "memberships.passtype";
const PASS = "memberships.pass";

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

export const id = z.string().min(1).max(64);
export const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
export const num = (value: unknown): number | null =>
  typeof value === "number" ? value : value == null || value === "" ? null : Number(value);
export const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value == null || value === "" ? [] : [String(value)];

export const currency = z
  .string()
  .nullable()
  .describe("The currency prices are in (ISO 4217), the deployment's one; null until it is set");

/** What a plan, a pass type, a membership or a pass allows, as its record says. */
export const oneOf = <T extends string>(value: unknown, of: readonly T[], or: T): T =>
  of.includes(value as T) ? (value as T) : or;

export const worksAt = z.enum(["every", "home", "chosen"]);

export const limitsOut = z.object({
  classTypes: z.array(z.string()).describe("Class type ids; empty: every class type"),
  weekdays: z.array(z.string()).describe("1 Monday to 7 Sunday; empty: every day"),
  fromMinute: z
    .number()
    .nullable()
    .describe("Classes starting at or after, minutes after midnight"),
  untilMinute: z.number().nullable().describe("Classes starting before, minutes after midnight"),
  worksAt: worksAt.describe(
    "Where it works: every location, the member's home, or the ones in `locations`",
  ),
  locations: z.array(z.string()).describe("With `chosen`: location ids"),
});
export const limitsOf = (v: Record<string, unknown>) => ({
  classTypes: list(v.classTypes),
  weekdays: list(v.weekdays),
  fromMinute: num(v.fromMinute),
  untilMinute: num(v.untilMinute),
  worksAt: oneOf(v.worksAt, worksAt.options, "every"),
  locations: v.worksAt === "chosen" ? list(v.locations) : [],
});

/** When a pass's days start (stage 182, ADR 2420). */
export const STARTS = ["bought", "booking", "visit", "staff"] as const;
export const startsOf = (value: unknown) => STARTS.find((s) => s === value) ?? null;

export const namedOut = {
  locationNames: z
    .array(z.string())
    .nullable()
    .describe(
      "The names of the `locations` it works at (empty unless `chosen`); null while the business " +
        "has one location, when where it works is not worth saying",
    ),
};
/** Names the locations each thing works at, for a business with more than one (stage 168). */
export async function locationNames(ctx: ExtensionContext) {
  const { items } = await ctx.ops.call<{ items: { id: string; name: string }[] }>(
    "location.shown",
    {},
  );
  return (v: Record<string, unknown>) => ({
    locationNames:
      items.length > 1
        ? items.filter((l) => limitsOf(v).locations.includes(l.id)).map((l) => l.name)
        : null,
  });
}

/**
 * Some records as they are at a location: the one asked about, else the caller's home (ADR 2283).
 * A price or an age that location has of its own stands in for the usual one.
 */
export async function atLocation(
  ctx: ExtensionContext,
  object: string,
  items: RecordShape[],
  where: { location?: string | undefined; personId?: string | undefined },
): Promise<{ items: RecordShape[]; location: string | null }> {
  const found = await ctx.ops.call<{
    location: string | null;
    items: { id: string; values: Record<string, unknown> }[];
  }>("location.values.at", {
    object,
    ids: items.map((p) => p.id),
    ...(where.location ? { location: where.location } : {}),
    ...(where.personId ? { personId: where.personId } : {}),
  });
  const own = new Map(found.items.map((i) => [i.id, i.values]));
  return {
    location: found.location,
    items: items.map((p) => ({ ...p, values: { ...p.values, ...own.get(p.id) } })),
  };
}

// --- What is on sale -----------------------------------------------------------------------------

/** What a plan and a pass type on sale both say of themselves (a plan's prices are apart). */
export const onSale = (p: RecordShape) => ({
  id: p.id,
  title: text(p.values.title),
  summary: text(p.values.summary),
  description: text(p.values.description),
  uses: num(p.values.uses),
  ...limitsOf(p.values),
});

/** Who something is for by age, on every plan and pass type a list answers (ADR 2041). */
export const agesOut = {
  ages: z
    .string()
    .nullable()
    .describe('Who it is for by age: "Ages 6 to 12", "18 and over"; null when for everyone'),
  fits: z
    .boolean()
    .nullable()
    .describe("Whether it is for the person asked about by age; null when that is not known"),
  needs: z
    .object({
      words: z.string().describe('What it needs first: "Needs Induction"'),
      met: z.boolean().nullable().describe("Whether they have it; null when that is not known"),
      message: z.string().nullable().describe("When they do not: why, in words"),
      from: z.array(needsFrom).describe("Where they get it. Empty: they ask the business"),
    })
    .nullable()
    .describe("A level or a skill somebody has before they can have it; null when nothing"),
};

export const forWhom = z
  .object({
    personId: z.string(),
    name: z.string(),
    self: z.boolean(),
    age: z.number().nullable().describe("Today, in whole years; null: no date of birth held"),
  })
  .nullable()
  .describe("Who `fits` is about; null for a visitor");

export const forPersonInput = z.object({
  personId: id
    .optional()
    .describe(
      "Whose ages to go by: a child linked to them; left out, the signed-in customer's own",
    ),
  location: id
    .optional()
    .describe("The location to price it at; left out, their home location, else the main one"),
});

/** What each of them needs first (stage 157), asked only about those that need something. */
async function needsFor(
  ctx: ExtensionContext,
  object: string,
  items: RecordShape[],
  personId: string | null,
) {
  const out = new Map<string, NonNullable<z.infer<typeof agesOut.needs>>>();
  const ids = items.filter((p) => needsIn(p.values.needs) !== null).map((p) => p.id);
  if (!ids.length) return out;
  const { items: found } = await ctx.ops.call<{
    items: {
      id: string;
      words: string | null;
      people: {
        met: boolean | null;
        message: string | null;
        from: z.infer<typeof needsFrom>[];
      }[];
    }[];
  }>("needs.check", { object, ids, personIds: personId ? [personId] : [] });
  for (const { id: of, words, people } of found) {
    const theirs = people[0];
    if (!words) continue;
    out.set(of, {
      words,
      met: theirs?.met ?? null,
      message: theirs?.message ?? null,
      from: theirs?.from ?? [],
    });
  }
  return out;
}

/**
 * Each thing's ages and needs, and whether it is for the person asked about, as the host says. A visitor is
 * told what they are only: there is nobody yet for them to fit.
 */
export async function agesFor(
  ctx: ExtensionContext,
  object: string,
  items: RecordShape[],
  who?: string,
) {
  const own = (p: RecordShape) =>
    ageWords(ageRange(p.values.agesFrom, p.values.agesTo, p.values.agesIn));
  if (!items.length || ctx.caller?.kind !== "customer") {
    const needs = await needsFor(ctx, object, items, null);
    return {
      person: null,
      of: (p: RecordShape) => ({
        ages: own(p),
        fits: own(p) === null ? true : null,
        needs: needs.get(p.id) ?? null,
      }),
    };
  }
  const { person, items: found } = await ctx.ops.call<{
    person: { id: string; name: string; self: boolean; age: number | null };
    items: { id: string; words: string | null; fits: boolean | null }[];
  }>("person.agesFit", {
    object,
    ids: items.map((p) => p.id),
    ...(who ? { personId: who } : {}),
  });
  const by = new Map(found.map((item) => [item.id, item]));
  const needs = await needsFor(ctx, object, items, person.id);
  return {
    person: { personId: person.id, name: person.name, self: person.self, age: person.age },
    of: (p: RecordShape) => ({
      ages: by.get(p.id)?.words ?? own(p),
      fits: by.get(p.id)?.fits ?? null,
      needs: needs.get(p.id) ?? null,
    }),
  };
}

export const passTypes = defineTool({
  description:
    "The passes on sale, bought once: class packs, drop-ins and intro offers. Each one's title, " +
    "a line on what it gives, description, price (in the major unit of `currency`), its classes, " +
    "how many days it is valid for (null: it does not expire) and when they start, the class " +
    "types, days and times it allows, and whether it is an intro offer (one per person, " +
    "bought signed in; the host refuses a second). Each says who it is for by age, and whether " +
    "it is for the signed-in customer, or the child of theirs named by personId, who else it is " +
    "for (`who`) and the offer on it. Read-only.",
  input: forPersonInput,
  output: z.object({
    passTypes: z.array(
      limitsOut.extend({
        id: z.string(),
        title: z.string().nullable(),
        summary: z.string().nullable(),
        description: z.string().nullable(),
        price: z.number().nullable(),
        covers: z.array(z.string()).describe("classes, sessions, rooms; empty: classes"),
        uses: z.number().nullable().describe("Null: as many as they like, for its days"),
        sessionUses: z.number().nullable().describe("How many of them a one to one takes"),
        validDays: z.number().nullable(),
        starts: z
          .enum(STARTS)
          .nullable()
          .describe(
            "What starts its days: bought (or the first day they pick), their first booking, " +
              "their first visit, or staff; null: the minute it is bought",
          ),
        startWithinMonths: z.number().nullable().describe("It must start by then; null: no limit"),
        firstDayAhead: z
          .number()
          .nullable()
          .describe("They pick the first day, up to so many days ahead; null: they do not"),
        onePerPerson: z.boolean(),
        onceEveryMonths: z
          .number()
          .nullable()
          .describe("With onePerPerson: another after so many months; null: once, for good"),
        ...agesOut,
        ...namedOut,
        who: whoOut,
        offer: offerOut,
      }),
    ),
    for: forWhom,
    currency,
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const page = await ctx.ops.call<ListShape>("public.list", {
      object: PASSTYPE,
      sort: { field: "price", direction: "asc" },
      limit: 50,
    });
    const ids = page.items.map((p) => p.id);
    const { items } = await atLocation(ctx, PASSTYPE, page.items, input);
    const [ages, named, who, offer] = await Promise.all([
      agesFor(ctx, PASSTYPE, items, input.personId),
      locationNames(ctx),
      whoFor(ctx, PASSTYPE, ids, input.personId),
      offersOn(ctx, PASSTYPE, ids, input.personId, input.location),
    ]);
    return {
      passTypes: items.map((p) => ({
        ...onSale(p),
        ...named(p.values),
        price: num(p.values.price),
        covers: list(p.values.covers),
        sessionUses: num(p.values.sessionUses),
        validDays: num(p.values.validDays),
        starts: startsOf(p.values.startsOn),
        startWithinMonths: num(p.values.startWithinMonths),
        firstDayAhead: num(p.values.firstDayAhead),
        onePerPerson: p.values.onePerPerson === true,
        onceEveryMonths: num(p.values.onceEveryMonths),
        ...ages.of(p),
        who: who(p.id),
        offer: offer(p.id),
      })),
      for: ages.person,
      currency: page.currency ?? null,
    };
  },
});

export const buy = defineTool({
  description:
    "Start an order for one pass (a class pack, a drop-in or an intro offer). A signed-in " +
    "customer buys as themselves; a guest gives their email address, and may not buy an intro " +
    "offer (the host refuses it: one per person, signed in). The host prices it from the pass " +
    "type, refuses one not on sale, and refuses a second intro offer for the same person. " +
    "Nothing is paid here: the buyer then calls order.checkout with the order's id (and a " +
    "guest's token) to pay on the provider's page; the pass is granted when the provider " +
    "confirms the payment. Amounts in the minor unit.",
  input: z.object({
    passTypeId: id,
    firstDay: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Its first day, where they pick it (YYYY-MM-DD); left out: today"),
    code: promoCode,
    email: z.string().trim().max(320).optional().describe("A guest's email address"),
    forPersonId: id
      .optional()
      .describe("The child it is for, linked to the signed-in parent buying it: the parent pays"),
    agreements: z
      .array(z.record(z.string(), z.unknown()))
      .max(20)
      .optional()
      .describe(
        "A guest only: their acceptances of what is due, passed on to the host as they are (each " +
          "{ versionId, typedName, signature?, answers? }); the host checks and records them. A " +
          "signed-in customer agrees first.",
      ),
    location: id
      .optional()
      .describe("The home location of a buyer who has none yet: whose price they pay"),
  }),
  output: z.object({
    id: z.string(),
    state: z.string(),
    currency: z.string(),
    total: z.number(),
    token: z.string().nullable().describe("A guest's key to this order, shown once"),
  }),
  risk: "write",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const order = await ctx.ops.call<{
      id: string;
      state: string;
      currency: string;
      total: number;
      token?: string | null;
    }>("order.start", {
      lines: [
        {
          object: PASSTYPE,
          id: input.passTypeId,
          quantity: 1,
          ...(input.firstDay === undefined ? {} : { firstDay: input.firstDay }),
        },
      ],
      pay: "full",
      ...(input.code === undefined ? {} : { code: input.code }),
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.forPersonId === undefined ? {} : { forPersonId: input.forPersonId }),
      ...(input.agreements === undefined ? {} : { agreements: input.agreements }),
      ...(input.location === undefined ? {} : { location: input.location }),
    });
    return {
      id: order.id,
      state: order.state,
      currency: order.currency,
      total: order.total,
      token: order.token ?? null,
    };
  },
});

export const takePass = defineTool({
  description:
    "Take a pass that costs nothing (a free first visit, a free trial), for the signed-in customer " +
    "or a child linked to them. Only a pass type that is one for each person. No card is asked " +
    "for. The host asks everything buying one would (age, who it is for, what they have first, " +
    "what they agree to), and refuses a second, saying when they can have another if they can. " +
    "Returns the pass they now hold.",
  input: z.object({
    passTypeId: id,
    firstDay: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Its first day, where they pick it (YYYY-MM-DD); left out: today"),
    forPersonId: id.optional().describe("The child it is for, linked to the signed-in parent"),
    location: id.optional().describe("The home location of someone who has none yet"),
  }),
  output: z.object({ passId: z.string(), title: z.string() }),
  risk: "write",
  audiences: ["customer"],
  async handler({ passTypeId, ...input }, ctx) {
    const { recordId, title } = await ctx.ops.call<{ recordId: string; title: string }>(
      "order.takeFree",
      { object: PASSTYPE, id: passTypeId, ...input },
    );
    return { passId: recordId, title };
  },
});

// --- What a member holds -------------------------------------------------------------------------

const periodOut = z.object({
  key: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  used: z.number(),
  left: z.number().nullable().describe("Null: unlimited"),
});

const holding = limitsOut.extend({
  ...namedOut,
  id: z.string(),
  kind: z.enum(["membership", "pass"]),
  title: z.string().nullable(),
  status: z.string().describe("The record's own state, as the host keeps it"),
  uses: z
    .number()
    .nullable()
    .describe("Per period for a membership, in all for a pass; null: unlimited"),
  per: z.enum(["total", "week", "month"]),
  from: z.string().nullable(),
  until: z.string().nullable().describe("When it stops or expires; null until its days start"),
  covers: z.array(z.string()).describe("classes, sessions, rooms; empty: classes"),
  sessionUses: z.number().nullable().describe("How many of its classes a one to one takes"),
  days: z.number().nullable().describe("A pass: how many days in a row it lasts, when it has any"),
  waits: z
    .enum(["booking", "visit", "staff"])
    .nullable()
    .describe("Its days have not started: what starts them; null once they have"),
  startBy: z.string().nullable().describe("The last day they can start, while they wait"),
  live: z.boolean().describe("It can pay for a class now (the host's answer)"),
  period: periodOut.nullable().describe("This week, this month or in all, as the host counts it"),
});
type Holding = z.infer<typeof holding>;

interface AllowanceView {
  id: string;
  /** It can pay for a class now: live, out of the Trash, within its dates (the host's answer). */
  payable: boolean;
  period: { key: string; startsAt: string; endsAt: string; used: number; left: number | null };
}

/** At most this many of each: what one call reads (review of 32b step 6). */
const HOLDINGS_MAX = 50;

async function holdingsOf(
  ctx: ExtensionContext,
  read: "my.list" | "record.list",
  personId: string,
): Promise<Holding[]> {
  const theirs = (object: string) =>
    ctx.ops.call<ListShape>(read, {
      object,
      filter: { field: "person", op: "eq", value: personId },
      sort: { field: "from", direction: "desc" },
      limit: HOLDINGS_MAX,
    });
  const [memberships, passes] = await Promise.all([theirs(MEMBERSHIP), theirs(PASS)]);
  // The host's count for every holding of an object in one call (allowance.list), never worked
  // out here; one the caller cannot see is left out of its answer.
  const counts = async (object: string, items: RecordShape[]) =>
    items.length
      ? new Map(
          (
            await ctx.ops.call<{ items: AllowanceView[] }>("allowance.list", {
              object,
              ids: items.map((r) => r.id),
            })
          ).items.map((v) => [v.id, v]),
        )
      : new Map<string, AllowanceView>();
  const [membershipCounts, passCounts, named] = await Promise.all([
    counts(MEMBERSHIP, memberships.items),
    counts(PASS, passes.items),
    locationNames(ctx),
  ]);
  const out: Holding[] = [];
  for (const [kind, items, views] of [
    ["membership", memberships.items, membershipCounts],
    ["pass", passes.items, passCounts],
  ] as const) {
    for (const r of items) {
      const v = r.values;
      const view = views.get(r.id);
      const starts = startsOf(v.starts);
      const waits =
        kind === "pass" && starts && starts !== "bought" && !text(v.from) ? starts : null;
      out.push({
        id: r.id,
        kind,
        title: text(v.title),
        status: String(v.status ?? ""),
        uses: num(v.uses),
        per: kind === "pass" ? "total" : v.per === "month" ? "month" : "week",
        from: text(v.from),
        until: waits ? null : text(v.until),
        covers: list(v.covers),
        sessionUses: num(v.sessionUses),
        days: num(v.days),
        waits,
        startBy: waits ? text(v.until) : null,
        live: view?.payable ?? false,
        period: view?.period ?? null,
        ...limitsOf(v),
        ...named(v),
      });
    }
  }
  return out;
}

export const mine = defineTool({
  description:
    "The signed-in customer's own memberships and passes: each one's title, state, what it allows " +
    "(classes per week or month, or in all; class types, days and times), when it started and " +
    "when it stops or expires, and the host's count for now: classes used and left this week, " +
    "this month or in all (left null: unlimited). With personId, a child's the business linked to " +
    "them instead (their parent or guardian reads what the child has left). Read-only.",
  input: z.object({
    personId: id.optional().describe("A child linked to them; left out, their own"),
  }),
  output: z.object({ holdings: z.array(holding) }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    // The seam gives them their own and a linked child's (ADR 0540); the filter picks whose.
    const whose =
      input.personId ??
      (await ctx.ops.call<{ self: { personId: string } }>("me.family", {})).self.personId;
    return { holdings: await holdingsOf(ctx, "my.list", whose) };
  },
});

export const holdings = defineTool({
  description:
    "For staff: one person's memberships and passes, with their state, what each allows, when " +
    "it stops or expires, and the classes used and left now, as the host counts them. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({ holdings: z.array(holding) }),
  risk: "read",
  async handler(input, ctx) {
    return { holdings: await holdingsOf(ctx, "record.list", input.personId) };
  },
});

// --- Staff, by hand ------------------------------------------------------------------------------

const passOut = z.object({ passId: z.string(), status: z.string(), source: z.string() });

/** Who did it, as the host says (never the input), kept on the record with the reason. */
export const signed = (reason: string, ctx: ExtensionContext) =>
  `${reason}${ctx.caller?.kind === "staff" ? ` (${ctx.caller.name})` : ""}`.slice(0, 1000);

/** The first moment after a pass's last day: when one given to follow it starts. */
async function dayAfter(ctx: ExtensionContext, passId: string, personId: string): Promise<string> {
  const { values } = await ctx.ops.call<RecordShape>("record.get", { object: PASS, id: passId });
  if (text(values.person) !== personId) {
    throw new OpsCallError("invalid_input", "That pass is somebody else's", { reason: "theirs" });
  }
  const until = text(values.until);
  if (!until || (startsOf(values.starts) && !text(values.from))) {
    throw new OpsCallError(
      "invalid_input",
      "Start that pass first: until its days start, there is no day after it",
      { reason: "not_started" },
    );
  }
  // One bought before passes ended with a day ends part way through one: the next takes over then.
  return new Date(Date.parse(until) + 1).toISOString();
}

export const givePass = defineTool({
  description:
    "Give a person a pass by hand, free, with the reason: a pass type's classes, or fewer if " +
    "given (never more), valid from now for the type's days, as the host works them out for a " +
    "pass bought. An intro offer given this way is the person's one: refused if they have had " +
    "it. Recorded as given by staff, with who gave it and why. A person on the staff only (never " +
    "the assistant or an automation), with the memberships:passes permission. Refused for someone " +
    "outside the pass type's ages or without what it needs first, unless `anyway` lets them past. " +
    "With `after`, a pass of theirs, its days start the day after that one's last. Returns the pass.",
  input: z.object({
    personId: id,
    passTypeId: id,
    reason: z.string().trim().min(3).max(500),
    uses: z
      .number()
      .int()
      .min(1)
      .max(1000)
      .optional()
      .describe("Fewer classes than the pass type gives; default: the type's"),
    after: id.optional().describe("A pass of theirs it starts straight after"),
    anyway: anywaySchema.optional(),
  }),
  output: passOut,
  risk: "write",
  permission: "memberships:passes",
  humanOnly: true,
  async handler(input, ctx) {
    const type = await ctx.ops.call<RecordShape>("record.get", {
      object: PASSTYPE,
      id: input.passTypeId,
    });
    const v = type.values;
    const most = num(v.uses);
    if (input.uses !== undefined && most !== null && input.uses > most) {
      throw new OpsCallError(
        "invalid_input",
        `A pass of this type gives at most ${most} classes; give fewer, or choose another type`,
        { field: "uses", max: most },
      );
    }
    const from = input.after ? await dayAfter(ctx, input.after, input.personId) : null;
    // Its dates (valid from now for the type's days) and, for an intro offer, the person's one
    // per person are the host's (ADR 0513): this tool sends neither.
    const created = await throughAnyway(input.anyway, (past) =>
      ctx.ops.call<RecordShape>("record.create", {
        object: PASS,
        values: {
          title: text(v.title) ?? "Pass",
          person: input.personId,
          passtype: input.passTypeId,
          uses: input.uses ?? most,
          ...limitsOf(v),
          // What it pays for: classes, one-to-one sessions and which services (stage 49).
          covers: list(v.covers),
          services: list(v.services),
          sessionUses: num(v.sessionUses),
          starts: startsOf(v.startsOn),
          days: num(v.validDays),
          ...(from ? { from } : {}),
          source: "staff",
          reason: signed(input.reason, ctx),
          ...past,
        },
      }),
    );
    return { passId: created.id, status: "active", source: "staff" };
  },
});

export const voidPass = defineTool({
  description:
    "Void a pass by hand, with the reason: it pays for no more classes; classes already booked " +
    "with it stay booked. For a pass bought, refund its order instead (a full refund voids it). " +
    "A person on the staff only, with the memberships:passes permission. Returns the pass.",
  input: z.object({ passId: id, reason: z.string().trim().min(3).max(500) }),
  output: passOut,
  risk: "write",
  permission: "memberships:passes",
  humanOnly: true,
  recordAction: {
    object: PASS,
    label: "Void pass",
    idInput: "passId",
    confirm: "Void this pass? It pays for no more classes.",
    ask: {
      input: "reason",
      label: "Why",
      options: [
        { value: "Given in error", label: "Given in error" },
        { value: "Asked for by the {term:customer}", label: "Asked for by the {term:customer}" },
        { value: "Replaced by another pass", label: "Replaced by another pass" },
      ],
    },
    hideWhen: { field: "status", values: ["void"] },
  },
  async handler(input, ctx) {
    const row = await ctx.ops.call<RecordShape>("record.get", { object: PASS, id: input.passId });
    // One nobody paid for has no order to refund: given by staff, taken free, or with a plan.
    if (row.values.source !== "staff" && row.values.free !== true) {
      throw new OpsCallError(
        "invalid_input",
        "A bought pass is voided by refunding its order in full, not here",
        { reason: "bought" },
      );
    }
    // From a current read (ADR 0437): of two voids at once, the host lets one through.
    await ctx.ops.call("record.update", {
      object: PASS,
      id: input.passId,
      values: { status: "void", reason: signed(input.reason, ctx) },
      from: "active",
    });
    return { passId: input.passId, status: "void", source: text(row.values.source) ?? "staff" };
  },
});

// --- Rooms (stage 158) ------------------------------------------------------------------------------

/** Whoever looks after the plans says, on the Rooms set-up screen, which include a room. */
const ROOMS = "memberships:plans";

const roomPlan = z.object({
  id: z.string(),
  title: z.string(),
  onSale: z.boolean(),
  roomIds: z.array(z.string()).describe("The rooms it includes"),
  uses: z
    .number()
    .nullable()
    .describe("Room bookings a week, all its rooms together; null: any number"),
});

export const roomPlans = defineTool({
  description:
    "Which membership plans include which rooms, for the Rooms set-up screen: each plan with the " +
    "rooms its members book at no extra cost, and how many bookings a week. Read-only.",
  input: z.object({}),
  output: z.object({ plans: z.array(roomPlan) }),
  risk: "read",
  permission: ROOMS,
  async handler(_input, ctx) {
    const found = await ctx.ops.call<ListShape>("record.list", {
      object: PLAN,
      sort: { field: "title", direction: "asc" },
      limit: 100,
    });
    return {
      plans: found.items.map((p) => ({
        id: p.id,
        title: text(p.values.title) ?? "",
        onSale: text(p.values.status) === "on_sale",
        roomIds: list(p.values.rooms),
        uses: num(p.values.roomUses),
      })),
    };
  },
});

export const roomPlansSave = defineTool({
  description:
    "Say which membership plans include a room, and how many room bookings a week each of them " +
    "gives (all its rooms together). Every plan left out no longer includes it. It reaches " +
    "everyone on the plan at once; what is booked already stays. A person at the screen only: " +
    "what a plan gives is never set by the assistant or other code.",
  input: z.object({
    roomId: id,
    plans: z
      .array(z.object({ id, uses: z.number().int().min(1).max(100).nullable().default(null) }))
      .max(100),
  }),
  output: z.object({ result: z.literal("saved"), plans: z.array(roomPlan) }),
  risk: "write",
  humanOnly: true,
  permission: ROOMS,
  async handler(input, ctx) {
    const found = await ctx.ops.call<ListShape>("record.list", { object: PLAN, limit: 100 });
    const plans: z.infer<typeof roomPlan>[] = [];
    for (const plan of found.items) {
      const wanted = input.plans.find((p) => p.id === plan.id);
      const had = list(plan.values.rooms);
      const roomIds = [...had.filter((r) => r !== input.roomId), ...(wanted ? [input.roomId] : [])];
      const was = num(plan.values.roomUses);
      const uses = wanted ? wanted.uses : was;
      if (had.includes(input.roomId) !== Boolean(wanted) || uses !== was) {
        await ctx.ops.call("record.update", {
          object: PLAN,
          id: plan.id,
          values: { rooms: roomIds, roomUses: uses },
        });
      }
      plans.push({
        id: plan.id,
        title: text(plan.values.title) ?? "",
        onSale: text(plan.values.status) === "on_sale",
        roomIds,
        uses,
      });
    }
    return { result: "saved" as const, plans };
  },
});
