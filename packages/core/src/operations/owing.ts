// Money owed (stage 160, ADRs 2202 and 2203).
//
//   owing.settings.get / .update   staff read, a human admin changes: the fee for a failed payment
//                                  and when staff are told
//   owing.get                      a member, themselves; staff, anyone: what is owed, and the next
//                                  payments with what waits for them
//   owing.list                     staff: everyone who owes money, longest first
//   owing.message / .send          staff: the words to start from, and the email
//   owing.writeOff                 staff: a failed payment that will not be asked for any more
//   charge.add / .remove           staff and rules: an amount for someone's next payment
//   charge.sweep                   the host's own cron
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { paperCopyAddress } from "../agreements/copy.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { saveSetting } from "../orders/settings.ts";
import {
  addPendingCharge,
  MAX_CHARGE,
  rehomeCharges,
  removePendingCharge,
} from "../owing/charges.ts";
import { owingWords, queueOwingMessage } from "../owing/mail.ts";
import { nextPayments } from "../owing/next.ts";
import { type Debt, debts, totals } from "../owing/owed.ts";
import {
  FAILED_FEE_SETTING,
  failedFeeSchema,
  loadOwingSettings,
  TELL_STAFF_DAYS_SETTING,
  tellStaffDaysSchema,
} from "../owing/settings.ts";
import { holdsPermission } from "../principals.ts";
import { visibleSource } from "../visibility/index.ts";

const settingsOut = z.object({
  failedFee: z
    .number()
    .nullable()
    .describe("Added to someone's next payment when one fails, in minor units; null: no fee"),
  tellStaffDays: z
    .number()
    .nullable()
    .describe("Staff are told once money has been owed this many days; null: they are not"),
});

export const owingSettingsGet = defineOperation({
  name: "owing.settings.get",
  description:
    "What happens when a payment fails: the fee added to the next payment, and after how many " +
    "days staff are told. When it stops bookings is person.hold.settings.get. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => loadOwingSettings(ctx.db as Kysely<CoreDatabase>),
});

export const owingSettingsUpdate = defineOperation({
  name: "owing.settings.update",
  description:
    "Set the fee added to someone's next payment when one fails (null for none), and after how " +
    "many days owed staff are told (null for never). A fee is for payments that fail from now " +
    "on. Admins only, and only a human can call it.",
  input: z
    .object({
      failedFee: failedFeeSchema.nullable().optional(),
      tellStaffDays: tellStaffDaysSchema.nullable().optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Give a setting to change"),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const now = await loadOwingSettings(ctx.db as Kysely<CoreDatabase>);
    if (input.failedFee !== undefined) {
      ctx.write(saveSetting(ctx, FAILED_FEE_SETTING, input.failedFee));
    }
    if (input.tellStaffDays !== undefined) {
      ctx.write(saveSetting(ctx, TELL_STAFF_DAYS_SETTING, input.tellStaffDays));
    }
    return {
      failedFee: input.failedFee === undefined ? now.failedFee : input.failedFee,
      tellStaffDays: input.tellStaffDays === undefined ? now.tellStaffDays : input.tellStaffDays,
    };
  },
});

const RIGHT = "subscriptions:manage" as const;
const personId = z.string().min(1).max(64);
const money = z.object({ currency: z.string(), amount: z.number().describe("In minor units") });

const debtOut = z.object({
  kind: z
    .enum(["payment", "order", "subscription"])
    .describe("A subscription's payment that failed, an order past its date, or an older failure"),
  id: z.string(),
  title: z.string(),
  amount: z.number().describe("In minor units"),
  currency: z.string(),
  since: z.string(),
  attempts: z.number().nullable().describe("How often the card was tried"),
  nextAttemptAt: z.string().nullable().describe("When the card is tried again by itself"),
  payUrl: z
    .string()
    .nullable()
    .describe("The provider's page to pay it on, with any card; null for an order"),
});

function debtFrom({ personId: _p, holderId: _h, subscriptionId: _s, ...debt }: Debt) {
  return debt;
}

const chargeOut = z.object({
  id: z
    .string()
    .nullable()
    .describe("Null: a pause's fee, worked out on the day they are back (subscription.pausing)"),
  title: z.string(),
  amount: z.number().describe("In minor units"),
});

/** A live Person staff may see, or not found. */
async function requirePerson(ctx: HandlerContext, id: string): Promise<void> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
}

