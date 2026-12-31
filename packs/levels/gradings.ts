// Grading days (stage 175, ADR 2352). An event says what it grades people for: a set of levels, and
// which of them. From then on its list says who is ready, who nearly is and what they lack, who is
// invited and who is here. Only the invited can book, unless the business opens it to everybody:
// that is the event's own `needs`, which the host asks wherever a ticket is bought (ADR 2350).
//
// The event is Ticketing's, and stays the one place its name, time, price and places are set. This
// pack keeps the name and the time as they are now, for what a member and a parent are told.
import { dateIn, defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { byWhom, make, undo } from "./change.ts";
import {
  all,
  among,
  BOOKING,
  type Ctx,
  codeOf,
  DONE,
  dayBefore,
  everythingOf,
  GRADING,
  type HostRecord,
  INVITATION,
  is,
  marksOf,
  namesOf,
  RESULT,
  STANDING,
  setsOf,
  text,
  todayOf,
  withBookings,
} from "./read.ts";
import { type Result, resultsOf } from "./results.ts";
import {
  byPerson,
  type Day,
  isCertificate,
  isNearly,
  type Level,
  type LevelSet,
  levelOf,
  nextOf,
  type Records,
} from "./rules.ts";
import { COACH, levelOut, look, rowNext, SETUP, style, towards } from "./tools.ts";

export const EVENT = "ticketing.event";
export const TICKET = "ticketing.ticket";

const id = z.string().min(1).max(64);
const LIVE = ["invited", "declined"];
/** Somebody with no class in so many days is not invited with everybody else: they may have left. */
const AWAY_DAYS = 60;

// --- What is read --------------------------------------------------------------------------------

export interface Grading {
  id: string;
  eventId: string;
  name: string;
  startsAt: string | null;
  timezone: string | null;
  setId: string;
  levelIds: string[];
  /** Everybody may book, not only the invited. */
  open: boolean;
  on: boolean;
}

const gradingOf = (record: HostRecord): Grading => {
  const v = record.values;
  return {
    id: record.id,
    eventId: text(v.event) ?? "",
    name: text(v.name) ?? "",
    startsAt: text(v.startsAt),
    timezone: text(v.timezone),
    setId: text(v.set) ?? "",
    levelIds: Array.isArray(v.levels) ? v.levels.filter((l) => typeof l === "string") : [],
    open: v.who === "everybody",
    on: v.state !== "off",
  };
};

const gradingsWhere = async (ctx: Ctx, filter: unknown) =>
  (await all(ctx, "record.list", GRADING, { filter })).map(gradingOf);

interface Event {
  id: string;
  name: string;
  startsAt: string | null;
  timezone: string | null;
  status: string | null;
  needs: unknown;
}

/** The event, or null when it is gone. */
async function eventOf(ctx: Ctx, eventId: string): Promise<Event | null> {
  const [found] = await all(ctx, "record.list", EVENT, { filter: is("id", eventId) });
  if (!found) return null;
  const v = found.values;
  return {
    id: found.id,
    name: text(v.name) ?? "",
    startsAt: text(v.startsAt),
    timezone: text(v.timezone),
    status: text(v.status),
    needs: v.needs,
  };
}

/** The event's name and time, kept on its grading as they are now. */
async function keepUp(ctx: Ctx, grading: Grading, event: Event): Promise<Grading> {
  const now = { name: event.name, startsAt: event.startsAt, timezone: event.timezone };
  const same = (Object.keys(now) as (keyof typeof now)[]).every((k) => now[k] === grading[k]);
  if (same) return grading;
  await ctx.ops.call("record.update", { object: GRADING, id: grading.id, values: now });
  return { ...grading, ...now };
}

/** A grading and its event, both here and on, the grading's copy brought up to date. */
export async function liveGrading(
  ctx: Ctx,
  gradingId: string,
): Promise<{ grading: Grading; event: Event } | null> {
  const [grading] = await gradingsWhere(ctx, is("id", gradingId));
  const event = grading?.on ? await eventOf(ctx, grading.eventId) : null;
  return grading && event ? { grading: await keepUp(ctx, grading, event), event } : null;
}

const dayOf = (grading: Grading, today: Day): Day =>
  grading.startsAt ? dateIn(grading.startsAt, grading.timezone ?? "UTC") : today;

/** Whether people may still be invited: it is on sale, and not over. */
const takesPeople = (event: Event, grading: Grading, today: Day) =>
  event.status === "on_sale" && dayOf(grading, today) >= today;

/** The levels a grading is for: those named, or every one of the set. */
const levelsOf = (grading: Grading, set: LevelSet): Level[] =>
  set.levels.filter((level) => !grading.levelIds.length || grading.levelIds.includes(level.id));

export interface Invitation {
  id: string;
  personId: string;
  gradingId: string;
  levelId: string;
  level: string;
  declined: boolean;
}

const invitationOf = (record: HostRecord): Invitation => ({
  id: record.id,
  personId: text(record.values.person) ?? "",
  gradingId: text(record.values.grading) ?? "",
  levelId: text(record.values.level) ?? "",
  level: text(record.values.name) ?? "",
  declined: record.values.state === "declined",
});

const NOTHING: Records = { standings: [], done: [], marks: null };

interface Standing {
  personId: string;
  next: NonNullable<ReturnType<typeof nextOf>>;
}

/** Everybody whose next level is one this grading is for, ready or nearly. */
function nextUp(
  grading: Grading,
  set: LevelSet,
  records: Records,
  today: Day,
): { ready: Standing[]; nearly: Standing[] } {
  const day = dayOf(grading, today);
  const levels = new Set(levelsOf(grading, set).map((level) => level.id));
  const out = { ready: [] as Standing[], nearly: [] as Standing[] };
  for (const [personId, theirs] of byPerson(records)) {
    const next = nextOf(set, theirs, personId, today);
    if (!next || !levels.has(next.id)) continue;
    if (next.ready) out.ready.push({ personId, next });
    else if (isNearly(next, day)) out.nearly.push({ personId, next });
  }
  return out;
}

/** Those of `people` with no class in the last weeks. Empty where nobody books classes. */
async function away(ctx: Ctx, people: readonly string[], today: Day): Promise<Set<string>> {
  if (!people.length) return new Set();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - AWAY_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const marks = await withBookings(async () => {
    await ctx.ops.call("record.list", { object: BOOKING, limit: 1 });
    return marksOf(ctx, "record.list", new Map(people.map((personId) => [personId, from])));
  });
  if (!marks) return new Set();
  const came = new Set(marks.map((mark) => mark.personId));
  return new Set(people.filter((personId) => !came.has(personId)));
}

/** Invites one person. Null when they already were. */
const inviteOne = (ctx: ExtensionContext, grading: Grading, personId: string, level: Level) =>
  make(ctx, INVITATION, {
    name: level.name,
    person: personId,
    grading: grading.id,
    level: level.id,
    ...byWhom(ctx),
  });

/**
 * Invites whoever is ready to the first grading they can still book, on the sets that invite by
 * themselves: `people`, or everybody. Nobody is asked twice to one grading, nor to a second while
 * they have not answered the first.
 */
export async function inviteReady(
  ctx: ExtensionContext,
  only: { people?: readonly string[]; gradingId?: string; setIds?: readonly string[] } = {},
): Promise<{ invited: number }> {
  const sets = (await setsOf(ctx)).filter(
    (set) => set.inviteWhen === "itself" && (!only.setIds || only.setIds.includes(set.id)),
  );
  if (!sets.length) return { invited: 0 };
  const today = await todayOf(ctx);
  const from = dayBefore(today);
  const gradings = await gradingsWhere(ctx, {
    and: [
      is("state", "on"),
      among(
        "set",
        sets.map((set) => set.id),
      ),
      { field: "startsAt", op: "gte", value: from },
    ],
  });
  gradings.sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));
  let invited = 0;
  for (const set of sets) {
    const theirs = gradings.filter((grading) => grading.setId === set.id);
    if (!theirs.length) continue;
    const [records, asked] = await Promise.all([
      everythingOf(ctx, "record.list", [set], only.people),
      all(ctx, "record.list", INVITATION, {
        filter: {
          and: [
            among(
              "grading",
              theirs.map((grading) => grading.id),
            ),
            ...(only.people ? [among("person", only.people)] : []),
          ],
        },
      }),
    ]);
    const answered = asked.map((record) => ({
      ...invitationOf(record),
      state: record.values.state,
    }));
    for (const grading of theirs) {
      const event = await eventOf(ctx, grading.eventId);
      if (!event || !takesPeople(event, grading, today)) continue;
      if (only.gradingId && only.gradingId !== grading.id) continue;
      const { ready } = nextUp(grading, set, records, today);
      const fresh = ready.filter(
        ({ personId }) =>
          !answered.some(
            (one) =>
              one.personId === personId &&
              (one.gradingId === grading.id || one.state === "invited"),
          ),
      );
      const gone = await away(
        ctx,
        fresh.map((one) => one.personId),
        today,
      );
      for (const { personId, next } of fresh) {
        const level = set.levels.find((l) => l.id === next.id);
        if (!level || gone.has(personId)) continue;
        if (!(await inviteOne(ctx, grading, personId, level))) continue;
        invited += 1;
        answered.push({
          id: "",
          personId,
          gradingId: grading.id,
          levelId: level.id,
          level: level.name,
          declined: false,
          state: "invited",
        });
      }
    }
  }
  return { invited };
}

