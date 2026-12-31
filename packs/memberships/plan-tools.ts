// The plans' tools (stage 151): what members see of the plans on sale and their prices, what staff
// see of every plan, saving a plan with its prices from the plan editor, and buying a plan paid
// once upfront. As in tools.ts, no rule is here: what a price comes to, whether it may be bought,
// the contract and the payment day are the host's (`subscription.quote`, `subscription.start`,
// `order.start`). A tool asks, and reports what the host answered.
import {
  defineTool,
  type ExtensionContext,
  LEAVING_EARLY,
  LEAVING_NOTICE_UNITS,
  needsIn,
  needsSchema,
  needsStored,
  OpsCallError,
  offerOut,
  offersOn,
  type PaidEvery,
  priceWords,
  promoCode,
  WHO_AWAY_MAX,
  WHO_CAN,
  whoFor,
  whoOut,
  z,
} from "@composable-os/sdk";
import {
  checkPausing,
  planPausing,
  planPausingOf,
  planPausingValues,
  pricePausing,
  pricePausingOf,
  pricePausingValues,
} from "./plan-pausing.ts";
import {
  agesFor,
  agesOut,
  atLocation,
  currency,
  forPersonInput,
  forWhom,
  id,
  type ListShape,
  limitsOf,
  limitsOut,
  list,
  locationNames,
  namedOut,
  num,
  oneOf,
  onSale,
  PLAN,
  type RecordShape,
  text,
  worksAt,
} from "./tools.ts";

const PRICE = "memberships.price";
const FEE = "memberships.fee";
const PAUSE_REASON = "memberships.pausereason";
const MEMBERSHIP = "memberships.membership";
const LIVE = ["trialing", "active", "past_due", "unpaid", "paused"];

/** The most plans one answer holds, and the most prices one plan has. */
const PLANS_MAX = 100;
const PRICES_MAX = 12;
/** The most joining fees one plan has: what the host charges at one start. */
const FEES_MAX = 10;

const unit = z.enum(["week", "month", "year", "once"]);
const lengthUnit = z.enum(["none", "weeks", "months", "payments"]);
type Unit = z.infer<typeof unit>;
type LengthUnit = z.infer<typeof lengthUnit>;
const showAs = z.enum(["weeks", "always", "never"]);

const priceTerms = z.object({
  amount: z.number().describe("In the major unit of `currency`"),
  unit: unit.describe("Paid by the week, month or year; `once`: paid upfront"),
  count: z.number().describe("Paid every this many of `unit`: 2 with week is every 2 weeks"),
  lengthUnit: lengthUnit.describe("What its length is counted in; `none`: no contract"),
  length: z.number().nullable().describe("How long it lasts, in `lengthUnit`"),
});
type PriceTerms = z.infer<typeof priceTerms>;

/** What happens when a price's length is over, beside the price it moves to (ADR 2211). */
const endTerms = {
  contract: z
    .boolean()
    .describe(
      "With a price it moves to: its length is a contract, not a short price to begin with",
    ),
  stops: z.boolean().describe("It stops by itself when its length is over"),
};

const priceOut = priceTerms.extend({
  id: z.string(),
  ...endTerms,
  next: priceTerms
    .nullable()
    .describe("The price it moves to by itself after its length; null: it keeps going at this one"),
  who: whoOut.describe("Who this price is for, beside who the plan is for"),
  offer: offerOut,
});

const termsOf = (p: RecordShape): PriceTerms => ({
  amount: num(p.values.amount) ?? 0,
  unit: oneOf<Unit>(p.values.unit, unit.options, "month"),
  count: num(p.values.count) ?? 1,
  lengthUnit: oneOf<LengthUnit>(p.values.lengthUnit, lengthUnit.options, "none"),
  length: num(p.values.length),
});

const endsOf = (p: RecordShape) => ({
  contract: p.values.contract === true,
  stops: p.values.stops === true,
});

