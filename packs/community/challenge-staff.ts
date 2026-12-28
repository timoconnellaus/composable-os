// Challenges, the business's side (stage 184): make one and put it on Home, see how everybody is
// doing, put a count right, add someone or take them out, tell everybody something, give the prize
// and post the shout-out. How they are doing is the host's count (`tally.list`, ADR 2440), read each
// time: nothing here keeps a number.
//
// The words come from people; a prize and a shout-out are a person's own act (`humanOnly`): nobody
// is given anything, or named to others, because an assistant thought so.
import {
  anywaySchema,
  businessZone,
  currencyDigits,
  dateIn,
  defineTool,
  type ExtensionContext,
  OpsCallError,
  throughAnyway,
  WHO_CAN,
  z,
} from "@composable-os/sdk";
import { challengeFields, challengeOf, day, num, oneOf } from "./challenge-tools.ts";
import { all, namesOf } from "./check.ts";
import { postAsBusiness } from "./gym-posts.ts";
import {
  CHALLENGE,
  COUNT_VALUES,
  ENTRY,
  GIVE_AT_ONCE,
  GROUP,
  type HostRecord,
  LOG,
  LOG_MOST,
  MAX_WORDS,
  type Page,
  PRIZE_VALUES,
  UNIT_VALUES,
} from "./names.ts";
import { codeOf, id, is, text } from "./tools.ts";

const TEST = "programs.test";
/** The most people one challenge's page reads. */
const PEOPLE = 1000;

const read = (ctx: ExtensionContext, object: string, recordId: string) =>
  ctx.ops.call<HostRecord & { updatedAt?: string }>("record.get", { object, id: recordId });

const wrong = (message: string, field: string, rule?: string) =>
  new OpsCallError("invalid_input", message, { field, ...(rule ? { rule } : {}) });

/**
 * Body weight and body fat are never a challenge (ADR 2440). Nothing a challenge can count is
 * either; this stops one being asked for by its name, or through a test made for it. "Bodyweight",
 * a kind of class, is neither.
 */
const BODY =
  /\b(body[ -]?fat|fat[ -]?loss|(lose|losing|lost|loses) (the most )?(weight|fat|kilos|kgs?|pounds|inches)|weight[ -]?loss|weigh[ -]?ins?|body weight|bmi|waist|biggest losers?)\b/i;