// --- Staff: the event's list ---------------------------------------------------------------------

const who = z.object({ id: z.string(), name: z.string() });
const setChoice = z.object({
  id: z.string(),
  name: z.string(),
  style,
  levels: z.array(levelOut),
});
const personOut = z.object({
  person: who,
  level: levelOut.describe("The level they are graded for"),
  now: levelOut.nullable().describe("The level they are at. Null: none yet"),
  next: rowNext.nullable().describe("What they have towards it, while it is their next"),
  ready: z.boolean(),
  nearly: z.boolean().describe("Not ready, and may well be by the day"),
  away: z.boolean().describe("Ready, and no class in 60 days: not invited with everybody"),
  invitation: z
    .object({ id: z.string(), declined: z.boolean().describe("They said not this time") })
    .nullable(),
  ticket: z.enum(["none", "booked", "here"]).describe("here: ticked in at the event"),
  result: z
    .object({
      id: z.string(),
      passed: z.boolean(),
      note: z.string().nullable(),
      shared: z.boolean().describe("The person and their parents can read the note"),
      certificate: z.string().nullable().describe("The level given, when it has a certificate"),
    })
    .nullable(),
});
export type GradingPerson = z.output<typeof personOut>;

export const grading = defineTool({
  description:
    "What an event grades people for, and everybody it concerns: who is ready for their next " +
    "level, who nearly is and what they lack, who is invited, booked and here, and each result. " +
    "Read-only.",
  input: z.object({ eventId: id }),
  output: z.object({
    event: z
      .object({
        id: z.string(),
        name: z.string(),
        startsAt: z.string().nullable(),
        timeZone: z.string(),
        takesPeople: z.boolean().describe("On sale and not over: people can be invited"),
        day: z
          .enum(["coming", "today", "over"])
          .describe("Its day, on its own clock. today, over: people can be passed"),
      })
      .nullable()
      .describe("Null: it is not here"),
    grading: z
      .object({
        id: z.string(),
        set: setChoice,
        levelIds: z.array(z.string()).describe("Empty: any of them"),
        open: z.boolean().describe("Everybody can book, not only the invited"),
        invitesItself: z.boolean(),
      })
      .nullable()
      .describe("Null: it is not a grading"),
    sets: z.array(setChoice).describe("The levels it could be for"),
    people: z.array(personOut),
  }),
  risk: "read",
  permission: COACH,
  live: true,
  async handler(input, ctx) {
    const [event, [found], every, today] = await Promise.all([
      eventOf(ctx, input.eventId),
      gradingsWhere(ctx, is("event", input.eventId)),
      setsOf(ctx),
      todayOf(ctx),
    ]);
    const choice = (set: LevelSet) => ({
      id: set.id,
      name: set.name,
      style: set.style,
      levels: set.levels.map(look),
    });
    const sets = every.filter((set) => set.kind === "levels" && set.levels.length).map(choice);
    if (!event) return { event: null, grading: null, sets, people: [] };
    const set = found?.on ? every.find((one) => one.id === found.setId) : undefined;
    const day = event.startsAt ? dateIn(event.startsAt, event.timezone ?? "UTC") : today;
    const said = {
      id: event.id,
      name: event.name,
      startsAt: event.startsAt,
      timeZone: event.timezone ?? "UTC",
      takesPeople: event.status === "on_sale" && day >= today,
      day: day > today ? ("coming" as const) : day < today ? ("over" as const) : ("today" as const),
    };
    if (!found || !set) return { event: said, grading: null, sets, people: [] };
    ctx.live.watch(INVITATION, "grading", found.id);
    ctx.live.watch(RESULT, "grading", found.id);
    ctx.live.watch(STANDING, "set", set.id);
    ctx.live.watch(DONE, "set", set.id);
    const [records, invited, results, tickets] = await Promise.all([
      everythingOf(ctx, "record.list", [set]),
      all(ctx, "record.list", INVITATION, {
        filter: { and: [is("grading", found.id), among("state", LIVE)] },
      }),
      resultsOf(ctx, "record.list", [is("grading", found.id)]),
      all(ctx, "record.list", TICKET, {
        filter: { and: [is("event", event.id), among("state", ["valid", "used"])] },
      }),
    ]);
    const people = await listed(ctx, {
      grading: found,
      set,
      records,
      invitations: invited.map(invitationOf),
      results,
      tickets,
      today,
    });
    return {
      event: said,
      grading: {
        id: found.id,
        set: choice(set),
        levelIds: found.levelIds,
        open: found.open,
        invitesItself: set.inviteWhen === "itself",
      },
      sets,
      people,
    };
  },
});

