// Credit: money a person has with the business (stage 155, ADRs 2150 to 2154). Staff see it, give
// it and take it back; a member reads their own and their children's; the minute cron takes off
// what has run out. Paying with it is an order's (operations/order.ts), a gift card's code is a
// gift card's (operations/gift-card.ts). No amount of credit is ever in a notification.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { formatMoney } from "../orders/orders.ts";
import {
  CREDIT_LIMIT_DAYS,
  loadCreditLimit,
  loadGiftCardAmounts,
  loadMinCharge,
  loadOrderCurrency,
  noOrderCurrency,
} from "../orders/settings.ts";
import { loadGeneralSettings } from "../settings.ts";
import { creditExpiry, endOfNamedDay } from "../stored-value/expiry.ts";
import { type CreditState, creditState } from "../stored-value/history.ts";
import {
  availableLots,
  drawn,
  ensureCredit,
  givenGuard,
  givenSince,
  issue,
  take,
  writeEntry,
} from "../stored-value/ledger.ts";
import { sweepCredit } from "../stored-value/mail.ts";
import { creditRowsOf, creditTowards } from "../stored-value/pay.ts";
import { addLocalDays, localDateStart, localDay, parseLocalDate } from "../time/local.ts";
import { familyOf } from "../visibility/guardians.ts";

const personId = z.string().min(1).max(64).describe("The person");
const minor = z.number().int().min(1).max(100_000_000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date is YYYY-MM-DD");
const why = z.string().trim().min(1).max(500);

const line = z.object({
  id: z.string(),
  at: z.string(),
  amount: z.number().describe("Minor units: positive in, negative out"),
  words: z.string().describe("What happened, in plain words"),
  expiresAt: z.string().nullable().describe("When an amount put in runs out"),
});

const state = z.object({
  balance: z.number().describe("What there is to spend, in minor units"),
  held: z.number().describe("Kept for an order that is not paid yet, in minor units"),
  nextExpiry: z
    .object({ amount: z.number(), at: z.string() })
    .nullable()
    .describe("The next amount to run out, and when"),
});

async function currencyOf(db: Kysely<CoreDatabase>): Promise<string> {
  const currency = await loadOrderCurrency(db);
  if (!currency) throw noOrderCurrency();
  return currency;
}

async function livePerson(ctx: HandlerContext, id: string): Promise<void> {
  // Through the seam: staff who may not see this person get the same answer as for no person.
  await ctx.records.get("person", id);
}

const staffState = state.extend({
  currency: z.string(),
  history: z.array(
    line.extend({
      orderId: z.string().nullable(),
      byName: z.string().nullable().describe("The member of staff who did it"),
      why: z.string().nullable().describe("Why, in their words. The person never sees it."),
    }),
  ),
});

async function forStaff(
  ctx: HandlerContext,
  id: string,
  currency: string,
): Promise<z.infer<typeof staffState>> {
  const of = await creditState(ctx.db, id, currency, ctx.now);
  const users = [...new Set(of.history.flatMap((h) => (h.byUser ? [h.byUser] : [])))];
  const names = new Map(
    users.length
      ? (
          await ctx.db
            .selectFrom("core_user")
            .select(["id", "name"])
            .where("id", "in", users)
            .execute()
        ).map((u) => [u.id, u.name])
      : [],
  );
  return {
    currency,
    balance: of.balance,
    held: of.held,
    nextExpiry: of.nextExpiry,
    history: of.history.map(({ byUser, ...h }) => ({
      ...h,
      byName: byUser ? (names.get(byUser) ?? null) : null,
    })),
  };
}

export const creditGet = defineOperation({
  name: "credit.get",
  description:
    "The credit a person has with the business: what there is to spend, what is kept for an order " +
    "not paid yet, the next amount to run out, and what went in and out, newest first, with who " +
    "did it and why. Amounts are in the currency's minor unit. Read-only.",
  input: z.object({ personId }),
  output: staffState,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await livePerson(ctx, input.personId);
    return forStaff(ctx, input.personId, await currencyOf(ctx.db));
  },
});

const giveInput = z.object({
  personId,
  amount: minor.describe("How much, in the currency's minor unit (cents)"),
  why: why.describe("Why, for staff. The person never sees it."),
  runsOutOn: day
    .nullable()
    .optional()
    .describe(
      "The last day it can be used (YYYY-MM-DD). Null: it does not run out. Left out: as the " +
        "payment settings say.",
    ),
});

