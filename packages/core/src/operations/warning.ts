// Warnings, suspensions and set fees (stage 180, ADRs 2400 to 2402).
//
//   warning.settings.get / .update   staff read, a human admin changes: the steps, how long they
//                                    count, payments while suspended, set fees, who may suspend
//   warning.rules                    a person with people:hold: the house rules to pick from
//   warning.preview                  a person with people:hold: which time this is, the step, and
//                                    what each choice would do, before it does
//   warning.list                     a person with people:hold: somebody's warnings
//   warning.reply                    a person with people:hold: answer their side
//
// Giving one is warning-give.ts, taking one back warning-back.ts, what the person sees
// me-warnings.ts. All of it is a person's own act (`actors: ["human"]`): the private note is
// answered by warning.list alone, never to an AI, MCP, pack code or a customer.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ConflictError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency, saveSetting } from "../orders/settings.ts";
import { MAX_CHARGE } from "../owing/charges.ts";
import { nextPayments } from "../owing/next.ts";
import { type StopRecipients, stopRecipients } from "../person-stops/mail.ts";
import { personMay } from "../person-stops/may.ts";
import { upcomingBookings } from "../person-stops/upcoming.ts";
import { warningPhotos } from "../photos/store.ts";
import { holdsPermission } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadTimezone } from "../settings.ts";
import { localDay } from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";
import { barOf } from "../warnings/bar.ts";
import { queueWarningMail } from "../warnings/mail.ts";
import { heldSubscriptions, pausePreview, startingAgain } from "../warnings/payments.ts";
import {
  BOOKINGS_CHOICES,
  feeAmount,
  loadWarningSettings,
  type SetFee,
  setFeeSchema,
  setFeesSchema,
  stepFor,
  WARNING_FEES_SETTING,
  WARNING_MONTHS_SETTING,
  WARNING_PAYMENTS_SETTING,
  WARNING_STEPS_SETTING,
  WARNING_WHO_SETTING,
  type WarningSettings,
  type WarningStep,
  warningStepSchema,
  warningStepsSchema,
} from "../warnings/settings.ts";
import { standing } from "../warnings/standing.ts";
import {
  bookingsOf,
  countingWarnings,
  loadWarning,
  mayDecide,
  mayWithout,
  messagesOf,
  ruleObjects,
  ruleWords,
  type WarningRow,
} from "../warnings/store.ts";
import {
  endMessage,
  feeMessage,
  howLong,
  subjectOf,
  suspendMessage,
  warnMessage,
} from "../warnings/words.ts";
import { bookingOut, endOf, localDate, requirePerson } from "./person-hold.ts";

export const RIGHT = "people:hold" as const;
export const PERSONS_ACT = { actors: ["human"] as const, mcp: { expose: false } };
export const personId = z.string().min(1).max(64).describe("The person (per_…)");
export const warningId = z.string().min(1).max(64).describe("The warning (wrn_…)");

/** The most of somebody's warnings one read lists, the newest first. */
const LISTED = 200;
/** The most that is said about one warning: enough to talk, not a chat. */
export const MESSAGES_MOST = 60;

// --- Settings ------------------------------------------------------------------------------------

const settingsOut = z.object({
  steps: z.array(warningStepSchema),
  months: z.number().nullable().describe("Older than this does not count; null: all of it does"),
  payments: z.enum(["stop", "go"]).describe("go: staff may let payments go on while suspended"),
  who: z
    .enum(["owner", "managers"])
    .describe("Who may suspend, end a membership and take one back"),
  fees: z.array(setFeeSchema),
  currency: z.string().nullable().describe("The business's currency; null: it sells nothing yet"),
});

const settingsNow = async (ctx: HandlerContext) => ({
  ...(await loadWarningSettings(ctx.db as Kysely<CoreDatabase>)),
  currency: await loadOrderCurrency(ctx.db as Kysely<CoreDatabase>),
});

export const warningSettingsGet = defineOperation({
  name: "warning.settings.get",
  description:
    "What happens when someone breaks a house rule: what follows the 1st time, the 2nd and so on, " +
    "how many months a warning counts, whether payments stop while someone is suspended, the set " +
    "fees, and who may suspend. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => settingsNow(ctx),
});