/** Everybody the grading concerns, by name. */
async function listed(
  ctx: ExtensionContext,
  given: {
    grading: Grading;
    set: LevelSet;
    records: Records;
    invitations: readonly Invitation[];
    results: readonly Result[];
    tickets: readonly HostRecord[];
    today: Day;
  },
): Promise<GradingPerson[]> {
  const { grading, set, records, today } = given;
  const each = byPerson(records);
  const { ready, nearly } = nextUp(grading, set, records, today);
  const invitations = new Map(given.invitations.map((one) => [one.personId, one]));
  const results = new Map(given.results.map((one) => [one.personId, one]));
  const tickets = new Map<string, "booked" | "here">();
  for (const ticket of given.tickets) {
    const holder = text(ticket.values.holder);
    if (!holder) continue;
    if (ticket.values.state === "used") tickets.set(holder, "here");
    else if (!tickets.has(holder)) tickets.set(holder, "booked");
  }
  const readyNow = new Set(ready.map((one) => one.personId));
  const nearlyNow = new Set(nearly.map((one) => one.personId));
  const ids = [
    ...new Set([
      ...readyNow,
      ...nearlyNow,
      ...invitations.keys(),
      ...results.keys(),
      ...tickets.keys(),
    ]),
  ];
  const [names, gone] = await Promise.all([
    namesOf(ctx, ids),
    away(
      ctx,
      [...readyNow].filter((personId) => !invitations.has(personId) && !tickets.has(personId)),
      today,
    ),
  ]);
  const levels = new Set(levelsOf(grading, set).map((level) => level.id));
  return ids
    .flatMap((personId): GradingPerson[] => {
      const name = names.get(personId);
      if (name === undefined) return [];
      const theirs = each.get(personId) ?? NOTHING;
      const next = nextOf(set, theirs, personId, today);
      const invitation = invitations.get(personId);
      const result = results.get(personId);
      const levelId =
        result?.levelId ?? invitation?.levelId ?? (next && levels.has(next.id) ? next.id : null);
      // Somebody with a ticket and no level to be graded for came to watch.
      const level = set.levels.find((one) => one.id === levelId);
      if (!level) return [];
      const now = levelOf(set, theirs, personId);
      const given = theirs.standings.find((s) => s.id === result?.standingId);
      return [
        {
          person: { id: personId, name },
          level: look(level),
          now: now ? look(now.level) : null,
          next: next?.id === level.id ? towards(next) : null,
          ready: readyNow.has(personId),
          nearly: nearlyNow.has(personId),
          away: gone.has(personId),
          invitation: invitation ? { id: invitation.id, declined: invitation.declined } : null,
          ticket: tickets.get(personId) ?? "none",
          result: result
            ? {
                id: result.id,
                passed: result.passed,
                note: result.note,
                shared: result.said !== null,
                certificate: given && isCertificate(set, given) ? given.id : null,
              }
            : null,
        },
      ];
    })
    .sort((a, b) => a.person.name.localeCompare(b.person.name));
}

