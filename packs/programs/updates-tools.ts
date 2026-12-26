// Weekly updates (stage 176): what a client reads and sends, and what their coach reads and
// answers. Who may read an answer is the host's rule (`customer.private` with `carers`, ADR 2360):
// the client and the coach they sent it to while they are their coach; never other staff, search,
// an assistant or an automation. What is asked and when it is due is `programs.updatedue`, which
// holds no answer, so what happens by itself (updates-automations.ts) works on that alone.
import {
  defineTool,
  type ExtensionContext,
  OpsCallError,
  unroutineText,
  z,
} from "@composable-os/sdk";
import { addDays, dateInZone, WEEKDAYS, type Weekday } from "./timetable.ts";
import {
  all,
  and,
  type Filter,
  get,
  gymZone,
  id,
  list,
  num,
  type RecordShape,
  text,
} from "./tools.ts";
import {
  ANSWER_WORDS_MAX,
  type Answer,
  answersOf,
  type DueState,
  EVERY,
  type Every,
  hourInZone,
  missedInARow,
  NOTE_MAX,
  nextDue,
  QUESTION_KINDS,
  QUESTION_WORDS_MAX,
  QUESTIONS_MAX,
  type Question,
  questionsProblem,
  READY_QUESTIONS,
  REPLY_MAX,
  type Rhythm,
} from "./updates.ts";

export const UPDATE = "programs.update";
export const DUE = "programs.updatedue";
export const ANSWER = "programs.updateanswer";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const COACH = "programs:coach";
/** An assignment in one of these says who looks after its person now (its `team`). */
export const LOOKED_AFTER = ["generating", "active"];

// --- What goes in and out -------------------------------------------------------------------------

const question = z.object({
  id: z.string().min(1).max(40),
  kind: z
    .enum(QUESTION_KINDS)
    .describe("rating: 1 to 5; number; yesno; words; photo (one at most); body: a body number"),
  words: z.string().trim().min(1).max(QUESTION_WORDS_MAX),
  low: z.string().trim().max(30).optional().describe("rating: what 1 means"),
  high: z.string().trim().max(30).optional().describe("rating: what 5 means"),
  unit: z.string().trim().max(12).optional().describe("A number's unit: hours, kg"),
});
const answer = question.extend({
  number: z.number().optional(),
  yes: z.boolean().optional(),
  text: z.string().optional(),
});
const every = z.enum(EVERY);
const day = z.enum(WEEKDAYS);
const hour = z.number().int().min(9).max(22).describe("The hour of the gym's day it is due by");
const state = z.enum(["waiting", "sent", "missed", "excused"]);

const dueOut = z.object({
  id: z.string(),
  every,
  day: z.string().describe("The gym's day it is due"),
  dueAt: z.string(),
  hour: z.number().describe("The hour of that day it is due by"),
  state,
  coach: z.string().nullable(),
  questions: z.array(question),
});
const sentOut = z.object({
  /** The due record's id. */
  id: z.string(),
  every,
  day: z.string(),
  dueAt: z.string(),
  hour: z.number(),
  sentAt: z.string().nullable(),
  late: z.boolean(),
  coach: z.string().nullable(),
  answers: z.array(answer),
  photo: z.string().nullable(),
  reply: z.string().nullable(),
  repliedAt: z.string().nullable(),
});

export const setUpOut = z.object({
  id: z.string(),
  every,
  day,
  hour: z.number(),
  questions: z.array(question),
  on: z.boolean(),
  next: z.string().nullable().describe("The next day one is due; null while it is off"),
});

// --- Reads shared -----------------------------------------------------------------------------------

export interface UpdateSettings {
  on: boolean;
  every: Every;
  day: Weekday;
  hour: number;
  /** The coach is told after this many missed in a row. */
  tellAfter: number;
  /** A written notice after this many; null: none is sent. */
  noticeAfter: number | null;
  noticeWords: string;
}

const oneOf = <T extends string>(options: readonly T[], value: unknown, otherwise: T): T =>
  options.find((o) => o === value) ?? otherwise;

/** The pack's own settings, for a client's call, a coach's and an automation's alike. */
export async function updateSettings(ctx: ExtensionContext): Promise<UpdateSettings> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  return settingsFrom(values);
}

export const settingsFrom = (values: Record<string, unknown>): UpdateSettings => ({
  on: values.updates === true,
  every: oneOf(EVERY, values.updatesEvery, "week"),
  day: oneOf(WEEKDAYS, values.updatesDay, "sun"),
  hour: Number(values.updatesHour ?? 18) || 18,
  tellAfter: num(values.updatesTellAfter) ?? 2,
  noticeAfter: values.updatesNotice === true ? (num(values.updatesNoticeAfter) ?? 4) : null,
  noticeWords: text(values.updatesNoticeWords)?.trim() ?? "",
});

