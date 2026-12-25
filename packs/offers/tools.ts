// The Offers pack's staff tools (stage 34, step 5). They become operations x.offers.<tool>, run in
// the sandbox, and reach the host only through ctx.ops. None of them holds a rule: what an order is
// charged, who qualifies, the limits and the one answer to a buyer are all the host's (ADR 0693).
// A tool writes a discount's terms or moves it, and reports what the host answered.
//
// Who may do what:
//   - anyone on the staff, the assistant included, reads discounts and drafts one (`draftDiscount`):
//     a draft applies to nobody;
//   - making one live, pausing it, ending it and changing its terms are a person's, with
//     `offers:manage` (`personApproves`: the assistant may ask, and its call waits for a person);
//   - `saveOffer` is the offer editor's: the whole offer at once, on sale or kept as a draft;
//   - single-use codes are made by a person at the screen (`generateCodes`, `humanOnly`): they are
//     shown once, in that answer only, and kept as their hash (ADR 0699). An approved call shows its
//     answer to nobody, so an assistant cannot ask for codes: it drafts the discount and says so.
import {
  CODE_MIN_LENGTH,
  codeHash,
  DISCOUNT_PAYMENTS_MAX,
  defineTool,
  type ExtensionContext,
  foldCode,
  OpsCallError,
  randomCodes,
  WHO_AWAY_MAX,
  WHO_CAN,
  z,
} from "@composable-os/sdk";

export const DISCOUNT = "offers.discount";
export const CODE = "offers.code";

/** What a discount may cover: the objects the shipped packs sell, one at a time. */
export const SOLD_OBJECTS = [
  { value: "bookings.booking", label: "Drop-in classes" },
  { value: "ticketing.tickettype", label: "Event tickets" },
  // A plan's payments, not an order's lines (stage 170, ADR 2302).
  { value: "memberships.plan", label: "Memberships" },
  { value: "memberships.passtype", label: "Class passes" },
  { value: "courses.course", label: "Courses" },
  { value: "courses.bundle", label: "Course bundles" },
  { value: "shop.variant", label: "Shop goods" },
] as const;

/** Who a discount is for, as the host's `discount.who` knows them (DISCOUNT_WHO in the SDK). */
export const DISCOUNT_WHO_OPTIONS = [
  { value: "anyone", label: "Anyone, guests included" },
  { value: "signed_in", label: "Signed-in customers" },
  { value: "members", label: "{Term:customers} (a live membership)" },
  { value: "new_customers", label: "New customers" },
  { value: "organisation", label: "People of an organisation" },
  { value: "tag", label: "People with a tag" },
] as const;

export const DISCOUNT_STATES = [
  { value: "draft", label: "Draft" },
  { value: "active", label: "Live" },
  { value: "paused", label: "Paused" },
  { value: "ended", label: "Ended" },
] as const;

/** The most single-use codes one call makes, and how many are written per host call. */
export const BATCH_MAX = 500;
export const WRITE_CHUNK = 50;
/** The most codes one call of voidCodes switches off. */
export const VOID_MAX = 200;

/** A record as record.get and record.list return it. */
export interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
}

const id = z.string().min(1).max(64);
const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);
const many = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return value === null || value === undefined || value === "" ? [] : [String(value)];
};

const whoValues = DISCOUNT_WHO_OPTIONS.map((o) => o.value) as [string, ...string[]];
type Sold = (typeof SOLD_OBJECTS)[number]["value"];
const soldValues = SOLD_OBJECTS.map((o) => o.value) as [Sold, ...Sold[]];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a day, YYYY-MM-DD");