/** Everybody's place in one, the newest first. */
async function placesOf(ctx: ExtensionContext, challengeId: string, states: readonly string[]) {
  const items: HostRecord[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: HostRecord[]; nextCursor: string | null } = await all(ctx, ENTRY, {
      filter: {
        and: [is("challenge", challengeId), { field: "state", op: "in", value: states }],
      },
      sort: { field: "createdAt", direction: "desc" },
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && items.length < PEOPLE);
  return items;
}

interface StaffTally {
  people: { person: string; value: number; last: string | null; shoutOut: string | null }[];
  ways: string[];
  ends: string | null;
}
const tallyOf = (ctx: ExtensionContext, of: string | null) =>
  ctx.ops.call<StaffTally>("tally.list", { object: ENTRY, of });

/** Whether someone made it: the target, or with none, anything at all that counted. */
const madeIt = (target: number | null, one: { value: number; last: string | null } | undefined) =>
  one !== undefined && (target === null ? one.last !== null : one.value >= target);

const PHASES = ["draft", "coming", "on", "over", "off"] as const;
const row = z.object({
  ...challengeFields,
  phase: z
    .enum(PHASES)
    .describe(
      "draft; coming: on Home and not started; on; over: past its last day; off: called off",
    ),
  people: z.number().int().describe("How many are in it"),
});

const phaseOf = (record: HostRecord, today: string): (typeof PHASES)[number] => {
  const { state, from, until } = record.values;
  if (state === "off") return "off";
  if (state !== "on") return "draft";
  if (text(until) && (text(until) as string) < today) return "over";
  return text(from) && (text(from) as string) > today ? "coming" : "on";
};

export const challengeList = defineTool({
  description:
    "Every challenge of the {term:business}'s, the ones ending last first: what counts, how many " +
    "by when, whether it is a draft, on or over, and how many people are in it. `ways` is what " +
    "this {term:business} can count. Read-only.",
  input: z.object({}),
  output: z.object({
    challenges: z.array(row),
    ways: z.array(z.enum(COUNT_VALUES)),
    currency: z.string().nullable(),
    today: z.string(),
  }),
  risk: "read",
  async handler(_input, ctx) {
    const [page, { ways }, settings, zone] = await Promise.all([
      all(ctx, CHALLENGE, { sort: { field: "until", direction: "desc" }, limit: 100 }),
      tallyOf(ctx, null),
      ctx.ops.call<{ baseCurrency?: string | null }>("settings.get", {}),
      businessZone(ctx),
    ]);
    const today = dateIn(new Date(), zone);
    const { groups } = await ctx.ops.call<{ groups: { value: string | null; count: number }[] }>(
      "record.groups",
      { object: ENTRY, groupBy: "challenge", filter: is("state", "in") },
    );
    const people = new Map(groups.map((one) => [one.value, one.count]));
    return {
      challenges: page.items.map((record) => ({
        ...challengeOf(record),
        phase: phaseOf(record, today),
        people: people.get(record.id) ?? 0,
      })),
      ways: COUNT_VALUES.filter((one) => ways.includes(one)),
      currency: settings.baseCurrency ?? null,
      today,
    };
  },
});

const person = z.object({
  entryId: z.string(),
  personId: z.string(),
  name: z.string(),
  paying: z.boolean().describe("Held while they pay in the app"),
  value: z.number(),
  last: z.string().nullable().describe("When the last one that counted was"),
  made: z.boolean(),
  prizeAt: z.string().nullable(),
  paid: z.number().nullable().describe("What they paid in the app, in the major unit"),
  shoutOut: z.boolean().describe("They said yes to shout-outs"),
});

const settingsShape = z.object({
  price: z.number().nullable(),
  otherPrice: z.number().nullable(),
  classTypes: z.array(z.string()),
  test: z.string().nullable(),
  program: z.string().nullable(),
  agesFrom: z.number().nullable(),
  agesTo: z.number().nullable(),
  agesIn: z.enum(["years", "months"]).nullable(),
  whoCan: z.array(z.enum(WHO_CAN)),
  whoAway: z.number().nullable(),
  whoPostcodes: z.string().nullable(),
  whoProofs: z.array(z.string()),
  whoPlans: z.array(z.string()),
});
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const sameList = (a: unknown, b: unknown) =>
  JSON.stringify(list(a).sort()) === JSON.stringify(list(b).sort());

/**
 * A field of another pack's (its classes, tests, programs and plans), to write. It is not there
 * while that pack is off and the host refuses one it doesn't know, so an empty one is written only
 * to empty what the challenge has.
 */
function theirs(held: HostRecord | null, field: string, value: string | string[] | null) {
  const empty = (one: unknown) => (Array.isArray(one) ? !one.length : !one);
  return empty(value) && empty(held?.values[field]) ? {} : { [field]: value };
}

export const challengePeople = defineTool({
  description:
    "One challenge with everybody in it: how many of theirs count so far, when the last one " +
    "was, whether they made it, and whether they were given the prize; and how it is set up. " +
    "Read-only.",
  input: z.object({ challengeId: id }),
  output: z.object({
    challenge: row,
    setUp: settingsShape,
    group: z
      .object({
        id: z.string(),
        name: z.string(),
        chat: z.boolean().describe("Its people may chat in it, once chats are on"),
      })
      .nullable(),
    shoutOut: z
      .object({
        words: z.string().nullable().describe("What it would say; null: nobody to name yet"),
        postedAt: z.string().nullable(),
      })
      .describe("Its shout-out: only those who made it and said yes to being named"),
    people: z.array(person).describe("Who is furthest first"),
    fixed: z.boolean().describe("Someone joined: what counts can no longer change"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const record = await read(ctx, CHALLENGE, input.challengeId);
    const [places, tally, zone] = await Promise.all([
      placesOf(ctx, record.id, ["in", "pending", "left"]),
      tallyOf(ctx, record.id),
      businessZone(ctx),
    ]);
    const { values: v } = record;
    const groupId = text(v.group);
    const live = places.filter((one) => one.values.state !== "left");
    const [names, groups] = await Promise.all([
      namesOf(
        ctx,
        "person",
        live.map((one) => text(one.values.person)),
      ),
      groupId
        ? ctx.ops.call<Page>("record.list", {
            object: GROUP,
            filter: { field: "id", op: "eq", value: groupId },
            limit: 1,
          })
        : { items: [] },
    ]);
    const c = challengeOf(record);
    const counts = new Map(tally.people.map((one) => [one.person, one]));
    const people = live.flatMap((one) => {
      const personId = text(one.values.person);
      if (!personId) return [];
      const count = counts.get(personId);
      return [
        {
          entryId: one.id,
          personId,
          name: names.get(personId) ?? "Someone",
          paying: one.values.state === "pending",
          value: count?.value ?? 0,
          last: count?.last ?? null,
          made: madeIt(c.target, count),
          prizeAt: text(one.values.prizeAt),
          paid: text(one.values.paidAt) ? num(one.values.price) : null,
          shoutOut: Boolean(count?.shoutOut),
        },
      ];
    });
    return {
      challenge: {
        ...c,
        phase: phaseOf(record, dateIn(new Date(), zone)),
        people: people.filter((one) => !one.paying).length,
      },
      setUp: {
        price: num(v.price),
        otherPrice: num(v.otherPrice),
        classTypes: list(v.classTypes),
        test: text(v.test),
        program: text(v.program),
        agesFrom: num(v.agesFrom),
        agesTo: num(v.agesTo),
        agesIn: oneOf(["years", "months"] as const, v.agesIn),
        whoCan: WHO_CAN.filter((one) => list(v.whoCan).includes(one)),
        whoAway: num(v.whoAway),
        whoPostcodes: text(v.whoPostcodes),
        whoProofs: list(v.whoProofs),
        whoPlans: list(v.whoPlans),
      },
      group: groupId
        ? {
            id: groupId,
            name: text(groups.items[0]?.values.name) ?? c.name,
            chat: groups.items[0]?.values.chat === true,
          }
        : null,
      shoutOut: { words: shoutOutOf(c, tally.people), postedAt: text(v.shoutedAt) },
      people: people.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name)),
      fixed: places.length > 0,
    };
  },
});

const money = z.number().min(0).max(100_000).multipleOf(0.01).nullable();

export const saveChallenge = defineTool({
  description:
    "Makes a challenge or changes one, whole: a term left out is emptied. What counts: classes " +
    "(all or some class types), visits, people's own workouts, a number they log, or the best " +
    "result in one test; how many (none: as many as they can), from and to, the last day to " +
    "join, who can join, the price, the board and the prize. `onHome` puts it on everyone's Home; " +
    "left false it stays as it is, a new one a draft. Never about body weight or body fat. Once " +
    "someone has joined, what counts stays. An AI's call waits for a person.",
  input: z.object({
    challengeId: id.optional().describe("The one to change; left out, a new one"),
    name: z.string().trim().min(1).max(80),
    about: z.string().trim().max(1000).nullable().default(null),
    picture: z.string().max(64).nullable().default(null).describe("From the media library"),
    counts: z.enum(COUNT_VALUES).default("classes"),
    unit: z.enum(UNIT_VALUES).nullable().default(null),
    target: z.number().positive().max(10_000_000).nullable().default(null),
    from: day.nullable().default(null),
    until: day.nullable().default(null),
    joinUntil: day.nullable().default(null),
    price: money.default(null).describe("For people on a plan; null: free"),
    otherPrice: money.default(null).describe("For everybody else; null: the same"),
    board: z.boolean().default(true),
    bands: z.boolean().default(false).describe('The board says "20 or more", never who is ahead'),
    prize: z.enum(PRIZE_VALUES).default("none"),
    prizeCredit: money.default(null),
    prizeText: z.string().trim().max(120).nullable().default(null),
    shoutOut: z.boolean().default(false),
    group: z.boolean().default(false).describe("A group for whoever joins"),
    chat: z
      .boolean()
      .optional()
      .describe("They chat in it. It also needs Chat in groups, in Community settings"),
    classTypes: z.array(id).max(50).optional(),
    test: id.nullable().optional(),
    program: id.nullable().optional(),
    agesFrom: z.number().int().min(0).max(120).nullable().default(null),
    agesTo: z.number().int().min(0).max(120).nullable().default(null),
    agesIn: z.enum(["years", "months"]).nullable().default(null),
    whoCan: z.array(z.enum(WHO_CAN)).default([]),
    whoAway: z.number().int().min(1).max(120).nullable().default(null),
    whoPostcodes: z.string().trim().max(2000).nullable().default(null),
    whoProofs: z.array(id).max(50).default([]),
    whoPlans: z.array(id).max(100).optional(),
    onHome: z.boolean().default(false),
  }),
  output: z.object({ id: z.string(), onHome: z.boolean() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    const { challengeId, onHome, bands, group, chat, ...given } = input;
    const held = challengeId ? await read(ctx, CHALLENGE, challengeId) : null;
    if (held?.values.state === "off") {
      throw wrong("This one was called off. Make a new one.", "challengeId", "off");
    }
    const live = onHome || held?.values.state === "on";
    if (BODY.test(given.name)) {
      throw wrong(
        "A challenge can't be about body weight or body fat. Name what people do.",
        "name",
        "body",
      );
    }
    const isTest = given.counts === "test";
    const test = isTest ? (given.test ?? null) : null;
    if (test && BODY.test(text((await read(ctx, TEST, test)).values.name) ?? "")) {
      throw wrong("A challenge can't be about body weight or body fat.", "test", "body");
    }
    const unit = given.counts === "log" ? given.unit : null;
    if (held && (await placesOf(ctx, held.id, ["in", "pending", "left"])).length) {
      const was = held.values;
      if (
        was.counts !== given.counts ||
        (text(was.unit) ?? null) !== unit ||
        (text(was.test) ?? null) !== test ||
        (given.counts === "classes" &&
          given.classTypes !== undefined &&
          !sameList(was.classTypes, given.classTypes))
      ) {
        throw wrong("People have joined, so what counts can't change.", "counts", "joined");
      }
    }
    const lacks = live ? await lacking(ctx, { ...given, unit, test }) : null;
    if (lacks) throw wrong(lacks.message, lacks.field, "lacks");

    const groupId = await groupFor(ctx, held, given.name, group, chat);
    const values: Record<string, unknown> = {
      name: given.name,
      about: given.about,
      picture: given.picture,
      counts: given.counts,
      unit,
      // The best result counts: there is nothing to add up to a target.
      target: isTest ? null : given.target,
      from: given.from,
      until: given.until,
      joinUntil: given.joinUntil,
      price: given.price,
      otherPrice: given.otherPrice,
      board: given.board,
      boardShows: bands && !isTest ? "bands" : "places",
      prize: given.prize,
      prizeCredit: given.prize === "credit" ? given.prizeCredit : null,
      prizeText: given.prize === "product" || given.prize === "draw" ? given.prizeText : null,
      shoutOut: given.shoutOut,
      group: groupId,
      agesFrom: given.agesFrom,
      agesTo: given.agesTo,
      agesIn: given.agesFrom === null && given.agesTo === null ? null : given.agesIn,
      whoCan: given.whoCan,
      whoAway: given.whoAway,
      whoPostcodes: given.whoPostcodes,
      whoProofs: given.whoProofs,
      // Each only where the pack it comes from is on.
      ...(given.classTypes === undefined
        ? {}
        : theirs(held, "classTypes", given.counts === "classes" ? given.classTypes : [])),
      ...(given.test === undefined ? {} : theirs(held, "test", test)),
      ...(given.program === undefined ? {} : theirs(held, "program", given.program)),
      ...(given.whoPlans === undefined ? {} : theirs(held, "whoPlans", given.whoPlans)),
      ...(onHome ? { state: "on" } : {}),
    };
    if (held) {
      await ctx.ops.call("record.update", { object: CHALLENGE, id: held.id, values });
      return { id: held.id, onHome: live };
    }
    const made = await ctx.ops.call<HostRecord>("record.create", { object: CHALLENGE, values });
    return { id: made.id, onHome: live };
  },
});

type Terms = z.output<typeof saveChallenge.input>;

/** What a challenge people can join still lacks, in words, and where. */
async function lacking(
  ctx: ExtensionContext,
  t: Omit<Terms, "challengeId" | "onHome" | "bands" | "group" | "chat" | "test"> & {
    test: string | null;
  },
): Promise<{ field: string; message: string } | null> {
  const no = (field: string, message: string) => ({ field, message });
  if (!t.from) return no("from", "Choose the day it starts");
  if (!t.until) return no("until", "Choose its last day");
  if (t.until < t.from) return no("until", "It ends before it starts");
  if (t.joinUntil && t.joinUntil > t.until) {
    return no("joinUntil", "People join by its last day");
  }
  if (t.counts === "log" && !t.unit) return no("unit", "Choose what they log");
  if (t.counts === "test" && !t.test) return no("test", "Choose the test");
  const { ways } = await tallyOf(ctx, null);
  if (!ways.includes(t.counts)) return no("counts", "You can't count that here yet");
  if (t.prize === "credit" && !t.prizeCredit) return no("prizeCredit", "Say how much credit");
  if ((t.prize === "product" || t.prize === "draw") && !t.prizeText) {
    return no("prizeText", t.prize === "draw" ? "Say what the draw is for" : "Say what they get");
  }
  return null;
}

/** The challenge's group: kept under its name, made when asked for, closed when no longer wanted. */
async function groupFor(
  ctx: ExtensionContext,
  held: HostRecord | null,
  name: string,
  wanted: boolean,
  chat: boolean | undefined,
): Promise<string | null> {
  const chats = chat === undefined ? {} : { chat };
  const has = text(held?.values.group);
  if (has) {
    await ctx.ops.call("record.update", {
      object: GROUP,
      id: has,
      values: wanted ? { name, state: "active", ...chats } : { state: "archived" },
    });
    return wanted ? has : null;
  }
  if (!wanted) return null;
  const made = await ctx.ops.call<HostRecord>("record.create", {
    object: GROUP,
    values: { name, people: "rule", posts: true, state: "active", ...chats },
  });
  return made.id;
}

export const callOffChallenge = defineTool({
  description:
    "Calls a challenge off for good: it leaves everyone's Home, everybody is out of it, and " +
    "whoever paid in the app is owed their money back, which a person approves. Refused once it " +
    "is over. An AI's call waits for a person.",
  input: z.object({ challengeId: id }),
  output: z.object({ calledOff: z.boolean() }),
  risk: "destructive",
  personApproves: true,
  async handler(input, ctx) {
    const record = await read(ctx, CHALLENGE, input.challengeId);
    if (record.values.state === "off") return { calledOff: true };
    // People finished it and had what they paid for: nobody is owed it back.
    if (phaseOf(record, dateIn(new Date(), await businessZone(ctx))) === "over") {
      throw wrong("It's over, so it can't be called off", "challengeId", "over");
    }
    await ctx.ops.call("record.update", {
      object: CHALLENGE,
      id: record.id,
      values: { state: "off" },
    });
    const group = text(record.values.group);
    if (group) {
      await ctx.ops.call("record.update", {
        object: GROUP,
        id: group,
        values: { state: "archived" },
      });
    }
    return { calledOff: true };
  },
});

export const addToChallenge = defineTool({
  description:
    "Puts a person in a challenge that is on, for whoever asks at the desk. What they did in its " +
    "days counts. Anything to pay is taken at the desk: nothing is charged here. The host refuses " +
    "someone outside its ages or it is not for, whom a person on the staff may let past. An " +
    "AI's call waits for a person.",
  input: z.object({ challengeId: id, personId: id, anyway: anywaySchema.optional() }),
  output: z.object({ entryId: z.string() }),
  risk: "write",
  // It may cost something, which somebody then has to take at the desk.
  personApproves: true,
  async handler(input, ctx) {
    const [record, { items }] = await Promise.all([
      read(ctx, CHALLENGE, input.challengeId),
      all(ctx, ENTRY, {
        filter: {
          and: [
            is("challenge", input.challengeId),
            is("person", input.personId),
            { field: "state", op: "in", value: ["pending", "in", "left"] },
          ],
        },
        limit: 1,
      }),
    ]);
    if (record.values.state !== "on") {
      throw wrong("Put it on Home first", "challengeId", "not_on");
    }
    const [had] = items;
    if (had?.values.state === "in") return { entryId: had.id };
    if (had?.values.state === "pending") {
      throw new OpsCallError("conflict", "They're paying for it in the app now", {
        rule: "paying",
      });
    }
    const entryId = await throughAnyway(input.anyway, async (past) => {
      if (had) {
        await ctx.ops.call("record.update", {
          object: ENTRY,
          id: had.id,
          values: { state: "in", ...past },
        });
        return had.id;
      }
      const made = await ctx.ops.call<HostRecord>("record.create", {
        object: ENTRY,
        values: { challenge: record.id, person: input.personId, state: "in", ...past },
      });
      return made.id;
    });
    return { entryId };
  },
});

export const takeOutOfChallenge = defineTool({
  description:
    "Takes a person out of a challenge: they are off its board at once and can't join it again " +
    "themselves. What they paid in the app is owed back, which a person approves. An AI's call " +
    "waits for a person.",
  input: z.object({ entryId: id }),
  output: z.object({ out: z.boolean() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: ENTRY,
      id: input.entryId,
      values: { state: "removed" },
    });
    return { out: true };
  },
});

export const putCountRight = defineTool({
  description:
    "Adds to a person's count in a challenge, or takes from it (a number below 0), with why. A " +
    "class ticked or unticked counts by itself: this is for what the app doesn't know of. Not " +
    "for a result in a test, which is put right on the result. An AI's call waits for a person.",
  input: z.object({
    entryId: id,
    amount: z
      .number()
      .min(-LOG_MOST)
      .max(LOG_MOST)
      .multipleOf(0.01)
      .refine((n) => n !== 0, "Say how many to add or take off"),
    note: z.string().trim().min(1).max(120).describe("Why. The person reads it."),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    const place = await read(ctx, ENTRY, input.entryId);
    const record = await read(ctx, CHALLENGE, text(place.values.challenge) ?? "");
    const c = challengeOf(record);
    if (c.counts === "test") {
      throw wrong("Change the result itself, on their page", "entryId", "test");
    }
    if (c.counts !== "log" && !Number.isInteger(input.amount)) {
      throw wrong("Give a whole number", "amount");
    }
    const today = dateIn(new Date(), await businessZone(ctx));
    // On a day of the challenge, or it would not count: today, or the nearest day it has.
    const date = c.until && today > c.until ? c.until : c.from && today < c.from ? c.from : today;
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: LOG,
      values: {
        challenge: record.id,
        person: text(place.values.person),
        amount: input.amount,
        date,
        note: input.note,
        byStaff: true,
      },
    });
    return { id: made.id };
  },
});