export const warningSettingsUpdate = defineOperation({
  name: "warning.settings.update",
  description:
    "Set what follows when someone breaks a house rule (1 to 10 steps, the last one repeating), " +
    "how many months a warning counts (null: for ever), whether staff may let payments go on while " +
    "someone is suspended, the set fees, and whether managers may suspend. Warnings already given " +
    "stay as they are. Ask a lawyer before setting fees or taking payments from someone suspended. " +
    "Admins only, and only a human can call it.",
  input: z
    .object({
      steps: warningStepsSchema.optional(),
      months: z.number().int().min(1).max(60).nullable().optional(),
      payments: z.enum(["stop", "go"]).optional(),
      who: z.enum(["owner", "managers"]).optional(),
      fees: setFeesSchema.optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Give a setting to change"),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const now = await settingsNow(ctx);
    if (input.fees?.length && !now.currency) {
      throw new ValidationError("Set the business's currency in Settings, Orders first", {
        field: "fees",
        rule: "no_currency",
      });
    }
    for (const [key, value] of [
      [WARNING_STEPS_SETTING, input.steps],
      [WARNING_MONTHS_SETTING, input.months === null ? ("never" as const) : input.months],
      [WARNING_PAYMENTS_SETTING, input.payments],
      [WARNING_WHO_SETTING, input.who],
      [WARNING_FEES_SETTING, input.fees],
    ] as const) {
      if (value !== undefined) ctx.write(saveSetting(ctx, key, value));
    }
    return {
      ...now,
      steps: input.steps ?? now.steps,
      months: input.months === undefined ? now.months : input.months,
      payments: input.payments ?? now.payments,
      who: input.who ?? now.who,
      fees: input.fees ?? now.fees,
    };
  },
});

// --- What there is to pick -----------------------------------------------------------------------

export const warningRules = defineOperation({
  name: "warning.rules",
  description:
    "The business's house rules, to say which one a warning is about. For a person on the staff " +
    "with people:hold. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(z.object({ object: z.string(), id: z.string(), title: z.string() })),
  }),
  permission: RIGHT,
  risk: "read",
  ...PERSONS_ACT,
  async handler(_input, ctx) {
    const items: { object: string; id: string; title: string }[] = [];
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const db = ctx.db as Kysely<any>;
    for (const object of ruleObjects()) {
      const field = object.fields.find((f) => f.name === object.titleField);
      const title = field ? viewColumnOf(field) : null;
      if (!title) continue;
      const rows = (await db
        .selectFrom(visibleSource(ctx, object))
        .select(["id", `${title} as title`])
        .orderBy("created_at")
        .limit(200)
        .execute()) as { id: string; title: string | null }[];
      items.push(
        ...rows.map((r) => ({ object: object.name, id: r.id, title: r.title ?? object.label })),
      );
    }
    return { items };
  },
});

// --- Before it happens ---------------------------------------------------------------------------

export const WARNING_DOES = ["note", "warn", "suspend", "end", "fee"] as const;

/** What a person on the staff chose, as the preview and the giving of it both take it. */
export const choiceInput = {
  personId,
  rule: z
    .object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) })
    .optional()
    .describe("The house rule it is about (warning.rules); left out: something else"),
  until: localDate.optional().describe("A suspension: when it ends. Left out: until staff end it"),
  from: localDate.optional().describe("Ending a membership: from when. Left out: today"),
  bookings: z
    .enum(BOOKINGS_CHOICES)
    .default("give_back")
    .describe("The bookings in a suspension: cancelled with their uses given back, lost, or kept"),
  payments: z.enum(["stop", "go"]).default("stop").describe("Payments while suspended"),
  barred: z.boolean().default(false).describe("Ending a membership: they can't join again"),
  fee: z
    .object({
      id: z.string().min(1).max(40).describe("The set fee's id"),
      minutes: z.number().int().min(1).max(1440).optional().describe("How long, where it counts"),
    })
    .optional(),
} as const;

export type WarningChoice = z.infer<z.ZodObject<typeof choiceInput>>;

/** Who the message is about and for, and everything it is written from. */
export interface WarningFacts {
  name: string;
  told: StopRecipients;
  settings: WarningSettings;
  zone: string;
  about: string | null;
  /** The child's first name when a parent is told. */
  child: string | null;
}

export async function warningFacts(
  ctx: HandlerContext,
  input: Pick<WarningChoice, "personId" | "rule">,
): Promise<WarningFacts> {
  const name = await requirePerson(ctx, input.personId);
  const [told, settings, { timezone: zone }, about] = await Promise.all([
    stopRecipients(ctx.db, input.personId),
    loadWarningSettings(ctx.db),
    loadTimezone(ctx.db),
    input.rule ? ruleWords(ctx, input.rule) : null,
  ]);
  return { name, told, settings, zone, about, child: told.child ? name : null };
}