const listOf = <T>(value: unknown): T[] => (value as { all?: T[] } | null | undefined)?.all ?? [];
export const questionsOf = (r: RecordShape): Question[] => listOf<Question>(r.values.questions);

const everyOf = (r: RecordShape): Every => oneOf(EVERY, r.values.every, "week");
export const rhythmOf = (r: RecordShape): Rhythm => ({
  every: everyOf(r),
  day: oneOf(WEEKDAYS, r.values.day, "sun"),
  hour: Number(r.values.hour ?? 18) || 18,
  from: text(r.values.from) ?? "",
});

const isLate = (r: RecordShape, given: RecordShape | undefined) => {
  const [sent, due] = [text(given?.values.sentAt), text(r.values.dueAt)];
  return sent !== null && due !== null && Date.parse(sent) > Date.parse(due);
};

const hourOf = (r: RecordShape) =>
  hourInZone(text(r.values.dueAt) ?? "", text(r.values.timezone) ?? "UTC");

const dueShape = (r: RecordShape): z.infer<typeof dueOut> => ({
  id: r.id,
  every: everyOf(r),
  day: text(r.values.day) ?? "",
  dueAt: text(r.values.dueAt) ?? "",
  hour: hourOf(r),
  state: oneOf(state.options, r.values.state, "waiting"),
  coach: text(r.values.coachName),
  questions: questionsOf(r),
});

/** The coach's name, when this update is on them: null for one who has only just taken over. */
const nameOn = (due: RecordShape | undefined, coach: string | null) =>
  due && text(due.values.coach) === coach ? text(due.values.coachName) : null;

const sentShape = (due: RecordShape, given: RecordShape): z.infer<typeof sentOut> => ({
  id: due.id,
  every: everyOf(due),
  day: text(due.values.day) ?? "",
  dueAt: text(due.values.dueAt) ?? "",
  hour: hourOf(due),
  sentAt: text(given.values.sentAt),
  late: isLate(due, given),
  coach: nameOn(due, text(given.values.coach)),
  answers: listOf<Answer>(given.values.answers),
  photo: text(given.values.photo),
  reply: text(given.values.reply),
  repliedAt: text(given.values.repliedAt),
});

/** The answers of these updates the caller may read, by the update. */
async function answersBy(
  ctx: ExtensionContext,
  dues: readonly string[],
): Promise<Map<string, RecordShape>> {
  const out = new Map<string, RecordShape>();
  for (let at = 0; at < dues.length; at += 200) {
    const page = await list(ctx, ANSWER, {
      filter: { field: "due", op: "in", value: dues.slice(at, at + 200) },
      limit: 200,
    });
    for (const r of page.items) out.set(text(r.values.due) ?? "", r);
  }
  return out;
}

const newestFirst = { field: "dueAt", direction: "desc" } as const;

/**
 * Whether answers may be kept of this person: nobody under 18 is asked, since only a coach would
 * read what they said. The host's rule (`customer.adults`), asked before anything is offered.
 */
async function isAdult(ctx: ExtensionContext, personId?: string): Promise<boolean> {
  const { may } = await ctx.ops.call<{ may: boolean }>("record.adultMayKeep", {
    object: ANSWER,
    ...(personId ? { personId } : {}),
  });
  return may;
}

// --- The client's ---------------------------------------------------------------------------------

/**
 * The signed-in member's coach now, as `coachesOf` finds everyone's: the one on the newest program
 * that is running. What they send goes to nobody else, whoever asked for it.
 */
async function myCoach(ctx: ExtensionContext): Promise<string | null> {
  const { items } = await list(ctx, ASSIGNMENT, {
    filter: and(
      { field: "kind", op: "eq", value: "personal" },
      { field: "state", op: "in", value: LOOKED_AFTER },
      { field: "coach", op: "is_not_null" },
    ) as Filter,
    sort: { field: "startDate", direction: "desc" },
    limit: 1,
  });
  return text(items[0]?.values.coach);
}

/** Updates a client reads back. */
const HISTORY_MAX = 26;