export const messageChallenge = defineTool({
  description:
    "Posts to everybody in a challenge as the {term:business}, in the challenge's group: only " +
    "they read it. Refused when it has no group. An AI's call waits for a person.",
  input: z.object({ challengeId: id, words: z.string().trim().min(1).max(MAX_WORDS) }),
  output: z.object({ postId: z.string() }),
  risk: "write",
  personApproves: true,
  async handler(input, ctx) {
    const group = text((await read(ctx, CHALLENGE, input.challengeId)).values.group);
    if (!group) throw wrong("This challenge has no group to post in", "challengeId", "no_group");
    return { postId: await postAsBusiness(ctx, { words: input.words, group }) };
  },
});

export const givePrizes = defineTool({
  description:
    "Gives the challenge's prize to people who made it, after someone looked: credit goes on " +
    "their account; a product or an entry in a draw is written down as given, and handed over or " +
    "drawn by hand. Each is given once, however often this is called. Credit over what the " +
    "person giving it may give waits for an admin.",
  input: z.object({ challengeId: id, entryIds: z.array(id).min(1).max(GIVE_AT_ONCE) }),
  output: z.object({
    given: z.number().int(),
    waiting: z.number().int().describe("Credit that waits for an admin's approval"),
    not: z.array(z.object({ entryId: z.string(), why: z.string() })),
  }),
  risk: "write",
  humanOnly: true,
  async handler(input, ctx) {
    const c = challengeOf(await read(ctx, CHALLENGE, input.challengeId));
    if (c.prize === "none") throw wrong("This challenge has no prize", "challengeId", "no_prize");
    const [tally, settings] = await Promise.all([
      tallyOf(ctx, c.id),
      ctx.ops.call<{ baseCurrency?: string | null }>("settings.get", {}),
    ]);
    const counts = new Map(tally.people.map((one) => [one.person, one]));
    const out = { given: 0, waiting: 0, not: [] as { entryId: string; why: string }[] };
    const not = (entryId: string, why: string) => out.not.push({ entryId, why });
    for (const entryId of new Set(input.entryIds)) {
      const place = await read(ctx, ENTRY, entryId);
      const { values: v } = place;
      const personId = text(v.person);
      if (v.challenge !== c.id || v.state !== "in" || !personId) {
        not(entryId, "They're not in this challenge");
        continue;
      }
      if (text(v.prizeAt)) continue;
      if (!madeIt(c.target, counts.get(personId))) {
        not(entryId, "They haven't made it. Put their count right first if that's wrong.");
        continue;
      }
      const mark = (values: Record<string, unknown>, since?: string) =>
        ctx.ops.call<{ updatedAt?: string }>("record.update", {
          object: ENTRY,
          id: entryId,
          values,
          ...(since ? { unchangedSince: since } : {}),
        });
      try {
        // Written down first, and only if nobody did meanwhile: two presses give one prize.
        await mark(
          {
            prizeAt: new Date().toISOString(),
            prizeBy: ctx.caller?.kind === "staff" ? ctx.caller.userId : null,
          },
          place.updatedAt,
        );
      } catch (error) {
        if (codeOf(error) !== "conflict") throw error;
        not(entryId, "Someone changed this just now. Look again.");
        continue;
      }
      if (c.prize !== "credit") {
        out.given++;
        continue;
      }
      try {
        await ctx.ops.call("credit.giveForTool", {
          personId,
          amount: Math.round((c.prizeCredit ?? 0) * 10 ** currencyDigits(settings.baseCurrency)),
          why: `Finished ${c.name}`,
        });
        out.given++;
      } catch (error) {
        if (codeOf(error) === "pending_approval") {
          out.waiting++;
          continue;
        }
        // Not given after all, so not written down as given.
        await mark({ prizeAt: null, prizeBy: null });
        not(
          entryId,
          codeOf(error) === "forbidden"
            ? "You can't give credit. Ask an admin to press Give."
            : error instanceof Error
              ? error.message
              : "The credit wasn't given",
        );
      }
    }
    return out;
  },
});