interface OwnRule {
  match?: "all" | "any";
  under?: number | null;
  since?: string;
  items?: { of: string; id: string }[];
}

/** What the event needs besides a grading's invitation. */
const ownItems = (event: Event) =>
  ((event.needs as OwnRule | null)?.items ?? []).filter((item) => item.of !== GRADING);

/**
 * Why an invitation cannot be asked for beside what the event needs already: it needs any one of
 * several things, or asks only people under an age or new since a day. An invitation is asked of
 * everybody, so any of these would have to be changed for good, and that is for the staff who set it.
 */
function inTheWay(event: Event): "any" | "age" | "new" | null {
  const items = ownItems(event);
  const rule = event.needs as OwnRule | null;
  if (items.length > 1 && rule?.match === "any") return "any";
  if (!items.length) return null;
  return rule?.under ? "age" : rule?.since ? "new" : null;
}

/** What the event needs first, with this grading's invitation in it or not. */
function needsWith(event: Event, gradingId: string, invited: boolean) {
  const items = ownItems(event);
  if (invited) return { match: "all", items: [...items, { of: GRADING, id: gradingId }] };
  // Its own rule as it stands, a change staff made meanwhile included.
  return items.length ? { ...(event.needs as OwnRule), items } : null;
}

export const setGrading = defineTool({
  description:
    "Say what an event grades people for: a set of levels and which of them, or null for nothing. " +
    "Only the invited can then book it, unless `everybody` is true. When the set invites people by " +
    "itself, whoever is ready is invited at once. Turning it off keeps every result. Refused with " +
    "`own_rule` when the event already needs any one of several things, or asks only people under " +
    "an age or new since a day: change that first, or set `everybody`.",
  input: z.object({
    eventId: id,
    setId: id.nullable(),
    levelIds: z.array(id).max(30).default([]).describe("Empty: any of the set's levels"),
    everybody: z.boolean().default(false).describe("People can book without an invitation"),
  }),
  output: z.union([
    z.object({ result: z.literal("saved"), gradingId: z.string(), invited: z.number() }),
    z.object({ result: z.enum(["off", "not_found"]) }),
    z.object({ result: z.literal("own_rule"), rule: z.enum(["any", "age", "new"]) }),
  ]),
  risk: "write",
  // Who can book is a person's to decide: an AI's call waits for one.
  personApproves: true,
  permission: SETUP,
  async handler(input, ctx) {
    const [event, [there]] = await Promise.all([
      eventOf(ctx, input.eventId),
      gradingsWhere(ctx, is("event", input.eventId)),
    ]);
    if (!event) return { result: "not_found" as const };
    const has = ((event.needs as OwnRule | null)?.items ?? []).some((item) => item.of === GRADING);
    /** The event's own rule, changed only when it differs. */
    const ask = async (gradingId: string, invited: boolean) => {
      if (has === invited) return;
      await ctx.ops.call("record.update", {
        object: EVENT,
        id: event.id,
        values: { needs: needsWith(event, gradingId, invited) },
      });
    };
    if (input.setId === null) {
      if (there?.on) {
        await ask(there.id, false);
        await undo(ctx, GRADING, there.id, "off");
      }
      return { result: "off" as const };
    }
    const [set] = await setsOf(ctx, "record.list", [input.setId]);
    const levelIds = [...new Set(input.levelIds)];
    if (
      set?.kind !== "levels" ||
      levelIds.some((levelId) => !set.levels.some((level) => level.id === levelId))
    ) {
      return { result: "not_found" as const };
    }
    const rule = has || input.everybody ? null : inTheWay(event);
    if (rule) return { result: "own_rule" as const, rule };
    const values = {
      name: event.name,
      startsAt: event.startsAt,
      timezone: event.timezone,
      set: set.id,
      levels: levelIds,
      who: input.everybody ? "everybody" : "invited",
    };
    let gradingId = there?.id;
    if (there) {
      await ctx.ops.call("record.update", {
        object: GRADING,
        id: there.id,
        values: { ...values, ...(there.on ? {} : { state: "on" }) },
      });
      // Somebody invited for a level it is no longer for is invited no more.
      const kept = new Set(levelIds.length ? levelIds : set.levels.map((level) => level.id));
      const invited = await all(ctx, "record.list", INVITATION, {
        filter: { and: [is("grading", there.id), among("state", LIVE)] },
      });
      for (const one of invited.map(invitationOf)) {
        if (!kept.has(one.levelId)) await undo(ctx, INVITATION, one.id, "withdrawn");
      }
    } else {
      const made = await make(ctx, GRADING, { ...values, event: event.id });
      gradingId = made ?? (await gradingsWhere(ctx, is("event", event.id)))[0]?.id;
    }
    if (!gradingId) return { result: "not_found" as const };
    await ask(gradingId, !input.everybody);
    const { invited } = await inviteReady(ctx, { gradingId, setIds: [set.id] });
    return { result: "saved" as const, gradingId, invited };
  },
});