/** A discount's terms, as a tool takes them. Every bound is also the field's, kept by the host. */
const terms = {
  note: z.string().max(2000).describe("Why it exists, for staff"),
  kind: z
    .enum(["percent", "amount", "price", "free"])
    .describe(
      "percent: a percentage off; amount: money off the order, or off each payment of a " +
        "membership; price: a set price each; free: something given with it (gift, giftPass)",
    ),
  percent: z.number().min(1).max(100).describe("For percent: 1 to 100"),
  amount: z
    .number()
    .min(0)
    .describe(
      "For amount: the money off, in the currency's major unit; for price: what each costs",
    ),
  automatic: z
    .boolean()
    .describe("True: applies by itself with no code (a member's price, a customer rate)"),
  code: z
    .string()
    .max(64)
    .describe(
      `A shared promo code anyone may type, at least ${CODE_MIN_LENGTH} letters or digits ` +
        "(the host keeps it in capitals without spaces and refuses one another discount has)",
    ),
  who: z.enum(whoValues).describe("Who it is for. Anything but anyone needs a signed-in buyer"),
  organisations: z.array(id).max(50).describe("Organisation ids, for who = organisation"),
  tag: z.string().max(80).describe("The tag, for who = tag"),
  appliesTo: z
    .array(z.enum(soldValues))
    .max(SOLD_OBJECTS.length)
    .describe("What it covers (drop-ins, tickets, passes, courses, goods). Empty: everything"),
  from: day.describe("First day it applies, in the business's time zone"),
  until: day.describe("Last day it applies, in the business's time zone"),
  totalUses: z.number().int().min(1).describe("Most orders in total"),
  perPerson: z.number().int().min(1).describe("Most orders per person"),
  minSpend: z.number().min(0).describe("Least the covered lines must cost"),
  payments: z
    .number()
    .int()
    .min(1)
    .max(DISCOUNT_PAYMENTS_MAX)
    .describe(
      "On a membership: the first so many payments. Left out: every payment, for as long as it is " +
        "theirs; with a code, the first",
    ),
  second: z.number().min(1).max(100).describe("For families: % off the second child's plan"),
  third: z.number().min(1).max(100).describe("% off the third child's; left out: the second's"),
  later: z.number().min(1).max(100).describe("% off every later child's; left out: the third's"),
  gift: z.string().trim().max(120).describe("For free: what they get, as they read it"),
  giftPass: id.describe("For free: the pass type they are given when they pay (Memberships)"),
  plans: z
    .array(id)
    .max(50)
    .describe("Only these membership plans; leave memberships.plan out of appliesTo with it"),
  whoCan: z
    .array(z.enum(WHO_CAN))
    .max(WHO_CAN.length)
    .describe(
      "Who can have it, more than one: new (never a plan, a pass or a class), returning (away " +
        "whoAway months), locals (whoPostcodes), proof (whoProofs), families, members (whoPlans). " +
        "Empty: anyone",
    ),
  whoAway: z.number().int().min(1).max(WHO_AWAY_MAX).describe("For returning: months away"),
  whoPostcodes: z.string().max(2000).describe("For locals: postcodes with commas between"),
  whoProofs: z.array(id).max(50).describe("For proof: the kinds taken. Empty: any"),
  whoPlans: z.array(id).max(50).describe("For members: on these plans. Empty: any"),
  agesFrom: z.number().int().min(0).max(120).describe("The youngest it is for"),
  agesTo: z.number().int().min(0).max(120).describe("The oldest it is for, included"),
  agesIn: z.enum(["years", "months"]).describe("What the ages are in"),
};

/** The fields a part adds with Memberships: written only where they are. */
const WITH_MEMBERSHIPS = ["plans", "giftPass", "whoPlans"] as const;

const discountOut = z.object({
  id: z.string(),
  name: z.string().nullable(),
  state: z.string().nullable(),
  kind: z.string().nullable(),
  percent: z.number().nullable(),
  amount: z.number().nullable(),
  automatic: z.boolean(),
  code: z.string().nullable().describe("The shared promo code, if it has one"),
  who: z.string().nullable(),
  appliesTo: z.array(z.string()),
  from: z.string().nullable(),
  until: z.string().nullable(),
  totalUses: z.number().nullable(),
  perPerson: z.number().nullable(),
  minSpend: z.number().nullable(),
  note: z.string().nullable(),
  organisations: z.array(z.string()),
  tag: z.string().nullable(),
  payments: z.number().nullable().describe("Of a membership's first payments; null: every one"),
  second: z.number().nullable(),
  third: z.number().nullable(),
  later: z.number().nullable(),
  gift: z.string().nullable(),
  giftPass: z.string().nullable(),
  plans: z.array(z.string()).describe("Only these membership plans; empty: as appliesTo says"),
  whoCan: z.array(z.string()).describe("Who can have it; empty: anyone"),
  whoAway: z.number().nullable(),
  whoPostcodes: z.string().nullable(),
  whoProofs: z.array(z.string()),
  whoPlans: z.array(z.string()),
  agesFrom: z.number().nullable(),
  agesTo: z.number().nullable(),
  agesIn: z.enum(["years", "months"]),
});

function discountShape(row: HostRecord): z.infer<typeof discountOut> {
  const v = row.values;
  return {
    id: row.id,
    name: text(v.name),
    state: text(v.state),
    kind: text(v.kind),
    percent: num(v.percent),
    amount: num(v.amount),
    automatic: v.automatic === true || v.automatic === 1,
    code: text(v.code),
    who: text(v.who),
    appliesTo: many(v.appliesTo),
    from: text(v.from),
    until: text(v.until),
    totalUses: num(v.totalUses),
    perPerson: num(v.perPerson),
    minSpend: num(v.minSpend),
    note: text(v.note),
    organisations: many(v.organisations),
    tag: text(v.tag),
    payments: num(v.payments),
    second: num(v.second),
    third: num(v.third),
    later: num(v.later),
    gift: text(v.gift),
    giftPass: text(v.giftPass),
    plans: many(v.plans),
    whoCan: many(v.whoCan),
    whoAway: num(v.whoAway),
    whoPostcodes: text(v.whoPostcodes),
    whoProofs: many(v.whoProofs),
    whoPlans: many(v.whoPlans),
    agesFrom: num(v.agesFrom),
    agesTo: num(v.agesTo),
    agesIn: v.agesIn === "months" ? "months" : "years",
  };
}