export const undoPrize = defineTool({
  description:
    "Writes a prize down as not given after all: Give was pressed for the wrong person, or an " +
    "admin said no to the credit. Credit already on their account stays there until someone takes " +
    "it back (credit.takeBack).",
  input: z.object({ entryId: id }),
  output: z.object({ entryId: z.string() }),
  risk: "write",
  humanOnly: true,
  async handler(input, ctx) {
    await read(ctx, ENTRY, input.entryId);
    await ctx.ops.call("record.update", {
      object: ENTRY,
      id: input.entryId,
      values: { prizeAt: null, prizeBy: null },
    });
    return { entryId: input.entryId };
  },
});

export const shoutOutChallenge = defineTool({
  description:
    "Posts on Home, once, as the {term:business}, the first names of whoever made the challenge " +
    "and said yes to shout-outs (challengePeople's shoutOut says it first). Someone who didn't " +
    "say yes is never named, nor anyone under 18.",
  input: z.object({ challengeId: id }),
  output: z.object({ postId: z.string() }),
  risk: "write",
  humanOnly: true,
  async handler(input, ctx) {
    const record = await read(ctx, CHALLENGE, input.challengeId);
    const words = shoutOutOf(challengeOf(record), (await tallyOf(ctx, record.id)).people);
    if (!words) throw wrong("There's nobody to name yet", "challengeId", "nobody");
    if (text(record.values.shoutedAt)) {
      throw new OpsCallError("conflict", "The shout-out is already posted", { rule: "shouted" });
    }
    const mark = (shoutedAt: string | null, since?: string) =>
      ctx.ops.call("record.update", {
        object: CHALLENGE,
        id: record.id,
        values: { shoutedAt },
        ...(since ? { unchangedSince: since } : {}),
      });
    // Written down first, so two presses post it once; taken back when it wasn't posted after all.
    await mark(new Date().toISOString(), record.updatedAt);
    try {
      return { postId: await postAsBusiness(ctx, { words }) };
    } catch (error) {
      await mark(null);
      throw error;
    }
  },
});

/** The shout-out for whoever made it and said yes to being named; null when there is nobody. */
function shoutOutOf(c: ReturnType<typeof challengeOf>, people: StaffTally["people"]) {
  const names = people
    .flatMap((one) => (one.shoutOut && madeIt(c.target, one) ? [one.shoutOut] : []))
    .sort((a, b) => a.localeCompare(b));
  return names.length ? shoutOutWords(c.name, names) : null;
}

/** "Well done to everyone who finished 20 classes in 8 weeks: Priya N, Sam T and 40 more." */
export function shoutOutWords(challenge: string, names: readonly string[]): string {
  const head = `Well done to everyone who finished ${challenge}: `;
  const said: string[] = [];
  for (const name of names) {
    if (`${head}${[...said, name].join(", ")} and ${names.length} more.`.length > MAX_WORDS) break;
    said.push(name);
  }
  const more = names.length - said.length;
  const last = more ? `${more} more` : (said.pop() as string);
  return `${head}${said.length ? `${said.join(", ")} and ` : ""}${last}.`;
}