/** Who pays a fee for `person`: themselves, or for a child whoever pays for them and is told. */
export async function feePayer(
  ctx: HandlerContext,
  person: string,
  told: StopRecipients,
): Promise<string> {
  if (!told.child) return person;
  const [held] = await heldSubscriptions(ctx.db, person);
  const payer = held?.payer_person_id;
  // Nobody pays a fee they were not told of: another guardian who is told has it instead.
  if (payer && (!told.to.length || told.to.some((r) => r.personId === payer))) return payer;
  return told.to[0]?.personId ?? person;
}

/** The set fee chosen, what it comes to and what the person reads. */
export function chosenFee(
  settings: WarningSettings,
  chosen: WarningChoice["fee"],
  child: string | null,
): { fee: SetFee; amount: number; title: string } {
  const fee = settings.fees.find((f) => f.id === chosen?.id);
  if (!fee) throw new ValidationError("Pick one of the set fees", { field: "fee" });
  if (fee.minutes !== null && chosen?.minutes === undefined) {
    throw new ValidationError("Say how many minutes", { field: "fee.minutes" });
  }
  const amount = feeAmount(fee, chosen?.minutes);
  if (amount > MAX_CHARGE) {
    throw new ValidationError("That comes to more than a fee can be", { field: "fee.minutes" });
  }
  const minutes = fee.minutes === null ? "" : ` (${chosen?.minutes} minutes)`;
  return { fee, amount, title: `${fee.name}${minutes}${child ? `, ${child}` : ""}` };
}

/** What the next time brings, for the end of "If it happens again, …"; null: nothing to say. */
function nextTime(step: WarningStep, child: string | null): string | null {
  if (step.does === "suspend" && step.days) {
    return `${child ? `${child} is` : "you're"} suspended for ${howLong(step.days)}`;
  }
  return step.does === "end" ? `we may end ${child ? `${child}'s` : "your"} membership` : null;
}

/** The last thing they paid for what they hold, to pay some of it back. */
async function lastPaid(ctx: HandlerContext, person: string) {
  const row = await ctx.db
    .selectFrom("core_order as o")
    .innerJoin("core_subscription as s", "s.id", "o.subscription_id")
    .select(["o.id", "o.paid", "o.refunded", "o.currency", "o.paid_at", "s.plan_title"])
    .where("s.holder_person_id", "=", person)
    .where("o.paid", ">", 0)
    .where("o.paid_at", "is not", null)
    .orderBy("o.paid_at", "desc")
    .orderBy("o.id")
    .limit(1)
    .executeTakeFirst();
  const left = row ? Number(row.paid) - Number(row.refunded ?? 0) : 0;
  return row?.paid_at && left > 0
    ? { orderId: row.id, title: row.plan_title, left, currency: row.currency, paidAt: row.paid_at }
    : null;
}

export const paymentStep = z.object({
  title: z.string().describe("The plan"),
  ok: z.boolean(),
  why: z.string().nullable().describe("Why not, when it could not"),
});