const getDiscount = (ctx: ExtensionContext, discountId: string) =>
  ctx.ops.call<HostRecord>("record.get", { object: DISCOUNT, id: discountId });

/** Who started the call, for the record (a staff caller's name). */
const callerName = (ctx: ExtensionContext): string | null =>
  ctx.caller && "name" in ctx.caller && typeof ctx.caller.name === "string"
    ? ctx.caller.name
    : null;

// --- Reading -------------------------------------------------------------------------------------

const listRow = discountOut.extend({
  used: z.number().describe("Orders and memberships paid with it"),
  held: z.number().describe("Unpaid ones holding a use of it"),
  given: z.number().describe("Money it took off what was paid, in the currency's minor unit"),
  paidAfter: z
    .number()
    .describe(
      "What the people who used it have paid since, beside that purchase, less refunds, in the " +
        "minor unit",
    ),
});

export const DISCOUNTS_LIMIT = 100;

/** Who paid for each use of an offer, and when they first had it: a parent, for a child's plan. */
const PAYERS =
  "SELECT u.discount_id AS discount_id, coalesce(s.payer_person_id, u.person_id) AS person_id, " +
  "min(u.created_at) AS first_at FROM rec_discount_use u " +
  "LEFT JOIN rec_subscription s ON s.id = u.subscription_id " +
  "WHERE u.state = 'used' GROUP BY u.discount_id, coalesce(s.payer_person_id, u.person_id)";

/** An order the offer itself was on: that order, or the first payment of that membership. */
const ITS_OWN =
  "SELECT 1 FROM rec_discount_use v WHERE v.discount_id = p.discount_id AND v.state = 'used' " +
  "AND (v.order_id = o.id OR (v.subscription_id = o.subscription_id AND NOT EXISTS (SELECT 1 " +
  "FROM rec_order e WHERE e.subscription_id = o.subscription_id AND e.created_at < o.created_at)))";

export const discounts = defineTool({
  description:
    "The business's offers (promo codes, members' prices, offers on memberships and passes): " +
    "their terms, who can have each, state (draft, active = live, paused, ended), how often each " +
    "was used, what it took off and what the people who used it have paid since (in minor units, " +
    "cents). Use state to narrow it ('which codes are live?'). " +
    "Never shows single-use codes (they are kept as their hash). Read-only.",
  input: z.object({
    state: z.enum(["draft", "active", "paused", "ended"]).optional(),
    automatic: z.boolean().optional().describe("Only prices that apply by themselves, or not"),
  }),
  output: z.object({
    discounts: z.array(listRow),
    truncated: z.boolean(),
    currency: z.string().nullable().describe("What the amounts are in; null: not chosen yet"),
    sold: z.array(z.enum(soldValues)).describe("What this business has for an offer to be on"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const filters = [
      ...(input.state ? [{ field: "state", op: "eq", value: input.state }] : []),
      ...(input.automatic ? [{ field: "automatic", op: "eq", value: true }] : []),
    ];
    const [page, settings, schema] = await Promise.all([
      ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object: DISCOUNT,
        ...(filters.length ? { filter: { and: filters } } : {}),
        sort: { field: "name", direction: "asc" },
        limit: DISCOUNTS_LIMIT + 1,
      }),
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
      ctx.ops.call<{ objects: { name: string }[] }>("schema.objects", {}),
    ]);
    const has = new Set(schema.objects.map((o) => o.name));
    const rows = page.items
      .map(discountShape)
      .filter((d) => input.automatic !== false || !d.automatic);
    const sql = (query: string) =>
      ctx.ops.call<{ rows: Record<string, unknown>[] }>("query.sql", { sql: query, params: [] });
    const [uses, after] = rows.length
      ? await Promise.all([
          sql(
            "SELECT u.discount_id AS id, " +
              "sum(CASE WHEN u.state = 'used' THEN 1 ELSE 0 END) AS used, " +
              "sum(CASE WHEN u.state = 'held' THEN 1 ELSE 0 END) AS held, " +
              "coalesce(sum(CASE WHEN u.state = 'used' THEN u.amount END), 0) AS given " +
              "FROM rec_discount_use u GROUP BY u.discount_id",
          ),
          sql(
            "SELECT p.discount_id AS id, sum(o.paid - o.refunded) AS paid " +
              `FROM (${PAYERS}) p JOIN rec_order o ON o.person_id = p.person_id ` +
              `AND o.created_at >= p.first_at WHERE NOT EXISTS (${ITS_OWN}) GROUP BY p.discount_id`,
          ),
        ])
      : [{ rows: [] }, { rows: [] }];
    const byId = (found: Record<string, unknown>[]) => new Map(found.map((r) => [String(r.id), r]));
    const [counts, paid] = [byId(uses.rows), byId(after.rows)];
    return {
      truncated: page.items.length > DISCOUNTS_LIMIT,
      currency: settings.currency,
      sold: soldValues.filter((name) => has.has(name)),
      discounts: rows.slice(0, DISCOUNTS_LIMIT).map((d) => ({
        ...d,
        used: Number(counts.get(d.id)?.used ?? 0),
        held: Number(counts.get(d.id)?.held ?? 0),
        given: Number(counts.get(d.id)?.given ?? 0),
        paidAfter: Number(paid.get(d.id)?.paid ?? 0),
      })),
    };
  },
});