export const owingGet = defineOperation({
  name: "owing.get",
  description:
    "What someone owes now, and their next payments with every amount that waits for each, so " +
    "nothing on a payment is a surprise. A signed-in customer reads their own; staff with " +
    "subscriptions:manage give personId. Read-only.",
  input: z.object({ personId: personId.optional().describe("Staff only; left out: yourself") }),
  output: z.object({
    owed: z.array(debtOut),
    total: z.array(money).describe("What is owed in all, for each currency"),
    next: z.array(
      z.object({
        subscriptionId: z.string(),
        title: z.string(),
        at: z.string(),
        currency: z.string(),
        plan: z.number().describe("The plan's price, in minor units; 0 when it ends then"),
        charges: z.array(chargeOut),
        total: z.number(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const caller = ctx.principal;
    let id: string;
    if (caller.kind === "customer") {
      if (input.personId && input.personId !== caller.personId) {
        throw new NotFoundError("person", input.personId);
      }
      id = caller.personId;
    } else {
      if (caller.kind !== "staff" || !holdsPermission(ctx.user, ctx.permissionGrants, RIGHT)) {
        throw new ForbiddenError("What someone owes needs the subscriptions:manage permission");
      }
      if (!input.personId) throw new ValidationError("Say who", { field: "personId" });
      id = input.personId;
      await requirePerson(ctx, id);
    }
    const db = ctx.db as Kysely<CoreDatabase>;
    const [owed, next] = await Promise.all([
      debts(db, ctx.now, [id]),
      nextPayments(db, id, ctx.now),
    ]);
    return { owed: owed.map(debtFrom), total: totals(owed), next };
  },
});

export const owingList = defineOperation({
  name: "owing.list",
  description:
    "Everyone who owes money, the longest owed first: how much, since when, how often their card " +
    "was tried, and the last message sent about it. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string(),
        total: z.array(money),
        since: z.string(),
        attempts: z.number().describe("How often a card was tried, for all of it"),
        nextAttemptAt: z.string().nullable(),
        messagedAt: z.string().nullable().describe("When they were last sent an email about it"),
        canMessage: z.boolean().describe("The host holds an email address for them"),
        owed: z.array(debtOut),
      }),
    ),
    total: z.array(money),
  }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const db = ctx.db as Kysely<CoreDatabase>;
    const all = await debts(db, ctx.now);
    if (!all.length) return { people: [], total: [] };
    const ids = [...new Set(all.map((debt) => debt.personId))];
    const [names, mails] = await Promise.all([
      ctx.db
        .selectFrom(visibleSource(ctx, "person"))
        .select(["id", "display_name"])
        .where("id", "in", ids)
        .execute(),
      db
        .selectFrom("core_owing_mail")
        .select((eb) => ["person_id", eb.fn.max("sent_at").as("at")])
        .where("person_id", "in", ids)
        .where("state", "=", "sent")
        .groupBy("person_id")
        .execute(),
    ]);
    const people = await Promise.all(
      names.map(async (person) => {
        const owed = all.filter((debt) => debt.personId === person.id);
        const again = owed.flatMap((d) => (d.nextAttemptAt ? [d.nextAttemptAt] : [])).sort();
        return {
          personId: String(person.id),
          name: String(person.display_name),
          total: totals(owed),
          since: owed[0]?.since ?? ctx.now,
          attempts: owed.reduce((sum, debt) => sum + (debt.attempts ?? 0), 0),
          nextAttemptAt: again[0] ?? null,
          messagedAt: mails.find((m) => m.person_id === person.id)?.at ?? null,
          canMessage: (await paperCopyAddress(db, String(person.id))) !== null,
          owed: owed.map(debtFrom),
        };
      }),
    );
    people.sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0));
    const seen = new Set(people.map((p) => p.personId));
    return { people, total: totals(all.filter((debt) => seen.has(debt.personId))) };
  },
});

export const owingMessage = defineOperation({
  name: "owing.message",
  description:
    "The words of a message to someone who owes money, to start from and change. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    to: z.string().nullable().describe("The address it would go to; null: none is held"),
    words: z.string().nullable().describe("Null when nothing is owed any more"),
    link: z.boolean().describe("A link to pay is added after the words"),
  }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const db = ctx.db as Kysely<CoreDatabase>;
    const [to, words, owed] = await Promise.all([
      paperCopyAddress(db, input.personId),
      owingWords(db, input.personId, ctx.now),
      debts(db, ctx.now, [input.personId]),
    ]);
    return { to, words, link: owed.some((debt) => debt.payUrl) };
  },
});