export const invite = defineTool({
  description:
    "Invite people to a grading: everybody who is ready, or the people named, ready or not. Each " +
    "is invited for their next level, and they or their parents are told. Somebody ready with no " +
    "class in 60 days is only invited by name. Nobody is invited twice.",
  input: z.object({
    gradingId: id,
    personIds: z.array(id).min(1).max(200).optional().describe("Left out: everybody ready"),
  }),
  output: z.union([
    z.object({
      result: z.literal("invited"),
      invited: z.array(who.extend({ invitationId: z.string() })),
      already: z.array(who),
      noLevel: z.array(who).describe("Already at or above every level it is for"),
    }),
    z.object({
      result: z.enum(["not_found", "not_on_sale", "over"]),
    }),
  ]),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const [found, today] = await Promise.all([liveGrading(ctx, input.gradingId), todayOf(ctx)]);
    const [set] = found ? await setsOf(ctx, "record.list", [found.grading.setId]) : [];
    if (!found || !set) return { result: "not_found" as const };
    const { grading, event } = found;
    if (dayOf(grading, today) < today) return { result: "over" as const };
    // Nobody is asked to book what can't be booked yet.
    if (event.status !== "on_sale") return { result: "not_on_sale" as const };
    const records = await everythingOf(ctx, "record.list", [set], input.personIds);
    let people = input.personIds;
    if (!people) {
      const ready = nextUp(grading, set, records, today).ready.map((one) => one.personId);
      const gone = await away(ctx, ready, today);
      people = ready.filter((personId) => !gone.has(personId));
    }
    const [names, asked] = await Promise.all([
      namesOf(ctx, people),
      all(ctx, "record.list", INVITATION, {
        filter: { and: [is("grading", grading.id), among("state", LIVE)] },
      }),
    ]);
    const before = new Set(asked.map((one) => text(one.values.person)));
    const each = byPerson(records);
    const levels = levelsOf(grading, set);
    const invited: (z.output<typeof who> & { invitationId: string })[] = [];
    const already: z.output<typeof who>[] = [];
    const noLevel: z.output<typeof who>[] = [];
    for (const [personId, name] of names) {
      const one = { id: personId, name };
      if (before.has(personId)) {
        already.push(one);
        continue;
      }
      const order = levelOf(set, each.get(personId) ?? NOTHING, personId)?.level.order ?? -1;
      const level = levels.find((next) => next.order > order);
      if (!level) {
        noLevel.push(one);
        continue;
      }
      const invitationId = await inviteOne(ctx, grading, personId, level);
      // Null when somebody else invited them at the same moment.
      if (invitationId) invited.push({ ...one, invitationId });
      else already.push(one);
    }
    return { result: "invited" as const, invited, already, noLevel };
  },
});