const batchRow = z.object({
  batch: z.string().nullable(),
  made: z.number(),
  working: z.number().describe("Codes not voided"),
  used: z.number().describe("Codes used on at least one paid order"),
  usesPerCode: z.number().nullable(),
  madeBy: z.string().nullable(),
  madeAt: z.string().nullable(),
});

export const codeBatches = defineTool({
  description:
    "The batches of single-use codes made for one discount: how many were made, how many still " +
    "work and how many were used, who made them and when. Never the codes themselves, which " +
    "were shown once to the person who made them. Read-only.",
  input: z.object({ discountId: id }),
  output: z.object({ batches: z.array(batchRow) }),
  risk: "read",
  async handler(input, ctx) {
    const result = await ctx.ops.call<{ rows: Record<string, unknown>[] }>("query.sql", {
      sql:
        "SELECT c.batch AS batch, count(*) AS made, " +
        "sum(CASE WHEN c.active = TRUE THEN 1 ELSE 0 END) AS working, " +
        "sum(CASE WHEN EXISTS (SELECT 1 FROM rec_discount_use u WHERE u.code_id = c.id " +
        "AND u.state = 'used') THEN 1 ELSE 0 END) AS used, " +
        "max(c.uses) AS uses, max(c.made_by) AS made_by, min(c.created_at) AS made_at " +
        "FROM rec_x_offers_code c WHERE c.discount = ? GROUP BY c.batch " +
        "ORDER BY made_at DESC LIMIT 100",
      params: [input.discountId],
    });
    return {
      batches: result.rows.map((r) => ({
        batch: text(r.batch),
        made: Number(r.made ?? 0),
        working: Number(r.working ?? 0),
        used: Number(r.used ?? 0),
        usesPerCode: num(r.uses),
        madeBy: text(r.made_by),
        madeAt: text(r.made_at),
      })),
    };
  },
});

// --- Drafting and changing -----------------------------------------------------------------------

const opened = z.object({ object: z.string(), id: z.string() });

export const draftDiscount = defineTool({
  description:
    "Draft an offer: a promo code for a campaign (code = a word such as JANUARY26), a member's " +
    "price (automatic = true, who = members, kind = price or percent, appliesTo = what it " +
    "covers), an offer on memberships (appliesTo memberships.plan, or plans, with payments for " +
    "the first few), a family discount (whoCan families, with second, third and later), something " +
    "free with a purchase (kind free), a customer rate (automatic, who = organisation with " +
    "organisations) or one " +
    "for single-use codes (no code; a person then makes a batch). whoCan says who can have it. It is made as a draft and " +
    "applies to nobody until a person makes it live with activateDiscount. The host refuses a " +
    "code shorter than 6 characters or one another discount has. Returns the draft.",
  input: z.object({
    name: z.string().trim().min(1).max(120),
    kind: terms.kind,
    percent: terms.percent.optional(),
    amount: terms.amount.optional(),
    automatic: terms.automatic.optional(),
    code: terms.code.optional(),
    who: terms.who.optional(),
    organisations: terms.organisations.optional(),
    tag: terms.tag.optional(),
    appliesTo: terms.appliesTo.optional(),
    from: terms.from.optional(),
    until: terms.until.optional(),
    totalUses: terms.totalUses.optional(),
    perPerson: terms.perPerson.optional(),
    minSpend: terms.minSpend.optional(),
    note: terms.note.optional(),
    payments: terms.payments.optional(),
    second: terms.second.optional(),
    third: terms.third.optional(),
    later: terms.later.optional(),
    gift: terms.gift.optional(),
    giftPass: terms.giftPass.optional(),
    plans: terms.plans.optional(),
    whoCan: terms.whoCan.optional(),
    whoAway: terms.whoAway.optional(),
    whoPostcodes: terms.whoPostcodes.optional(),
    whoProofs: terms.whoProofs.optional(),
    whoPlans: terms.whoPlans.optional(),
    agesFrom: terms.agesFrom.optional(),
    agesTo: terms.agesTo.optional(),
    agesIn: terms.agesIn.optional(),
  }),
  output: discountOut.extend({ open: opened }),
  risk: "write",
  permission: "offers:manage",
  async handler(input, ctx) {
    // Made in the initial state, draft: the host refuses any other for anyone but itself.
    const { id: discountId } = await ctx.ops.call<{ id: string }>("record.create", {
      object: DISCOUNT,
      values: input,
    });
    const row = await getDiscount(ctx, discountId);
    return { ...discountShape(row), open: { object: DISCOUNT, id: discountId } };
  },
});

