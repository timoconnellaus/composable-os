// What a level takes and whether a person has done it: plain rules over records already read. No
// host calls, so the tools, the automations and the tests ask the same code, and staff and a
// parent are told the same thing.

export type Unit = "weeks" | "months";
export type MovedBy = "coach" | "grading" | "itself";
export type Style = "belt" | "mark";
export type InviteWhen = "staff" | "itself";

/** A calendar date, `YYYY-MM-DD`, in the business's own zone. */
export type Day = string;

/** A class type or a one to one in which people get a skill. */
export interface SkillFrom {
  kind: "class" | "oneToOne";
  id: string;
}

export interface Skill {
  id: string;
  setId: string;
  /** Null: the one skill of its set. */
  levelId: string | null;
  name: string;
  video: string | null;
  order: number;
  /** Months a tick counts for. Null: for good. */
  runsOutAfter: number | null;
  /** Classes attended that tick it by themselves. Null: a person ticks it. */
  autoClasses: number | null;
  autoTypes: readonly string[];
  /** Done once they came to the one to one they get it in. */
  autoOneToOne: boolean;
  /** Where people get it. Null: they ask. */
  from: SkillFrom | null;
}

export interface Level {
  id: string;
  setId: string;
  name: string;
  color: string;
  stripes: number;
  order: number;
  /** Classes to attend at the level before. Null: none. */
  classesNeeded: number | null;
  /** The class types counted. Empty: the set's. */
  classTypes: readonly string[];
  timeCount: number | null;
  timeUnit: Unit;
  movedBy: MovedBy;
}

export interface LevelSet {
  id: string;
  name: string;
  kind: "levels" | "skill";
  style: Style;
  order: number;
  parentsSee: boolean;
  /** Who invites people to a grading once they are ready: staff, or the pack by itself. */
  inviteWhen: InviteWhen;
  /** A level reached is a certificate its person can open and save (ADR 2351). */
  certificate: boolean;
  /** The class types it is for. Empty: any. */
  classTypes: readonly string[];
  /** In order, lowest first. */
  levels: readonly Level[];
  skills: readonly Skill[];
}

/** How a level was reached: a staff member, before they came, by itself, or passed at a grading. */
export type Reached = "here" | "elsewhere" | "itself" | "grading";

/** That a person reached a level (a live, given record). */
export interface Standing {
  id: string;
  personId: string;
  levelId: string;
  since: Day;
  how?: Reached;
  /** Who gave it, by name. */
  by?: string | null;
}

/** That a person has a skill (a live, done record). */
export interface Done {
  id: string;
  personId: string;
  skillId: string;
  on: Day;
  runsOut: Day | null;
}

/** One class attended: its own day, and its type. */
export interface Mark {
  personId: string;
  day: Day;
  classType: string | null;
}

export interface Records {
  standings: readonly Standing[];
  done: readonly Done[];
  /** Null: not read. Classes a level needs then count as none attended, never as met. */
  marks: readonly Mark[] | null;
}