export const warningPreview = defineOperation({
  name: "warning.preview",
  description:
    "Before giving someone a warning: which time this is inside the months the business counts, " +
    "what its steps say, and whether you may do that yourself. With `does`, also what that would " +
    "do: the bookings in that time, which payments stop, who is told, and the message, which may " +
    "be changed. Changes nothing. For a person on the staff with people:hold.",
  input: z.object({
    ...choiceInput,
    does: z.enum(WARNING_DOES).optional().describe("Left out: only which time, and the step"),
  }),
  output: z.object({
    name: z.string(),
    child: z.boolean().describe("The person is a child: their parents or guardians are told"),
    tells: z.array(z.string()).describe("Who gets the message; empty when no address is held"),
    nth: z.number().int().describe("Which time this is"),
    months: z.number().nullable(),
    step: warningStepSchema.extend({
      until: z.string().nullable().describe("The day (YYYY-MM-DD) that suspension would end"),
    }),
    mayDecide: z.boolean().describe("You may suspend and end a membership; else ask an owner"),
    paymentsMayGo: z.boolean(),
    barred: z.boolean().describe("They can't join again, from an earlier warning"),
    until: z.string().nullable(),
    from: z.string().nullable(),
    bookings: z.array(bookingOut),
    payments: z.array(paymentStep).describe("Each plan they hold: ok when its payments stop"),
    lastPaid: z
      .object({
        orderId: z.string(),
        title: z.string(),
        left: z.number().describe("What can still be paid back, in minor units"),
        currency: z.string(),
        paidAt: z.string(),
      })
      .nullable()
      .describe("Ending a membership: their last payment, for someone who may pay it back"),
    fee: z.object({ title: z.string(), amount: z.number(), currency: z.string() }).nullable(),
    message: z.string().nullable(),
  }),
  permission: RIGHT,
  risk: "read",
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const { does } = input;
    const facts = await warningFacts(ctx, input);
    const { settings, child, about, zone, told } = facts;
    const nth =
      (await countingWarnings(ctx.db, input.personId, ctx.now, settings.months)).length + 1;
    const step = stepFor(settings.steps, nth);
    const ending = does === "end";
    const suspending = does === "suspend";
    const until = suspending ? await endOf(ctx, input.until) : null;
    const from = ending ? await endOf(ctx, input.from) : null;
    const bookings =
      ending || (suspending && input.bookings !== "keep")
        ? await upcomingBookings(ctx, input.personId, until, from ?? ctx.now)
        : [];
    const payments = suspending
      ? await pausePreview(ctx, input.personId, until)
      : ending
        ? (await heldSubscriptions(ctx.db, input.personId)).map((s) => ({
            title: s.plan_title,
            ok: true,
            why: null,
          }))
        : [];
    const base = { child, about, now: ctx.now, zone };
    let fee: { title: string; amount: number; currency: string } | null = null;
    let message: string | null = null;
    if (does === "warn") {
      message = warnMessage({ ...base, next: nextTime(stepFor(settings.steps, nth + 1), child) });
    } else if (suspending) {
      message = suspendMessage({
        ...base,
        until,
        bookings: input.bookings,
        count: bookings.length,
        payments: {
          stop: payments.filter((p) => p.ok && input.payments === "stop").map((p) => p.title),
          go: payments.filter((p) => !p.ok || input.payments === "go").map((p) => p.title),
        },
        longer: (await personMay(ctx.db, input.personId, ctx.now)).reasons.some(
          (r) => r.id !== null && until !== null && (r.until === null || r.until > until),
        ),
      });
    } else if (ending) {
      message = endMessage({
        ...base,
        from,
        count: bookings.length,
        barred: input.barred,
        member: payments.length > 0,
      });
    } else if (does === "fee" && input.fee) {
      const { amount, title } = chosenFee(settings, input.fee, child);
      const currency = await loadOrderCurrency(ctx.db);
      if (!currency) throw new ConflictError("No currency is set yet", { rule: "no_currency" });
      const payer = await feePayer(ctx, input.personId, told);
      const ordered = (await nextPayments(ctx.db, payer, ctx.now)).length === 0;
      fee = { title, amount, currency };
      message = feeMessage({ ...base, name: title, amount, currency, ordered });
    }
    return {
      name: facts.name,
      child: told.child,
      tells: told.to.map((r) => r.name),
      nth,
      months: settings.months,
      step: { ...step, until: step.days ? localDay(ctx.now, zone, step.days).date : null },
      mayDecide: await mayDecide(ctx, settings),
      paymentsMayGo: settings.payments === "go",
      barred: (await barOf(ctx.db, input.personId)) !== null,
      until,
      from,
      bookings,
      payments,
      lastPaid: ending && mayPayBack(ctx) ? await lastPaid(ctx, input.personId) : null,
      fee,
      message,
    };
  },
});

// --- What was given ------------------------------------------------------------------------------

const byWhom = z.object({ id: z.string(), name: z.string().nullable() }).nullable();