export const updatesMine = defineTool({
  description:
    "For the signed-in member: the updates their coach asks for. The ones to send now (the " +
    "newest of each, late ones too) with their questions, the ones they sent with their answers " +
    "and the coach's reply, newest first, and the crisis line of the gym's country, shown under " +
    "the last question of every update. Nothing to send for someone under 18, or with no coach now. " +
    "If their coach has changed, how many earlier updates the new one can't read (earlier): " +
    "theirs to share or not. Read-only.",
  input: z.object({}),
  output: z.object({
    today: z.string(),
    toSend: z.array(dueOut),
    sent: z.array(sentOut),
    messages: z
      .array(
        z.object({
          id: z.string(),
          coach: z.string().nullable(),
          words: z.string(),
          at: z.string(),
        }),
      )
      .describe("What the coach or the gym wrote after some were missed, newest first"),
    earlier: z
      .object({
        coachId: z.string().describe("Who would read them: given back to updatesShare"),
        coach: z.string().nullable(),
        count: z.number(),
      })
      .nullable(),
    help: z.object({
      name: z.string(),
      phone: z.string().nullable(),
      dial: z.string().nullable(),
      emergency: z.string().nullable(),
      url: z.string(),
    }),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const [zone, settings, dues, coach, adult, line] = await Promise.all([
      gymZone(ctx),
      updateSettings(ctx),
      list(ctx, DUE, { sort: newestFirst, limit: 100 }),
      myCoach(ctx),
      isAdult(ctx),
      ctx.ops.call<{
        name: string;
        phone: string | null;
        dial: string | null;
        emergency: string | null;
        url: string;
      }>("settings.helpLine", {}),
    ]);
    const now = Date.now();
    const seen = new Set<string>();
    const toSend = [];
    for (const r of dues.items) {
      if (Date.parse(text(r.values.opensAt) ?? "") > now) continue;
      const from = text(r.values.update) ?? r.id;
      if (seen.has(from)) continue;
      seen.add(from);
      const is = r.values.state;
      if (settings.on && adult && coach && (is === "waiting" || is === "missed")) {
        toSend.push({ ...dueShape(r), coach: nameOn(r, coach) });
      }
    }
    const sent = dues.items.filter((r) => r.values.state === "sent").slice(0, HISTORY_MAX);
    const answers = await answersBy(
      ctx,
      sent.map((r) => r.id),
    );
    const hidden = coach
      ? [...answers.values()].filter(
          (a) => text(a.values.coach) !== coach && text(a.values.shownTo) !== coach,
        ).length
      : 0;
    return {
      today: dateInZone(new Date(now), zone),
      toSend,
      sent: sent.flatMap((r) => {
        const given = answers.get(r.id);
        return given ? [sentShape(r, given)] : [];
      }),
      messages: dues.items.flatMap((r) => {
        const from = text(r.values.coachName);
        const said = (words: string | null, at: string | null, by: string | null) =>
          words && at ? [{ id: `${r.id}-${by ? "note" : "notice"}`, coach: by, words, at }] : [];
        return [
          ...said(text(r.values.note), text(r.values.noteAt), from ?? ""),
          ...said(text(r.values.notice), text(r.values.noticeAt), null),
        ];
      }),
      earlier:
        coach && hidden
          ? {
              coachId: coach,
              coach: nameOn(
                dues.items.find((r) => text(r.values.coach) === coach),
                coach,
              ),
              count: hidden,
            }
          : null,
      help: {
        name: line.name,
        phone: line.phone,
        dial: line.dial,
        emergency: line.emergency,
        url: line.url,
      },
    };
  },
});

export const updateSend = defineTool({
  description:
    "For the signed-in member: send an update to their coach, the answer to each question by its " +
    "id (one left out is sent empty) and the photo's file if it asks for one. Only the newest of " +
    "each can be sent, late or not; one sent already stays as it was sent. It goes to the coach " +
    "they have now, whoever asked for it, and is refused with none, or for someone under 18. Read " +
    "by the member and that coach alone.",
  input: z.object({
    id,
    answers: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          number: z.number().min(-100_000).max(100_000).optional(),
          yes: z.boolean().optional(),
          text: z.string().max(ANSWER_WORDS_MAX).optional(),
        }),
      )
      .max(QUESTIONS_MAX),
    photo: id.optional().describe("A private photo uploaded for it"),
  }),
  output: z.object({ sent: z.boolean(), late: z.boolean(), coach: z.string().nullable() }),
  risk: "write",
  audiences: ["customer"],
  redact: ["answers"],
  customerFields: {
    [ANSWER]: ["label", "due", "day", "coach", "sentAt", "answers", "photo"],
    [DUE]: ["state"],
  },
  async handler(input, ctx) {
    const due = await get(ctx, DUE, input.id);
    const was = text(due.values.state) ?? "waiting";
    if (was === "sent") {
      const given = (await answersBy(ctx, [due.id])).get(due.id);
      const to = text(given?.values.coach);
      return { sent: false, late: isLate(due, given), coach: nameOn(due, to) };
    }
    if (!(await updateSettings(ctx)).on) {
      throw new OpsCallError("forbidden", "Updates are turned off.", {
        rule: "updates_off",
      });
    }
    const [newest] = (
      await list(ctx, DUE, {
        filter: and(
          { field: "update", op: "eq", value: text(due.values.update) },
          { field: "opensAt", op: "lte", value: new Date().toISOString() },
        ) as Filter,
        sort: newestFirst,
        limit: 1,
      })
    ).items;
    if (newest?.id !== due.id) {
      throw new OpsCallError("conflict", "This one has closed. Send the newest one instead.", {
        rule: "update_closed",
      });
    }
    // The coach may have changed since it was asked for: what they say goes to who can read it.
    let coach = await myCoach(ctx);
    if (!coach) {
      throw new OpsCallError("forbidden", "You don't have a coach to send this to right now.", {
        rule: "no_coach",
      });
    }
    const questions = questionsOf(due);
    const answers = answersOf(questions, input.answers);
    if (!answers) {
      throw new OpsCallError("invalid_input", "Pick a number from 1 to 5", { rule: "rating" });
    }
    if (input.photo && !questions.some((q) => q.kind === "photo")) {
      throw new OpsCallError("invalid_input", "This update doesn't ask for a photo");
    }
    try {
      await ctx.ops.call("my.create", {
        object: ANSWER,
        values: {
          label: "Update",
          due: due.id,
          day: due.values.day,
          coach,
          sentAt: new Date().toISOString(),
          answers: { all: answers },
          ...(input.photo ? { photo: input.photo } : {}),
        },
      });
    } catch (error) {
      // Sent twice at once, or sent before and not marked: the first one's answers stay.
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      coach = text((await answersBy(ctx, [due.id])).get(due.id)?.values.coach) ?? coach;
    }
    const name = nameOn(due, coach);
    const mark = (from: string) =>
      ctx.ops.call("my.update", {
        object: DUE,
        id: due.id,
        from,
        // Who it was sent to, when it is not who asked, is put on it by the pack's own work
        // (updateSent): a customer's call changes no field the host keeps.
        values: { state: "sent" },
      });
    try {
      await mark(was);
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      // It was marked missed, or sent, a moment before.
      const now = text((await get(ctx, DUE, due.id)).values.state) ?? was;
      if (now !== "sent") await mark(now);
    }
    return { sent: true, late: Date.now() > Date.parse(text(due.values.dueAt) ?? ""), coach: name };
  },
});

