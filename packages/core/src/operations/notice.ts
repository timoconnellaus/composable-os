// Telling members about a change (stage 188, ADRs 2480 to 2482).
//
//   notice.settings.get / .update  staff read, a human admin changes: the notice for a new price
//   notice.options                 what can be told, and to whom
//   notice.check                   who would hear, who is left out and why, and what it would say
//   notice.test                    the same message, to yourself
//   notice.send                    now, or at a time
//   notice.list / .get             what was told, who opened it, whose price changed
//   notice.again                   to those who have not opened it
//   notice.keepPrice               one person keeps their price, with a reason
//   notice.stop                    a notice not sent yet, or a new price before its day
//   notice.start / .follow         the host's own cron
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { emailChannel } from "../agreements/ask.ts";
import { businessName, firstNameOf } from "../agreements/copy.ts";
import {
  ConfigError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../errors.ts";
import { newId } from "../ids.ts";
import { noticesAsRead, peopleAsRead } from "../notices/as-read.ts";
import {
  type Audience,
  audienceSchema,
  comingClasses,
  hearersOf,
  namesFor,
} from "../notices/audience.ts";
import { followNotices } from "../notices/follow.ts";
import { keepPrices } from "../notices/keep.ts";
import {
  dateAfter,
  dayStart,
  judgeRiders,
  RISE_REASONS,
  type RiseFacts,
  type RiseTerms,
  requirePrice,
  ridersOf,
  risingPrices,
  soonestStart,
} from "../notices/rise.ts";
import { applyRules, changeableRules, planRule, requireRule } from "../notices/rules.ts";
import {
  LEAVE_DAYS_SETTING,
  leaveDaysSchema,
  loadNoticeSettings,
  NOTICE_DAYS_SETTING,
  noticeDaysSchema,
  RISE_ON_SETTING,
  SKIP_CONTRACTS_SETTING,
} from "../notices/settings.ts";
import {
  channelsOf,
  loadRise,
  NOTICE_CHANNELS,
  queuedOn,
  queueSends,
  startNotice,
} from "../notices/start.ts";
import { noticeEmail, noticeSaid, noticeText } from "../notices/words.ts";
import { defineOperation, type HandlerContext, recordHostChange } from "../operation.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { saveSetting } from "../orders/settings.ts";
import { holdsPermission } from "../principals.ts";
import { pushTarget } from "../push/devices.ts";
import { loadRoutineMailSettings } from "../routine-mail/index.ts";
import { visibleSource } from "../visibility/index.ts";

const RIGHT = "notices:send" as const;
type Db = Kysely<CoreDatabase>;

const settingsOut = z.object({
  noticeDays: z.number().describe("Days between telling someone and the first day of a new price"),
  leaveDays: z.number().describe("Days after being told that they can leave with no fee"),
  skipContracts: z.boolean().describe("People in a contract keep their price until it ends"),
  riseOn: z.boolean().describe("Whether a new price can go to people who have already joined"),
});

export const noticeSettingsGet = defineOperation({
  name: "notice.settings.get",
  description:
    "How a new price is told to people who have already joined: days of notice, days they can " +
    "leave with no fee, whether people in a contract keep theirs until it ends, and whether it " +
    "can be done at all. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => loadNoticeSettings(ctx.db as Db),
});

export const noticeSettingsUpdate = defineOperation({
  name: "notice.settings.update",
  description:
    "Change how a new price is told to people who have already joined, or turn it on. A notice " +
    "already sent keeps what it was sent with. Admins only, and only a human can call it.",
  input: z
    .object({
      noticeDays: noticeDaysSchema.optional(),
      leaveDays: leaveDaysSchema.optional(),
      skipContracts: z.boolean().optional(),
      riseOn: z.boolean().optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Give a setting to change"),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const now = await loadNoticeSettings(ctx.db as Db);
    const keys = {
      noticeDays: NOTICE_DAYS_SETTING,
      leaveDays: LEAVE_DAYS_SETTING,
      skipContracts: SKIP_CONTRACTS_SETTING,
      riseOn: RISE_ON_SETTING,
    } as const;
    for (const key of Object.keys(keys) as (keyof typeof keys)[]) {
      if (input[key] !== undefined) ctx.write(saveSetting(ctx, keys[key], input[key]));
    }
    return {
      noticeDays: input.noticeDays ?? now.noticeDays,
      leaveDays: input.leaveDays ?? now.leaveDays,
      skipContracts: input.skipContracts ?? now.skipContracts,
      riseOn: input.riseOn ?? now.riseOn,
    };
  },
});

const WHAT = ["hours", "rules", "price", "class", "other"] as const;
const idSchema = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const everyOut = z.object({ interval: z.enum(["week", "month", "year"]), count: z.number() });

const priceOut = z.object({
  price: z.string(),
  location: z.string().nullable().describe("The location whose own price it is; null: the usual"),
  planId: z.string(),
  plan: z.string(),
  amount: z.number().describe("In minor units"),
  currency: z.string(),
  every: everyOut,
});

const ruleOut = z.object({
  extension: z.string(),
  setting: z.string(),
  name: z.string(),
  as: z.enum(["minutes", "days"]),
  value: z.number(),
  min: z.number(),
  max: z.number(),
});

/** Who can change the rules themselves: the same right as on their settings page. */
const mayChangeRules = (ctx: HandlerContext) =>
  holdsPermission(ctx.user, ctx.permissionGrants, "extensions:manage");

export const noticeOptions = defineOperation({
  name: "notice.options",
  description:
    "What a notice to customers can be about and who it can go to: the prices paid each period, " +
    "the booking rules that can change on a day, plans, locations and coming classes, and which " +
    "ways of sending are set up. Read-only.",
  input: z.object({}),
  output: z.object({
    settings: settingsOut,
    prices: z.array(priceOut),
    rules: z.array(ruleOut).describe("Empty for an account that cannot change them"),
    plans: z.array(z.object({ id: z.string(), title: z.string() })),
    locations: z.array(z.object({ id: z.string(), name: z.string() })),
    classes: z.array(
      z.object({
        object: z.string(),
        id: z.string(),
        title: z.string(),
        startsAt: z.string(),
        booked: z.number(),
      }),
    ),
    ready: z.object({ app: z.boolean(), email: z.boolean(), text: z.boolean() }),
    today: z.string().describe("The business's own date"),
  }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const db = ctx.db as Db;
    const [settings, prices, rules, locations, classes, email, text, push, business] =
      await Promise.all([
        loadNoticeSettings(db),
        risingPrices(db),
        mayChangeRules(ctx) ? changeableRules(db) : [],
        db
          .selectFrom("core_location")
          .select(["id", "name"])
          .where("state", "=", "open")
          .orderBy("name")
          .execute(),
        comingClasses(db, ctx.now),
        emailChannel(db),
        loadRoutineMailSettings(db),
        pushTarget(db),
        businessName(db),
      ]);
    const plans = new Map(prices.map((p) => [p.planId, p.plan]));
    return {
      settings,
      prices: prices.map(({ priceId, planObject: _o, ...p }) => ({ ...p, price: priceId })),
      rules,
      plans: [...plans].map(([id, title]) => ({ id, title })),
      locations,
      classes,
      ready: {
        app: push !== null,
        email: !("problem" in email),
        text: Boolean(
          text.textSegmentPriceMinor && text.textLimitMinor > 0 && text.textCountries.length,
        ),
      },
      today: soonestStart(ctx.now, 0, business.timezone),
    };
  },
});

const draftFields = {
  what: z.enum(WHAT).describe("What is changing"),
  title: z.string().trim().min(1).max(60),
  words: z
    .string()
    .trim()
    .max(2000)
    .describe("May hold {first name}, {business name} and {starts on}"),
  startsOn: date.nullable().describe("The day it changes, in the business's time zone"),
  audience: audienceSchema
    .nullable()
    .describe("Who hears; null for a new price, which goes to the people who pay it"),
  price: z
    .object({
      price: idSchema,
      location: idSchema.nullable(),
      to: z.number().int().min(1).max(100_000_000).describe("The new amount, in minor units"),
      joinedMonths: z
        .number()
        .int()
        .min(0)
        .max(24)
        .default(0)
        .describe("People who joined less than this many months ago keep the price they joined at"),
    })
    .nullable()
    .default(null),
  rule: z
    .object({
      extension: z.string().min(1).max(40),
      setting: z.string().min(1).max(40),
      value: z.number().int(),
    })
    .nullable()
    .default(null)
    .describe("A booking rule to change on that day; bookings made before it keep the old one"),
  sendAt: z.iso.datetime().nullable().describe("When to send it; null: now"),
};
const draftSchema = z.object(draftFields);
type Draft = z.infer<typeof draftSchema>;

interface Planned {
  sendAt: string;
  zone: string;
  startsAt: string | null;
  rise: (RiseTerms & { plan_object: string; plan_title: string; currency: string }) | null;
  /** The soonest a new price can start. */
  soonest: string | null;
  label: string;
}

/** Checks a draft as a whole; `strict` refuses what only matters when it is sent. */
async function planOf(ctx: HandlerContext, draft: Draft): Promise<Planned> {
  const db = ctx.db as Db;
  const { timezone: zone } = await businessName(db);
  const sendAt = draft.sendAt && draft.sendAt > ctx.now ? draft.sendAt : ctx.now;
  if (Date.parse(sendAt) > Date.parse(ctx.now) + 366 * 86_400_000) {
    throw new ValidationError("Pick a time within a year.", { field: "sendAt" });
  }
  const startsAt = draft.startsOn ? dayStart(draft.startsOn, zone) : null;
  if ((draft.what === "price") !== (draft.price !== null)) {
    throw new ValidationError("Pick the price that changes.", { field: "price" });
  }
  if (draft.rule && draft.what !== "rules") {
    throw new ValidationError("A rule changes with a notice about the rules.", { field: "rule" });
  }
  if ((draft.price || draft.rule) && !startsAt) {
    throw new ValidationError("Pick the day it starts.", { field: "startsOn", rule: "no_day" });
  }
  if (draft.rule && startsAt && startsAt <= sendAt) {
    throw new ValidationError("Pick a day after people are told.", {
      field: "startsOn",
      rule: "too_soon",
    });
  }
  if (!draft.price || !startsAt) {
    if (!draft.audience) throw new ValidationError("Pick who hears.", { field: "audience" });
    return {
      sendAt,
      zone,
      startsAt,
      rise: null,
      soonest: null,
      label: await labelOf(ctx, draft.audience),
    };
  }
  const settings = await loadNoticeSettings(db);
  const price = await requirePrice(db, draft.price);
  if (draft.price.to <= price.amount) {
    throw new ValidationError("The new price has to be higher than the price now.", {
      field: "price",
      rule: "not_higher",
    });
  }
  const soonest = soonestStart(sendAt, settings.noticeDays, zone);
  return {
    sendAt,
    zone,
    startsAt,
    soonest,
    label: price.location
      ? `Everyone on ${price.plan} at ${await locationName(db, price.location)}`.slice(0, 200)
      : `Everyone on ${price.plan}`.slice(0, 200),
    rise: {
      plan_object: price.planObject,
      plan_id: price.planId,
      plan_title: price.plan,
      price_id: price.priceId,
      location_id: price.location,
      from_amount: price.amount,
      to_amount: draft.price.to,
      currency: price.currency,
      starts_at: startsAt,
      skip_contracts: settings.skipContracts,
      joined_months: draft.price.joinedMonths,
      notice_days: settings.noticeDays,
      leave_days: settings.leaveDays,
    },
  };
}

async function locationName(db: Db, id: string): Promise<string> {
  const row = await db
    .selectFrom("core_location")
    .select("name")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row)
    throw new ValidationError("That location is not there any more.", { field: "audience" });
  return row.name;
}

/** Who a notice went to, in words kept with it. Refuses people the caller cannot see. */
async function labelOf(ctx: HandlerContext, audience: Audience): Promise<string> {
  const db = ctx.db as Db;
  const cut = (s: string) => s.slice(0, 200);
  switch (audience.kind) {
    case "everyone":
      return "Everyone";
    case "location":
      return cut(`Everyone at ${await locationName(db, audience.location)}`);
    case "plan": {
      const plan = (await risingPrices(db)).find((p) => p.planId === audience.plan);
      if (!plan) {
        throw new ValidationError("That plan is not there any more.", { field: "audience" });
      }
      return cut(`Everyone on ${plan.plan}`);
    }
    case "booked": {
      const found = (await comingClasses(db, ctx.now)).find(
        (c) => c.object === audience.object && c.id === audience.id,
      );
      if (!found) {
        throw new ValidationError("Nobody is booked in that class.", { field: "audience" });
      }
      return cut(`Everyone booked in ${found.title}`);
    }
    default: {
      const seen = await ctx.db
        .selectFrom(visibleSource(ctx, "person"))
        .select(["id", "display_name"])
        .where("id", "in", audience.people)
        .execute();
      const missing = audience.people.find((id) => !seen.some((s) => s.id === id));
      if (missing) throw new NotFoundError("person", missing);
      // Never a name: this is kept, and erasing somebody would leave it. `whoIn` reads it.
      return seen.length === 1 ? "1 person" : `${seen.length} people`;
    }
  }
}

/** The one person a notice is for, when it is for one picked by hand. */
const onePerson = (audience: Audience | { kind: "price" } | null): string | null =>
  audience?.kind === "people" && audience.people.length === 1 ? (audience.people[0] ?? null) : null;

const personRow = z.object({
  personId: z.string(),
  name: z.string(),
  about: z.string().nullable().describe("The child it is about, when a parent hears"),
});
const reasonSchema = z.enum([
  ...RISE_REASONS,
  "no_way",
  "changed_since",
  "kept",
  "no_parent",
  "alert_only",
  "late",
]);
const messageOut = z.object({
  title: z.string(),
  email: z.string(),
  text: z.string(),
  lines: z.array(z.string()).describe("What the host says about a new price, after your words"),
});

/** People listed on one answer. */
const LISTED = 500;

export const noticeCheck = defineOperation({
  name: "notice.check",
  description:
    "Who a notice would reach and what it would say, before it is sent: how many people and " +
    "their names, who is told later or left out and why, and for a new price the soonest day it " +
    "can start. Read-only: nothing is sent.",
  input: draftSchema,
  output: z.object({
    label: z.string(),
    count: z.number(),
    people: z.array(personRow).describe("The first 500"),
    later: z.array(personRow.extend({ reason: reasonSchema, again: z.string() })),
    leftOut: z.array(personRow.extend({ reason: reasonSchema })),
    soonest: z.string().nullable().describe("The first day a new price can start"),
    tooSoon: z.boolean().describe("The day picked is before that"),
    message: messageOut,
  }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const db = ctx.db as Db;
    const plan = await planOf(ctx, input);
    const now: { personId: string; aboutId: string | null }[] = [];
    const later: { personId: string; aboutId: string | null; reason: string; again: string }[] = [];
    const leftOut: { personId: string; aboutId: string | null; reason: string }[] = [];
    let facts: RiseFacts | null = null;
    if (plan.rise) {
      const subs = await ridersOf(db, plan.rise);
      const answers = await judgeRiders(db, plan.rise, subs, plan.sendAt, plan.zone);
      for (const sub of subs) {
        const answer = answers.get(sub.id);
        if (!answer?.payer) continue;
        const holder = sub.holder_person_id;
        const who = {
          personId: answer.payer,
          aboutId: holder && holder !== answer.payer ? holder : null,
        };
        if (answer.tell === "now") {
          now.push(who);
          facts ??= answer.facts;
        } else if (answer.tell === "later") {
          later.push({ ...who, reason: answer.reason, again: answer.again });
        } else leftOut.push({ ...who, reason: answer.reason });
      }
    } else if (input.audience) {
      const heard = await hearersOf(db, input.audience, ctx.now);
      now.push(...heard.hearers);
      for (const child of heard.noParent) {
        leftOut.push({ personId: child, aboutId: null, reason: "no_parent" });
      }
    }
    const shown = [...now.slice(0, LISTED), ...later.slice(0, LISTED), ...leftOut.slice(0, LISTED)];
    const one = onePerson(input.audience);
    const names = await namesFor(ctx, [
      ...shown.flatMap((p) => (p.aboutId ? [p.personId, p.aboutId] : [p.personId])),
      ...(one ? [one] : []),
    ]);
    const row = (p: { personId: string; aboutId: string | null }) => ({
      personId: p.personId,
      name: names.get(p.personId) ?? "",
      about: p.aboutId ? (names.get(p.aboutId) ?? "") : null,
    });
    const reason = (r: string) => r as z.infer<typeof reasonSchema>;
    const first = now[0];
    const business = await businessName(db);
    const to = {
      firstName: first ? await firstNameOf(db, first.personId) : "",
      child: first?.aboutId ? await firstNameOf(db, first.aboutId) : null,
      business: business.name,
      zone: plan.zone,
      startsOn: input.startsOn,
      now: plan.sendAt,
      today: dateAfter(plan.sendAt, 0, plan.zone),
    };
    const said = noticeSaid(input, facts, to);
    return {
      label: (one && names.get(one)) || plan.label,
      count: now.length,
      people: now.slice(0, LISTED).map(row),
      later: later
        .slice(0, LISTED)
        .map((p) => ({ ...row(p), reason: reason(p.reason), again: p.again })),
      leftOut: leftOut.slice(0, LISTED).map((p) => ({ ...row(p), reason: reason(p.reason) })),
      soonest: plan.soonest,
      tooSoon: Boolean(plan.soonest && input.startsOn && input.startsOn < plan.soonest),
      message: {
        title: said.title,
        email: noticeEmail(said, to, plan.rise !== null).text,
        text: noticeText(said, to).text,
        lines: said.lines,
      },
    };
  },
});

export const noticeTest = defineOperation({
  name: "notice.test",
  description:
    "Email yourself what a notice would say, with your own name in it, before sending it. For a " +
    "new price the amounts are the plan's and the day is the one picked.",
  input: draftSchema,
  output: z.object({ to: z.string() }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const db = ctx.db as Db;
    const plan = await planOf(ctx, input);
    const channel = await emailChannel(db);
    if ("problem" in channel) {
      throw new ConfigError(
        "No email is set up to send from. Set it in Settings, Notification delivery.",
      );
    }
    const to = {
      firstName: ctx.user.name?.split(" ")[0] ?? "",
      child: null,
      business: (await businessName(db)).name,
      zone: plan.zone,
      startsOn: input.startsOn,
      now: plan.sendAt,
      today: dateAfter(plan.sendAt, 0, plan.zone),
    };
    const { rise } = plan;
    const facts: RiseFacts | null = rise
      ? {
          plan: rise.plan_title,
          from: Number(rise.from_amount),
          to: Number(rise.to_amount),
          currency: rise.currency,
          every: (await requirePrice(db, { price: rise.price_id, location: rise.location_id }))
            .every,
          on: rise.starts_at,
          leaveBefore: soonestStart(plan.sendAt, Number(rise.leave_days) + 1, plan.zone),
        }
      : null;
    const email = noticeEmail(noticeSaid(input, facts, to), to, rise !== null);
    const address = ctx.user.email;
    return ctx.afterCommit(async () => {
      await sendHostEmail(ctx.integrations, channel.target, {
        to: address,
        subject: `Test: ${email.subject}`,
        text: email.text,
        idempotencyKey: `notice-test:${newId("noticeMail")}`,
      });
      return { to: address };
    });
  },
});

export const noticeSend = defineOperation({
  name: "notice.send",
  description:
    "Tell people about a change, now or at a time you pick: new hours, a rule, a class, or a new " +
    "price for people who have already joined. It is not marketing, so someone who turned off " +
    "news and offers still hears; never put an offer in it. A new price needs the business's " +
    "days of notice, and each person's own first payment at it is worked out and told. A person " +
    "sends it.",
  input: z.object({
    ...draftFields,
    channels: z
      .array(z.enum(NOTICE_CHANNELS))
      .min(1)
      .max(3)
      .describe("A new price always goes by email too"),
  }),
  output: z.object({ id: z.string(), state: z.enum(["scheduled", "sent"]), count: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const db = ctx.db as Db;
    const plan = await planOf(ctx, input);
    if (!plan.rise && !input.words) {
      throw new ValidationError("Write what is changing.", { field: "words", rule: "no_words" });
    }
    if (plan.rise) {
      const { riseOn } = await loadNoticeSettings(db);
      if (!riseOn) {
        throw new ConflictError(
          "Raising the price of people who have already joined is off. An admin turns it on in " +
            "Settings, Telling people, after asking a lawyer.",
          { rule: "price_rise_off" },
        );
      }
      if (plan.soonest && input.startsOn && input.startsOn < plan.soonest) {
        throw new ValidationError(
          `People need ${plan.rise.notice_days} days' notice of a new price. Pick ${plan.soonest} or later.`,
          { field: "startsOn", rule: "too_soon", soonest: plan.soonest },
        );
      }
      const open = await db
        .selectFrom("core_price_rise as r")
        .innerJoin("core_notice as n", "n.id", "r.notice_id")
        .select("r.notice_id")
        .where("r.price_id", "=", plan.rise.price_id)
        .where((eb) =>
          plan.rise?.location_id
            ? eb("r.location_id", "=", plan.rise.location_id)
            : eb("r.location_id", "is", null),
        )
        .where("r.applied_at", "is", null)
        .where("n.state", "!=", "stopped")
        .executeTakeFirst();
      if (open) {
        throw new ConflictError(
          "This price already has a change on its way. Stop that one first, or wait for its day.",
          { rule: "price_changing", notice: open.notice_id },
        );
      }
    }
    if (input.rule) {
      if (!mayChangeRules(ctx)) {
        throw new ForbiddenError("Changing a booking rule needs the right to change its settings");
      }
      const waiting = await db
        .selectFrom("core_rule_change")
        .select("id")
        .where("extension_id", "=", input.rule.extension)
        .where("setting", "=", input.rule.setting)
        .where("applied_at", "is", null)
        .where("stopped_at", "is", null)
        .executeTakeFirst();
      if (waiting) {
        throw new ConflictError("This rule already has a change on its way. Stop that one first.", {
          rule: "rule_changing",
        });
      }
    }
    const rule = input.rule ? await requireRule(db, input.rule) : null;
    const now = plan.sendAt === ctx.now;
    // A price is always in writing they can keep.
    const channels = NOTICE_CHANNELS.filter(
      (c) => input.channels.includes(c) || (c === "email" && plan.rise),
    );
    const id = newId("notice");
    const notice = {
      id,
      what: input.what,
      title: input.title,
      words: input.words,
      starts_on: input.startsOn,
      channels: JSON.stringify(channels),
      audience: JSON.stringify(input.audience ?? { kind: "price" }),
      audience_label: plan.label,
      send_at: plan.sendAt,
      state: now ? ("sent" as const) : ("scheduled" as const),
      sent_at: now ? ctx.now : null,
      stopped_at: null,
      again_at: null,
      sent_by: ctx.user.id,
      created_at: ctx.now,
    };
    ctx.write(ctx.db.insertInto("core_notice").values(notice));
    const rise = plan.rise ? { notice_id: id, applied_at: null, ...plan.rise } : null;
    if (rise) ctx.write(ctx.db.insertInto("core_price_rise").values(rise));
    if (rule && input.rule && plan.startsAt) {
      planRule(ctx, id, rule, input.rule.value, plan.startsAt);
    }
    const count = now ? await startNotice(ctx, notice, rise) : 0;
    if (now && !count && !rise) {
      throw new ConflictError("Nobody would hear this. Pick who hears again.", { rule: "nobody" });
    }
    recordHostChange(ctx, {
      object: "notice",
      id,
      action: "create",
      after: {
        what: input.what,
        title: input.title,
        startsOn: input.startsOn,
        who: plan.label,
        count,
        ...(rise ? { from: rise.from_amount, to: rise.to_amount } : {}),
      },
    });
    return { id, state: notice.state, count };
  },
});

const noticeOut = z.object({
  id: z.string(),
  what: z.enum(WHAT),
  title: z.string(),
  words: z.string(),
  startsOn: z.string().nullable(),
  channels: z.array(z.enum(NOTICE_CHANNELS)),
  who: z.string(),
  state: z.enum(["scheduled", "sent", "stopped"]),
  sendAt: z.string(),
  sentAt: z.string().nullable(),
  sentBy: z.string().nullable(),
  told: z.number(),
  sending: z.number().describe("On their way now"),
  opened: z.number().describe("Opened it signed in, in the app or on the website"),
  later: z.number(),
  notTold: z.number().describe("No way of reaching them worked"),
  leftOut: z.number(),
  price: z
    .object({
      plan: z.string(),
      from: z.number(),
      to: z.number(),
      currency: z.string(),
      started: z.boolean(),
    })
    .nullable(),
  rest: z.number().describe("Those who would get it if it were sent again"),
  calledOff: z.boolean().describe("Its new price or rule was stopped before its day"),
  againAt: z.string().nullable().describe("When it can be sent again; null: now"),
  canStop: z.boolean(),
});

/** Sent again to the rest, at most once a day. */
const AGAIN_MS = 86_400_000;

/** Who a notice sent again would go to: not opened yet, and there is a way to tell them. */
const restOf = (db: Db, notices: readonly string[]) =>
  db
    .selectFrom("core_notice_person as p")
    .leftJoin("core_subscription as s", "s.id", "p.subscription_id")
    .where("p.notice_id", "in", notices)
    .where("p.opened_at", "is", null)
    .where("p.state", "in", ["told", "not_told"])
    .where((eb) => eb.or([eb("p.reason", "is", null), eb("p.reason", "!=", "no_parent")]))
    .where("s.ended_at", "is", null);

async function noticesOut(ctx: HandlerContext, id?: string) {
  const db = ctx.db as Db;
  const rows = await db
    .selectFrom("core_notice as n")
    .leftJoin("core_price_rise as r", "r.notice_id", "n.id")
    .leftJoin("core_user as u", "u.id", "n.sent_by")
    .selectAll("n")
    .select([
      "r.plan_title",
      "r.from_amount",
      "r.to_amount",
      "r.currency",
      "r.applied_at",
      "u.name as sender",
    ])
    .$if(id !== undefined, (q) => q.where("n.id", "=", id ?? ""))
    .orderBy("n.created_at", "desc")
    .limit(100)
    .execute();
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const alone = rows.flatMap((r) => onePerson(jsonColumn(r.audience) as Audience) ?? []);
  const [counts, rests, names, rules] = await Promise.all([
    db
      .selectFrom("core_notice_person")
      .select((eb) => ["notice_id", "state", eb.fn.countAll<number>().as("n")])
      .select((eb) => eb.fn.count<number>("opened_at").as("opened"))
      .where("notice_id", "in", ids)
      .groupBy(["notice_id", "state"])
      .execute(),
    restOf(db, ids)
      .select((eb) => ["p.notice_id", eb.fn.countAll<number>().as("n")])
      .groupBy("p.notice_id")
      .execute(),
    namesFor(ctx, alone),
    db
      .selectFrom("core_rule_change")
      .select(["notice_id", "applied_at"])
      .where("notice_id", "in", ids)
      .execute(),
  ]);
  return rows.map((r) => {
    const mine = counts.filter((c) => c.notice_id === r.id);
    const of = (state: string) => Number(mine.find((c) => c.state === state)?.n ?? 0);
    const again = r.again_at ?? r.sent_at;
    const next = again ? new Date(Date.parse(again) + AGAIN_MS).toISOString() : null;
    const one = onePerson(jsonColumn(r.audience) as Audience);
    const calledOff = r.state === "sent" && r.stopped_at !== null;
    const undone =
      (r.from_amount !== null && r.applied_at === null) ||
      rules.some((c) => c.notice_id === r.id && c.applied_at === null);
    return {
      id: r.id,
      what: r.what as (typeof WHAT)[number],
      title: r.title,
      words: r.words,
      startsOn: r.starts_on ? String(r.starts_on).slice(0, 10) : null,
      channels: channelsOf(r),
      who: (one && names.get(one)) || r.audience_label,
      state: r.state as "scheduled" | "sent" | "stopped",
      sendAt: r.send_at,
      sentAt: r.sent_at,
      sentBy: r.sender ?? null,
      told: of("told"),
      sending: of("queued"),
      opened: mine.reduce((sum, c) => sum + Number(c.opened), 0),
      later: of("waiting"),
      notTold: of("not_told"),
      leftOut: of("left_out"),
      price:
        r.from_amount === null
          ? null
          : {
              plan: r.plan_title ?? "",
              from: Number(r.from_amount),
              to: Number(r.to_amount),
              currency: r.currency ?? "",
              started: r.applied_at !== null && !calledOff,
            },
      rest: calledOff ? 0 : Number(rests.find((x) => x.notice_id === r.id)?.n ?? 0),
      calledOff,
      againAt: next && next > ctx.now ? next : null,
      canStop: r.state === "scheduled" || (r.state === "sent" && undone && !calledOff),
    };
  });
}

export const noticeList = defineOperation({
  name: "notice.list",
  description:
    "What customers were told, the newest first: when, how, how many heard and how many opened it. " +
    "Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(noticeOut) }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  handler: async (_input, ctx) => ({ items: await noticesOut(ctx) }),
});

export const noticeGet = defineOperation({
  name: "notice.get",
  description:
    "One notice with everyone it is for: who was told and opened it, who is told later or left " +
    "out and why, and for a new price each person's first payment at it and whether it has " +
    "changed. Read-only.",
  input: z.object({ id: idSchema }),
  output: noticeOut.extend({
    people: z.array(
      personRow.extend({
        id: z.string(),
        state: z.enum(["queued", "waiting", "told", "not_told", "left_out", "stopped"]),
        reason: reasonSchema.nullable(),
        toldAt: z.string().nullable(),
        openedAt: z.string().nullable(),
        again: z.string().nullable().describe("When someone told later is looked at again"),
        price: z
          .object({
            from: z.number(),
            to: z.number(),
            on: z.string().describe("Their first payment at the new price"),
            leaveBefore: z.string(),
            now: z.enum(["coming", "changed", "leaving", "kept"]),
          })
          .nullable(),
      }),
    ),
  }),
  permission: RIGHT,
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const db = ctx.db as Db;
    const [notice] = await noticesOut(ctx, input.id);
    if (!notice) throw new NotFoundError("notice", input.id);
    const rows = await db
      .selectFrom("core_notice_person as p")
      .leftJoin("core_subscription as s", "s.id", "p.subscription_id")
      .leftJoin("core_subscription_leaving as l", (join) =>
        join.onRef("l.subscription_id", "=", "p.subscription_id").on("l.state", "=", "leaving"),
      )
      .selectAll("p")
      .select(["s.amount", "s.ended_at", "s.cancel_at", "s.cancel_at_period_end", "s.moves_at"])
      .select("l.id as leaving_id")
      .where("p.notice_id", "=", input.id)
      .orderBy("p.created_at")
      .orderBy("p.id")
      .limit(2000)
      .execute();
    const names = await namesFor(
      ctx,
      rows.flatMap((r) => (r.about_id ? [r.person_id, r.about_id] : [r.person_id])),
    );
    const people = rows.map((r) => {
      const facts = r.facts === null ? null : (jsonColumn(r.facts) as RiseFacts);
      const left = r.leaving_id || r.ended_at || r.cancel_at || Number(r.cancel_at_period_end ?? 0);
      const now = () => {
        if (facts && Number(r.amount) === facts.to) return "changed" as const;
        if (left) return "leaving" as const;
        return r.state === "told" && r.reason === null && r.moves_at !== null
          ? ("coming" as const)
          : r.state === "queued"
            ? ("coming" as const)
            : ("kept" as const);
      };
      return {
        id: r.id,
        personId: r.person_id,
        name: names.get(r.person_id) ?? "",
        about: r.about_id ? (names.get(r.about_id) ?? "") : null,
        state: r.state as "told",
        reason: r.reason as z.infer<typeof reasonSchema> | null,
        toldAt: r.told_at,
        openedAt: r.opened_at,
        again: r.state === "waiting" ? r.next_at : null,
        price: facts
          ? {
              from: facts.from,
              to: facts.to,
              on: facts.on,
              leaveBefore: facts.leaveBefore,
              now: now(),
            }
          : null,
      };
    });
    people.sort((a, b) => a.name.localeCompare(b.name));
    return { ...notice, people };
  },
});

async function requireNotice(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_notice")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("notice", id);
  return row;
}

export const noticeAgain = defineOperation({
  name: "notice.again",
  description:
    "Send a notice again to the people who have not opened it, the same way as before, at most " +
    "once a day. Someone no way reached is tried again; for a new price they get the whole " +
    "notice from then.",
  input: z.object({ id: idSchema }),
  output: z.object({ count: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  readAgain: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const notice = await requireNotice(ctx, input.id);
    if (notice.state !== "sent") {
      throw new ConflictError("This was not sent, so there is nothing to send again.", {
        rule: "not_sent",
      });
    }
    if (notice.stopped_at) {
      throw new ConflictError("This change was called off, so there is nothing to send again.", {
        rule: "called_off",
      });
    }
    const last = notice.again_at ?? notice.sent_at;
    if (last && Date.parse(last) + AGAIN_MS > Date.parse(ctx.now)) {
      throw new ConflictError("This went out less than a day ago. Try again tomorrow.", {
        rule: "again_too_soon",
      });
    }
    const channels = channelsOf(notice);
    const rise = await loadRise(ctx.db as Db, notice.id);
    const rest = await restOf(ctx.db as Db, [notice.id])
      .selectAll("p")
      .execute();
    if (!rest.length) {
      throw new ConflictError("Nobody is left to send it to.", { rule: "all_opened" });
    }
    noticesAsRead(ctx, [notice]);
    peopleAsRead(ctx, rest);
    for (const row of rest) {
      const sends = Number(row.sends) + 1;
      // Nobody told them, so their price is worked out afresh, with its whole notice.
      const afresh = rise !== null && row.state === "not_told";
      ctx.write(
        ctx.db
          .updateTable("core_notice_person")
          .set(
            afresh
              ? { state: "waiting", reason: null, facts: null, next_at: ctx.now, sends }
              : {
                  ...(row.state === "not_told" ? { state: "queued" as const, reason: null } : {}),
                  ...queuedOn(channels, ctx.now, row.visit_id),
                  sends,
                },
          )
          .where("id", "=", row.id),
      );
      const { id, person_id: personId, visit_id: visitId } = row;
      if (!afresh) await queueSends(ctx, channels, { id, personId, sends, visitId });
    }
    ctx.write(
      ctx.db.updateTable("core_notice").set({ again_at: ctx.now }).where("id", "=", notice.id),
    );
    return { count: rest.length };
  },
});

const reasonText = z.string().trim().min(1).max(300).describe("Kept in the history");

export const noticeKeepPrice = defineOperation({
  name: "notice.keepPrice",
  description:
    "Let one person keep the price they pay, though they were or would be told of a new one, " +
    "with a reason that is recorded. Someone already told gets a message that theirs stays. " +
    "Not once they have paid the new price.",
  input: z.object({ id: idSchema.describe("Their row in notice.get"), reason: reasonText }),
  output: z.object({ told: z.boolean().describe("They were sent a message that it stays") }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  readAgain: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_notice_person")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row?.subscription_id) throw new NotFoundError("notice", input.id);
    const notice = await requireNotice(ctx, row.notice_id);
    const { told } = await keepPrices(ctx, notice, [row], { reason: "kept", why: input.reason });
    return { told: told > 0 };
  },
});

export const noticeStop = defineOperation({
  name: "notice.stop",
  description:
    "Stop a notice that has not been sent, or a new price or rule before its day. Everyone keeps " +
    "the price they pay, and people already told of a new one get a message that it stays.",
  input: z.object({ id: idSchema, reason: reasonText }),
  output: z.object({ told: z.number().describe("People sent a message that their price stays") }),
  permission: RIGHT,
  risk: "write",
  actors: ["human"],
  readAgain: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const [now] = await noticesOut(ctx, input.id);
    const notice = await requireNotice(ctx, input.id);
    if (!now?.canStop) {
      throw new ConflictError("This has already happened, so it can't be stopped.", {
        rule: "too_late",
      });
    }
    // One that went out a moment before has people to put right: read again.
    noticesAsRead(ctx, [notice]);
    ctx.write(
      ctx.db
        .updateTable("core_notice")
        // A notice that was sent stays sent: people read it. Its price or rule stops.
        .set(
          notice.state === "scheduled"
            ? { state: "stopped", stopped_at: ctx.now }
            : { stopped_at: ctx.now },
        )
        .where("id", "=", notice.id),
      ctx.db
        .updateTable("core_rule_change")
        .set({ stopped_at: ctx.now })
        .where("notice_id", "=", notice.id)
        .where("applied_at", "is", null),
      ctx.db
        .updateTable("core_price_rise")
        .set({ applied_at: ctx.now })
        .where("notice_id", "=", notice.id)
        .where("applied_at", "is", null),
    );
    recordHostChange(ctx, {
      object: "notice",
      id: notice.id,
      action: "update",
      after: { stopped: true, why: input.reason },
    });
    if (!now.price || notice.state === "scheduled") return { told: 0 };
    const rows = await ctx.db
      .selectFrom("core_notice_person")
      .selectAll()
      .where("notice_id", "=", notice.id)
      .where("state", "in", ["queued", "waiting", "told", "not_told"])
      .execute();
    return keepPrices(ctx, notice, rows, { reason: "stopped", why: input.reason });
  },
});

function hostOnly(ctx: HandlerContext) {
  if (ctx.origin.surface !== "system") {
    throw new ForbiddenError("Only the host's own cron runs this");
  }
}

export const noticeStart = defineOperation({
  name: "notice.start",
  description:
    "Send the notices whose time has come, and change the rules whose day it is. The host's own " +
    "cron; never called by an account.",
  input: z.object({}),
  output: z.object({ told: z.number(), rules: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  readAgain: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    hostOnly(ctx);
    const rules = await applyRules(ctx);
    const due = await ctx.db
      .selectFrom("core_notice")
      .selectAll()
      .where("state", "=", "scheduled")
      .where("send_at", "<=", ctx.now)
      .orderBy("send_at")
      .limit(5)
      .execute();
    noticesAsRead(ctx, due);
    let told = 0;
    for (const notice of due) {
      const rise = await loadRise(ctx.db as Db, notice.id);
      // Turned off since it was planned: nothing goes, and it says so.
      const off = rise && !(await loadNoticeSettings(ctx.db as Db)).riseOn;
      ctx.write(
        ctx.db
          .updateTable("core_notice")
          .set(
            off ? { state: "stopped", stopped_at: ctx.now } : { state: "sent", sent_at: ctx.now },
          )
          .where("id", "=", notice.id)
          .where("state", "=", "scheduled"),
      );
      if (!off) told += await startNotice(ctx, notice, rise);
    }
    return { told, rules };
  },
});

export const noticeFollow = defineOperation({
  name: "notice.follow",
  description:
    "Record who a notice reached, write the new price of those who were told, and look again at " +
    "those told later. The host's own cron; never called by an account.",
  input: z.object({}),
  output: z.object({ told: z.number() }),
  permission: RIGHT,
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  readAgain: true,
  mcp: { expose: false },
  handler(_input, ctx) {
    hostOnly(ctx);
    return followNotices(ctx);
  },
});

export const noticeOperations = [
  noticeSettingsGet,
  noticeSettingsUpdate,
  noticeOptions,
  noticeCheck,
  noticeTest,
  noticeSend,
  noticeList,
  noticeGet,
  noticeAgain,
  noticeKeepPrice,
  noticeStop,
  noticeStart,
  noticeFollow,
] as const;