const warningOut = z.object({
  id: z.string(),
  does: z.enum(WARNING_DOES),
  about: z.string().nullable().describe("The house rule's words then, or the fee's name"),
  note: z.string().nullable().describe("Private: what happened"),
  photo: z.string().nullable().describe("Private: a photo of it (photo.open)"),
  told: z.string().nullable().describe("What they were told; null: nobody was"),
  givenBy: byWhom,
  givenAt: z.string(),
  counts: z.boolean().describe("It counts towards the next step"),
  from: z.string().nullable(),
  until: z.string().nullable(),
  live: z.boolean().describe("A suspension or an ending that stops them now"),
  after: z
    .object({ book: z.boolean(), comeIn: z.boolean(), payments: z.boolean() })
    .nullable()
    .describe(
      "Once one that stops them is over: whether they can book and come in, and whether payments " +
        "start again. Another hold may still stop them; null: it stops nothing",
    ),
  endedAt: z.string().nullable().describe("When staff ended a suspension early"),
  ending: z.enum(["due", "done"]).nullable().describe("due: the membership has still to end"),
  barred: z.boolean().describe("They can't join again because of this one"),
  fee: z
    .object({
      amount: z.number(),
      currency: z.string(),
      state: z.enum(["waiting", "ordered", "taken", "removed"]).nullable(),
      orderId: z.string().nullable(),
    })
    .nullable(),
  bookings: z.array(
    z.object({
      object: z.string(),
      id: z.string(),
      title: z.string(),
      startsAt: z.string(),
      zone: z.string(),
      how: z.enum(["given_back", "lost"]),
      againId: z.string().nullable().describe("The booking made in its place"),
    }),
  ),
  messages: z.array(
    z.object({
      byStaff: z.boolean(),
      name: z.string().nullable(),
      words: z.string(),
      at: z.string(),
    }),
  ),
  waiting: z.boolean().describe("They wrote last: nobody has answered"),
  takenBack: z.object({ at: z.string(), by: byWhom, why: z.string().nullable() }).nullable(),
});

/** A suspension or an ending that has started, and is not over or taken back. */
const stopsNow = (
  r: Pick<WarningRow, "does" | "starts_at" | "ends_at" | "ended_at" | "taken_back_at">,
  now: string,
) =>
  (r.does === "suspend" || r.does === "end") &&
  r.starts_at !== null &&
  r.starts_at <= now &&
  !r.ended_at &&
  !r.taken_back_at &&
  (r.ends_at === null || r.ends_at > now);

export const warningList = defineOperation({
  name: "warning.list",
  description:
    "Someone's warnings, suspensions and set fees, the newest first: which house rule, what " +
    "happened (private), what they were told and said back, who did it, what it did and what was " +
    "taken back. For a person on the staff with people:hold only. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    items: z.array(warningOut),
    mayDecide: z.boolean().describe("You may take one back and let them join again"),
  }),
  permission: RIGHT,
  risk: "read",
  redactResult: ["note", "told", "words", "why"],
  ...PERSONS_ACT,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const db = ctx.db as Kysely<CoreDatabase>;
    const settings = await loadWarningSettings(db);
    const rows = await db
      .selectFrom("core_warning as w")
      .leftJoin("core_user as g", "g.id", "w.given_by")
      .leftJoin("core_user as b", "b.id", "w.taken_back_by")
      .leftJoin("core_pending_charge as c", "c.id", "w.charge_id")
      .selectAll("w")
      .select(["g.name as given_name", "b.name as back_name"])
      .select(["c.state as charge_state", "c.order_id as charge_order"])
      .where("w.person_id", "=", input.personId)
      .orderBy("w.given_at", "desc")
      .orderBy("w.id", "desc")
      .limit(LISTED)
      .execute();
    const ids = rows.map((r) => r.id);
    const [messages, bookings, photos, names] = await Promise.all([
      messagesOf(db, ids),
      bookingsOf(db, ids),
      ids.length ? warningPhotos(db, ids) : new Map<string, string>(),
      authorNames(db, ids),
    ]);
    // The same months the next step is worked out from.
    const counted = new Set(await countingWarnings(db, input.personId, ctx.now, settings.months));
    const after = new Map<string, { book: boolean; comeIn: boolean; payments: boolean }>();
    for (const r of rows.filter((row) => stopsNow(row, ctx.now))) {
      const left = await standing(db, r.person_id, ctx.now, { without: r.id });
      after.set(r.id, {
        ...(await mayWithout(db, r.person_id, ctx.now, [r.stop_id])),
        payments:
          r.stops_payments && (await startingAgain(db, r.person_id, left, ctx.now)).length > 0,
      });
    }
    const items = rows.map((r) => {
      const said = messages.get(r.id) ?? [];
      return {
        id: r.id,
        does: r.does,
        about: r.about,
        note: r.note,
        photo: photos.get(r.id) ?? null,
        told: r.told,
        givenBy: r.given_by ? { id: r.given_by, name: r.given_name } : null,
        givenAt: r.given_at,
        counts: counted.has(r.id),
        from: r.starts_at,
        until: r.ends_at,
        live: stopsNow(r, ctx.now),
        after: after.get(r.id) ?? null,
        endedAt: r.ended_at,
        ending: r.taken_back_at ? null : r.ending,
        barred: Boolean(r.barred) && !r.let_back_at && !r.taken_back_at,
        fee:
          r.amount !== null && r.currency
            ? {
                amount: Number(r.amount),
                currency: r.currency,
                state: r.charge_state,
                orderId: r.charge_order,
              }
            : null,
        bookings: (bookings.get(r.id) ?? []).map((b) => ({
          object: b.object,
          id: b.record_id,
          title: b.title,
          startsAt: b.starts_at,
          zone: b.zone,
          how: b.how,
          againId: b.again_id,
        })),
        messages: said.map((m) => ({
          byStaff: Boolean(m.by_staff),
          name: names.get(m.id) ?? null,
          words: m.words,
          at: m.at,
        })),
        waiting: said.length > 0 && !said.at(-1)?.by_staff,
        takenBack: r.taken_back_at
          ? {
              at: r.taken_back_at,
              by: r.taken_back_by ? { id: r.taken_back_by, name: r.back_name } : null,
              why: r.taken_back_why,
            }
          : null,
      };
    });
    return { items, mayDecide: await mayDecide(ctx, settings) };
  },
});