export const updatesShare = defineTool({
  description:
    "For the signed-in member whose coach has changed: let the new coach read the updates they " +
    "sent before, with their answers and the replies. coachId is the one they were shown " +
    "(updatesMine's earlier): refused if their coach has changed since. Until they say so the new " +
    "coach reads only those sent since they became their coach. Returns how many were shared.",
  input: z.object({ coachId: id }),
  output: z.object({ shared: z.number() }),
  risk: "write",
  audiences: ["customer"],
  customerFields: { [ANSWER]: ["shownTo"] },
  async handler({ coachId: coach }, ctx) {
    if ((await myCoach(ctx)) !== coach) {
      throw new OpsCallError("conflict", "Your coach has changed. Nothing was shown to anyone.", {
        rule: "coach_changed",
      });
    }
    const mine = await all(ctx, ANSWER, undefined, { field: "day", direction: "desc" }, 1000);
    let shared = 0;
    for (const a of mine.items) {
      if (text(a.values.coach) === coach || text(a.values.shownTo) === coach) continue;
      await ctx.ops.call("my.update", { object: ANSWER, id: a.id, values: { shownTo: coach } });
      shared += 1;
    }
    return { shared };
  },
});

// --- The coach's ---------------------------------------------------------------------------------

const me = (ctx: ExtensionContext): string => {
  if (ctx.caller?.kind !== "staff") throw new OpsCallError("forbidden", "A coach's own list");
  return ctx.caller.userId;
};

const sessionDone = z.object({
  name: z.string().nullable(),
  date: z.string().nullable(),
  state: z.string().nullable().describe("planned, done or skipped"),
});
const missedOut = z.object({
  /** The newest update they missed: what a message or an excuse is about. */
  id: z.string(),
  personId: z.string(),
  person: z.string().nullable(),
  every,
  count: z.number().describe("Missed in a row"),
  days: z.array(z.object({ id: z.string(), day: z.string() })).describe("Each one, newest first"),
  words: z.string().describe("A message ready to send, theirs to change"),
  messagedOn: z.string().nullable().describe("The day the coach last wrote about this run"),
});

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] ?? "";

