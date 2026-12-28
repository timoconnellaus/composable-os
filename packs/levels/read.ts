// Reads the pack's records for staff, automations and customers. A customer's reads go through
// `my.list`, so the host decides whose records come back (their own, and a child's where the set
// says parents see it); staff's go through `record.list`. Both give the same shapes to `rules.ts`.
import { dateIn, type ExtensionContext, OpsCallError } from "@composable-os/sdk";
import {
  byPerson,
  countsFrom,
  type Day,
  type Done,
  type Level,
  type LevelSet,
  type Mark,
  type Reached,
  type Records,
  type Skill,
  type Standing,
} from "./rules.ts";

export const SET = "levels.set";
export const LEVEL = "levels.level";
export const SKILL = "levels.skill";
export const STANDING = "levels.standing";
export const DONE = "levels.done";
export const RESULT = "levels.result";
export const GRADING = "levels.grading";
export const INVITATION = "levels.invitation";
export const CLASS = "bookings.class";
export const CLASS_TYPE = "bookings.classtype";
export const ONE_TO_ONE = "bookings.service";
export const APPOINTMENT = "bookings.appointment";
export const BOOKING = "bookings.booking";

export type Ctx = Pick<ExtensionContext, "ops">;

export interface HostRecord {
  id: string;
  values: Record<string, unknown>;
}
interface Page {
  items: HostRecord[];
  nextCursor: string | null;
}

export const text = (value: unknown) => (typeof value === "string" && value ? value : null);
export const num = (value: unknown) => (typeof value === "number" ? value : null);
const texts = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
export const codeOf = (error: unknown) => (error instanceof OpsCallError ? error.code : null);

const PAGE = 200;
/** How many people one question names. The host takes 500 values in a filter. */
const PEOPLE = 100;
/** How many questions are asked at once. */
const AT_ONCE = 4;

/** Which list a caller reads with. */
export type List = "record.list" | "my.list" | "public.list";

/**
 * Every record of `object` matching, however many there are: a count from part of a list would be
 * wrong with nothing said.
 */