/** Who wrote each message: the staff account's name, or the person's. */
async function authorNames(
  db: Kysely<CoreDatabase>,
  ids: readonly string[],
): Promise<Map<string, string | null>> {
  if (!ids.length) return new Map();
  const rows = await db
    .selectFrom("core_warning_message as m")
    .leftJoin("core_user as u", (j) =>
      j.onRef("u.id", "=", "m.author_id").on("m.by_staff", "=", true),
    )
    .leftJoin("core_person as p", (j) =>
      j.onRef("p.id", "=", "m.author_id").on("m.by_staff", "=", false),
    )
    .select(["m.id", "u.name as staff", "p.display_name as person"])
    .where("m.warning_id", "in", [...ids])
    .execute();
  return new Map(rows.map((r) => [r.id, r.staff ?? r.person]));
}

/** The words of an email about `row`'s warning go to them, or to a child's parents. */
export async function tellAbout(
  ctx: HandlerContext,
  row: { id: string; person_id: string },
  what: "answer" | "taken_back",
  words: string,
): Promise<void> {
  const told = await stopRecipients(ctx.db, row.person_id);
  const child = told.child ? await requirePerson(ctx, row.person_id) : null;
  queueWarningMail(
    ctx,
    { warningId: row.id, personId: row.person_id, what, subject: subjectOf(what, child), words },
    told.to,
  );
}

export const wordsInput = z.string().trim().min(1).max(2000);

export const warningReply = defineOperation({
  name: "warning.reply",
  description:
    "Answer what someone said about a warning. They read it in their account and are emailed it (a " +
    "child's parents or guardians are). For a person on the staff with people:hold.",
  input: z.object({ id: warningId, words: wordsInput }),
  output: z.object({ id: z.string() }),
  permission: RIGHT,
  risk: "write",
  redact: ["words"],
  ...PERSONS_ACT,
  async handler(input, ctx) {
    const row = await loadWarning(ctx.db, input.id);
    await requirePerson(ctx, row.person_id);
    if (row.does === "note") {
      throw new ConflictError("This was only written down, so they can't read an answer", {
        rule: "warning_note",
      });
    }
    ctx.write(
      ctx.db.insertInto("core_warning_message").values({
        id: newId("warningMessage"),
        warning_id: row.id,
        by_staff: true,
        author_id: ctx.user.id,
        words: input.words,
        at: ctx.now,
      }),
    );
    await tellAbout(ctx, row, "answer", input.words);
    return { id: row.id };
  },
});

/** Whether the caller may add an amount to someone's payment, as charge.add asks. */
export function mayCharge(ctx: HandlerContext): boolean {
  return holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage");
}

/** Whether the caller may pay some of an order back, as order.refund asks. */
const mayPayBack = (ctx: HandlerContext) =>
  holdsPermission(ctx.user, ctx.permissionGrants, "orders:refund");

export const warningOperations = [
  warningSettingsGet,
  warningSettingsUpdate,
  warningRules,
  warningPreview,
  warningList,
  warningReply,
] as const;