const limitSince = (now: string) =>
  new Date(Date.parse(now) - CREDIT_LIMIT_DAYS * 86_400_000).toISOString();

export const creditGive = defineOperation({
  name: "credit.give",
  description:
    "Give a person credit to spend with the business, with a reason: a goodwill gift, a prize, a " +
    "voucher they handed in. A member of staff gives up to the limit in the payment settings in 30 days, " +
    "all their gifts together; over it the credit waits in the Approvals inbox for an admin. An " +
    "AI's request always waits. Money back for something they bought is order.refund or " +
    "order.refundAsCredit instead. Returns their credit.",
  input: giveInput,
  output: staffState,
  permission: "orders:discount",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  reviewWhen: async (input, db, caller) =>
    (await givenSince(db, caller.userId, limitSince(caller.now))) + input.amount >
    (await loadCreditLimit(db)),
  auditSummary: (_output, input) => ({ personId: input.personId, amount: input.amount }),
  async handler(input, ctx) {
    await livePerson(ctx, input.personId);
    const currency = await currencyOf(ctx.db);
    const expiresAt =
      input.runsOutOn === undefined
        ? await creditExpiry(ctx.db, ctx.now)
        : input.runsOutOn === null
          ? null
          : await endOfNamedDay(ctx.db, input.runsOutOn, ctx.now);
    if (input.runsOutOn && !expiresAt) {
      throw new ValidationError("Choose a day from today on", {
        field: "runsOutOn",
        rule: "runs_out",
      });
    }
    // Judged by the pipeline on an earlier read: held to it here, and to what it read at commit,
    // so two gifts at once cannot both fit under the limit. An approved one is an admin's.
    if (!ctx.approval && !ctx.simulation) {
      const since = limitSince(ctx.now);
      const given = await givenSince(ctx.db, ctx.user.id, since);
      if (given + input.amount > (await loadCreditLimit(ctx.db))) {
        throw new ConflictError(
          "With what you gave a moment ago this is over your limit. Give it again: it will wait for an admin.",
          { rule: "credit_limit" },
        );
      }
      ctx.write(givenGuard(ctx.db, ctx.user.id, since, given));
    }
    issue(ctx, {
      storedValueId: await ensureCredit(ctx, input.personId, currency),
      amount: input.amount,
      rule: "staff",
      expiresAt,
      byUser: ctx.user.id,
      approval: ctx.approval?.actionId ?? null,
      why: input.why,
    });
    ctx.postActivity({
      subject: `Credit given: ${formatMoney(input.amount, currency)}`,
      payload: { kind: "credit.given", amount: input.amount, currency },
      links: [{ object: "person", id: input.personId }],
    });
    return ctx.afterCommit(() => forStaff(ctx, input.personId, currency));
  },
});

export const creditTakeBack = defineOperation({
  name: "credit.takeBack",
  description:
    "Take credit back from a person, with a reason: it was given by mistake, or to the wrong " +
    "person. At most what they have; credit kept for an order not paid yet is not touched. An AI's " +
    "request always waits for a person. Returns their credit.",
  input: z.object({
    personId,
    amount: minor.describe("How much, in the currency's minor unit (cents)"),
    why: why.describe("Why, for staff. The person never sees it."),
  }),
  output: staffState,
  permission: "orders:discount",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  auditSummary: (_output, input) => ({ personId: input.personId, amount: input.amount }),
  async handler(input, ctx) {
    await livePerson(ctx, input.personId);
    const currency = await currencyOf(ctx.db);
    const lots = await availableLots(
      ctx.db,
      await creditRowsOf(ctx.db, [input.personId], currency),
      ctx.now,
    );
    const have = drawn(lots);
    if (input.amount > have) {
      throw new ValidationError(
        have
          ? `They have ${formatMoney(have, currency)}: take back that or less`
          : "They have no credit to take back",
        { field: "amount", rule: "credit_short", available: have },
      );
    }
    for (const draw of take(lots, input.amount)) {
      writeEntry(ctx, {
        stored_value_id: draw.storedValueId,
        lot_id: draw.lotId,
        kind: "void",
        amount: -draw.amount,
        rule: "staff",
        by_user: ctx.user.id,
        why: input.why,
      });
    }
    ctx.postActivity({
      subject: `Credit taken back: ${formatMoney(input.amount, currency)}`,
      payload: { kind: "credit.takenBack", amount: input.amount, currency },
      links: [{ object: "person", id: input.personId }],
    });
    return ctx.afterCommit(() => forStaff(ctx, input.personId, currency));
  },
});

