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
  OpsCallError,
  type PaidEvery,
  priceWords,
  z,
} from "@composable-os/sdk";
import {
  agesFor,
  agesOut,
  currency,
  forPersonInput,
  forWhom,
  id,
  type ListShape,
  limitsOf,
  limitsOut,
  list,
  num,
  onSale,
  PLAN,
  type RecordShape,
  text,
} from "./tools.ts";

const PRICE = "memberships.price";
const FEE = "memberships.fee";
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
});

const oneOf = <T extends string>(value: unknown, of: readonly T[], or: T): T =>
  of.includes(value as T) ? (value as T) : or;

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
    "child of theirs named by personId. A plan with no price here has one only the business can give: say to contact them. " +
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
        showAs: showAs.describe("When to show a price as a week's worth"),
        prices: z.array(priceOut).describe("Empty: contact the business for the price"),
        ...agesOut,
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
    const ages = await agesFor(ctx, PLAN, page.items, input.personId);
    const now = Date.now();
    // Outside its dates a price is not shown; the host refuses it too.
    const onNow = (p: RecordShape) => {
      const from = text(p.values.saleFrom);
      const to = text(p.values.saleTo);
      return !(from && Date.parse(from) > now) && !(to && Date.parse(to) < now);
    };
    return {
      plans: inOrder(page.items).map((plan) => {
        const all = prices.get(plan.id) ?? [];
        const byId = new Map(all.map((p) => [p.id, p]));
        const moves = (p: RecordShape) => text(p.values.next);
        return {
          ...onSale(plan),
          group: text(plan.values.group),
          covers: list(plan.values.covers),
          per: perOf(plan.values.per),
          trialDays: num(plan.values.trialDays),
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
              };
            }),
          ...ages.of(plan),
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
    email: z.string().trim().max(320).optional().describe("A guest's email address"),
    agreements: z
      .array(z.record(z.string(), z.unknown()))
      .max(20)
      .optional()
      .describe(
        "A guest only: their acceptances of what is due, passed on to the host as they are",
      ),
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
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.agreements === undefined ? {} : { agreements: input.agreements }),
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

const status = z.enum(["draft", "on_sale", "retired"]);
const payDay = z.enum(["joined", "shared"]);
const payFirst = z.enum(["days", "full"]);

const age = z.number().int().min(0).max(120);
const agesIn = z.enum(["years", "months"]);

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
  includesOnline: z.boolean().default(false).describe("Gives every online course too"),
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
};

const staffPrice = priceTerms.extend({
  id: z.string(),
  nextId: z.string().nullable().describe("The plan's price it moves to after its length"),
  ...endTerms,
  leaveAmount: z.number().nullable().describe("Its own leaving fee; null: the plan's"),
  shown: z.boolean().describe("Members see it; false: only staff"),
  saleFrom: z.string().nullable(),
  saleTo: z.string().nullable(),
});

const staffFee = z.object({
  id: z.string(),
  name: z.string(),
  amount: z.number().describe("In the major unit of `currency`"),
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
        includesOnline: z.boolean(),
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
        prices: z.array(staffPrice),
        fees: z.array(staffFee).describe("Taken once, with the first payment"),
      }),
    ),
    currency,
    leaving: z.object({
      on: z.boolean().describe("Notice and leaving fees are switched on in the settings"),
      coolingOffDays: z.number(),
    }),
  }),
  risk: "read",
  async handler(_input, ctx) {
    const [page, prices, fees, groups, settings, leaving] = await Promise.all([
      ctx.ops.call<ListShape>("record.list", { object: PLAN, limit: PLANS_MAX }),
      byPlan(ctx, PRICE, "record.list"),
      byPlan(ctx, FEE, "record.list"),
      ctx.ops.call<{ groups: { value: string | null; count: number }[] }>("record.groups", {
        object: MEMBERSHIP,
        groupBy: "plan",
        filter: { field: "status", op: "in", value: LIVE },
      }),
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
      leavingSettings(ctx),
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
          services: list(v.services),
          includesOnline: v.includesOnline === true,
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
          prices: (prices.get(plan.id) ?? []).map((p) => ({
            id: p.id,
            ...termsOf(p),
            nextId: text(p.values.next),
            ...endsOf(p),
            leaveAmount: num(p.values.leaveAmount),
            shown: p.values.shown !== "hidden",
            saleFrom: text(p.values.saleFrom),
            saleTo: text(p.values.saleTo),
          })),
          fees: (fees.get(plan.id) ?? []).map((f) => ({
            id: f.id,
            name: text(f.values.name) ?? "",
            amount: num(f.values.amount) ?? 0,
            priceId: text(f.values.price),
            kept: f.values.kept === true,
          })),
        };
      }),
      currency: settings.currency,
      leaving,
    };
  },
});

const refuse = (message: string, details: Record<string, unknown>): never => {
  throw new OpsCallError("invalid_input", message, details);
};

/** Whether someone taking this price agrees to stay its length, as the host reads it (ADR 2211). */
const hasContract = (price: {
  unit: Unit;
  length: number | null;
  next: number | null;
  contract: boolean;
}) => price.unit !== "once" && !!price.length && (price.next === null || price.contract);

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
    "then a plan with a contract needs `leaveEarly` to go on sale. For a person with the " +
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
          shown: z.boolean().default(true),
        }),
      )
      .max(PRICES_MAX),
    fees: z
      .array(
        z.object({
          id: id.optional().describe("One of the plan's fees to change; left out, a new fee"),
          name: z.string().trim().min(1).max(60).describe("What members see: Joining fee, Key"),
          amount: z.number().positive().max(100_000).describe("In the major unit"),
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
    // What the editor shows beside the price; the host holds the same when someone joins.
    prices.forEach((price, at) => {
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
    const ownFees = new Set(heldFees.items.map((f) => f.id));
    fees.forEach((fee, at) => {
      if (fee.id && !ownFees.has(fee.id)) {
        refuse("That joining fee is not one of this plan's", { rule: "not_its_fee", fee: at });
      }
    });
    // Off sale first, on sale last: nobody can join a plan whose prices are half saved.
    const values = {
      ...fields,
      noticeUnit: fields.noticeCount ? (fields.noticeUnit ?? "days") : null,
      noticeCount: fields.noticeCount || null,
      leaveAmount: fields.leaveEarly === "amount" ? fields.leaveAmount : null,
      leaveShare: fields.leaveEarly === "share" ? fields.leaveShare : null,
      leaveReasons: fields.leaveReasons.join(", ") || null,
      ...(fields.payDay === "shared" ? {} : { payWeekday: null, payDate: null, payFirst: null }),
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
    // A price another moves to is saved before the one that moves to it.
    const priceIds: string[] = prices.map(() => "");
    const order = prices
      .map((_, at) => at)
      .sort((a, b) => Number(prices[a]?.next !== null) - Number(prices[b]?.next !== null));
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
        position: at,
        shown: price.shown ? "shown" : "hidden",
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