/** Every term but the name, each one that may be cleared: what a change and the editor share. */
const nullable = <T extends z.ZodType>(schema: T) => schema.nullable().optional();

const clearable = {
  percent: nullable(terms.percent),
  amount: nullable(terms.amount),
  code: nullable(terms.code),
  organisations: nullable(terms.organisations),
  tag: nullable(terms.tag),
  appliesTo: nullable(terms.appliesTo),
  from: nullable(terms.from),
  until: nullable(terms.until),
  totalUses: nullable(terms.totalUses),
  perPerson: nullable(terms.perPerson),
  minSpend: nullable(terms.minSpend),
  note: nullable(terms.note),
  payments: nullable(terms.payments),
  second: nullable(terms.second),
  third: nullable(terms.third),
  later: nullable(terms.later),
  gift: nullable(terms.gift),
  giftPass: nullable(terms.giftPass),
  plans: nullable(terms.plans),
  whoCan: nullable(terms.whoCan),
  whoAway: nullable(terms.whoAway),
  whoPostcodes: nullable(terms.whoPostcodes),
  whoProofs: nullable(terms.whoProofs),
  whoPlans: nullable(terms.whoPlans),
  agesFrom: nullable(terms.agesFrom),
  agesTo: nullable(terms.agesTo),
  agesIn: nullable(terms.agesIn),
};

export const changeDiscount = defineTool({
  description:
    "Change a discount's terms: what is off, what it covers, who it is for, its dates, limits " +
    "or its shared promo code (null clears one). Not its state: use activateDiscount, " +
    "pauseDiscount or endDiscount. A change to a live discount changes what buyers are charged " +
    "from the next order, so a person makes it: the assistant's call waits for a person. Orders " +
    "already started keep the deal they were priced with. Returns the discount.",
  input: z.object({
    discountId: id,
    name: z.string().trim().min(1).max(120).optional(),
    kind: terms.kind.optional(),
    automatic: terms.automatic.optional(),
    who: terms.who.optional(),
    ...clearable,
  }),
  output: discountOut,
  risk: "write",
  permission: "offers:manage",
  personApproves: true,
  async handler(input, ctx) {
    const { discountId, ...values } = input;
    if (Object.keys(values).length === 0) {
      throw new OpsCallError("invalid_input", "Say what to change", { field: "discountId" });
    }
    await ctx.ops.call("record.update", { object: DISCOUNT, id: discountId, values });
    return discountShape(await getDiscount(ctx, discountId));
  },
});

// --- Making live, pausing, ending ----------------------------------------------------------------

/**
 * What a discount lacks to ever apply, in words for the person making it live, or null. The host
 * takes nothing off for a discount without the value its kind needs, and nobody qualifies for one
 * for an organisation or a tag that names none: live, it would refuse every buyer with the one
 * answer, and nobody would know why. Only what is missing: every rule of pricing stays the host's.
 */
function lacks(values: Record<string, unknown>): { field: string; message: string } | null {
  const kind = text(values.kind);
  const percent = num(values.percent);
  const amount = num(values.amount);
  const then = "Add one, then make it live.";
  const steps = [values.second, values.third, values.later].some((v) => (num(v) ?? 0) > 0);
  const on = many(values.appliesTo);
  const onPlans = on.includes("memberships.plan") || many(values.plans).length > 0;
  if (kind === "free" && !text(values.gift)?.trim() && !text(values.giftPass)) {
    return {
      field: "gift",
      message: "This offer gives something free but doesn't say what. Say what they get.",
    };
  }
  if (kind === "percent" && percent === 100 && onPlans && !num(values.payments)) {
    return {
      field: "payments",
      message:
        "This offer would make every payment of a membership free. Say how many payments it is for.",
    };
  }
  const whoCan = many(values.whoCan);
  if (whoCan.includes("locals") && !text(values.whoPostcodes)?.trim()) {
    return {
      field: "whoPostcodes",
      message: "This offer is for locals but has no postcode, so nobody would get it. Add one.",
    };
  }
  if (steps && !onPlans) {
    return {
      field: "appliesTo",
      message: "A family discount is on memberships. Add them to what this offer is on.",
    };
  }
  if (kind === "percent" && !steps && !(percent !== null && percent > 0)) {
    return {
      field: "percent",
      message: `This discount has no percentage, so it would take nothing off. ${then}`,
    };
  }
  if (kind === "amount" && !(amount !== null && amount > 0)) {
    return {
      field: "amount",
      message: `This discount has no amount, so it would take nothing off. ${then}`,
    };
  }
  if (kind === "price" && amount === null) {
    return {
      field: "amount",
      message: `This discount has no set price, so it would take nothing off. ${then}`,
    };
  }
  const who = text(values.who);
  if (who === "organisation" && many(values.organisations).length === 0) {
    return {
      field: "organisations",
      message:
        "This discount is for an organisation's people but names no organisation, so nobody " +
        `would get it. ${then}`,
    };
  }
  if (who === "tag" && !text(values.tag)?.trim()) {
    return {
      field: "tag",
      message: `This discount is for people with a tag but names no tag, so nobody would get it. ${then}`,
    };
  }
  const first = text(values.from)?.slice(0, 10);
  const last = text(values.until)?.slice(0, 10);
  if (first && last && last < first) {
    return {
      field: "until",
      message:
        "This discount's last day is before its first, so it would never apply. Change its " +
        "dates, then make it live.",
    };
  }
  return null;
}