/** A message ready to send to someone who has missed a few. */
const readyWords = (person: string | null, count: number, daily: boolean) =>
  `Hi ${firstName(person) || "there"}, I haven't had your last ${count === 1 ? "update" : `${count} updates`}. ` +
  `Is everything OK? ${daily ? "Send me today's" : "Send me one"} when you can.`;

/** The coach's updates of the last while, newest first, by client and set-up. */
async function runsOf(ctx: ExtensionContext, coach: string) {
  const since = new Date(Date.now() - 200 * 86_400_000).toISOString();
  const { items } = await all(
    ctx,
    DUE,
    and(
      { field: "coach", op: "eq", value: coach },
      { field: "dueAt", op: "gte", value: since },
    ) as Filter,
    newestFirst,
    4000,
  );
  const by = new Map<string, RecordShape[]>();
  for (const r of items) {
    const key = `${text(r.values.person)}/${text(r.values.update)}`;
    const run = by.get(key) ?? [];
    run.push(r);
    by.set(key, run);
  }
  return { items, runs: [...by.values()] };
}
const stateOf = (r: RecordShape): DueState => oneOf(state.options, r.values.state, "waiting");

/** The clients a coach looks after, by name, each with what they are asked themselves. */
async function clientsOf(
  ctx: ExtensionContext,
  today: string,
  people: readonly string[],
  names: ReadonlyMap<string, string | null>,
) {
  const asked = await all(ctx, UPDATE, undefined, { field: "createdAt", direction: "asc" }, 4000);
  const out = [];
  for (const personId of people) {
    const name =
      names.get(personId) ??
      (await ctx.ops.call<{ displayName?: string | null }>("person.get", { id: personId }))
        .displayName ??
      null;
    out.push({
      personId,
      name,
      setUps: asked.items
        .filter((r) => text(r.values.person) === personId)
        .map((r) => setUpShape(r, today)),
    });
  }
  return out.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}