export const uninvite = defineTool({
  description:
    "Take back an invitation to a grading. They can't book it any more; a place they have already " +
    "booked stays. If it is done within two minutes they are not told of the invitation.",
  input: z.object({ invitationId: id }),
  output: z.object({ result: z.enum(["withdrawn", "not_found"]) }),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    try {
      await undo(ctx, INVITATION, input.invitationId, "withdrawn");
    } catch (error) {
      const code = codeOf(error);
      if (code === "not_found" || code === "conflict" || code === "invalid_input") {
        return { result: "not_found" as const };
      }
      throw error;
    }
    return { result: "withdrawn" as const };
  },
});

export const nextGradings = defineTool({
  description:
    "The gradings somebody can be invited to now, soonest first: the set and levels each is for, " +
    "and whether this person is invited. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({
    gradings: z.array(
      z.object({
        id: z.string(),
        eventId: z.string(),
        name: z.string(),
        startsAt: z.string().nullable(),
        timeZone: z.string(),
        setId: z.string(),
        levelIds: z.array(z.string()).describe("Every level it is for"),
        invited: z.boolean(),
      }),
    ),
  }),
  risk: "read",
  permission: COACH,
  live: true,
  async handler(input, ctx) {
    const today = await todayOf(ctx);
    const from = dayBefore(today);
    const gradings = await gradingsWhere(ctx, {
      and: [is("state", "on"), { field: "startsAt", op: "gte", value: from }],
    });
    ctx.live.watch(INVITATION, "person", input.personId);
    if (!gradings.length) return { gradings: [] };
    const [events, sets, invited] = await Promise.all([
      all(ctx, "record.list", EVENT, {
        filter: among(
          "id",
          gradings.map((one) => one.eventId),
        ),
      }),
      setsOf(ctx, "record.list", [...new Set(gradings.map((one) => one.setId))]),
      all(ctx, "record.list", INVITATION, {
        filter: { and: [is("person", input.personId), among("state", LIVE)] },
      }),
    ]);
    const onSale = new Set(events.filter((e) => e.values.status === "on_sale").map((e) => e.id));
    const asked = new Set(invited.map((one) => text(one.values.grading)));
    return {
      gradings: gradings
        .filter((one) => onSale.has(one.eventId) && dayOf(one, today) >= today)
        .flatMap((one) => {
          const set = sets.find((s) => s.id === one.setId);
          if (!set) return [];
          return [
            {
              id: one.id,
              eventId: one.eventId,
              name: one.name,
              startsAt: one.startsAt,
              timeZone: one.timezone ?? "UTC",
              setId: one.setId,
              levelIds: levelsOf(one, set).map((level) => level.id),
              invited: asked.has(one.id),
            },
          ];
        })
        .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "")),
    };
  },
});