/** `values` with the fields Memberships adds left out where they are not there to write. */
function present(values: Record<string, unknown>, held: Record<string, unknown> | null) {
  const out: Record<string, unknown> = { ...values };
  for (const name of WITH_MEMBERSHIPS) {
    const empty = out[name] == null || many(out[name]).length === 0;
    if (empty && !(held && Object.hasOwn(held, name))) delete out[name];
  }
  return out;
}

const refuseLacking = (lacking: { field: string; message: string }): never => {
  throw new OpsCallError("invalid_input", lacking.message, {
    field: lacking.field,
    reason: "never_applies",
  });
};

/** Moves a discount from its current state (ADR 0437: of two moves at once, one goes through). */
async function move(ctx: ExtensionContext, discountId: string, to: string) {
  const row = await getDiscount(ctx, discountId);
  const from = text(row.values.state);
  if (from === to) return discountShape(row);
  if (to === "active") {
    const lacking = lacks(row.values);
    if (lacking) refuseLacking(lacking);
  }
  // The host refuses a move the object does not declare (from ended, say), in its own words.
  await ctx.ops.call("record.update", {
    object: DISCOUNT,
    id: discountId,
    values: { state: to },
    ...(from ? { from } : {}),
  });
  return discountShape(await getDiscount(ctx, discountId));
}

export const saveOffer = defineTool({
  description:
    "Save a whole offer from the offer editor, a new one or one there is: what they get, on what, " +
    "who can have it, when, and how it is taken. A term left out is emptied; who it was for under " +
    "the older `who` stays unless given. `live` true puts it on sale, or keeps it on sale; false " +
    "leaves its state as it is (a new one is a draft). An offer that could never apply is not put " +
    "on sale, and the answer says what it lacks. What people already bought stays as it was. For a " +
    "person with offers:manage; the assistant's call waits for one. Returns the offer.",
  input: z.object({
    offerId: id.optional().describe("The offer to change; left out, a new one"),
    name: z.string().trim().min(1).max(120),
    kind: terms.kind,
    automatic: terms.automatic.default(true),
    who: terms.who.optional(),
    ...clearable,
    live: z.boolean().default(false),
  }),
  output: discountOut,
  risk: "write",
  permission: "offers:manage",
  personApproves: true,
  async handler(input, ctx) {
    const { offerId, live, ...given } = input;
    const held = offerId ? await getDiscount(ctx, offerId) : null;
    if (held?.values.state === "ended") {
      throw new OpsCallError("invalid_input", "This offer has ended. Make a new one instead.", {
        field: "offerId",
        reason: "ended",
      });
    }
    // The whole offer: a term left out is emptied. The organisations and the tag go with the older
    // `who`, which the editor does not change.
    const values: Record<string, unknown> = {
      ...Object.fromEntries(
        Object.keys(clearable)
          .filter((name) => name !== "organisations" && name !== "tag")
          .map((name) => [name, null]),
      ),
      ...given,
    };
    const onSale = live || held?.values.state === "active";
    if (onSale) {
      const lacking = lacks({ ...held?.values, ...values });
      if (lacking) refuseLacking(lacking);
    }
    const saved = present(values, held?.values ?? null);
    let savedId = offerId;
    if (savedId) {
      await ctx.ops.call("record.update", { object: DISCOUNT, id: savedId, values: saved });
    } else {
      const made = await ctx.ops.call<{ id: string }>("record.create", {
        object: DISCOUNT,
        values: saved,
      });
      savedId = made.id;
    }
    return live ? move(ctx, savedId, "active") : discountShape(await getDiscount(ctx, savedId));
  },
});

const moveInput = z.object({ discountId: id });

export const activateDiscount = defineTool({
  description:
    "Make a draft or paused discount live: from now on the host applies it to every order it " +
    "covers (by its code, or by itself for a member's price). A person's decision with " +
    "offers:manage: the assistant may ask, and its call waits for a person to approve. Check " +
    "the terms first with discounts. Returns the discount.",
  input: moveInput,
  output: discountOut,
  risk: "write",
  permission: "offers:manage",
  personApproves: true,
  recordAction: {
    object: DISCOUNT,
    label: "Make live",
    idInput: "discountId",
    confirm: "Make this discount live? The host applies it to orders from now on.",
    hideWhen: { field: "state", values: ["active", "ended"] },
  },
  handler: (input, ctx) => move(ctx, input.discountId, "active"),
});

