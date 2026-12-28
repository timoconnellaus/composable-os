// Challenges in the app (stage 184): what is on, one challenge with its board, joining (free, or
// paid for by card), leaving, and a number people log. Each runs as the signed-in person.
//
// Nothing here counts anything or decides who is shown: `tally.mine` and `tally.board` answer that
// at the host's seam (ADRs 2440 and 2441), and the ages, who it is for and one place each are
// refused there too. What is here is the price someone is asked and the last day to join.
import {
  addDays,
  agesRefusal,
  agesRefusalOf,
  dateIn,
  defineTool,
  type ExtensionContext,
  heldFields,
  holdToPay,
  OpsCallError,
  payNowInput,
  whoRefusal,
  whoRefusalOf,
  z,
} from "@composable-os/sdk";
import { RESULT_MEASURES } from "@composable-os/sdk/result-words";
import { chatStates } from "./chat.ts";
import {
  CHALLENGE,
  COUNT_VALUES,
  ENTRY,
  GROUP,
  type HostRecord,
  LOG,
  LOG_MOST,
  type Page,
  PRIZE_VALUES,
  SHOWN_AFTER,
  UNIT_VALUES,
} from "./names.ts";
import { codeOf, customer, id, is, mine, text } from "./tools.ts";

export const day = z.iso.date();
export const num = (value: unknown): number | null =>
  value === null || value === undefined || value === "" || !Number.isFinite(Number(value))
    ? null
    : Number(value);
export const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  values.find((one) => one === value) ?? null;

/** What a challenge is, for a member or for staff. */
export const challengeFields = {
  id: z.string(),
  name: z.string(),
  about: z.string().nullable(),
  picture: z.string().nullable().describe("A picture of the host's media library"),
  counts: z.enum(COUNT_VALUES),
  unit: z.enum(UNIT_VALUES).nullable().describe("What a logged number is of"),
  target: z.number().nullable().describe("How many make it; null: as many as they can"),
  from: day.nullable(),
  until: day.nullable().describe("The last day that counts"),
  joinUntil: day.nullable().describe("The last day to join"),
  board: z.boolean(),
  bands: z.boolean().describe("The board shows bands, not places"),
  prize: z.enum(PRIZE_VALUES),
  prizeCredit: z.number().nullable().describe("In the major unit"),
  prizeText: z.string().nullable(),
  shoutOut: z.boolean(),
};

export function challengeOf({ id: challengeId, values: v }: HostRecord) {
  const until = text(v.until);
  return {
    id: challengeId,
    name: text(v.name) ?? "Challenge",
    about: text(v.about),
    picture: text(v.picture),
    counts: oneOf(COUNT_VALUES, v.counts) ?? "classes",
    unit: oneOf(UNIT_VALUES, v.unit),
    target: num(v.target),
    from: text(v.from),
    until,
    joinUntil: text(v.joinUntil) ?? until,
    board: v.board === true,
    bands: v.boardShows === "bands",
    prize: oneOf(PRIZE_VALUES, v.prize) ?? "none",
    prizeCredit: num(v.prizeCredit),
    prizeText: text(v.prizeText),
    shoutOut: v.shoutOut === true,
  };
}