const mineSchema = z.object({
  currency: z.string().nullable().describe("Null: nothing is sold here yet, so there is none"),
  people: z.array(
    state.extend({
      personId: z.string(),
      name: z.string(),
      self: z.boolean().describe("You; otherwise a child you act for"),
      history: z.array(line).describe("Newest first"),
    }),
  ),
  checkout: z
    .object({
      credit: z.number().describe("What credit would pay of it"),
      toPay: z.number().describe("What is left for the card"),
    })
    .nullable()
    .describe("Only when `total` was passed"),
  giftCards: z.boolean().describe("Whether gift cards are sold here"),
});

export const creditMine = defineOperation({
  name: "credit.mine",
  description:
    "Your own credit with the business, as a signed-in customer, and that of each child you act " +
    "for: what there is to spend, what is kept for an order not paid yet, the next amount to run " +
    "out, and what went in and out in plain words. Pass `total` to learn what credit would pay of " +
    "it at a checkout and what is left for the card, with `forPersonId` when it is for a child " +
    "(their credit is used first). Never anyone else's. Read-only.",
  input: z.object({
    total: minor.optional().describe("What something costs, in minor units"),
    forPersonId: z.string().min(1).max(64).optional().describe("The child it is for"),
  }),
  output: mineSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = ctx.principal;
    if (caller.kind !== "customer") throw new OperationError("internal", "Not a customer's call");
    const giftCards = (await loadGiftCardAmounts(ctx.db)).length > 0;
    const currency = await loadOrderCurrency(ctx.db);
    if (!currency) return { currency: null, people: [], checkout: null, giftCards: false };
    const family = await familyOf({ db: ctx.db, principal: caller });
    if (
      input.forPersonId &&
      input.forPersonId !== caller.personId &&
      !family.dependants.some((d) => d.personId === input.forPersonId)
    ) {
      throw new NotFoundError("person", input.forPersonId);
    }
    const people = [
      { personId: caller.personId, name: family.self?.name ?? "", self: true },
      ...family.dependants.map((d) => ({ ...d, self: false })),
    ];
    const states = await Promise.all(
      people.map((p) => creditState(ctx.db, p.personId, currency, ctx.now)),
    );
    let checkout: { credit: number; toPay: number } | null = null;
    if (input.total !== undefined) {
      const of = (id: string | undefined) => states[people.findIndex((p) => p.personId === id)];
      const have =
        (of(caller.personId)?.balance ?? 0) +
        (input.forPersonId && input.forPersonId !== caller.personId
          ? (of(input.forPersonId)?.balance ?? 0)
          : 0);
      const credit = creditTowards(input.total, have, await loadMinCharge(ctx.db));
      checkout = { credit, toPay: input.total - credit };
    }
    return {
      currency,
      people: people.map((p, i) => {
        const of = states[i] as CreditState;
        return {
          personId: p.personId,
          name: p.name,
          self: p.self,
          balance: of.balance,
          held: of.held,
          nextExpiry: of.nextExpiry,
          history: of.history.map((h) => ({
            id: h.id,
            at: h.at,
            amount: h.amount,
            words: h.words,
            expiresAt: h.expiresAt,
          })),
        };
      }),
      checkout,
      giftCards,
    };
  },
});