export async function all(
  ctx: Ctx,
  op: List,
  object: string,
  query: { filter?: unknown; sort?: unknown },
): Promise<HostRecord[]> {
  const out: HostRecord[] = [];
  let cursor: string | null = null;
  do {
    const page: Page = await ctx.ops.call<Page>(op, {
      object,
      ...query,
      limit: PAGE,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

/** What `read` gives for `items` in groups of `size`, a few groups at a time, in order. */
async function inGroups<T, R>(
  items: readonly T[],
  size: number,
  read: (group: T[]) => Promise<R[]>,
): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < items.length; at += size * AT_ONCE) {
    const groups = Array.from({ length: AT_ONCE }, (_, i) =>
      items.slice(at + i * size, at + (i + 1) * size),
    ).filter((group) => group.length);
    for (const found of await Promise.all(groups.map(read))) out.push(...found);
  }
  return out;
}

export const is = (field: string, value: unknown) => ({ field, op: "eq", value });
export const among = (field: string, value: readonly string[]) => ({ field, op: "in", value });

function skillOf(record: HostRecord): Skill {
  const v = record.values;
  return {
    id: record.id,
    setId: text(v.set) ?? "",
    levelId: text(v.level),
    name: text(v.name) ?? "",
    video: text(v.video),
    order: num(v.order) ?? 0,
    runsOutAfter: num(v.runsOutAfter),
    autoClasses: num(v.autoClasses),
    autoTypes: texts(v.autoTypes),
    autoOneToOne: v.autoOneToOne === true,
    from: text(v.fromClass)
      ? { kind: "class", id: String(v.fromClass) }
      : text(v.fromOneToOne)
        ? { kind: "oneToOne", id: String(v.fromOneToOne) }
        : null,
  };
}

function levelOf(record: HostRecord): Level {
  const v = record.values;
  return {
    id: record.id,
    setId: text(v.set) ?? "",
    name: text(v.name) ?? "",
    color: text(v.color) ?? "#8a8f98",
    stripes: num(v.stripes) ?? 0,
    order: num(v.order) ?? 0,
    classesNeeded: num(v.classesNeeded) || null,
    classTypes: texts(v.classTypes),
    timeCount: num(v.timeCount) || null,
    timeUnit: v.timeUnit === "weeks" ? "weeks" : "months",
    movedBy: v.movedBy === "grading" || v.movedBy === "itself" ? v.movedBy : "coach",
  };
}

/** The sets with their levels and skills, in the list's order: all of them, or the ones named. */
export async function setsOf(
  ctx: Ctx,
  op: List = "record.list",
  ids?: readonly string[],
): Promise<LevelSet[]> {
  if (ids && !ids.length) return [];
  const [sets, levels, skills] = await Promise.all([
    all(ctx, op, SET, ids ? { filter: among("id", ids) } : {}),
    all(ctx, op, LEVEL, ids ? { filter: among("set", ids) } : {}),
    all(ctx, op, SKILL, ids ? { filter: among("set", ids) } : {}),
  ]);
  const inOrder = <T extends { order: number; name: string }>(a: T, b: T) =>
    a.order - b.order || a.name.localeCompare(b.name);
  const allLevels = levels.map(levelOf).sort(inOrder);
  const allSkills = skills.map(skillOf).sort(inOrder);
  return sets
    .map((record): LevelSet => {
      const v = record.values;
      return {
        id: record.id,
        name: text(v.name) ?? "",
        kind: v.kind === "skill" ? "skill" : "levels",
        style: v.style === "belt" ? "belt" : "mark",
        order: num(v.order) ?? 0,
        parentsSee: v.parentsSee !== "no",
        inviteWhen: v.inviteWhen === "itself" ? "itself" : "staff",
        certificate: v.certificate === "yes",
        classTypes: texts(v.classTypes),
        levels: allLevels.filter((level) => level.setId === record.id),
        skills: allSkills.filter((skill) => skill.setId === record.id),
      };
    })
    .sort(inOrder);
}

const reachedIn = (value: unknown): Reached =>
  value === "elsewhere" || value === "itself" || value === "grading" ? value : "here";

/** The live records of these people (everyone the caller reads, when none are named). */
export async function recordsOf(
  ctx: Ctx,
  op: List,
  who: { people?: readonly string[]; sets?: readonly string[] },
): Promise<Pick<Records, "standings" | "done">> {
  const { people } = who;
  if (who.sets && !who.sets.length) return { standings: [], done: [] };
  const sets = who.sets ? [among("set", who.sets)] : [];
  const live = (object: string, state: string) => {
    const read = (more: unknown[]) =>
      all(ctx, op, object, { filter: { and: [...more, ...sets, is("state", state)] } });
    return people
      ? inGroups([...new Set(people)], PEOPLE, (group) => read([among("person", group)]))
      : read([]);
  };
  const [standings, done] = await Promise.all([live(STANDING, "given"), live(DONE, "done")]);
  return {
    standings: standings.map(
      (r): Standing => ({
        id: r.id,
        personId: text(r.values.person) ?? "",
        levelId: text(r.values.level) ?? "",
        since: text(r.values.since) ?? "",
        how: reachedIn(r.values.how),
        by: text(r.values.byName),
      }),
    ),
    done: done.map(
      (r): Done => ({
        id: r.id,
        personId: text(r.values.person) ?? "",
        skillId: text(r.values.skill) ?? "",
        on: text(r.values.on) ?? "",
        runsOut: text(r.values.runsOut),
      }),
    ),
  };
}

/**
 * What Bookings answers, or null where it is not there to ask. Only for "are there classes here":
 * a count that fails is an error, never "no classes needed".
 */
export async function withBookings<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    const code = codeOf(error);
    if (code === "forbidden" || code === "not_found" || code === "invalid_input") return null;
    throw error;
  }
}