export const owingSend = defineOperation({
  name: "owing.send",
  description:
    "Email someone who owes money, in your own words. A link to pay a failed payment is added " +
    "after them. It goes within a minute, and not at all if they pay first.",
  input: z.object({ personId, words: z.string().trim().min(1).max(2000) }),
  output: z.object({ id: z.string() }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const db = ctx.db as Kysely<CoreDatabase>;
    if (!(await debts(db, ctx.now, [input.personId])).length) {
      throw new ConflictError("Nothing is owed any more, so there is nothing to send", {
        rule: "nothing_owed",
      });
    }
    const to = await paperCopyAddress(db, input.personId);
    if (!to) {
      throw new ConflictError("There is no email address for them. Add one, then send it", {
        rule: "no_address",
      });
    }
    return { id: queueOwingMessage(ctx, { personId: input.personId, to, words: input.words }) };
  },
});

export const owingWriteOff = defineOperation({
  name: "owing.writeOff",
  description:
    "Stop asking for a payment that failed, with a reason: nothing is owed for it any more, so it " +
    "stops nobody booking. The payment provider may still try the card until the plan ends there; " +
    "if it is paid it is recorded as usual. An order is cancelled with order.cancel instead.",
  input: z.object({
    id: z.string().min(1).max(64).describe("The failed payment, from owing.get or owing.list"),
    reason: z.string().trim().min(1).max(300),
  }),
  output: z.object({ id: z.string() }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_owed_payment")
      .select(["id", "settled_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("payment", input.id);
    if (!row.settled_at) {
      ctx.write(
        ctx.db
          .updateTable("core_owed_payment")
          .set({
            settled_at: ctx.now,
            settled_how: "written_off",
            settled_by: ctx.user.id,
            settled_reason: input.reason,
          })
          .where("id", "=", input.id)
          .where("settled_at", "is", null),
      );
    }
    return { id: input.id };
  },
});

export const chargeAdd = defineOperation({
  name: "charge.add",
  description:
    "Add an amount to someone's next payment, as its own line: a late cancel, a lost key. They " +
    "see it in their account before it is taken, and it can be taken off until then. Someone with " +
    "no payment coming gets an order to pay instead. Give `occasion` when a rule adds it: the " +
    "same occasion is never charged twice.",
  input: z.object({
    personId,
    amount: z.number().int().min(1).max(MAX_CHARGE).describe("In minor units, tax included"),
    title: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .describe('What they read: "Late cancel (Spin, 2 Feb)"'),
    occasion: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe("What a rule charges it for, unique to it, like late_cancel:<booking>"),
  }),
  output: z.object({
    id: z.string(),
    state: z
      .enum(["waiting", "taken", "ordered", "removed"])
      .describe("waiting for the next payment, or ordered: an order to pay by itself"),
    orderId: z.string().nullable(),
  }),
  permission: RIGHT,
  risk: "write",
  // Money for someone to pay: a person approves what an AI asks for.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const { extension } = ctx;
    if (input.occasion && !extension) {
      throw new ValidationError("Only a rule gives an occasion", { field: "occasion" });
    }
    const row = await addPendingCharge(ctx, {
      personId: input.personId,
      amount: input.amount,
      title: input.title,
      ...(extension && input.occasion
        ? { rule: extension.id, occasion: `${extension.id}:${input.occasion}` }
        : {}),
    });
    return { id: row.id, state: row.state, orderId: row.order_id };
  },
});

export const chargeRemove = defineOperation({
  name: "charge.remove",
  description:
    "Take an amount off someone's next payment before it is taken. Once it is on a payment it " +
    "can't be: refund that payment's order instead.",
  input: z.object({
    id: z.string().min(1).max(64),
    reason: z.string().trim().min(1).max(300).default("Taken off by staff"),
  }),
  output: z.object({ id: z.string() }),
  permission: RIGHT,
  risk: "write",
  async handler(input, ctx) {
    await removePendingCharge(ctx, input.id, input.reason);
    return { id: input.id };
  },
});

export const chargeSweep = defineOperation({
  name: "charge.sweep",
  description:
    "The host's hourly step for amounts whose plan has ended: each moves to the person's next " +
    "payment, or becomes an order to pay. The host's own cron only.",
  input: z.object({}),
  output: z.object({ moved: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron moves an amount");
    }
    return { moved: await rehomeCharges(ctx) };
  },
});

export const owingOperations = [
  owingSettingsGet,
  owingSettingsUpdate,
  owingGet,
  owingList,
  owingMessage,
  owingSend,
  owingWriteOff,
  chargeAdd,
  chargeRemove,
  chargeSweep,
] as const;