export const pauseDiscount = defineTool({
  description:
    "Pause a live discount: it applies to no new order until it is made live again. Orders " +
    "already started keep their deal. A person's decision with offers:manage (the assistant's " +
    "call waits for a person). Returns the discount.",
  input: moveInput,
  output: discountOut,
  risk: "write",
  permission: "offers:manage",
  personApproves: true,
  recordAction: {
    object: DISCOUNT,
    label: "Pause",
    idInput: "discountId",
    confirm: "Pause this discount? New orders will not get it until it is live again.",
    hideWhen: { field: "state", values: ["draft", "paused", "ended"] },
  },
  handler: (input, ctx) => move(ctx, input.discountId, "paused"),
});

export const endDiscount = defineTool({
  description:
    "End a discount for good: it applies to no new order and cannot be made live again (draft " +
    "a new one instead). Orders already started keep their deal; its codes stop working. A " +
    "person's decision with offers:manage (the assistant's call waits for a person). Returns the " +
    "discount.",
  input: moveInput,
  output: discountOut,
  risk: "destructive",
  permission: "offers:manage",
  personApproves: true,
  recordAction: {
    object: DISCOUNT,
    label: "End",
    idInput: "discountId",
    confirm: "End this discount for good? It cannot be made live again.",
    hideWhen: { field: "state", values: ["ended"] },
  },
  handler: (input, ctx) => move(ctx, input.discountId, "ended"),
});

// --- Single-use codes ----------------------------------------------------------------------------

/** A batch's default name: when it was made. */
const batchName = (at: Date) => `Batch ${at.toISOString().slice(0, 16).replace("T", " ")}`;

/** The most names tried for a batch made without one. */
const BATCH_NAMES_TRIED = 50;

/**
 * A name no batch of this discount has, for a batch made without one. Two batches made in the
 * same minute would otherwise share a name and be one batch from then on: counted together, and
 * voided together by voidBatch.
 */
async function freeBatchName(ctx: ExtensionContext, discountId: string, at: Date) {
  const base = batchName(at);
  for (let n = 1; n <= BATCH_NAMES_TRIED; n++) {
    const name = n === 1 ? base : `${base} (${n})`;
    const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: CODE,
      filter: {
        and: [
          { field: "discount", op: "eq", value: discountId },
          { field: "batch", op: "eq", value: name },
        ],
      },
      limit: 1,
      fields: ["batch"],
    });
    if (!page.items.length) return name;
  }
  throw new OpsCallError(
    "conflict",
    "Too many batches were made for this discount in the last minute. Name this one, or try " +
      "again in a minute.",
    { discountId, field: "batch" },
  );
}

/** The codes among `codes` whose records exist (a write that failed after it committed). */
async function written(ctx: ExtensionContext, discountId: string, codes: readonly string[]) {
  const hashes = await Promise.all(codes.map((c) => codeHash(c)));
  const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
    object: CODE,
    filter: {
      and: [
        { field: "discount", op: "eq", value: discountId },
        { field: "word", op: "in", value: hashes },
      ],
    },
    limit: WRITE_CHUNK,
    fields: ["word"],
  });
  const found = new Set(page.items.map((r) => String(r.values.word)));
  return codes.filter((_, i) => found.has(hashes[i] as string));
}