export const updates = defineTool({
  description:
    "A coach's own list of their clients' updates: the new ones (sent and not answered), oldest " +
    "first, each with what the client answered the time before beside it and their sessions of " +
    "that week; the ones they answered lately; the ones waiting to be sent; and each client who " +
    "has missed several in a row, once, with a message ready to send; and every client they look " +
    "after with what each is asked, and when. Only what was sent to the " +
    "caller, or shown to them by the client. For a person: an assistant reads no answer. Read-only.",
  input: z.object({
    only: z.enum(["missed"]).optional().describe("Just who has missed several, for Today"),
  }),
  output: z.object({
    on: z.boolean(),
    today: z.string(),
    tellAfter: z.number(),
    unanswered: z.number().describe("How many were sent and wait for a reply"),
    clients: z.array(
      z.object({
        personId: z.string(),
        name: z.string().nullable(),
        setUps: z.array(setUpOut).describe("What they are asked themselves, not through a plan"),
      }),
    ),
    fresh: z.array(
      sentOut.extend({
        personId: z.string(),
        person: z.string().nullable(),
        before: z.array(answer).describe("The time before, by the same question's id; empty: none"),
        beforeDay: z.string().nullable(),
        sessions: z.array(sessionDone),
      }),
    ),
    answered: z.array(sentOut.extend({ personId: z.string(), person: z.string().nullable() })),
    waiting: z.array(dueOut.extend({ personId: z.string(), person: z.string().nullable() })),
    missed: z.array(missedOut),
  }),
  risk: "read",
  permission: COACH,
  humanOnly: true,
  async handler(input, ctx) {
    const coach = me(ctx);
    const [settings, zone] = await Promise.all([updateSettings(ctx), gymZone(ctx)]);
    const { items, runs } = await runsOf(ctx, coach);
    const who = (r: RecordShape) => ({
      personId: text(r.values.person) ?? "",
      person: text(r.values.personName),
    });
    // Somebody they still look after: a run that stopped with the coaching is nobody's to chase.
    const cared = new Set(
      (
        await all(
          ctx,
          ASSIGNMENT,
          and(
            { field: "coach", op: "eq", value: coach },
            { field: "state", op: "in", value: LOOKED_AFTER },
          ) as Filter,
          { field: "startDate", direction: "desc" },
          2000,
        )
      ).items.map((a) => text(a.values.person)),
    );
    const runsMissed = !settings.on
      ? []
      : runs.flatMap((run) => {
          const count = missedInARow(run.map(stateOf));
          const [first] = run;
          if (!first || count < settings.tellAfter || !cared.has(text(first.values.person)))
            return [];
          const their: RecordShape[] = [];
          for (const r of run) {
            if (stateOf(r) === "sent") break;
            if (stateOf(r) === "missed") their.push(r);
          }
          const newest = their[0];
          if (!newest) return [];
          const every = everyOf(newest);
          const wrote = their
            .map((r) => text(r.values.noteAt))
            .filter((at) => at !== null)
            .sort()
            .at(-1);
          return [
            {
              id: newest.id,
              ...who(newest),
              every,
              count,
              days: their.map((r) => ({ id: r.id, day: text(r.values.day) ?? "" })),
              words: readyWords(text(newest.values.personName), count, every === "day"),
              messagedOn: wrote ? dateInZone(new Date(wrote), zone) : null,
            },
          ];
        });
    // Someone marked as under 18 after they were asked: nobody chases them.
    const missed: typeof runsMissed = [];
    for (const one of runsMissed) if (await isAdult(ctx, one.personId)) missed.push(one);
    const sent = items.filter((r) => stateOf(r) === "sent" && cared.has(text(r.values.person)));
    const fresh = sent.filter((r) => !text(r.values.repliedAt)).reverse();
    const base = {
      on: settings.on,
      today: dateInZone(new Date(), zone),
      tellAfter: settings.tellAfter,
      unanswered: fresh.length,
      missed,
    };
    if (input.only) return { ...base, clients: [], fresh: [], answered: [], waiting: [] };

    const answered = sent.filter((r) => text(r.values.repliedAt)).slice(0, 50);
    const answers = await answersBy(
      ctx,
      sent.map((r) => r.id),
    );
    const sessions = new Map<string, RecordShape[]>();
    const weekOf = async (due: RecordShape) => {
      const person = text(due.values.person) ?? "";
      const until = text(due.values.day) ?? "";
      const key = `${person}/${until}`;
      const have = sessions.get(key);
      if (have) return have;
      const page = await list(ctx, SESSION, {
        filter: and(
          { field: "person", op: "eq", value: person },
          { field: "date", op: "gte", value: addDays(until, -6) },
          { field: "date", op: "lte", value: until },
        ) as Filter,
        sort: { field: "date", direction: "asc" },
        limit: 30,
      });
      sessions.set(key, page.items);
      return page.items;
    };
    const out = [];
    for (const r of fresh.slice(0, 100)) {
      const given = answers.get(r.id);
      if (!given) continue;
      const run = runs.find((of) => of.includes(r)) ?? [];
      const before = run
        .slice(run.indexOf(r) + 1)
        .find((o) => stateOf(o) === "sent" && answers.has(o.id));
      out.push({
        ...sentShape(r, given),
        ...who(r),
        before: before ? listOf<Answer>(answers.get(before.id)?.values.answers) : [],
        beforeDay: before ? text(before.values.day) : null,
        sessions: (await weekOf(r)).map((s) => ({
          name: text(s.values.name),
          date: text(s.values.date),
          state: text(s.values.state),
        })),
      });
    }
    const now = Date.now();
    return {
      ...base,
      clients: await clientsOf(
        ctx,
        base.today,
        [...cared].filter((person) => person !== null),
        new Map(items.map((r) => [text(r.values.person) ?? "", text(r.values.personName)])),
      ),
      fresh: out,
      answered: answered.flatMap((r) => {
        const given = answers.get(r.id);
        return given ? [{ ...sentShape(r, given), ...who(r) }] : [];
      }),
      waiting: items
        .filter((r) => stateOf(r) === "waiting" && Date.parse(text(r.values.opensAt) ?? "") <= now)
        .map((r) => ({ ...dueShape(r), ...who(r) })),
    };
  },
});

export const updateHistory = defineTool({
  description:
    "One client's updates as their coach reads them, newest first: what they answered, the photo " +
    "and the reply. Only those sent to the caller while they are that client's coach, and the " +
    "earlier ones the client chose to show them. For a person. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({ sent: z.array(sentOut) }),
  risk: "read",
  permission: COACH,
  humanOnly: true,
  async handler(input, ctx) {
    const { items } = await list(ctx, ANSWER, {
      filter: { field: "person", op: "eq", value: input.personId },
      sort: { field: "day", direction: "desc" },
      limit: 100,
    });
    if (!items.length) return { sent: [] };
    const dues = await list(ctx, DUE, {
      filter: { field: "id", op: "in", value: items.map((a) => text(a.values.due)) },
      limit: 100,
    });
    const by = new Map(dues.items.map((d) => [d.id, d]));
    return {
      sent: items.flatMap((a) => {
        const due = by.get(text(a.values.due) ?? "");
        return due ? [sentShape(due, a)] : [];
      }),
    };
  },
});