export const creditReport = defineOperation({
  name: "credit.report",
  description:
    "What the business owes in credit and gift cards today, and what happened to them between two " +
    "days: given or sold, used, given back, taken back and run out. No names. Amounts are in the " +
    "currency's minor unit. Read-only.",
  input: z.object({
    from: day.optional().describe("First day (default: 30 days ago)"),
    to: day.optional().describe("Last day (default: today)"),
  }),
  output: z.object({
    currency: z.string().nullable(),
    from: z.string(),
    to: z.string(),
    owed: z.object({
      credit: z.number().describe("What people have to spend, and what is kept for open orders"),
      giftCards: z.number().describe("What is left on gift cards nobody has added to their credit"),
      people: z.number().describe("How many people have credit"),
    }),
    during: z.object({
      given: z.number().describe("Given by staff"),
      sold: z.number().describe("Gift cards paid for"),
      refunded: z.number().describe("Put back by refunds"),
      used: z.number(),
      takenBack: z
        .number()
        .describe(
          "Taken back by staff, or left on a gift card that was refunded or a person erased",
        ),
      ranOut: z.number(),
    }),
  }),
  permission: "finance:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const currency = await loadOrderCurrency(ctx.db);
    const { timezone } = await loadGeneralSettings(ctx.db);
    const to = input.to ?? localDay(ctx.now, timezone).date;
    const from = input.from ?? localDay(ctx.now, timezone, -30).date;
    if (from > to) throw new ValidationError("The first day is after the last", { field: "from" });
    const [first, last] = [parseLocalDate(from), parseLocalDate(to)];
    if (!first || !last) throw new ValidationError("That is not a day", { field: "from" });
    const start = new Date(localDateStart(first, timezone)).toISOString();
    const end = new Date(localDateStart(addLocalDays(last, 1), timezone)).toISOString();
    const code = currency ?? "";
    const [balances, holds, rows] = await Promise.all([
      ctx.db
        .selectFrom("core_stored_value")
        .select(["kind"])
        .select((eb) => [
          eb.fn.sum<number>("balance").as("sum"),
          eb.fn.count<number>("person_id").distinct().as("people"),
        ])
        .where("currency", "=", code)
        .where("balance", ">", 0)
        .groupBy("kind")
        .execute(),
      ctx.db
        .selectFrom("core_stored_value_entry as e")
        .innerJoin("core_stored_value as s", "s.id", "e.stored_value_id")
        .select("s.kind")
        .select((eb) => eb.fn.sum<number>("e.amount").as("sum"))
        .where("s.currency", "=", code)
        .where("e.kind", "in", ["hold", "release"])
        .groupBy("s.kind")
        .execute(),
      ctx.db
        .selectFrom("core_stored_value_entry as e")
        .innerJoin("core_stored_value as s", "s.id", "e.stored_value_id")
        .select(["e.kind", "e.rule"])
        .select((eb) => eb.fn.sum<number>("e.amount").as("sum"))
        .where("s.currency", "=", code)
        .where("e.created_at", ">=", start)
        .where("e.created_at", "<", end)
        .groupBy(["e.kind", "e.rule"])
        .execute(),
    ]);
    const owed = (kind: "credit" | "gift_card") =>
      Number(balances.find((b) => b.kind === kind)?.sum ?? 0) -
      Number(holds.find((h) => h.kind === kind)?.sum ?? 0);
    const moved = (kinds: string[], rules?: string[]) =>
      Math.abs(
        rows
          .filter((r) => kinds.includes(r.kind) && (!rules || rules.includes(r.rule)))
          .reduce((sum, r) => sum + Number(r.sum), 0),
      );
    return {
      currency,
      from,
      to,
      owed: {
        credit: owed("credit"),
        giftCards: owed("gift_card"),
        people: Number(balances.find((b) => b.kind === "credit")?.people ?? 0),
      },
      during: {
        given: moved(["issue"], ["staff", "reward"]),
        sold: moved(["issue"], ["bought"]),
        refunded: moved(["issue", "refund"], ["refund"]),
        used: moved(["spend"], ["order"]),
        takenBack: moved(["void"]),
        ranOut: moved(["expire"]),
      },
    };
  },
});

export const creditSweep = defineOperation({
  name: "credit.sweep",
  description:
    "Platform use only (the minute cron): take off credit and gift cards that have run out, and " +
    "give back what was kept for a payment page nobody paid.",
  input: z.object({}),
  output: z.object({ ranOut: z.number(), released: z.number() }),
  permission: "records:write",
  risk: "write",
  hostStep: true,
  actors: ["automation"],
  mcp: { expose: false },
  auditSummary: (output) => output,
  async handler(_input, ctx) {
    return sweepCredit(ctx);
  },
});

export const creditOperations = [
  creditGet,
  creditGive,
  creditTakeBack,
  creditMine,
  creditReport,
  creditSweep,
] as const;