export const generateCodes = defineTool({
  description:
    `Make a batch of up to ${BATCH_MAX} random single-use codes for a discount, each good for ` +
    "usesPerCode orders (1 by default), and show them once, in this answer, to export or send. " +
    "The host keeps only each code's hash, so they cannot be shown again: keep the list. A " +
    "person only, with offers:manage, at the discount's page; the assistant cannot make codes. " +
    "Not for an ended discount. The discount still applies only once it is live. If the batch " +
    "stops part way, the answer says so and holds every code that was made.",
  input: z.object({
    discountId: id,
    count: z.coerce.number().int().min(1).max(BATCH_MAX).default(50),
    usesPerCode: z.coerce.number().int().min(1).max(1000).default(1),
    batch: z.string().trim().min(1).max(60).optional().describe("A name for the batch"),
  }),
  output: z.object({
    discountId: z.string(),
    batch: z.string(),
    made: z.number(),
    complete: z.boolean().describe("False: the batch stopped part way; see problem"),
    problem: z.string().nullable(),
    codes: z.array(z.string()).describe("The codes, shown once: the host keeps only their hash"),
  }),
  risk: "bulk-write",
  permission: "offers:manage",
  humanOnly: true,
  // Shown once: never in the audit log, an approval's stored result or a replayed reply (ADR 0628).
  redactResult: ["codes"],
  recordAction: {
    object: DISCOUNT,
    label: "Make single-use codes",
    idInput: "discountId",
    ask: {
      input: "count",
      label: "How many",
      options: [
        { value: "10", label: "10 codes" },
        { value: "50", label: "50 codes" },
        { value: "100", label: "100 codes" },
        { value: "500", label: "500 codes" },
      ],
    },
    hideWhen: { field: "state", values: ["ended"] },
  },
  async handler(input, ctx) {
    // The discount is read first: an unknown id is refused before any code is made, and an ended
    // one too (its codes would never work, and nobody would know why).
    const discount = await getDiscount(ctx, input.discountId);
    if (discount.values.state === "ended") {
      throw new OpsCallError(
        "invalid_input",
        "This discount has ended: its codes would never work. Draft a new discount for them.",
        { field: "discountId", reason: "ended" },
      );
    }
    const batch = input.batch ?? (await freeBatchName(ctx, input.discountId, new Date()));
    const madeBy = callerName(ctx);
    const codes = randomCodes(input.count);
    const made: string[] = [];
    let problem: string | null = null;
    // In chunks (record.createMany, all or none each), so a batch of hundreds stays within what
    // one host call writes. A chunk refused because a code was taken (80 random bits: it does not
    // happen, but a unique index says so) is made again once with new codes.
    for (let start = 0; start < codes.length && problem === null; start += WRITE_CHUNK) {
      let chunk = codes.slice(start, start + WRITE_CHUNK);
      for (let attempt = 0; ; attempt++) {
        const records = await Promise.all(
          chunk.map(async (code, i) => ({
            label: `${batch} #${String(start + i + 1).padStart(4, "0")}`,
            discount: input.discountId,
            batch,
            word: await codeHash(code),
            uses: input.usesPerCode,
            active: true,
            ...(madeBy ? { madeBy } : {}),
          })),
        );
        try {
          await ctx.ops.call("record.createMany", { object: CODE, records });
          made.push(...chunk);
          break;
        } catch (error) {
          const taken =
            error instanceof OpsCallError &&
            error.code === "conflict" &&
            attempt === 0 &&
            JSON.stringify(error.details ?? {}).includes("code_taken");
          if (taken) {
            chunk = randomCodes(chunk.length);
            continue;
          }
          // A write can fail after the database kept it (a call that timed out on the way back):
          // the codes it made are given to the person with the rest, never left unheld.
          const kept = await written(ctx, input.discountId, chunk).catch(() => []);
          made.push(...kept);
          const why = error instanceof Error ? error.message : "the host refused it";
          problem = `Stopped after ${made.length} codes: ${why}`;
          break;
        }
      }
    }
    if (!made.length && problem) {
      throw new OpsCallError("conflict", problem, { discountId: input.discountId });
    }
    return {
      discountId: input.discountId,
      batch,
      made: made.length,
      complete: problem === null,
      problem,
      codes: made,
    };
  },
});

/** Switches off the working codes of a discount matching `filters`: at most VOID_MAX a call. */
async function voidMatching(ctx: ExtensionContext, discountId: string, filters: unknown[]) {
  const where = {
    and: [
      { field: "discount", op: "eq", value: discountId },
      { field: "active", op: "eq", value: true },
      ...filters,
    ],
  };
  let voided = 0;
  while (voided < VOID_MAX) {
    const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: CODE,
      filter: where,
      limit: Math.min(200, VOID_MAX - voided),
      fields: ["active"],
    });
    if (!page.items.length) break;
    for (const code of page.items) {
      await ctx.ops.call("record.update", {
        object: CODE,
        id: code.id,
        values: { active: false },
      });
      voided++;
    }
  }
  const left = await ctx.ops.call<{ count: number }>("record.count", {
    object: CODE,
    filter: where,
  });
  return { voided, remaining: Number(left.count ?? 0) };
}

const voidOut = z.object({ voided: z.number(), remaining: z.number() });

export const voidBatch = defineTool({
  description:
    `Stop a whole batch of single-use codes working, by its name; at most ${VOID_MAX} a call ` +
    "(call again while remaining is more than 0). Orders already started keep their deal. A " +
    "person's decision with offers:manage (the assistant's call waits for a person). Returns how " +
    "many were voided.",
  input: z.object({ discountId: id, batch: z.string().trim().min(1).max(60) }),
  output: voidOut,
  risk: "bulk-write",
  permission: "offers:manage",
  personApproves: true,
  handler: (input, ctx) =>
    voidMatching(ctx, input.discountId, [{ field: "batch", op: "eq", value: input.batch }]),
});

export const voidCodes = defineTool({
  description:
    "Stop single-use codes working, typed as they were given out (a code that leaked). A person " +
    "only, with offers:manage, at the screen: the codes are never kept, in the audit log or in a " +
    "request waiting for approval, so the assistant cannot ask for this (it may ask to void the " +
    "whole batch with voidBatch). Returns how many were voided.",
  input: z.object({
    discountId: id,
    codes: z.array(z.string().max(64)).min(1).max(50).describe("Codes as typed"),
  }),
  output: voidOut,
  risk: "bulk-write",
  permission: "offers:manage",
  humanOnly: true,
  // The codes a person types are never kept in the audit log.
  redact: ["codes"],
  async handler(input, ctx) {
    const hashes = await Promise.all(input.codes.map((c) => codeHash(foldCode(c))));
    return voidMatching(ctx, input.discountId, [{ field: "word", op: "in", value: hashes }]);
  },
});