export const updateReply = defineTool({
  description:
    "A coach answers an update sent to them. The client gets an alert that their coach replied, " +
    "without the words. Sent again it changes the reply and tells nobody twice. A person's own " +
    "words: never an assistant's.",
  input: z.object({ id, reply: z.string().trim().min(1).max(REPLY_MAX) }),
  output: z.object({ repliedAt: z.string() }),
  risk: "write",
  permission: COACH,
  humanOnly: true,
  redact: ["reply"],
  async handler(input, ctx) {
    const given = (await answersBy(ctx, [input.id])).get(input.id);
    if (!given) throw new OpsCallError("not_found", "There is no such update of a client of yours");
    const at = text(given.values.repliedAt) ?? new Date().toISOString();
    await ctx.ops.call("record.update", {
      object: ANSWER,
      id: given.id,
      values: { reply: input.reply, repliedAt: at },
    });
    const due = await get(ctx, DUE, input.id);
    if (!text(due.values.repliedAt)) {
      await ctx.ops.call("record.update", {
        object: DUE,
        id: due.id,
        values: { repliedAt: at },
      });
    }
    return { repliedAt: at };
  },
});

export const updateExcuse = defineTool({
  description:
    "Excuse updates a client did not send, or one still to be sent: they don't count as missed. " +
    "Several at once (the app was down). With undo, puts back ones excused by mistake. One the " +
    "client sent is left as it is.",
  input: z.object({ ids: z.array(id).min(1).max(100), undo: z.boolean().optional() }),
  output: z.object({ changed: z.number() }),
  risk: "write",
  permission: COACH,
  humanOnly: true,
  async handler(input, ctx) {
    let changed = 0;
    for (const one of new Set(input.ids)) {
      const due = await get(ctx, DUE, one);
      const was = stateOf(due);
      const past = Date.parse(text(due.values.dueAt) ?? "") <= Date.now();
      const to = input.undo ? (past ? "missed" : "waiting") : "excused";
      if (was === "sent" || was === to || (input.undo && was !== "excused")) continue;
      await ctx.ops.call("record.update", {
        object: DUE,
        id: one,
        from: was,
        values: { state: to },
      });
      changed += 1;
    }
    return { changed };
  },
});

export const updateMessage = defineTool({
  description:
    "A coach writes to a client who has missed several updates in a row: an alert on their phone " +
    "with the coach's words, which they also find beside their update. No links and no phone " +
    "numbers. A person's own words: never an assistant's.",
  input: z.object({ id, words: z.string().trim().min(1).max(NOTE_MAX) }),
  output: z.object({ sentAt: z.string() }),
  risk: "write",
  permission: COACH,
  humanOnly: true,
  redact: ["words"],
  async handler(input, ctx) {
    const due = await get(ctx, DUE, input.id);
    if (text(due.values.coach) !== me(ctx)) {
      throw new OpsCallError("not_found", "There is no such update of a client of yours");
    }
    // One line: it is said in an alert.
    const words = input.words.replace(/\s+/g, " ");
    // The host holds back a message with one of these in it, and nobody would be told.
    if (unroutineText(words, NOTE_MAX)) {
      throw new OpsCallError(
        "invalid_input",
        "Take out any link, address or phone number. A message can't have one.",
        { rule: "message_words" },
      );
    }
    const at = new Date().toISOString();
    await ctx.ops.call("record.update", {
      object: DUE,
      id: due.id,
      values: { note: words, noteAt: at },
    });
    return { sentAt: at };
  },
});

// --- Setting one up -------------------------------------------------------------------------------

export const setUpShape = (r: RecordShape, today: string): z.infer<typeof setUpOut> => {
  const rhythm = rhythmOf(r);
  const on = r.values.on !== false;
  return {
    id: r.id,
    every: rhythm.every,
    day: rhythm.day,
    hour: rhythm.hour,
    questions: questionsOf(r),
    on,
    next: on ? nextDue(rhythm, today) : null,
  };
};

/** The same of a client; for staff who don't coach them, the host answers when they are asked. */
const isClientAdult = (ctx: ExtensionContext, personId: string) =>
  isAdult(ctx, personId).catch((error: unknown) => {
    if (error instanceof OpsCallError && error.code === "not_found") return true;
    throw error;
  });