/** The start of the day before, as a moment: earlier than anything of a later day, in any zone. */
export const dayBefore = (day: Day) =>
  new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString();

/**
 * The classes each of these people attended on days after their own `after` (all of them for
 * null), each on its own local day. Counted live from Bookings' attended marks, so a mark taken
 * back is gone at once.
 */
export async function marksOf(
  ctx: Ctx,
  op: List,
  people: ReadonlyMap<string, Day | null>,
): Promise<Mark[]> {
  // Those counted from about the same day are asked for together, so each question reads little
  // that it does not count.
  const inOrder = [...people].sort(([, a], [, b]) => (a ?? "").localeCompare(b ?? ""));
  const bookings = await inGroups(inOrder, PEOPLE, (group) => {
    const from = group[0]?.[1] ?? null;
    return all(ctx, op, BOOKING, {
      filter: {
        and: [
          among(
            "person",
            group.map(([personId]) => personId),
          ),
          is("state", "attended"),
          // A class is ticked no sooner than an hour before it starts. One brought from another
          // system may not say when. A customer cannot read when, and reads only their family's.
          ...(from && op === "record.list"
            ? [
                {
                  or: [
                    { field: "markedAt", op: "is_null" },
                    { field: "markedAt", op: "gte", value: dayBefore(from) },
                  ],
                },
              ]
            : []),
        ],
      },
    });
  });
  const classes = [...new Set(bookings.map((b) => text(b.values.class)).filter((c) => c !== null))];
  const days = new Map<string, Day>();
  const found = await inGroups(classes, PAGE, (group) =>
    all(ctx, op, CLASS, { filter: among("id", group) }),
  );
  for (const record of found) {
    const startsAt = text(record.values.startsAt);
    if (startsAt) days.set(record.id, dateIn(startsAt, text(record.values.timezone) ?? "UTC"));
  }
  return bookings.flatMap((booking): Mark[] => {
    const day = days.get(text(booking.values.class) ?? "");
    const personId = text(booking.values.person);
    if (!day || !personId) return [];
    const after = people.get(personId) ?? null;
    if (after !== null && day <= after) return [];
    return [{ personId, day, classType: text(booking.values.classType) }];
  });
}

/** Everything `rules.ts` needs about these people in these sets. */
export async function everythingOf(
  ctx: Ctx,
  op: List,
  sets: readonly LevelSet[],
  people?: readonly string[],
): Promise<Records> {
  const records = await recordsOf(ctx, op, {
    ...(people ? { people } : {}),
    sets: sets.map((set) => set.id),
  });
  const countsClasses = sets.some((set) => set.levels.some((level) => level.classesNeeded));
  if (!countsClasses) return { ...records, marks: null };
  // Only those whose next level takes classes, each from the day they reached the one they are at.
  const from = new Map<string, Day>();
  for (const [personId, theirs] of byPerson({ ...records, marks: null })) {
    const days = sets.map((set) => countsFrom(set, theirs, personId)).filter((d) => d !== null);
    const first = days.sort()[0];
    if (first) from.set(personId, first);
  }
  return { ...records, marks: await marksOf(ctx, op, from) };
}

/** Today in the business's own zone. */
export async function todayOf(ctx: Ctx, now = new Date()): Promise<Day> {
  const { timezone } = await ctx.ops.call<{ timezone: string }>("settings.timezone", {});
  return dateIn(now, timezone);
}

/** People's names by id, for staff. */
export async function namesOf(ctx: Ctx, ids: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const people = [...new Set(ids)];
  for (let at = 0; at < people.length; at += PAGE) {
    const page = await ctx.ops.call<{ items: { id: string; displayName?: string | null }[] }>(
      "person.list",
      { filter: among("id", people.slice(at, at + PAGE)), limit: PAGE },
    );
    for (const person of page.items) out.set(person.id, person.displayName ?? "");
  }
  return out;
}