/** Every price (or joining fee) as `read` shows them, by plan, in the order staff gave them. */
async function byPlan(
  ctx: ExtensionContext,
  object: typeof PRICE | typeof FEE,
  read: "public.list" | "record.list",
): Promise<Map<string, RecordShape[]>> {
  const all: RecordShape[] = [];
  let cursor: string | null | undefined;
  // Bounded: more than this many is no price list a person reads.
  for (let page = 0; page < 5; page += 1) {
    const got: ListShape = await ctx.ops.call<ListShape>(read, {
      object,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    all.push(...got.items);
    cursor = got.nextCursor;
    if (!cursor) break;
  }
  const by = new Map<string, RecordShape[]>();
  for (const p of all) {
    const plan = text(p.values.plan);
    if (!plan) continue;
    by.set(plan, [...(by.get(plan) ?? []), p]);
  }
  for (const prices of by.values()) {
    prices.sort(
      (a, b) =>
        (num(a.values.position) ?? 1000) - (num(b.values.position) ?? 1000) ||
        a.id.localeCompare(b.id),
    );
  }
  return by;
}

/** Plans in the order staff gave them, those with none after, by name. */
const inOrder = (plans: RecordShape[]) =>
  [...plans].sort(
    (a, b) =>
      (num(a.values.position) ?? 1001) - (num(b.values.position) ?? 1001) ||
      (text(a.values.title) ?? "").localeCompare(text(b.values.title) ?? ""),
  );

const perOf = (value: unknown) =>
  value === "month" ? ("month" as const) : value ? ("week" as const) : null;

/** What a price is called in a list of prices and on the record: "$64 every 2 weeks, 12 months". */
function priceTitle(price: PriceTerms, money: string | null): string {
  const every: PaidEvery | null =
    price.unit === "once" ? null : { interval: price.unit, count: price.count };
  const words = priceWords(price.amount, money, every);
  if (price.lengthUnit === "none" || !price.length) return words;
  const one = price.lengthUnit.slice(0, -1);
  return `${words}, ${price.length} ${price.length === 1 ? one : price.lengthUnit}`;
}

// --- What members see ----------------------------------------------------------------------------

export const plans = defineTool({
  description:
    "The membership plans on sale, in the business's order: each plan's title, group, a line on " +
    "what it gives, description, its prices (how much, in the major unit of `currency`, how often " +
    "it is paid, how long its contract is and the price it moves to after), classes per week or " +
    "month (null: unlimited), the class types, days and times it allows, and the days of its free " +
    "trial. Each says who it is for by age, and whether it is for the signed-in customer, or the " +
    "child of theirs named by personId; a plan and each price say who else they are for (`who`: " +
    "new people, people with proof), and a price the offer on it. A plan with no price here has one only the business can give: say to contact them. " +
    "What a price comes to for one person, today and after, is subscription.quote's; whether they " +
    "get the trial is the host's, when they subscribe (subscription.start). Read-only.",
  input: forPersonInput,
  output: z.object({
    plans: z.array(
      limitsOut.extend({
        id: z.string(),
        title: z.string().nullable(),
        summary: z.string().nullable(),
        description: z.string().nullable(),
        group: z.string().nullable().describe("The heading it stands under"),
        covers: z.array(z.string()).describe("classes, sessions; empty: classes"),
        uses: z.number().nullable().describe("Classes per period; null: unlimited"),
        per: z.enum(["week", "month"]).nullable(),
        trialDays: z.number().nullable(),
        includesOnline: z
          .boolean()
          .describe("Gives the online courses too, so it is bought on the website, not in the app"),
        comesWith: z
          .string()
          .nullable()
          .describe("What a new member is given free with it, in words; null: nothing"),
        showAs: showAs.describe("When to show a price as a week's worth"),
        prices: z.array(priceOut).describe("Empty: contact the business for the price"),
        ...agesOut,
        ...namedOut,
        who: whoOut,
      }),
    ),
    for: forWhom,
    currency,
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    const [page, prices] = await Promise.all([
      ctx.ops.call<ListShape>("public.list", { object: PLAN, limit: PLANS_MAX }),
      byPlan(ctx, PRICE, "public.list"),
    ]);
    const ids = page.items.map((p) => p.id);
    const priceIds = ids.flatMap((of) => (prices.get(of) ?? []).map((p) => p.id));
    const [who, whoPrice, offer] = await Promise.all([
      whoFor(ctx, PLAN, ids, input.personId),
      whoFor(ctx, PRICE, priceIds, input.personId),
      offersOn(ctx, PLAN, ids, input.personId, input.location),
    ]);
    const [here, priced] = await Promise.all([
      atLocation(ctx, PLAN, page.items, input),
      atLocation(ctx, PRICE, [...prices.values()].flat(), input),
    ]);
    const at = new Map(priced.items.map((p) => [p.id, p]));
    const [ages, named] = await Promise.all([
      agesFor(ctx, PLAN, here.items, input.personId),
      locationNames(ctx),
    ]);
    const now = Date.now();
    // Outside its dates a price is not shown; the host refuses it too.
    const onNow = (p: RecordShape) => {
      const from = text(p.values.saleFrom);
      const to = text(p.values.saleTo);
      return !(from && Date.parse(from) > now) && !(to && Date.parse(to) < now);
    };
    return {
      plans: inOrder(here.items).map((plan) => {
        const all = (prices.get(plan.id) ?? []).map((p) => at.get(p.id) ?? p);
        const byId = new Map(all.map((p) => [p.id, p]));
        const moves = (p: RecordShape) => text(p.values.next);
        return {
          ...onSale(plan),
          group: text(plan.values.group),
          covers: list(plan.values.covers),
          per: perOf(plan.values.per),
          trialDays: num(plan.values.trialDays),
          includesOnline: plan.values.includesOnline === true,
          comesWith: text(plan.values.comesWithWords),
          showAs: oneOf(plan.values.showAs, showAs.options, "weeks"),
          prices: all
            // One that moves to a price members cannot see is left out: they see both or neither.
            .filter((p) => onNow(p) && (!moves(p) || byId.has(moves(p) ?? "")))
            .map((p) => {
              const next = byId.get(moves(p) ?? "");
              return {
                id: p.id,
                ...termsOf(p),
                ...endsOf(p),
                next: next ? termsOf(next) : null,
                who: whoPrice(p.id),
                offer: offer(p.id),
              };
            }),
          ...ages.of(plan),
          ...named(plan.values),
          who: who(plan.id),
        };
      }),
      for: ages.person,
      currency: page.currency ?? null,
    };
  },
});

export const buyPlan = defineTool({
  description:
    "Start an order for a membership plan at a price paid once, upfront (a price whose unit is " +
    "`once`): it gives the membership from today for the price's length and then ends by itself, " +
    "with nothing charged again. Not for a price paid by the week, month or year: that is " +
    "subscription.start. A signed-in customer buys as themselves; a guest gives their email " +
    "address. Nothing is paid here: the buyer then calls order.checkout with the order's id (and " +
    "a guest's token). Amounts in the minor unit.",
  input: z.object({
    planId: id,
    priceId: id,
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
        "A guest only: their acceptances of what is due, passed on to the host as they are",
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
      lines: [{ object: PLAN, id: input.planId, quantity: 1, priceId: input.priceId }],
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

// --- Staff: the plan editor ----------------------------------------------------------------------

export const status = z.enum(["draft", "on_sale", "retired"]);
const payDay = z.enum(["joined", "shared"]);
const payFirst = z.enum(["days", "full"]);

export const age = z.number().int().min(0).max(120);
export const agesIn = z.enum(["years", "months"]);
export const needsOut = z.object({
  match: z.enum(["all", "any"]),
  under: z.number().nullable(),
  items: z.array(z.object({ of: z.string(), id: z.string(), upTo: z.string().optional() })),
});
const tooOld = z.enum(["move", "end", "ask"]);

/** Who can have a plan or a price, as the editor saves it (ADR 2300). */
export const whoTerms = {
  whoCan: z
    .array(z.enum(WHO_CAN))
    .max(WHO_CAN.length)
    .default([])
    .describe(
      "Who can have it, more than one: new (never a plan, a pass or a class), returning (away " +
        "whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). " +
        "Empty: anyone",
    ),
  whoAway: z.number().int().min(1).max(WHO_AWAY_MAX).nullable().default(null),
  whoPostcodes: z.string().trim().max(2000).nullable().default(null),
  whoProofs: z.array(id).max(50).default([]).describe("The kinds of proof taken; empty: any"),
  whoPlans: z.array(id).max(50).default([]).describe("On these plans; empty: any"),
};
const whoRead = {
  whoCan: z.array(z.enum(WHO_CAN)),
  whoAway: z.number().nullable(),
  whoPostcodes: z.string().nullable(),
  whoProofs: z.array(z.string()),
  whoPlans: z.array(z.string()),
};
const whoOf = (v: Record<string, unknown>) => ({
  whoCan: list(v.whoCan).filter((w): w is (typeof WHO_CAN)[number] =>
    (WHO_CAN as readonly string[]).includes(w),
  ),
  whoAway: num(v.whoAway),
  whoPostcodes: text(v.whoPostcodes),
  whoProofs: list(v.whoProofs),
  whoPlans: list(v.whoPlans),
});

const noticeUnit = z.enum(LEAVING_NOTICE_UNITS);
const leaveEarly = z.enum(LEAVING_EARLY);
/** The most reasons a plan lists, as the host reads them. */
const REASONS_MAX = 10;

/** What leaving takes (stage 161), as a plan holds it. */
const leavingFields = {
  noticeCount: z
    .number()
    .int()
    .min(0)
    .max(366)
    .nullable()
    .default(null)
    .describe("How much notice a member gives, in `noticeUnit`; null or 0: none"),
  noticeUnit: noticeUnit
    .nullable()
    .default(null)
    .describe("payments: that many more payments after they say so"),
  leaveEarly: leaveEarly
    .nullable()
    .default(null)
    .describe(
      "Leaving during a contract: staff (only staff can end it), amount (a set fee), share (a " +
        "percentage of what is left to pay), free. Null: nothing is asked",
    ),
  leaveAmount: z
    .number()
    .min(0)
    .max(1_000_000)
    .nullable()
    .default(null)
    .describe("With amount, in the major unit, for every price without its own"),
  leaveShare: z.number().int().min(1).max(100).nullable().default(null).describe("In percent"),
  leaveReasons: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(60)
        .regex(/^[^,\n]+$/),
    )
    .max(REASONS_MAX)
    .default([])
    .describe("Reasons that make leaving free once staff agree: Medical, Moving away"),
};

/** The host reads them from one text, with commas between. */
const reasonsIn = (value: unknown): string[] =>
  (text(value) ?? "")
    .split(/[,\n]/)
    .map((reason) => reason.trim())
    .filter(Boolean);

/** The switch for notice and leaving fees, and the cooling-off days (this pack's own settings). */
async function leavingSettings(
  ctx: ExtensionContext,
): Promise<{ on: boolean; coolingOffDays: number }> {
  const { items } = await ctx.ops.call<{
    items: { extension: string; values: Record<string, unknown> }[];
  }>("extensionSettings.list", { extension: "memberships" });
  const values = items.find((i) => i.extension === "memberships")?.values ?? {};
  return { on: values.leavingOn === true, coolingOffDays: num(values.coolingOffDays) ?? 0 };
}

/** What a plan is, beside its prices: as the editor reads it and saves it. */
const planFields = {
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(300).nullable().default(null).describe("What it gives, in a line"),
  description: z.string().trim().max(5000).nullable().default(null),
  group: z.string().trim().max(60).nullable().default(null).describe("The heading it stands under"),
  covers: z
    .array(z.enum(["classes", "sessions"]))
    .max(2)
    .default([])
    .describe("What it pays for: classes, one-to-one sessions; empty: classes"),
  uses: z
    .number()
    .int()
    .min(1)
    .max(1000)
    .nullable()
    .default(null)
    .describe("Classes per period; null: unlimited"),
  per: z.enum(["week", "month"]).default("week"),
  classTypes: z.array(id).max(200).default([]).describe("Class type ids; empty: every class type"),
  services: z.array(id).max(200).default([]).describe("One-to-one services; empty: every one"),
  sessionUses: z
    .number()
    .int()
    .min(1)
    .max(100)
    .nullable()
    .default(null)
    .describe("How many of its classes one one-to-one session takes; null: as the service says"),
  makeUps: z.boolean().default(true).describe("Its missed classes can be made up, where given"),
  includesOnline: z.boolean().default(false).describe("Gives every online course too"),
  comesWith: z
    .array(id)
    .max(10)
    .default([])
    .describe("Pass type ids given free to a new member as they join, each once for a person"),
  comesWithThing: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .default(null)
    .describe("Something handed to a new member (a T-shirt): staff get a task to do it"),
  trialDays: z.number().int().min(0).max(90).nullable().default(null),
  payDay: payDay.nullable().default(null).describe("Its own payment day; null: the business's"),
  payWeekday: z
    .enum(["1", "2", "3", "4", "5", "6", "7"])
    .nullable()
    .default(null)
    .describe("With payDay shared: 1 Monday to 7 Sunday, for prices paid by the week"),
  payDate: z
    .number()
    .int()
    .min(1)
    .max(28)
    .nullable()
    .default(null)
    .describe("With payDay shared: the date, for prices paid by the month or year"),
  payFirst: payFirst.nullable().default(null),
  showAs: showAs.default("weeks").describe("When members see a price as a week's worth"),
  agesFrom: age.nullable().default(null).describe("The youngest it is for; null: no youngest"),
  agesTo: age.nullable().default(null).describe("The oldest it is for, included; null: no oldest"),
  agesIn: agesIn.default("years").describe("What both ages are in; months for little ones"),
  ...leavingFields,
  pausing: planPausing
    .nullable()
    .default(null)
    .describe("What pausing takes, for people who join from now on. Null: only staff pause it"),
  worksAt: worksAt
    .optional()
    .describe("Where it works; left out, as it is (a new plan: every location)"),
  locations: z.array(id).max(100).optional().describe("With `chosen`: the locations it works at"),
  ...whoTerms,
  tooOld: tooOld
    .nullable()
    .default(null)
    .describe(
      "On the birthday that makes someone too old for it: move them to tooOldPlan at " +
        "tooOldPrice, end it, or ask the family; null: as Settings, Ages and families, says",
    ),
  tooOldPlan: id.nullable().default(null).describe("With move: the plan they move to"),
  tooOldPrice: id.nullable().default(null).describe("With move: that plan's price"),
  needs: needsSchema
    .nullable()
    .optional()
    .describe("A level or a skill somebody has first; null: nothing. Left out, it stays"),
};

/** A price's own amount at one location, in place of the usual one (stage 168). */
const amountAt = z.object({
  location: id,
  amount: z.number().min(0).max(1_000_000).describe("In the major unit"),
});

const staffPrice = priceTerms.extend({
  id: z.string(),
  at: z.array(amountAt).describe("The locations where it is not the usual amount"),
  nextId: z.string().nullable().describe("The plan's price it moves to after its length"),
  ...endTerms,
  leaveAmount: z.number().nullable().describe("Its own leaving fee; null: the plan's"),
  pausing: pricePausing,
  shown: z.boolean().describe("Members see it; false: only staff"),
  ...whoRead,
  whoAfterId: z
    .string()
    .nullable()
    .describe("The plan's price they move to once it is not theirs; null: the usual one"),
  saleFrom: z.string().nullable(),
  saleTo: z.string().nullable(),
});

interface AmountsAt {
  items: {
    of: { object?: string; id?: string };
    field: string;
    location: string;
    value: unknown;
  }[];
}
/** Each price's and joining fee's own amounts at locations, by its id. */
async function amountsAt(ctx: ExtensionContext): Promise<Map<string, z.infer<typeof amountAt>[]>> {
  const { items } = await ctx.ops.call<AmountsAt>("location.values.list", {});
  const by = new Map<string, z.infer<typeof amountAt>[]>();
  for (const v of items) {
    const amount = num(v.value);
    if (v.of.object !== PRICE && v.of.object !== FEE) continue;
    if (!v.of.id || v.field !== "amount" || amount === null) continue;
    by.set(v.of.id, [...(by.get(v.of.id) ?? []), { location: v.location, amount }]);
  }
  return by;
}

/** Keeps the amounts something has at locations; nothing given, they stay as they are. */
async function saveAt(
  ctx: ExtensionContext,
  of: { object: string; id: string },
  wanted: z.infer<typeof amountAt>[] | undefined,
  held: Map<string, z.infer<typeof amountAt>[]>,
): Promise<void> {
  if (!wanted) return;
  const was = new Map((held.get(of.id) ?? []).map((a) => [a.location, a.amount]));
  const now = new Map(wanted.map((a) => [a.location, a.amount]));
  for (const location of new Set([...was.keys(), ...now.keys()])) {
    const amount = now.get(location) ?? null;
    if (amount === (was.get(location) ?? null)) continue;
    await ctx.ops.call("location.values.set", { of, field: "amount", location, value: amount });
  }
}

const staffFee = z.object({
  id: z.string(),
  name: z.string(),
  amount: z.number().describe("In the major unit of `currency`"),
  at: z.array(amountAt).describe("The locations where it is not the usual amount"),
  priceId: z.string().nullable().describe("The one price it is charged with; null: every price"),
  kept: z.boolean().describe("Not given back when a member leaves in the cooling-off days"),
});

export const staffPlans = defineTool({
  description:
    "For staff: every membership plan, on sale, draft or no longer sold, in the business's order, " +
    "with what it includes, its payment day, every price (hidden ones too), its joining fees, what " +
    "leaving takes (counted only while `leaving.on`, for people who join then) and " +
    "how many people hold it now. Prices are in the major unit of `currency`. Read-only.",
  input: z.object({}),
  output: z.object({
    plans: z.array(
      z.object({
        id: z.string(),
        status,
        members: z.number().describe("Memberships to it that have not ended"),
        title: z.string(),
        summary: z.string().nullable(),
        description: z.string().nullable(),
        group: z.string().nullable(),
        covers: z.array(z.string()),
        uses: z.number().nullable(),
        per: z.enum(["week", "month"]),
        classTypes: z.array(z.string()),
        services: z.array(z.string()),
        sessionUses: z.number().nullable(),
        makeUps: z.boolean(),
        includesOnline: z.boolean(),
        comesWith: z.array(z.string()).describe("Pass type ids given free to a new member"),
        comesWithThing: z.string().nullable().describe("Something staff hand to a new member"),
        trialDays: z.number().nullable(),
        payDay: payDay.nullable(),
        payWeekday: z.string().nullable(),
        payDate: z.number().nullable(),
        payFirst: payFirst.nullable(),
        showAs,
        agesFrom: z.number().nullable(),
        agesTo: z.number().nullable(),
        agesIn,
        noticeCount: z.number().nullable(),
        noticeUnit: noticeUnit.nullable(),
        leaveEarly: leaveEarly.nullable(),
        leaveAmount: z.number().nullable(),
        leaveShare: z.number().nullable(),
        leaveReasons: z.array(z.string()),
        pausing: planPausing.nullable().describe("What pausing takes; null: only staff pause it"),
        worksAt,
        locations: z.array(z.string()),
        ...whoRead,
        tooOld: tooOld.nullable(),
        tooOldPlan: z.string().nullable(),
        tooOldPrice: z.string().nullable(),
        needs: needsOut.nullable().describe("A level or a skill somebody has first; null: nothing"),
        prices: z.array(staffPrice),
        fees: z.array(staffFee).describe("Taken once, with the first payment"),
      }),
    ),
    locations: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("Where a plan can work; empty while the business has one location"),
    currency,
    leaving: z.object({
      on: z.boolean().describe("Notice and leaving fees are switched on in the settings"),
      coolingOffDays: z.number(),
    }),
    pauseReasons: z
      .array(z.string())
      .describe("The special reasons to pause for, outside any plan's limits"),
  }),
  risk: "read",
  async handler(_input, ctx) {
    const [page, prices, fees, groups, settings, shown, own, leaving, reasons] = await Promise.all([
      ctx.ops.call<ListShape>("record.list", { object: PLAN, limit: PLANS_MAX }),
      byPlan(ctx, PRICE, "record.list"),
      byPlan(ctx, FEE, "record.list"),
      ctx.ops.call<{ groups: { value: string | null; count: number }[] }>("record.groups", {
        object: MEMBERSHIP,
        groupBy: "plan",
        filter: { field: "status", op: "in", value: LIVE },
      }),
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
      ctx.ops.call<{ items: { id: string; name: string }[] }>("location.shown", {}),
      amountsAt(ctx),
      leavingSettings(ctx),
      ctx.ops.call<ListShape>("record.list", { object: PAUSE_REASON, limit: 100 }),
    ]);
    const members = new Map(groups.groups.map((g) => [g.value, g.count]));
    return {
      plans: inOrder(page.items).map((plan) => {
        const v = plan.values;
        return {
          id: plan.id,
          status: oneOf(v.status, status.options, "draft"),
          members: members.get(plan.id) ?? 0,
          title: text(v.title) ?? "",
          summary: text(v.summary),
          description: text(v.description),
          group: text(v.group),
          covers: list(v.covers),
          uses: num(v.uses),
          per: perOf(v.per) ?? "week",
          classTypes: limitsOf(v).classTypes,
          worksAt: limitsOf(v).worksAt,
          locations: limitsOf(v).locations,
          services: list(v.services),
          sessionUses: num(v.sessionUses),
          makeUps: v.makeUps !== false,
          includesOnline: v.includesOnline === true,
          comesWith: list(v.comesWith),
          comesWithThing: text(v.comesWithThing),
          trialDays: num(v.trialDays),
          payDay: payDay.nullable().catch(null).parse(text(v.payDay)),
          payWeekday: text(v.payWeekday),
          payDate: num(v.payDate),
          payFirst: payFirst.nullable().catch(null).parse(text(v.payFirst)),
          showAs: oneOf(v.showAs, showAs.options, "weeks"),
          agesFrom: num(v.agesFrom),
          agesTo: num(v.agesTo),
          agesIn: oneOf(v.agesIn, agesIn.options, "years"),
          noticeCount: num(v.noticeCount),
          noticeUnit: noticeUnit.nullable().catch(null).parse(text(v.noticeUnit)),
          leaveEarly: leaveEarly.nullable().catch(null).parse(text(v.leaveEarly)),
          leaveAmount: num(v.leaveAmount),
          leaveShare: num(v.leaveShare),
          leaveReasons: reasonsIn(v.leaveReasons),
          pausing: planPausingOf(v),
          ...whoOf(v),
          tooOld: tooOld.nullable().catch(null).parse(text(v.tooOld)),
          tooOldPlan: text(v.tooOldPlan),
          tooOldPrice: text(v.tooOldPrice),
          needs: needsIn(v.needs),
          prices: (prices.get(plan.id) ?? []).map((p) => ({
            id: p.id,
            ...termsOf(p),
            at: own.get(p.id) ?? [],
            nextId: text(p.values.next),
            ...endsOf(p),
            leaveAmount: num(p.values.leaveAmount),
            pausing: pricePausingOf(p.values),
            shown: p.values.shown !== "hidden",
            ...whoOf(p.values),
            whoAfterId: text(p.values.whoAfter),
            saleFrom: text(p.values.saleFrom),
            saleTo: text(p.values.saleTo),
          })),
          fees: (fees.get(plan.id) ?? []).map((f) => ({
            id: f.id,
            name: text(f.values.name) ?? "",
            amount: num(f.values.amount) ?? 0,
            at: own.get(f.id) ?? [],
            priceId: text(f.values.price),
            kept: f.values.kept === true,
          })),
        };
      }),
      locations: shown.items.length > 1 ? shown.items.map((l) => ({ id: l.id, name: l.name })) : [],
      currency: settings.currency,
      leaving,
      pauseReasons: inOrder(reasons.items).map((r) => text(r.values.name) ?? ""),
    };
  },
});

export const refuse = (message: string, details: Record<string, unknown>): never => {
  throw new OpsCallError("invalid_input", message, details);
};

/** What the editors show beside "locals"; the host holds the same when someone buys. */
export const noPostcodes = (
  who: { whoCan: string[]; whoPostcodes: string | null },
  more: object,
) => {
  if (who.whoCan.includes("locals") && !who.whoPostcodes) {
    refuse("Say which postcodes are local", { rule: "postcodes", ...more });
  }
};

/** Whether someone taking this price agrees to stay its length, as the host reads it (ADR 2211). */
const hasContract = (price: {
  unit: Unit;
  length: number | null;
  next: number | null;
  contract: boolean;
}) => price.unit !== "once" && !!price.length && (price.next === null || price.contract);

/** "Free assessment, Guest pass and a gym T-shirt": what comes with a plan, as members read it. */
async function comesWithWords(
  ctx: ExtensionContext,
  passTypes: readonly string[],
  thing: string | null,
): Promise<string | null> {
  const names: string[] = [];
  for (const passType of passTypes) {
    const { values } = await ctx.ops.call<RecordShape>("record.get", {
      object: "memberships.passtype",
      id: passType,
    });
    const title = text(values.title);
    if (title) names.push(title);
  }
  if (thing) names.push(thing);
  const last = names.pop();
  if (!last) return null;
  return names.length ? `${names.join(", ")} and ${last}` : last;
}

export const savePlan = defineTool({
  description:
    "For staff: save a membership plan with all of its prices and joining fees, a new one or one " +
    "there is. Give the whole plan: a field left out is emptied, and a price or a fee left out is " +
    "removed. A joining fee is taken once, with the first payment, and never from someone moving " +
    "between plans; one with `price` goes with that price only. Changing or " +
    "removing a price changes nothing for people who joined at it: they keep what they agreed to. " +
    "Each price says how much, how often (every 2 weeks: week and 2; once: paid upfront for its " +
    "length), its contract (12 months; none), and, by its place in the list, the price it moves " +
    "to by itself after. `status` on_sale puts the plan on sale, last, once every price is saved; " +
    "draft keeps it to staff; retired stops selling it. A price that is not shown is sold by staff " +
    "only, and a plan showing none says to contact the business. Notice and what leaving during a " +
    "contract costs are asked only of people who join while the business has them switched on; " +
    "then a plan with a contract needs `leaveEarly` to go on sale. `pausing` says who pauses a " +
    "membership and what it takes, for people who join from now on. For a person with the " +
    "memberships:plans permission; anyone else's waits for a person to approve. Returns the plan's id.",
  input: z.object({
    planId: id.optional().describe("The plan to change; left out, a new plan"),
    ...planFields,
    status: status.default("draft"),
    prices: z
      .array(
        z.object({
          id: id.optional().describe("One of the plan's prices to change; left out, a new price"),
          amount: z.number().min(0).max(1_000_000).describe("In the major unit; 0 is a price"),
          unit,
          count: z.number().int().min(1).max(52).default(1),
          lengthUnit: lengthUnit.default("none"),
          length: z.number().int().min(1).max(520).nullable().default(null),
          next: z
            .number()
            .int()
            .min(0)
            .nullable()
            .default(null)
            .describe("The place in this list (from 0) of the price it moves to; null: none"),
          contract: z
            .boolean()
            .default(false)
            .describe("With `next`: members agree to stay its length. Without: they always do"),
          stops: z.boolean().default(false).describe("It stops by itself when its length is over"),
          leaveAmount: z
            .number()
            .min(0)
            .max(1_000_000)
            .nullable()
            .default(null)
            .describe("Its own leaving fee, with leaveEarly amount; null: the plan's"),
          pausing: pricePausing.optional().describe("Left out: as the plan says"),
          shown: z.boolean().default(true),
          at: z
            .array(amountAt)
            .max(100)
            .optional()
            .describe(
              "The locations where it is another amount; left out, those stay as they are. " +
                "People pay the price of their home location",
            ),
          ...whoTerms,
          whoAfter: z
            .number()
            .int()
            .min(0)
            .nullable()
            .default(null)
            .describe(
              "The place in this list of the price they move to once this one is not theirs; " +
                "null: the plan's usual one",
            ),
        }),
      )
      .max(PRICES_MAX),
    fees: z
      .array(
        z.object({
          id: id.optional().describe("One of the plan's fees to change; left out, a new fee"),
          name: z.string().trim().min(1).max(60).describe("What members see: Joining fee, Key"),
          amount: z.number().positive().max(100_000).describe("In the major unit"),
          at: z
            .array(amountAt.extend({ amount: z.number().positive().max(100_000) }))
            .max(100)
            .optional()
            .describe("Every location with an amount of its own; left out, they stay as they are"),
          price: z
            .number()
            .int()
            .min(0)
            .nullable()
            .default(null)
            .describe("The place in `prices` (from 0) of the only price it goes with; null: all"),
          kept: z
            .boolean()
            .default(false)
            .describe("Not given back when a member leaves in the cooling-off days"),
        }),
      )
      .max(FEES_MAX)
      .default([])
      .describe("Joining fees, in the order members see them"),
  }),
  output: z.object({ planId: z.string(), status, priceIds: z.array(z.string()) }),
  risk: "write",
  // A plan, who it is for and its prices are a person's act (ADR 0552): an assistant or an automation
  // may ask, and the whole save waits for a person instead of stopping part way through its prices.
  personApproves: true,
  permission: "memberships:plans",
  async handler(input, ctx) {
    const { planId, status: wanted, prices, fees, ...fields } = input;
    noPostcodes(fields, { field: "whoPostcodes" });
    prices.forEach((price, at) => {
      noPostcodes(price, { price: at });
      if (price.whoAfter !== null) {
        const after = prices[price.whoAfter];
        if (!after || price.whoAfter === at || after.whoCan.length || after.unit === "once") {
          refuse("They move to one of the plan's prices that is for anyone and goes on", {
            rule: "who_after",
            price: at,
          });
        }
      }
      if (price.lengthUnit !== "none" && !price.length) {
        refuse("Say how long this price lasts", { rule: "length", price: at });
      }
      if (
        price.unit === "once" &&
        (price.amount === 0 || !/^(weeks|months)$/.test(price.lengthUnit))
      ) {
        refuse("A price paid upfront needs an amount and a length in weeks or months", {
          rule: "once",
          price: at,
        });
      }
      if (price.stops && (price.next !== null || !price.length)) {
        refuse("A price that stops needs a length, and does not move to another", {
          rule: "stops",
          price: at,
        });
      }
      if (price.next === null) return;
      const next = prices[price.next];
      if (!next || price.next === at || next.next !== null) {
        refuse("A price moves to another of the plan's prices, which does not move again", {
          rule: "next",
          price: at,
        });
      } else if (price.lengthUnit === "none" || price.unit === "once" || next.unit === "once") {
        refuse("Only a price with a length, paid again and again, moves to another", {
          rule: "next",
          price: at,
        });
      } else if (price.shown && !next.shown) {
        refuse("Members must see the price it moves to as well", {
          rule: "next_hidden",
          price: at,
        });
      }
    });
    fees.forEach((fee, at) => {
      if (fee.price !== null && !prices[fee.price]) {
        refuse("A joining fee goes with one of the plan's prices, or all of them", {
          rule: "fee_price",
          fee: at,
        });
      }
    });
    if (fields.agesFrom !== null && fields.agesTo !== null && fields.agesFrom > fields.agesTo) {
      refuse("The oldest age can't be under the youngest", { rule: "ages", field: "agesTo" });
    }
    if (fields.worksAt === "chosen" && !fields.locations?.length) {
      refuse("Choose where the plan works", { rule: "locations", field: "locations" });
    }
    if (fields.tooOld === "move" && (!fields.tooOldPlan || fields.tooOldPlan === planId)) {
      refuse("Choose the plan they move to", { rule: "too_old_plan", field: "tooOldPlan" });
    }
    if (wanted === "on_sale" && prices.length === 0) {
      refuse("Add a price first", { rule: "no_price" });
    }
    if (fields.leaveEarly === "share" && fields.leaveShare === null) {
      refuse("Say what share of what is left leaving early costs", { rule: "leave_share" });
    }
    if (wanted === "on_sale" && fields.leaveEarly === "amount") {
      prices.forEach((price, at) => {
        if (hasContract(price) && !(price.leaveAmount ?? fields.leaveAmount)) {
          refuse("Add the amount leaving early costs", { rule: "leave_amount", price: at });
        }
      });
    }
    const pausings = prices.map((price) => price.pausing ?? pricePausing.parse({}));
    checkPausing(fields.pausing, pausings);
    const ownOf = (object: typeof PRICE | typeof FEE): Promise<ListShape> =>
      planId
        ? ctx.ops.call<ListShape>("record.list", {
            object,
            filter: { field: "plan", op: "eq", value: planId },
            limit: 200,
          })
        : Promise.resolve({ items: [] } as ListShape);
    const [settings, before, held, heldFees, leaving] = await Promise.all([
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
      planId
        ? ctx.ops.call<RecordShape>("record.get", { object: PLAN, id: planId })
        : Promise.resolve(null),
      ownOf(PRICE),
      ownOf(FEE),
      leavingSettings(ctx),
    ]);
    // Asked for only once it counts: a business that has it off keeps selling as it did.
    if (
      wanted === "on_sale" &&
      leaving.on &&
      fields.leaveEarly === null &&
      prices.some(hasContract)
    ) {
      refuse("Choose what leaving early costs before this plan goes on sale", {
        rule: "leave_early",
      });
    }
    const own = new Set(held.items.map((p) => p.id));
    prices.forEach((price, at) => {
      if (price.id && !own.has(price.id)) {
        refuse("That price is not one of this plan's", { rule: "not_its_price", price: at });
      }
    });
    const ownAt = [...prices, ...fees].some((one) => one.at) ? await amountsAt(ctx) : new Map();
    const ownFees = new Set(heldFees.items.map((f) => f.id));
    fees.forEach((fee, at) => {
      if (fee.id && !ownFees.has(fee.id)) {
        refuse("That joining fee is not one of this plan's", { rule: "not_its_fee", fee: at });
      }
    });
    const words = await comesWithWords(ctx, fields.comesWith, fields.comesWithThing);
    // Off sale first, on sale last: nobody can join a plan whose prices are half saved.
    const { needs, pausing, ...terms } = fields;
    const values = {
      ...terms,
      ...planPausingValues(pausing),
      noticeUnit: fields.noticeCount ? (fields.noticeUnit ?? "days") : null,
      noticeCount: fields.noticeCount || null,
      leaveAmount: fields.leaveEarly === "amount" ? fields.leaveAmount : null,
      leaveShare: fields.leaveEarly === "share" ? fields.leaveShare : null,
      leaveReasons: fields.leaveReasons.join(", ") || null,
      comesWithThing: fields.comesWithThing || null,
      comesWithWords: words,
      ...(needs === undefined ? {} : { needs: needsStored(needs) }),
      // Only a chosen list has locations: an old one never comes back with it.
      ...(fields.worksAt && fields.worksAt !== "chosen" ? { locations: null } : {}),
      ...(fields.payDay === "shared" ? {} : { payWeekday: null, payDate: null, payFirst: null }),
      ...(fields.tooOld === "move" ? {} : { tooOldPlan: null, tooOldPrice: null }),
    };
    const nowOnSale = before?.values.status === "on_sale";
    let savedId = planId;
    if (savedId) {
      await ctx.ops.call("record.update", {
        object: PLAN,
        id: savedId,
        values: { ...values, ...(wanted === "on_sale" ? {} : { status: wanted }) },
      });
    } else {
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: PLAN,
        values: { ...values, status: "draft" },
      });
      savedId = made.id;
    }
    // A price another moves to is saved before the one that moves to it: first those that move to
    // none, then those for anyone, then those only for some people.
    const priceIds: string[] = prices.map(() => "");
    const turn = (at: number) =>
      Number((prices[at]?.whoCan.length ?? 0) > 0) * 2 + Number(prices[at]?.next !== null);
    const order = prices.map((_, at) => at).sort((a, b) => turn(a) - turn(b));
    for (const at of order) {
      const price = prices[at];
      if (!price) continue;
      const terms: PriceTerms = {
        amount: price.amount,
        unit: price.unit,
        count: price.unit === "once" ? 1 : price.count,
        lengthUnit: price.lengthUnit,
        length: price.lengthUnit === "none" ? null : price.length,
      };
      const row = {
        title: priceTitle(terms, settings.currency),
        ...terms,
        next: price.next === null ? null : priceIds[price.next],
        contract: price.next !== null && price.contract,
        stops: price.unit !== "once" && price.stops,
        leaveAmount: price.leaveAmount,
        ...pricePausingValues(pausings[at] ?? pricePausing.parse({})),
        position: at,
        shown: price.shown ? "shown" : "hidden",
        whoCan: price.whoCan,
        whoAway: price.whoAway,
        whoPostcodes: price.whoPostcodes,
        whoProofs: price.whoProofs,
        whoPlans: price.whoPlans,
        whoAfter: price.whoAfter === null ? null : priceIds[price.whoAfter],
      };
      if (price.id) {
        await ctx.ops.call("record.update", { object: PRICE, id: price.id, values: row });
        priceIds[at] = price.id;
      } else {
        const made = await ctx.ops.call<RecordShape>("record.create", {
          object: PRICE,
          values: { ...row, plan: savedId },
        });
        priceIds[at] = made.id;
      }
      await saveAt(ctx, { object: PRICE, id: priceIds[at] ?? "" }, price.at, ownAt);
    }
    const feeIds: string[] = [];
    for (const [at, fee] of fees.entries()) {
      const row = {
        name: fee.name,
        amount: fee.amount,
        price: fee.price === null ? null : priceIds[fee.price],
        kept: fee.kept,
        position: at,
      };
      if (fee.id) {
        await ctx.ops.call("record.update", { object: FEE, id: fee.id, values: row });
        feeIds.push(fee.id);
      } else {
        const made = await ctx.ops.call<RecordShape>("record.create", {
          object: FEE,
          values: { ...row, plan: savedId },
        });
        feeIds.push(made.id);
      }
      await saveAt(ctx, { object: FEE, id: feeIds[at] ?? "" }, fee.at, ownAt);
    }
    for (const gone of heldFees.items) {
      if (!feeIds.includes(gone.id)) {
        await ctx.ops.call("record.delete", { object: FEE, id: gone.id });
      }
    }
    for (const gone of held.items) {
      if (!priceIds.includes(gone.id)) {
        await ctx.ops.call("record.delete", { object: PRICE, id: gone.id });
      }
    }
    if (wanted === "on_sale" && !nowOnSale) {
      await ctx.ops.call("record.update", {
        object: PLAN,
        id: savedId,
        values: { status: "on_sale" },
      });
    }
    return { planId: savedId, status: wanted, priceIds };
  },
});