export const updateSetUps = defineTool({
  description:
    "The updates asked of one client, each with its questions, how often and by when it is due, " +
    "whether it is on and the next day; and what a new one starts with: the gym's own day and " +
    "hour and the ready questions. Nobody under 18 is asked (adult is false). Read-only.",
  input: z.object({ personId: id }),
  output: z.object({
    allowed: z.boolean().describe("The gym has updates turned on"),
    adult: z.boolean().describe("False for someone under 18, who is never asked"),
    today: z.string(),
    setUps: z.array(setUpOut),
    start: z.object({ every, day, hour: z.number(), questions: z.array(question) }),
  }),
  risk: "read",
  permission: COACH,
  async handler(input, ctx) {
    const [settings, zone, adult, { items }] = await Promise.all([
      updateSettings(ctx),
      gymZone(ctx),
      isClientAdult(ctx, input.personId),
      list(ctx, UPDATE, {
        filter: { field: "person", op: "eq", value: input.personId },
        sort: { field: "createdAt", direction: "asc" },
        limit: 20,
      }),
    ]);
    const today = dateInZone(new Date(), zone);
    return {
      allowed: settings.on,
      adult,
      today,
      setUps: items.map((r) => setUpShape(r, today)),
      start: {
        every: settings.every,
        day: settings.day,
        hour: settings.hour,
        questions: READY_QUESTIONS.map((q) => ({ ...q })),
      },
    };
  },
});

/** What a set-up asks and when, shared with the one for a whole plan (updates-plans.ts). */
export const setUpInput = {
  id: id.optional().describe("The one to change; left out, a new one"),
  every,
  day: day.describe("The day it is due; a daily one has none that matters"),
  hour,
  questions: z.array(question).min(1).max(QUESTIONS_MAX),
  on: z.boolean().optional().describe("False stops it; what was sent stays"),
};
const setUpFields = z.object(setUpInput);

/** Makes or changes a set-up; `whose` is who it is for, which a change never moves. */
export async function saveSetUp(
  ctx: ExtensionContext,
  input: z.infer<typeof setUpFields>,
  whose: Record<string, unknown>,
): Promise<z.infer<typeof setUpOut>> {
  if (!(await updateSettings(ctx)).on) {
    throw new OpsCallError("forbidden", "Turn on Weekly updates in Programs settings first.", {
      rule: "updates_off",
    });
  }
  const problem = questionsProblem(input.questions, input.every);
  if (problem) throw new OpsCallError("invalid_input", problem, { rule: "questions" });
  const today = dateInZone(new Date(), await gymZone(ctx));
  const values: Record<string, unknown> = {
    every: input.every,
    day: input.day,
    hour: input.hour,
    questions: { all: input.questions },
    on: input.on !== false,
  };
  const before = input.id ? await get(ctx, UPDATE, input.id) : null;
  if (before) {
    for (const [field, value] of Object.entries(whose)) {
      if (text(before.values[field]) !== value) {
        throw new OpsCallError("not_found", "There is no such update of theirs");
      }
    }
    const was = rhythmOf(before);
    // Which weeks an every-2-weeks one falls on is counted from the day it was last set so.
    if (was.every !== input.every || was.day !== input.day) values.from = today;
  } else {
    values.from = today;
  }
  const saved = before
    ? await ctx.ops.call<RecordShape>("record.update", { object: UPDATE, id: before.id, values })
    : await ctx.ops.call<RecordShape>("record.create", {
        object: UPDATE,
        values: { ...values, ...whose, label: "Update" },
      });
  return setUpShape(await get(ctx, UPDATE, saved.id ?? before?.id ?? ""), today);
}

export const updateSave = defineTool({
  description:
    "Ask a client for an update: the questions, how often (every day, week, 2 weeks or month), " +
    "the day and the hour it is due by. Every day asks at most three questions. Changing the " +
    "questions changes the next one, never what was sent. Turned off, no more are asked for. " +
    "Sent to whoever is the client's coach at the time. Nobody under 18 is asked: only their coach " +
    "would read the answers.",
  input: z.object({ personId: id, ...setUpInput }),
  output: setUpOut,
  risk: "write",
  permission: COACH,
  humanOnly: true,
  async handler({ personId, ...input }, ctx) {
    // One set up before they were marked as under 18 can still be turned off.
    if (input.on !== false && !(await isClientAdult(ctx, personId))) {
      throw new OpsCallError(
        "forbidden",
        "Weekly updates are for people aged 18 and over. Only you would read what they answer.",
        { rule: "adults_only" },
      );
    }
    return saveSetUp(ctx, input, { person: personId });
  },
});