/** The business's time zone, in which its days begin: what a customer's tool may ask. */
const zoneOf = async (ctx: ExtensionContext) =>
  (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone;

interface OwnTally {
  id: string;
  in: boolean;
  member: boolean;
  people: number;
  value: number;
  has: boolean;
  last: { title: string | null; at: string; amount: number; added: boolean }[];
}

/** What this person pays: someone on a plan the first price, anybody else the second where it has one. */
export const priceFor = (values: Record<string, unknown>, member: boolean): number => {
  const own = num(values.price) ?? 0;
  return member ? own : (num(values.otherPrice) ?? own);
};

const STATES = ["in", "paying", "open", "closed", "out"] as const;
const card = z.object({
  ...challengeFields,
  state: z
    .enum(STATES)
    .describe(
      "in: they are in it; paying: held while they pay; open: they can join; closed: the last " +
        "day to join is over; out: the business took them out",
    ),
  people: z.number().int().describe("How many are in it"),
  value: z.number().describe("Theirs so far: also before they join, as it counts then"),
  counted: z.boolean().describe("Something of theirs counted"),
  started: z.boolean(),
  over: z.boolean(),
  daysLeft: z.number().int().describe("Days left with today; 0 once it is over"),
  price: z.number().describe("What they would pay, in the major unit; 0: free"),
  currency: z.string().nullable(),
  made: z.boolean().describe("They made it"),
});

/** Days from one date to another. */
const between = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

type OwnEntry = { state: string | null; record: HostRecord };

function cardOf(
  record: HostRecord,
  tally: OwnTally | undefined,
  entries: readonly OwnEntry[],
  today: string,
  currency: string | null,
): z.infer<typeof card> {
  const c = challengeOf(record);
  const states = new Set(entries.map((e) => e.state));
  const joinable = (c.joinUntil ?? today) >= today && (c.until ?? today) >= today;
  const over = c.until !== null && c.until < today;
  const value = tally?.value ?? 0;
  return {
    ...c,
    state: states.has("in")
      ? "in"
      : states.has("pending")
        ? "paying"
        : states.has("removed")
          ? "out"
          : joinable
            ? "open"
            : "closed",
    people: tally?.people ?? 0,
    value,
    counted: tally?.has ?? false,
    started: c.from === null || c.from <= today,
    over,
    daysLeft: over || !c.until ? 0 : between(today, c.until) + 1,
    price: priceFor(record.values, tally?.member ?? false),
    currency,
    made: c.target !== null && value >= c.target,
  };
}

/** The caller's places, by challenge. */
async function entriesOf(ctx: ExtensionContext, challenge?: string) {
  const { items } = await mine(ctx, ENTRY, {
    sort: { field: "createdAt", direction: "desc" },
    limit: 100,
    ...(challenge ? { filter: is("challenge", challenge) } : {}),
  });
  const by = new Map<string, OwnEntry[]>();
  for (const record of items) {
    const of = text(record.values.challenge) ?? "";
    by.set(of, [...(by.get(of) ?? []), { state: text(record.values.state), record }]);
  }
  return by;
}

const talliesOf = async (ctx: ExtensionContext, of: string[], last = 0) =>
  of.length
    ? (await ctx.ops.call<{ tallies: OwnTally[] }>("tally.mine", { object: ENTRY, of, last }))
        .tallies
    : [];

/** The most challenges one Home is given: more than any business has on at once. */
const MOST = 20;

export const challenges = defineTool({
  description:
    "For the signed-in {term:customer}: the challenges on now that they are in or could join, " +
    "and for two weeks the finished ones they were in, theirs first: what each counts, how many " +
    "by when, how many of theirs counted so far, how many people are in it and what joining " +
    "would cost them. Read-only.",
  input: z.object({}),
  output: z.object({ challenges: z.array(card) }),
  risk: "read",
  audiences: customer,
  async handler(_input, ctx) {
    const today = dateIn(new Date(), await zoneOf(ctx));
    const [page, entries] = await Promise.all([
      ctx.ops.call<Page & { currency?: string | null }>("my.list", {
        object: CHALLENGE,
        filter: { field: "until", op: "gte", value: addDays(today, -SHOWN_AFTER) },
        sort: { field: "until", direction: "asc" },
        limit: 50,
      }),
      entriesOf(ctx),
    ]);
    const shown = page.items
      .filter((record) => {
        const own = entries.get(record.id) ?? [];
        if (own.some((e) => e.state === "in" || e.state === "pending")) return true;
        const { joinUntil, until } = challengeOf(record);
        return (
          (until ?? today) >= today &&
          (joinUntil ?? today) >= today &&
          !own.some((e) => e.state === "removed")
        );
      })
      .slice(0, MOST);
    const tallies = await talliesOf(
      ctx,
      shown.map((one) => one.id),
    );
    const cards = shown.map((record) =>
      cardOf(
        record,
        tallies.find((t) => t.id === record.id),
        entries.get(record.id) ?? [],
        today,
        page.currency ?? null,
      ),
    );
    const theirs = (one: (typeof cards)[number]) => (one.state === "in" ? 0 : 1);
    return { challenges: cards.sort((a, b) => theirs(a) - theirs(b)) };
  },
});

const boardShape = z.object({
  rows: z.array(
    z.object({
      name: z.string(),
      picture: z.string().nullable().describe("Their picture (mfl_…), when they have one"),
      you: z.boolean(),
      place: z.number().int().nullable().describe("Equal ones share a place; null in bands"),
      value: z.number().nullable(),
      band: z.number().nullable().describe("In bands: at least this many"),
    }),
  ),
  count: z.number().int(),
  you: z.boolean().describe("They said they may be shown on it"),
});

/** Names of records of another pack someone may read; none where that pack is off. */
async function titlesOf(ctx: ExtensionContext, object: string, field: string, ids: string[]) {
  if (!ids.length) return [];
  try {
    const page = await mine(ctx, object, {
      filter: { field: "id", op: "in", value: ids.slice(0, 50) },
      limit: 50,
    });
    return page.items.flatMap((one) => text(one.values[field]) ?? []);
  } catch (error) {
    if (codeOf(error) === "not_found" || codeOf(error) === "forbidden") return [];
    throw error;
  }
}

const idsIn = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

export const challenge = defineTool({
  description:
    "For the signed-in {term:customer}: one challenge that is on: what counts, their count with " +
    "the last ones that counted, the numbers they logged, and its board once they are in it: " +
    "only people who said yes to boards, never anyone under 18. Read-only.",
  input: z.object({ challengeId: id }),
  output: z.object({
    challenge: card,
    classes: z.array(z.string()).describe("The only classes that count; none named: any"),
    test: z
      .object({
        name: z.string(),
        measure: z.enum(RESULT_MEASURES).nullable(),
        lower: z.boolean().describe("A lower result is better"),
      })
      .nullable(),
    program: z.boolean().describe("Whoever joins is given a program"),
    group: z.string().nullable().describe("The name of its group"),
    chat: z
      .object({ id: z.string(), unread: z.number() })
      .nullable()
      .describe("Its group's chat, while chats are on and they are in it"),
    last: z.array(z.object({ title: z.string().nullable(), at: z.string(), amount: z.number() })),
    logs: z
      .array(
        z.object({
          id: z.string(),
          amount: z.number(),
          date: z.string(),
          note: z.string().nullable(),
          yours: z.boolean().describe("False: put right by the business"),
        }),
      )
      .describe("The newest first"),
    boardOf: boardShape
      .nullable()
      .describe("Null before they join, for someone under 18, and when it has no board"),
    zone: z.string(),
    today: z.string(),
  }),
  risk: "read",
  audiences: customer,
  async handler(input, ctx) {
    const [record, entries, [tally], zone] = await Promise.all([
      ctx.ops.call<HostRecord & { currency?: string | null }>("my.get", {
        object: CHALLENGE,
        id: input.challengeId,
      }),
      entriesOf(ctx, input.challengeId),
      talliesOf(ctx, [input.challengeId], 10),
      zoneOf(ctx),
    ]);
    const today = dateIn(new Date(), zone);
    const { values: v } = record;
    const own = entries.get(record.id) ?? [];
    const shown = cardOf(record, tally, own, today, record.currency ?? null);
    const testId = shown.counts === "test" ? text(v.test) : null;
    const [classes, test, groups, logs, board, { chats }] = await Promise.all([
      shown.counts === "classes"
        ? titlesOf(ctx, "bookings.classtype", "name", idsIn(v.classTypes))
        : [],
      testId
        ? ctx.ops
            .call<HostRecord>("my.get", { object: "programs.test", id: testId })
            .catch(() => null)
        : null,
      text(v.group) ? titlesOf(ctx, GROUP, "name", [text(v.group) as string]) : [],
      mine(ctx, LOG, {
        filter: is("challenge", record.id),
        sort: { field: "date", direction: "desc" },
        limit: 50,
      }),
      shown.state === "in"
        ? ctx.ops.call<{ board: z.infer<typeof boardShape> | null }>("tally.board", {
            object: ENTRY,
            of: record.id,
          })
        : { board: null },
      // Which chats someone is in is the host's answer: none when chats are off, or for a child.
      text(v.group) && shown.state === "in" ? chatStates(ctx) : { chats: [] },
    ]);
    const chat = chats.find((one) => one.group === text(v.group));
    return {
      challenge: shown,
      classes,
      test: test
        ? {
            name: text(test.values.name) ?? "Test",
            measure: oneOf(RESULT_MEASURES, test.values.measure),
            lower: test.values.better === "lower",
          }
        : null,
      program: Boolean(text(v.program)),
      group: groups[0] ?? null,
      chat: chat ? { id: chat.group, unread: chat.unread } : null,
      // What somebody put in is in `logs`, with who did and why.
      last: (tally?.last ?? [])
        .filter((one) => !one.added)
        .slice(0, 5)
        .map(({ title, at, amount }) => ({ title, at, amount })),
      logs: logs.items.map((one) => ({
        id: one.id,
        amount: num(one.values.amount) ?? 0,
        date: text(one.values.date) ?? today,
        note: text(one.values.note),
        yours: one.values.byStaff !== true,
      })),
      boardOf: board.board,
      zone,
      today,
    };
  },
});

const refused = z.object({
  result: z.literal("refused"),
  reason: z.string(),
  message: z.string(),
  ages: agesRefusal.optional(),
  who: whoRefusal.optional(),
});
const no = (reason: string, message: string): z.infer<typeof refused> => ({
  result: "refused",
  reason,
  message,
});

const JOINED = { result: "joined" } as const;

/** A refusal the host made, as the screen reads it; any other error goes on as it is. */
function refusalOf(error: unknown): z.infer<typeof refused> {
  const ages = agesRefusalOf(error);
  if (ages) return { result: "refused", ...ages };
  const who = whoRefusalOf(error);
  if (who) return { result: "refused", ...who };
  throw error;
}

export const joinChallenge = defineTool({
  description:
    "Joins the signed-in {term:customer} to a challenge that is on. What they did in its days " +
    "before they joined counts too. Free, or paid for by card in the phone app with payNow. " +
    "Refused after its last day to join, outside its ages, when it is not for them, and when " +
    "there is something to pay and payNow was not given. Joining twice changes nothing.",
  input: z.object({
    challengeId: id,
    payNow: payNowInput,
    price: z
      .number()
      .min(0)
      .optional()
      .describe("What they were told it costs; refused when it has changed"),
  }),
  output: z.union([
    z.object({ result: z.literal("joined") }),
    z.object({ result: z.literal("pending"), ...heldFields }),
    refused,
  ]),
  risk: "write",
  audiences: customer,
  customerFields: { [ENTRY]: ["challenge", "state"] },
  async handler(input, ctx) {
    const [record, entries, [tally], zone] = await Promise.all([
      ctx.ops.call<HostRecord>("my.get", { object: CHALLENGE, id: input.challengeId }),
      entriesOf(ctx, input.challengeId),
      talliesOf(ctx, [input.challengeId]),
      zoneOf(ctx),
    ]);
    const own = entries.get(record.id) ?? [];
    const shown = cardOf(record, tally, own, dateIn(new Date(), zone), null);
    if (shown.state === "in") return JOINED;
    if (shown.state === "out") {
      return no("out", "You were taken out of this one. Ask at the desk.");
    }
    if (shown.over || (shown.joinUntil ?? "9") < dateIn(new Date(), zone)) {
      return no("closed", "It's too late to join this one.");
    }
    try {
      // Back in after leaving: whatever it cost was paid the first time.
      const left = own.find((e) => e.state === "left");
      if (left) {
        await ctx.ops.call("my.update", {
          object: ENTRY,
          id: left.record.id,
          values: { state: "in" },
        });
        return JOINED;
      }
      if (input.price !== undefined && input.price !== shown.price) {
        return no("price_changed", "The price has changed. Check it and join again.");
      }
      if (shown.price > 0) {
        if (!input.payNow) return no("pay", "This one is paid for when you join.");
        const held = await holdToPay(ctx, {
          object: ENTRY,
          values: { challenge: record.id },
          price: shown.price,
          instead: [{ field: "challenge", op: "eq", value: record.id }],
        });
        return held.said;
      }
      await ctx.ops.call("my.create", { object: ENTRY, values: { challenge: record.id } });
      return JOINED;
    } catch (error) {
      // Pressed twice: the first one is their place.
      if (codeOf(error) === "conflict") {
        const now = (await entriesOf(ctx, record.id)).get(record.id) ?? [];
        if (now.some((e) => e.state === "in")) return JOINED;
      }
      return refusalOf(error);
    }
  },
});

export const leaveChallenge = defineTool({
  description:
    "Takes the signed-in {term:customer} out of a challenge and off its board at once. They can " +
    "join again without paying again. What they paid is not given back here.",
  input: z.object({ challengeId: id }),
  output: z.object({ left: z.boolean() }),
  risk: "write",
  audiences: customer,
  customerFields: { [ENTRY]: ["state"] },
  async handler(input, ctx) {
    const own = (await entriesOf(ctx, input.challengeId)).get(input.challengeId) ?? [];
    for (const { state, record } of own) {
      if (state !== "in") continue;
      await ctx.ops.call("my.update", {
        object: ENTRY,
        id: record.id,
        values: { state: "left" },
      });
    }
    return { left: true };
  },
});

export const logNumber = defineTool({
  description:
    "Adds a number to the signed-in {term:customer}'s count in a challenge people log a number " +
    "for (5 km, 30 minutes), for today or an earlier day of it. Only what the person said they did.",
  input: z.object({
    challengeId: id,
    amount: z.number().positive().max(LOG_MOST).multipleOf(0.01),
    date: day.optional().describe("The day they did it (YYYY-MM-DD). Left out: today."),
    note: z.string().trim().max(120).optional(),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  audiences: customer,
  customerFields: { [LOG]: ["challenge", "amount", "date", "note"] },
  async handler(input, ctx) {
    const [record, entries, zone] = await Promise.all([
      ctx.ops.call<HostRecord>("my.get", { object: CHALLENGE, id: input.challengeId }),
      entriesOf(ctx, input.challengeId),
      zoneOf(ctx),
    ]);
    const c = challengeOf(record);
    if (c.counts !== "log") {
      throw new OpsCallError("invalid_input", "This one counts by itself", { rule: "not_logged" });
    }
    if (!(entries.get(record.id) ?? []).some((e) => e.state === "in")) {
      throw new OpsCallError("invalid_input", "Join it first", { rule: "not_in" });
    }
    const today = dateIn(new Date(), zone);
    const date = input.date ?? today;
    if (date > today || (c.from && date < c.from) || (c.until && date > c.until)) {
      throw new OpsCallError("invalid_input", "Choose a day in the challenge, up to today", {
        rule: "date",
      });
    }
    const made = await ctx.ops.call<HostRecord>("my.create", {
      object: LOG,
      values: {
        challenge: record.id,
        amount: input.amount,
        date,
        ...(input.note ? { note: input.note } : {}),
      },
    });
    return { id: made.id };
  },
});

export const takeOffNumber = defineTool({
  description:
    "Deletes one number the signed-in {term:customer} logged by mistake. One the {term:business} " +
    "added to put their count right stays.",
  input: z.object({ logId: id }),
  output: z.object({ deleted: z.boolean() }),
  risk: "write",
  audiences: customer,
  async handler(input, ctx) {
    const log = await ctx.ops.call<HostRecord>("my.get", { object: LOG, id: input.logId });
    if (log.values.byStaff === true) {
      throw new OpsCallError("invalid_input", "Your count was put right here. Ask at the desk.", {
        rule: "by_staff",
      });
    }
    await ctx.ops.call("my.delete", { object: LOG, id: input.logId });
    return { deleted: true };
  },
});