/** `months` after `day`, on the last day of a shorter month: 31 Jan and one month is 28 Feb. */
export function monthsAfter(day: Day, months: number): Day {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0));
  last.setUTCDate(Math.min(d, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

/** The day a count of weeks or months after `day` is up. */
export function timeAfter(day: Day, count: number, unit: Unit): Day {
  if (unit === "months") return monthsAfter(day, count);
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + count * 7);
  return at.toISOString().slice(0, 10);
}

/** A tick counts up to the day before it runs out. */
export const counts = (done: Pick<Done, "runsOut">, today: Day) =>
  done.runsOut === null || today < done.runsOut;

/** The person's level in a set: the highest one they hold. Null: none yet. */
export function levelOf(
  set: LevelSet,
  records: Records,
  personId: string,
): { level: Level; standing: Standing } | null {
  for (const level of [...set.levels].reverse()) {
    const standing = records.standings.find(
      (s) => s.personId === personId && s.levelId === level.id,
    );
    if (standing) return { level, standing };
  }
  return null;
}

/** Whether a level reached is a certificate: the business gives them, and it was reached here. */
export const isCertificate = (set: Pick<LevelSet, "certificate">, standing: Standing) =>
  set.certificate && standing.how !== undefined && standing.how !== "elsewhere";

/** Classes of `types` (any, when empty) attended on a later day than `after`. */
export function attended(
  marks: readonly Mark[],
  personId: string,
  types: readonly string[],
  after: Day | null,
): number {
  return marks.filter(
    (mark) =>
      mark.personId === personId &&
      (after === null || mark.day > after) &&
      (!types.length || (mark.classType !== null && types.includes(mark.classType))),
  ).length;
}

export interface SkillState {
  id: string;
  name: string;
  video: string | null;
  done: boolean;
  doneId: string | null;
  doneOn: Day | null;
  /** The day it stops, or stopped, counting. */
  runsOut: Day | null;
}

export function skillState(
  skill: Skill,
  records: Records,
  personId: string,
  today: Day,
): SkillState {
  const done = records.done.find((d) => d.personId === personId && d.skillId === skill.id);
  return {
    id: skill.id,
    name: skill.name,
    video: skill.video,
    done: done !== undefined && counts(done, today),
    doneId: done?.id ?? null,
    doneOn: done?.on ?? null,
    runsOut: done?.runsOut ?? null,
  };
}

export interface NextLevel {
  id: string;
  name: string;
  color: string;
  stripes: number;
  movedBy: MovedBy;
  skills: SkillState[];
  classes: { attended: number; needed: number } | null;
  time: { count: number; unit: Unit; on: Day; met: boolean } | null;
  /** Something is asked for, and all of it is done. A level that asks nothing is never "ready". */
  ready: boolean;
}

/**
 * What is left for the person's next level: the first above theirs, or the first of all when they
 * have none. Null at the top. Someone with no level yet has nothing to count classes or time from,
 * so only the skills are asked of them.
 */
export function nextOf(
  set: LevelSet,
  records: Records,
  personId: string,
  today: Day,
): NextLevel | null {
  const at = levelOf(set, records, personId);
  const next = set.levels.find((level) => level.order > (at?.level.order ?? -1));
  if (!next) return null;
  const skills = set.skills
    .filter((skill) => skill.levelId === next.id)
    .map((skill) => skillState(skill, records, personId, today));
  const since = at?.standing.since ?? null;
  const types = next.classTypes.length ? next.classTypes : set.classTypes;
  const classes =
    since && next.classesNeeded
      ? {
          attended: Math.min(
            attended(records.marks ?? [], personId, types, since),
            next.classesNeeded,
          ),
          needed: next.classesNeeded,
        }
      : null;
  const on = since && next.timeCount ? timeAfter(since, next.timeCount, next.timeUnit) : null;
  const time =
    on && next.timeCount
      ? { count: next.timeCount, unit: next.timeUnit, on, met: today >= on }
      : null;
  return {
    id: next.id,
    name: next.name,
    color: next.color,
    stripes: next.stripes,
    movedBy: next.movedBy,
    skills,
    classes,
    time,
    ready:
      (skills.length > 0 || classes !== null || time !== null) &&
      skills.every((skill) => skill.done) &&
      (!classes || classes.attended >= classes.needed) &&
      (!time || time.met),
  };
}

/**
 * The day after which classes count towards this person's next level: the day they reached the
 * one they are at. Null when their next level takes none.
 */
export function countsFrom(set: LevelSet, records: Records, personId: string): Day | null {
  const at = levelOf(set, records, personId);
  const next = set.levels.find((level) => level.order > (at?.level.order ?? -1));
  return next?.classesNeeded ? (at?.standing.since ?? null) : null;
}

/** The records of each person by themselves, so working out many people reads each record once. */
export function byPerson(records: Records): Map<string, Records> {
  const out = new Map<string, { standings: Standing[]; done: Done[]; marks: Mark[] | null }>();
  const of = (personId: string) => {
    let theirs = out.get(personId);
    if (!theirs) {
      theirs = { standings: [], done: [], marks: records.marks ? [] : null };
      out.set(personId, theirs);
    }
    return theirs;
  };
  for (const standing of records.standings) of(standing.personId).standings.push(standing);
  for (const done of records.done) of(done.personId).done.push(done);
  for (const mark of records.marks ?? []) of(mark.personId).marks?.push(mark);
  return out;
}

export type HoldsReason = "ok" | "no_level" | "below" | "above" | "not_done" | "ran_out";

/** This level or higher, and no higher than another where one is given (the stage spec). */
export function holdsLevel(
  set: LevelSet,
  records: Records,
  personId: string,
  wanted: { levelId: string; noHigherThanId?: string | undefined },
): { holds: boolean; reason: HoldsReason; level: Level | null } {
  const at = levelOf(set, records, personId);
  if (!at) return { holds: false, reason: "no_level", level: null };
  const order = (id: string) => set.levels.find((level) => level.id === id)?.order;
  const least = order(wanted.levelId) ?? Number.POSITIVE_INFINITY;
  const most = wanted.noHigherThanId ? order(wanted.noHigherThanId) : Number.POSITIVE_INFINITY;
  if (at.level.order < least) return { holds: false, reason: "below", level: at.level };
  if (at.level.order > (most ?? Number.NEGATIVE_INFINITY)) {
    return { holds: false, reason: "above", level: at.level };
  }
  return { holds: true, reason: "ok", level: at.level };
}

/** This skill, counting today. */
export function holdsSkill(
  skill: Skill,
  records: Records,
  personId: string,
  today: Day,
): { holds: boolean; reason: HoldsReason } {
  const state = skillState(skill, records, personId, today);
  if (state.done) return { holds: true, reason: "ok" };
  return { holds: false, reason: state.doneId ? "ran_out" : "not_done" };
}

/** The most classes and skills somebody "nearly ready" still lacks. */
const NEARLY = { classes: 3, skills: 1 };

/**
 * Whether somebody who is not ready may well be by `day` (a grading's): at most one skill and
 * three classes left, and any time at their level up by then.
 */
export function isNearly(next: NextLevel, day: Day): boolean {
  const asks = next.skills.length > 0 || next.classes !== null || next.time !== null;
  return (
    asks &&
    !next.ready &&
    next.skills.filter((skill) => !skill.done).length <= NEARLY.skills &&
    (!next.classes || next.classes.needed - next.classes.attended <= NEARLY.classes) &&
    (!next.time || next.time.on <= day)
  );
}