// --- The invited, and their parents --------------------------------------------------------------

export const myGradings = defineTool({
  description:
    "The gradings you, or a child of yours, are invited to and can still book: for which level, " +
    "when, and whether they have a place or said not this time. Read-only.",
  input: z.object({}),
  output: z.object({
    invitations: z.array(
      z.object({
        id: z.string(),
        personId: z.string(),
        name: z.string(),
        self: z.boolean(),
        level: levelOut,
        style,
        event: z.object({
          id: z.string(),
          name: z.string(),
          startsAt: z.string().nullable(),
          timeZone: z.string(),
          venue: z.string().nullable(),
        }),
        booked: z.boolean(),
        declined: z.boolean(),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  live: true,
  async handler(_input, ctx) {
    const [family, asked] = await Promise.all([
      ctx.ops.call<{
        self: { personId: string; name: string };
        dependants: { personId: string; name: string }[];
      }>("me.family", {}),
      all(ctx, "my.list", INVITATION, { filter: among("state", LIVE) }),
    ]);
    const everyone = new Map(
      [family.self, ...family.dependants].map((one) => [one.personId, one.name] as const),
    );
    for (const personId of everyone.keys()) ctx.live.watch(INVITATION, "person", personId);
    const invitations = asked.map(invitationOf).filter((one) => everyone.has(one.personId));
    if (!invitations.length) return { invitations: [] };
    const gradings = (
      await all(ctx, "my.list", GRADING, {
        filter: among("id", [...new Set(invitations.map((one) => one.gradingId))]),
      })
    )
      .map(gradingOf)
      .filter((one) => one.on);
    const eventIds = [...new Set(gradings.map((one) => one.eventId))];
    if (!eventIds.length) return { invitations: [] };
    const [events, tickets, sets] = await Promise.all([
      // What the public reads: an event on sale, whether or not they have a ticket.
      all(ctx, "public.list", EVENT, {
        filter: among("id", eventIds),
      }),
      all(ctx, "my.list", TICKET, {
        filter: { and: [among("event", eventIds), among("state", ["valid", "used"])] },
      }),
      setsOf(ctx, "my.list"),
    ]);
    // Until its day is over, on the event's own clock.
    const now = new Date();
    return {
      invitations: invitations
        .flatMap((one) => {
          const grading = gradings.find((g) => g.id === one.gradingId);
          const event = events.find((e) => e.id === grading?.eventId);
          const set = sets.find((s) => s.id === grading?.setId);
          const level = set?.levels.find((l) => l.id === one.levelId);
          if (!event || !set || !level) return [];
          const startsAt = text(event.values.startsAt);
          const timeZone = text(event.values.timezone) ?? "UTC";
          if (startsAt && dateIn(startsAt, timeZone) < dateIn(now, timeZone)) return [];
          return [
            {
              id: one.id,
              personId: one.personId,
              name: everyone.get(one.personId) ?? "",
              self: one.personId === family.self.personId,
              level: look(level),
              style: set.style,
              event: {
                id: event.id,
                name: text(event.values.name) ?? "",
                startsAt,
                timeZone,
                venue: text(event.values.venue),
              },
              booked: tickets.some(
                (t) => t.values.event === event.id && t.values.holder === one.personId,
              ),
              declined: one.declined,
            },
          ];
        })
        .sort((a, b) => (a.event.startsAt ?? "").localeCompare(b.event.startsAt ?? "")),
    };
  },
});

export const answerInvitation = defineTool({
  description:
    "Say not this time to a grading you, or a child of yours, are invited to, or take that back. " +
    "You can still book it. A place already booked is given up from the event, not here.",
  input: z.object({ invitationId: id, coming: z.boolean() }),
  output: z.object({ result: z.enum(["saved", "not_found"]) }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const [found] = await all(ctx, "my.list", INVITATION, {
      filter: { and: [is("id", input.invitationId), among("state", LIVE)] },
    });
    if (!found) return { result: "not_found" as const };
    const state = input.coming ? "invited" : "declined";
    if (found.values.state !== state) {
      await ctx.ops.call("my.update", { object: INVITATION, id: found.id, values: { state } });
    }
    return { result: "saved" as const };
  },
});
