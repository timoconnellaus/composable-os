// The Programs pack's headless entry (stage 41, step 5; ADR 0418): functions and hooks over the
// typed client, no markup. A client app imports it as `@composable-os/pack-programs/client` and
// hands it its generated client; the Programs blocks render what it returns.
//
// As every pack's entry: the operations are typed from the pack's own tool schemas and the host's
// record operations, it takes the client and the app's `useQuery`, `useMutation`, `useState` and
// `useEffect` as arguments (no React or TanStack import), and it holds no rules. What a layout may
// hold is the host's document schema (a fault comes back with its path, which `faultsOf` maps to
// where the builder shows it); who may publish is the host's (`usePublish` is offered from what
// `user.me` says the account holds, and the host still decides); the dates, targets and last
// numbers are the tools'. The editing functions below only move parts of a layout around.
import {
  type ClientHolding,
  formatDay,
  type PackClient,
  packHooks,
  todayIn,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  Block,
  Item,
  Layout,
  Level,
  Note,
  Prescription,
  ProgressionItem,
  ProgressionLevel,
  Session,
  SetTarget,
  WarmupContent,
} from "../layout.ts";

export type {
  BlockFormat,
  BlockKind,
  PhaseRun,
  Warmup,
  WarmupContent,
  Week,
} from "../layout.ts";
export {
  BLOCK_KINDS,
  classProblems,
  datedByDay,
  type EmptyBlock,
  emptyBlocks,
  isOneOf,
  type LadderLevel,
  ladderExercises,
  ladderMode,
  phaseRunOf,
  sourceWeek,
  weekProblems,
  weeksAsRun,
} from "../layout.ts";
export {
  classSessionCounts,
  mondayOf,
  offeredStart,
  PHASE_COLOURS,
  type PhaseColour,
  runsOn,
  type SeriesShape,
  sessionLabel,
  sessionNumberOf,
  weekdayOf,
  weekOfProgram,
} from "../timetable.ts";

import type {
  clientDid,
  clientProgram,
  clientRefresh,
  clients,
  clientUndo,
} from "../client-tools.ts";
import { dayKeys, groupName } from "../clients.ts";
import {
  isOneOf,
  type Ladder,
  MAX_PROGRESSION_LEVELS,
  progressionEntry,
  weeksAsRun,
} from "../layout.ts";
import { t } from "../messages/en.ts";
import type { SalesOutline, StartRule } from "../online.ts";
import { exerciseIdsOf, previewOf, programsNamedIn, salesOutline } from "../online.ts";
import type { keyDateSet, onlineList, onlineStartWaiting, startsMine } from "../online-tools.ts";
import type {
  assign,
  bankUsage,
  classNext,
  classQueue,
  classRefresh,
  classToday,
  classUnqueue,
  draft,
  exercisesUpsert,
  history,
  levelCounts,
  libraryFind,
  librarySave,
  logAdd,
  logRemove,
  logUpdate,
  phaseDelete,
  phaseList,
  progress,
  progressionWrite,
  sessionComplete,
  sessionGet,
  standing,
  today,
} from "../tools.ts";
import { defaultRest, isTrainingType } from "../training.ts";
import {
  createSessionLog,
  logExercisesOf,
  type SaveOp,
  type SessionLog,
  unsaved,
} from "./logging.ts";
import {
  createOwnStore,
  type OwnKept,
  type OwnOperations,
  type OwnStore,
  outOfReach,
  ownView,
} from "./own.ts";
import { RESULTS_HOOKS_CALL, type ResultsOperations, resultsHooks, withKilos } from "./results.ts";
import { UPDATES_HOOKS_CALL, type UpdateOperations, updatesHooks } from "./updates.ts";
import {
  createWorkingCopy,
  type WorkingCopyOptions,
  type WorkingCopyStore,
  type WorkingPage,
  workingDoc,
} from "./working-copy.ts";

/** A date as every screen words it: `3 Dec 2026` (issue #577). */
export { formatDay } from "@composable-os/client";
export {
  type ClientSlot,
  clientEnd,
  clientSlots,
  clientWeek,
  dayKeys,
  groupName,
  nextStart,
  trainingDays,
} from "../clients.ts";
export { EXERCISE_OPTIONS } from "../exercise-options.ts";
export {
  type OnlineStarts,
  programsNamedIn,
  type SalesOutline,
  type StartRule,
  startRuleOf,
} from "../online.ts";
export * from "../training.ts";
export * from "./builder.ts";
export * from "./class-builder.ts";
export * from "./faults.ts";
export * from "./library.ts";
export * from "./logging.ts";
export * from "./merge.ts";
export * from "./online.ts";
export * from "./own.ts";
export * from "./results.ts";
export * from "./sheet.ts";
export * from "./updates.ts";
export * from "./working-copy.ts";
export type {
  Block,
  Item,
  Layout,
  Level,
  Note,
  Prescription,
  ProgressionItem,
  ProgressionLevel,
  Session,
  SetTarget,
};

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** A record as the record operations return it. */
export interface RecordOut {
  object: string;
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
  /** When it last changed, as the host writes it: what a save says it was made from. */
  updatedAt?: string;
}
interface Page {
  items: RecordOut[];
  nextCursor: string | null;
}
type ListInput = {
  object: string;
  filter?: unknown;
  sort?: { field: string; direction?: "asc" | "desc" };
  limit?: number;
  cursor?: string;
};
export interface VersionSummary {
  version: number;
  current: boolean;
  publishedAt: string;
  publishedBy: string | null;
  note: string | null;
  bytes: number;
}

/** The operations this entry calls, as the generated client types them. */
export type ProgramsOperations = OwnOperations &
  UpdateOperations &
  ResultsOperations & {
    "x.programs.assign": { kind: "mutation" } & Io<typeof assign>;
    "x.programs.today": { kind: "query" } & Io<typeof today>;
    "x.programs.sessionGet": { kind: "query" } & Io<typeof sessionGet>;
    "x.programs.classToday": { kind: "query" } & Io<typeof classToday>;
    "x.programs.logAdd": { kind: "mutation" } & Io<typeof logAdd>;
    "x.programs.logUpdate": { kind: "mutation" } & Io<typeof logUpdate>;
    "x.programs.logRemove": { kind: "mutation" } & Io<typeof logRemove>;
    "x.programs.sessionComplete": { kind: "mutation" } & Io<typeof sessionComplete>;
    "x.programs.history": { kind: "query" } & Io<typeof history>;
    "x.programs.progress": { kind: "query" } & Io<typeof progress>;
    "x.programs.standing": { kind: "query" } & Io<typeof standing>;
    "x.programs.levelCounts": { kind: "query" } & Io<typeof levelCounts>;
    "x.programs.bankUsage": { kind: "query" } & Io<typeof bankUsage>;
    "x.programs.draft": { kind: "mutation" } & Io<typeof draft>;
    "x.programs.classQueue": { kind: "query" } & Io<typeof classQueue>;
    "x.programs.phaseList": { kind: "query" } & Io<typeof phaseList>;
    "x.programs.phaseDelete": { kind: "mutation" } & Io<typeof phaseDelete>;
    "x.programs.exercisesUpsert": { kind: "mutation" } & Io<typeof exercisesUpsert>;
    "x.programs.progressionWrite": { kind: "mutation" } & Io<typeof progressionWrite>;
    "x.programs.librarySave": { kind: "mutation" } & Io<typeof librarySave>;
    "x.programs.libraryFind": { kind: "query" } & Io<typeof libraryFind>;
    "x.programs.classNext": { kind: "mutation" } & Io<typeof classNext>;
    "x.programs.classRefresh": { kind: "mutation" } & Io<typeof classRefresh>;
    "x.programs.classUnqueue": { kind: "mutation" } & Io<typeof classUnqueue>;
    "x.programs.clients": { kind: "query" } & Io<typeof clients>;
    "x.programs.clientDid": { kind: "query" } & Io<typeof clientDid>;
    "x.programs.clientProgram": { kind: "mutation" } & Io<typeof clientProgram>;
    "x.programs.clientRefresh": { kind: "mutation" } & Io<typeof clientRefresh>;
    "x.programs.clientUndo": { kind: "mutation" } & Io<typeof clientUndo>;
    "x.programs.onlineList": { kind: "query" } & Io<typeof onlineList>;
    "x.programs.onlineStartWaiting": { kind: "mutation" } & Io<typeof onlineStartWaiting>;
    "x.programs.keyDateSet": { kind: "mutation" } & Io<typeof keyDateSet>;
    "x.programs.startsMine": { kind: "query" } & Io<typeof startsMine>;
    /** A person put on file: a new client who is not on file yet. */
    "person.create": {
      kind: "mutation";
      input: { givenName: string; familyName?: string | null };
      output: { id: string; displayName: string | null };
    };
    /**
     * A new person and the client record that names them, made together (ADR 0507). Refused with a
     * conflict when they may be on file already (`details.rule`: `person_exists`,
     * `possible_duplicates`, with `details.people`), unless `allowDuplicates`.
     */
    "person.createWith": {
      kind: "mutation";
      input: {
        person: { givenName: string; familyName?: string };
        object: string;
        field: string;
        values: Record<string, unknown>;
        allowDuplicates?: boolean;
      };
      output: { personId: string; id: string };
    };
    "record.get": { kind: "query"; input: { object: string; id: string }; output: RecordOut };
    "record.list": { kind: "query"; input: ListInput; output: Page };
    /** A customer's read of what they may see (the class types, ADR 0447). */
    "my.list": { kind: "query"; input: ListInput; output: Page };
    "record.create": {
      kind: "mutation";
      input: { object: string; values: Record<string, unknown> };
      output: RecordOut;
    };
    "record.update": {
      kind: "mutation";
      input: {
        object: string;
        id: string;
        values: Record<string, unknown>;
        unchangedSince?: string;
      };
      output: RecordOut;
    };
    /** Moves a record to Trash, where it can be restored from for 30 days. */
    "record.delete": {
      kind: "mutation";
      input: { object: string; id: string };
      output: { id: string; restorableUntil: string };
    };
    /** Brings a record back from Trash. */
    "record.restore": {
      kind: "mutation";
      input: { object: string; id: string };
      output: RecordOut;
    };
    "record.versions": {
      kind: "query";
      input: { object: string; id: string; limit?: number };
      output: { items: VersionSummary[] };
    };
    /** One published version's content (the current one when no number is given). */
    "record.version": {
      kind: "query";
      input: { object: string; id: string; version?: number };
      output: VersionSummary & { values: Record<string, unknown> };
    };
    "record.publish": {
      kind: "mutation";
      input: { object: string; id: string; note?: string };
      output: VersionSummary;
    };
    /** A published record taken down: a course no longer sold (stage 101). */
    "record.unpublish": {
      kind: "mutation";
      input: { object: string; id: string };
      output: unknown;
    };
    /** The media library's pictures, to choose a sales page's banner from. */
    "media.list": {
      kind: "query";
      input: { filter?: unknown; limit?: number };
      output: {
        items: { id: string; values: Record<string, unknown> }[];
        nextCursor: string | null;
      };
    };
    "record.restoreVersion": {
      kind: "mutation";
      input: { object: string; id: string; version: number };
      output: { record: RecordOut; skipped: string[] };
    };
    /** People on file by name or email (stage 79 step 12): staff, and a coach through the role. */
    "person.find": {
      kind: "query";
      input: { query: string };
      output: { items: { id: string; name: string | null; email: string | null }[] };
    };
    /** What the signed-in person may do (ADR 1001): which tools, and which records they may change. */
    "access.mine": {
      kind: "query";
      input: { operations?: string[]; records?: { object: string; ids?: string[] }[] };
      output: { operations: string[]; ai: boolean; records: RecordAccess[] };
    };
    /** The organisation's time zone alone: the zone the gym's day is read in, for every caller. */
    "settings.timezone": {
      kind: "query";
      input: Record<string, never>;
      output: { timezone: string; chosen: boolean };
    };
  };

/** What the host says the signed-in person may do with an object's records (`access.mine`). */
export type RecordAccess = {
  object: string;
  /** They may add one. */
  create: boolean;
  /** Of the records asked about, those they may change. */
  change: string[];
  /** Of the records asked about, those they may publish. */
  publish: string[];
};

type Name = keyof ProgramsOperations & string;
type In<N extends Name> = ProgramsOperations[N]["input"];
type Out<N extends Name> = ProgramsOperations[N]["output"];

export type TodayOut = Out<"x.programs.today">;
export type PlannedSession = TodayOut["sessions"][number];
export type SessionDetail = Out<"x.programs.sessionGet">;
export type LoggedSet = SessionDetail["logged"][number];
export type SessionExercise = SessionDetail["exercises"][number];
/** A sales page's words as the coach writes them (stage 101). Every one may be empty. */
export interface SalesWords {
  /** The banner picture: a picture of the media library. */
  cover: string | null;
  summary: string;
  whoFor: string;
  /** What they can do by the end, one to a line. */
  byTheEnd: string;
  equipment: string;
  minutes: number | null;
  coachName: string;
  coachAbout: string;
  /** The session to try before buying: its lesson's key. */
  preview: string | null;
  showReviews: boolean;
}
export interface SalesPageData {
  program: {
    id: string;
    title: string;
    published: boolean;
    weeks: number;
    sessionsPerWeek: number;
  };
  /** The course that sells it; null until the page is first saved. */
  course: {
    id: string;
    slug: string | null;
    /** Published: on the gym's online list, and given by a membership that includes it. */
    offered: boolean;
    /** Bought on its own at its price as well. */
    sold: boolean;
    price: number | null;
  } | null;
  words: SalesWords;
  /** The course's outline as the program is now, with one session marked to try. */
  outline: (preview: string | null) => SalesOutline;
  reviews: { id: string; by: string; stars: number; words: string | null; hidden: boolean }[];
}
export type StartsMine = Out<"x.programs.startsMine">;
export type HistoryOut = Out<"x.programs.history">;
export type ProgressOut = Out<"x.programs.progress">;

/**
 * The client of every operation this entry calls. The hooks are written against it; the client an
 * app passes may hold fewer (a member's customer client holds no staff operation), and then gets
 * only the hooks it can back (ADR 0453).
 */
export type ProgramsClient = PackClient<ProgramsOperations>;

export const PROGRAM = "programs.program";
export const EXERCISE = "programs.exercise";
/** The gym's bank alone: a member's own exercise has a source. */
const BANK_ONLY = { field: "source", op: "is_null" };
export const SESSION = "programs.session";
export const LOG = "programs.log";
export const PHASE = "programs.phase";
export const WARMUP = "programs.warmup";
export const LIBRARY_ITEM = "programs.libraryitem";
export const CLIENT = "programs.client";
/** Courses' records, where the host has Courses: what sells an online program, and its reviews. */
export const COURSE = "courses.course";
export const REVIEW = "courses.review";

/** Something the Add box found (`x.programs.libraryFind`), with the blocks adding it puts in. */
export type FoundToAdd = Omit<Out<"x.programs.libraryFind">["results"][number], "blocks"> & {
  blocks: Block[];
};
/** A library item as the library's operations return it. */
export interface LibraryItem {
  id: string;
  kind: "block" | "session";
  name: string;
  blocks: Block[];
  savedByName: string | null;
}
/** What saving to the library answers (`x.programs.librarySave`). */
export interface LibrarySaved {
  outcome: "saved" | "updated" | "same" | "nameTaken";
  item: LibraryItem | null;
  same: LibraryItem | null;
  identical: boolean;
}
/** A class's queue of programs (`x.programs.classQueue`). */
export type ClassQueue = Out<"x.programs.classQueue">;
export type ClassQueueEntry = ClassQueue["queue"][number];
export type ClassNextOut = Out<"x.programs.classNext">;

/** The library's progressions, as the builder reads them (one read, shared by its hooks). */
const PROGRESSION_LIST = {
  object: "programs.progression",
  sort: { field: "name", direction: "asc" as const },
  limit: 200,
};

// --- Reading a session ---------------------------------------------------------------------------

/** "3 × 8–12 @ 20 kg, 32X1, rest 90 s": a set target as a person reads it. */
/**
 * The programs a phaseDelete refusal names when published versions still use the phase (ADR
 * 1340; reason `published`): those to change and publish again, and those whose classes or people
 * run an earlier version, by title (null when the caller may not read it). Null for any other
 * error. The staff client keeps a tool's inner details at some depth: they are looked for.
 */
export function phasePublishedHolders(
  error: unknown,
): { publishAgain: (string | null)[]; running: (string | null)[] } | null {
  type Held = { reason?: unknown; publishAgain?: unknown; running?: unknown };
  let found: Held | null = null;
  const walk = (value: unknown, depth: number) => {
    if (found || depth > 4 || typeof value !== "object" || value === null) return;
    const v = value as Held & Record<string, unknown>;
    if (v.reason === "published") found = v;
    else for (const inner of Object.values(v)) walk(inner, depth + 1);
  };
  walk((error as { details?: unknown } | null)?.details, 0);
  if (!found) return null;
  const held: Held = found;
  const titles = (list: unknown) =>
    (Array.isArray(list) ? list : []).map((p) => {
      const title = (p as { title?: unknown } | null)?.title;
      return typeof title === "string" ? title : null;
    });
  return { publishAgain: titles(held.publishAgain), running: titles(held.running) };
}

export function describeSet(set: SetTarget): string {
  const parts: string[] = [];
  if (set.kind === "reps")
    parts.push(set.repsMax ? `${set.reps}–${set.repsMax} reps` : `${set.reps} reps`);
  else if (set.kind === "time") parts.push(`${set.seconds} s`);
  else if (set.kind === "distance") parts.push(`${set.metres} m`);
  else if (set.kind === "max") parts.push(set.of === "time" ? "max time" : "max reps");
  else parts.push(set.holds ? `${set.holds} × ${set.seconds} s hold` : `${set.seconds} s hold`);
  if (set.load) {
    // The weight a percentage came to, and the percentage it is of.
    parts[0] = `${parts[0]} @ ${set.load} kg${set.percent ? ` (${set.percent}%)` : ""}`;
  } else if (set.percent) parts[0] = `${parts[0]} @ ${set.percent}%`;
  if (set.kind === "reps" && set.tempo) parts.push(set.tempo);
  if (set.rest) parts.push(`rest ${set.rest} s`);
  return parts.join(", ");
}

/** A prescription's sets, grouped when they repeat: "3 × 8 reps @ 20 kg". */
export function describeSets(sets: readonly SetTarget[]): string {
  const groups: { text: string; count: number }[] = [];
  for (const set of sets) {
    const text = describeSet(set);
    const last = groups.at(-1);
    if (last?.text === text) last.count += 1;
    else groups.push({ text, count: 1 });
  }
  return groups.map((g) => (g.count > 1 ? `${g.count} × ${g.text}` : g.text)).join(", then ");
}

/** The exercises of a level, whatever its mode. */
export function levelExercises(level: Level): Prescription[] {
  return level.mode === "one" ? [level.exercise] : level.exercises;
}

/** What a level is, in words: "Level 3: one of these". */
export function levelLabel(level: Level): string {
  return level.mode === "alternatives"
    ? `Level ${level.level}: one of these`
    : level.mode === "together"
      ? `Level ${level.level}: together`
      : `Level ${level.level}`;
}

/** The sets already logged of one prescription's set number in a session. */
export function loggedFor(
  logged: readonly LoggedSet[],
  item: string,
  exercise: string,
  setNumber: number,
): LoggedSet | undefined {
  return logged.find(
    (l) => l.item === item && l.exercise === exercise && l.setNumber === setNumber,
  );
}

/** A number typed in a field, or undefined when it is empty or not one. */
export function numberFrom(text: string): number | undefined {
  if (text.trim() === "") return undefined;
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

// --- Past sessions ---------------------------------------------------------------------------------

/** One past session as the history lists it: when, what, and how many of its sets were logged. */
export interface PastSession {
  id: string;
  date: string | null;
  name: string | null;
  programTitle: string | null;
  focus: string | null;
  state: string | null;
  /** Sets logged on it. */
  setsDone: number;
  /** Sets its plan asks of this person (for an item with levels, the level they took). */
  setsPlanned: number;
  /** A workout of their own: no program and no coach set it. */
  own?: boolean;
  /** An own workout's key, to delete it by. */
  ownKey?: string | null;
}

/**
 * Where a session comes from, in words: its program, or "own workout" for one the person made
 * themselves (null for a class's, which says its class).
 */
export const sessionFrom = (s: {
  programTitle: string | null;
  own?: boolean | undefined;
}): string | null => s.programTitle ?? (s.own ? t("gym.own.ownWorkout") : null);

/** A page of past sessions, newest first: pass `nextCursor` back for older ones. */
export interface PastSessionsPage {
  sessions: PastSession[];
  nextCursor: string | null;
}

/** Sessions a page of the history lists. Their ids go in one `in` filter on the sets. */
export const PAST_SESSIONS_PAGE = 20;
/** The most pages of sets read for one page of sessions (200 a page). */
const PAST_SETS_CALLS = 5;

/** What a set logged on a session says about where it was, as `sessionSets` reads it. */
export interface SetPlace {
  item: string | null;
  exercise: string | null;
  level: number | null;
  setNumber?: number | null;
}

/** One set of a session as its history shows it: the plan's target and what was logged. */
export interface SessionSet<L extends SetPlace> {
  block: string;
  item: string;
  exercise: string;
  level: number | null;
  setNumber: number;
  /** The plan's target, or null for a set logged beyond the plan's. */
  target: SetTarget | null;
  logged: L | undefined;
}

/** Of alternatives, the ones a person did, or the first when they did none. */
function didOf(list: Prescription[], logged: readonly SetPlace[]): Prescription[] {
  const did = list.filter((p) => logged.some((l) => l.exercise === p.exercise));
  return did.length ? did : list.slice(0, 1);
}

/**
 * The sets of a session for one person, in the plan's order, each with what they logged. An item
 * for everyone has every exercise's sets; an item with levels the level they logged at (or its
 * first level when they logged none of it); alternatives the one they did (or the first, when
 * they did none). A set logged beyond the plan's sets follows its exercise's, with no target.
 * Warm-ups are not logged and not listed. An item with levels and exercises for everyone has
 * everyone's first, then the level's. A session with no plan (one imported from before) has the
 * sets logged on it, as they were, with no targets.
 */
export function sessionSets<L extends SetPlace>(
  plan: Session | null | undefined,
  logged: readonly L[],
): SessionSet<L>[] {
  const out: SessionSet<L>[] = [];
  if (!plan) {
    for (const l of logged) {
      out.push({
        block: "",
        item: l.item ?? "",
        exercise: l.exercise ?? "",
        level: l.level,
        setNumber: l.setNumber ?? 1,
        target: null,
        logged: l,
      });
    }
    return out.sort(
      (a, b) =>
        a.item.localeCompare(b.item) ||
        a.exercise.localeCompare(b.exercise) ||
        a.setNumber - b.setNumber,
    );
  }
  for (const block of plan.blocks) {
    for (const item of block.items) {
      const mine = logged.filter((l) => l.item === item.label);
      let level: number | null = null;
      let list: Prescription[];
      if (item.kind === "all") {
        list = item.exercises;
        if (isOneOf(item)) list = didOf(list, mine);
      } else if (item.kind === "progression") {
        // Each person's own level: what they logged is what they did (stage 93 step 2).
        list = [...new Set(mine.map((l) => l.exercise ?? ""))]
          .filter(Boolean)
          .map((exercise) => ({ exercise, sets: [] }));
      } else {
        const takenLevel = mine.find((l) => l.level !== null)?.level;
        const chosen = item.levels.find((l) => l.level === takenLevel) ?? item.levels[0];
        if (!chosen) continue;
        level = chosen.level;
        list = levelExercises(chosen);
        if (chosen.mode === "alternatives") list = didOf(list, mine);
        list = [...(item.exercises ?? []), ...list];
      }
      for (const p of list) {
        const sets = mine.filter((l) => l.exercise === p.exercise);
        const most = Math.max(p.sets.length, ...sets.map((l) => l.setNumber ?? 0));
        for (let n = 1; n <= most; n += 1) {
          out.push({
            block: block.label,
            item: item.label,
            exercise: p.exercise,
            level,
            setNumber: n,
            target: p.sets[n - 1] ?? null,
            logged: sets.find((l) => l.setNumber === n),
          });
        }
      }
    }
  }
  return out;
}

/** How many sets a session's plan asks of one person, given what they logged (`sessionSets`). */
export function plannedSets(plan: Session | null | undefined, logged: readonly SetPlace[]): number {
  return sessionSets(plan, logged).filter((s) => s.target !== null).length;
}

/** Past sessions from their records and the sets logged on them (any order). */
export function pastSessionsOf(
  sessions: readonly RecordOut[],
  sets: readonly RecordOut[],
): PastSession[] {
  const bySession = new Map<string, SetPlace[]>();
  for (const set of sets) {
    const session = str(set.values.session);
    if (!session) continue;
    const list = bySession.get(session) ?? [];
    list.push({
      item: str(set.values.item),
      exercise: str(set.values.exercise),
      level: typeof set.values.level === "number" ? set.values.level : null,
      setNumber: typeof set.values.setNumber === "number" ? set.values.setNumber : null,
    });
    bySession.set(session, list);
  }
  return sessions.map((s) => {
    const logged = bySession.get(s.id) ?? [];
    return {
      id: s.id,
      date: str(s.values.date),
      name: str(s.values.name),
      programTitle: str(s.values.programTitle),
      focus: str(s.values.focus),
      state: str(s.values.state),
      setsDone: logged.length,
      setsPlanned: plannedSets(s.values.plan as Session | null, logged),
      ownKey: s.values.source === "own" ? str(s.values.ownKey) : null,
      own: s.values.source === "own",
    };
  });
}

const str = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

/**
 * One page of a person's past sessions (their own, dated `until` or before), newest first, each
 * with its sets logged and planned. A member reads their own through the seam (`my.list`: never a
 * class's sessions, never another person's sets); a coach names the client (`record.list`). Two
 * reads for a page of sessions, and a few more only for a page with very many sets.
 */
export async function loadPastSessions(
  read: (input: ListInput) => Promise<Page>,
  options: { personId?: string; until: string; cursor?: string },
): Promise<PastSessionsPage> {
  const person = options.personId ? [{ field: "person", op: "eq", value: options.personId }] : [];
  const page = await read({
    object: SESSION,
    filter: {
      and: [
        // Their own: assigned to them, or imported from before (no kind: it was never planned).
        {
          or: [
            { field: "kind", op: "eq", value: "personal" },
            { field: "source", op: "eq", value: "import" },
          ],
        },
        { field: "date", op: "lte", value: options.until },
        ...person,
      ],
    },
    sort: { field: "date", direction: "desc" },
    limit: PAST_SESSIONS_PAGE,
    ...(options.cursor ? { cursor: options.cursor } : {}),
  });
  const ids = page.items.map((s) => s.id);
  const sets: RecordOut[] = [];
  let next: string | null = null;
  for (let calls = 0; ids.length && calls < PAST_SETS_CALLS; calls += 1) {
    const found: Page = await read({
      object: LOG,
      filter: {
        and: [{ field: "session", op: "in", value: ids }, ...person],
      },
      sort: { field: "date", direction: "desc" },
      limit: 200,
      ...(next ? { cursor: next } : {}),
    });
    sets.push(...found.items);
    next = found.nextCursor;
    if (!next) break;
  }
  return { sessions: pastSessionsOf(page.items, sets), nextCursor: page.nextCursor };
}

/** What was done, without effort: "8 reps @ 20 kg", "45 s". */
function describeAmount(actual: {
  reps: number | null;
  seconds: number | null;
  load: number | null;
  metres?: number | null | undefined;
}): string {
  const parts: string[] = [];
  if (typeof actual.metres === "number") parts.push(`${actual.metres} m`);
  if (actual.reps !== null) parts.push(`${actual.reps} reps`);
  if (actual.seconds !== null) parts.push(`${actual.seconds} s`);
  if (actual.load !== null) {
    parts[0] = parts[0] ? `${parts[0]} @ ${actual.load} kg` : `${actual.load} kg`;
  }
  return parts.join(" · ");
}

/** What was done in a logged set, in words: "8 reps @ 20 kg · RPE 7". */
export function describeDone(set: Pick<LoggedSet, "actual" | "rpe">): string {
  const parts = [describeAmount(set.actual)].filter(Boolean);
  if (set.rpe !== null) parts.push(`RPE ${set.rpe}`);
  return parts.join(" · ") || "Logged";
}

/** Sets done, grouped when they repeat, as `describeSets` writes targets: "3 × 8 reps @ 20 kg". */
export function describeDoneSets(
  sets: readonly {
    reps: number | null;
    seconds: number | null;
    load: number | null;
    metres?: number | null | undefined;
  }[],
): string {
  const groups: { text: string; count: number }[] = [];
  for (const set of sets) {
    const text = describeAmount(set) || "Logged";
    const last = groups.at(-1);
    if (last?.text === text) last.count += 1;
    else groups.push({ text, count: 1 });
  }
  return groups.map((g) => (g.count > 1 ? `${g.count} × ${g.text}` : g.text)).join(", then ");
}

/** A past session as a row: "27 Feb 2026 · Conditioning"; no readable day, just the name. */
export function pastSessionTitle(s: { date: string | null; name: string | null }): string {
  return [formatDay(s.date), s.name ?? "Session"].filter(Boolean).join(" · ");
}

/** The line under a past session's name: "Strength Base · 27 Feb 2026 · Legs". */
export function pastSessionLine(s: {
  programTitle: string | null;
  date: string | null;
  focus: string | null;
  own?: boolean | undefined;
}): string {
  return [sessionFrom(s), formatDay(s.date), s.focus].filter(Boolean).join(" · ");
}

/** One logged set of an exercise, as a row: "24 Feb 2026 · set 1 · level 3". */
export function exerciseSetTitle(s: {
  date: string | null;
  setNumber: number | null;
  level: number | null;
}): string {
  return [
    formatDay(s.date),
    s.setNumber !== null ? `set ${s.setNumber}` : null,
    s.level ? `level ${s.level}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * A correction to a logged set from what was typed: only what changed, as `x.programs.logUpdate`
 * takes it (the numbers done, effort, the note), or null when nothing did. An emptied note clears
 * it; an emptied number is left as it was. The target, the exercise and who recorded it are not
 * the person's to change; the host keeps them and bounds the numbers.
 */
export function correctionOf(
  set: LoggedSet,
  typed: { count: string; load: string; rpe: string; note: string },
  timed: boolean,
): {
  logId: string;
  actual?: { reps?: number; seconds?: number; load?: number };
  rpe?: number;
  note?: string | null;
} | null {
  const count = numberFrom(typed.count);
  const load = numberFrom(typed.load);
  const rpe = numberFrom(typed.rpe);
  const note = typed.note.trim() ? typed.note.trim() : null;
  const actual: { reps?: number; seconds?: number; load?: number } = {};
  if (count !== undefined && count !== (timed ? set.actual.seconds : set.actual.reps)) {
    if (timed) actual.seconds = count;
    else actual.reps = count;
  }
  if (load !== undefined && load !== set.actual.load) actual.load = load;
  const out = {
    logId: set.id,
    ...(Object.keys(actual).length ? { actual } : {}),
    ...(rpe !== undefined && rpe !== set.rpe ? { rpe } : {}),
    ...(note !== (set.note ?? null) ? { note } : {}),
  };
  return Object.keys(out).length > 1 ? out : null;
}

/** The hooks a history block may be given: a member's (`usePastSessions`) or a coach's. */
export type PastSessionsHooks = Partial<
  Pick<ProgramsHooks, "usePastSessions" | "useClientPastSessions">
>;

/**
 * The hook a history block lists past sessions with: a coach's client's when `personId` is given
 * (the staff client's `useClientPastSessions`), else the member's own (`usePastSessions`). A
 * block's hooks and person are fixed for its life, so the hook it calls never changes between
 * renders: `const usePage = pastSessionsHook(programs, personId); const page = usePage({})`.
 */
export function pastSessionsHook(
  programs: PastSessionsHooks,
  personId: string | undefined,
): (options: { until?: string; cursor?: string }) => ReturnType<ProgramsHooks["usePastSessions"]> {
  if (personId) {
    const hook = programs.useClientPastSessions;
    if (!hook) throw new Error("A client's history needs the staff client's useClientPastSessions");
    return (options) => hook(personId, options);
  }
  const hook = programs.usePastSessions;
  if (!hook) throw new Error("A member's history needs the customer client's usePastSessions");
  return hook;
}

// --- Editing a layout ------------------------------------------------------------------------------
//
// Each returns a new layout and leaves the one given unchanged. None checks what the host checks:
// a layout these produce may break the schema (a block with no items) and the host says where.

/** Where a part of the layout is: indexes from the week down. */
export interface At {
  week: number;
  session?: number;
  block?: number;
  item?: number;
  level?: number;
  /** An item with levels: its exercises for everyone, beside the levels. */
  everyone?: boolean;
  exercise?: number;
  set?: number;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The path the host names a part with (`weeks.0.sessions.1.blocks.0.items.2`). */
export function pathOf(at: At): string {
  const parts = [`weeks.${at.week}`];
  if (at.session !== undefined) parts.push(`sessions.${at.session}`);
  if (at.block !== undefined) parts.push(`blocks.${at.block}`);
  if (at.item !== undefined) parts.push(`items.${at.item}`);
  return parts.join(".");
}

/**
 * What a new set is made from: the exercise's measure, or the bank entry with its measure and
 * training type (stage 93 step 1), whose type suggests the set's rest.
 */
export type NewSetFrom =
  | string
  | null
  | undefined
  | { measure?: string | null; type?: string | null };

/**
 * A set as a new one starts: 8 reps, or 30 seconds for time, 20 for a hold, 100 metres for a distance; with the rest its
 * exercise's training type suggests, when it has one (ADR 1270).
 */
export function newSet(from?: NewSetFrom): SetTarget {
  const measure = typeof from === "object" && from !== null ? from.measure : from;
  const type = typeof from === "object" && from !== null ? from.type : null;
  const rest = isTrainingType(type) ? { rest: defaultRest(type) } : {};
  if (measure === "time") return { kind: "time", seconds: 30, ...rest };
  if (measure === "hold") return { kind: "hold", seconds: 20, ...rest };
  if (measure === "distance") return { kind: "distance", metres: 100, ...rest };
  return { kind: "reps", reps: 8, ...rest };
}

export function newPrescription(exercise: string, measure?: NewSetFrom, sets = 3): Prescription {
  return { exercise, sets: Array.from({ length: sets }, () => newSet(measure)) };
}

/** The next free label in a list: A, B, C… for blocks; A1, A2… for a block's items. */
export function nextLabel(taken: readonly string[], prefix = ""): string {
  if (!prefix) {
    for (let c = 65; c < 91; c += 1) {
      const label = String.fromCharCode(c);
      if (!taken.includes(label)) return label;
    }
    return `Z${taken.length}`;
  }
  for (let n = 1; n < 100; n += 1) {
    if (!taken.includes(`${prefix}${n}`)) return `${prefix}${n}`;
  }
  return `${prefix}${taken.length + 1}`;
}

function sessionAt(layout: Layout, at: At): Session {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  if (!session) throw new Error("No session there");
  return session;
}
function blockAt(layout: Layout, at: At): Block {
  const block = sessionAt(layout, at).blocks[at.block ?? -1];
  if (!block) throw new Error("No block there");
  return block;
}
function itemAt(layout: Layout, at: At): Item {
  const item = blockAt(layout, at).items[at.item ?? -1];
  if (!item) throw new Error("No item there");
  return item;
}

/** The prescription at `at`: an "all" item's `exercise`, everyone's beside levels, or a level's. */
export function prescriptionAt(layout: Layout, at: At): Prescription {
  const item = itemAt(layout, at);
  if (item.kind === "progression") {
    // A progression's level holds sets and words, not an exercise (each person's is their own
    // level's): the set edits change its sets in place. Its `exercise` is empty (stage 93 step 2).
    // `at.exercise` is one of its exercises with sets of their own.
    const level = item.levels[at.level ?? 0];
    if (!level) throw new Error("No level there");
    const own = at.exercise === undefined ? undefined : level.exercises?.[at.exercise];
    if (own) return own;
    return level as unknown as Prescription;
  }
  if (item.kind === "all" || at.everyone) {
    const p = (item.kind === "all" ? item.exercises : (item.exercises ?? []))[at.exercise ?? 0];
    if (!p) throw new Error("No exercise there");
    return p;
  }
  const level = item.levels[at.level ?? 0];
  if (!level) throw new Error("No level there");
  const p = levelExercises(level)[at.exercise ?? 0];
  if (!p) throw new Error("No exercise there");
  return p;
}

const edit = (layout: Layout, change: (copy: Layout) => void): Layout => {
  const copy = clone(layout);
  change(copy);
  return copy;
};

/** Moves an entry of a list from one place to another (drag and drop, or a key). */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const [entry] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, entry as T);
  return out;
}

/** How a copy moves on each week: nothing, or a step added to one of its numbers. */
export type CopyRule =
  | { kind: "same" }
  | { kind: "percent" | "load" | "reps" | "seconds"; step: number };

const within = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** One set moved on by a rule, `weeks` weeks later; a number the set does not have stays out. */
function progressedSet(set: SetTarget, rule: CopyRule, weeks: number): SetTarget {
  if (rule.kind === "same") return set;
  const by = rule.step * weeks;
  if (rule.kind === "percent")
    return set.percent ? { ...set, percent: within(set.percent + by, 30, 110) } : set;
  if (rule.kind === "load")
    return set.load ? { ...set, load: within(set.load + by, 0, 1000) } : set;
  if (rule.kind === "reps") {
    if (set.kind !== "reps") return set;
    return {
      ...set,
      reps: within(set.reps + by, 1, 999),
      ...(set.repsMax ? { repsMax: within(set.repsMax + by, 1, 999) } : {}),
    };
  }
  return set.kind === "time" || set.kind === "hold"
    ? { ...set, seconds: within(set.seconds + by, 1, 600) }
    : set;
}

/** An item as a rule leaves it `weeks` weeks on: every set of every exercise moved by its step. */
export function progressed(item: Item, rule: CopyRule | undefined, weeks: number): Item {
  const copy = clone(item);
  if (!rule || rule.kind === "same") return copy;
  const move = (p: Prescription) => {
    p.sets = p.sets.map((set) => progressedSet(set, rule, weeks));
  };
  if (copy.kind === "all") copy.exercises.forEach(move);
  else if (copy.kind === "progression")
    for (const level of copy.levels) {
      move(level as unknown as Prescription);
      (level.exercises ?? []).forEach(move);
    }
  else {
    (copy.exercises ?? []).forEach(move);
    for (const level of copy.levels) levelExercises(level).forEach(move);
  }
  return copy;
}

/** Names a block's items in order when they are named the usual way (A1, A2): others keep theirs. */
function relabel(block: Block): void {
  const usual = (label: string) =>
    label.startsWith(block.label) && /^\d+$/.test(label.slice(block.label.length));
  if (!block.items.every((item) => usual(item.label))) return;
  block.items.forEach((item, i) => {
    item.label = `${block.label}${i + 1}`;
  });
}

/** Sessions in weekday order; numbered ones (no weekday) keep their order after them. */
const byDay = (a: Session, b: Session) => (a.day ?? 99) - (b.day ?? 99);

export const layoutEdits = {
  addWeek: (layout: Layout) =>
    edit(layout, (l) => {
      l.weeks.push({ sessions: [] });
    }),
  /** A copy of week `week`, right after it. */
  copyWeek: (layout: Layout, week: number) =>
    edit(layout, (l) => {
      const copy = clone(l.weeks[week]);
      if (copy) {
        delete copy.label;
        l.weeks.splice(week + 1, 0, copy);
      }
    }),
  removeWeek: (layout: Layout, week: number) =>
    edit(layout, (l) => {
      l.weeks.splice(week, 1);
      if (!l.weeks.length) l.weeks.push({ sessions: [] });
    }),
  setWeekLabel: (layout: Layout, week: number, label: string) =>
    edit(layout, (l) => {
      const w = l.weeks[week];
      if (!w) return;
      if (label.trim()) w.label = label;
      else delete w.label;
    }),
  addSession: (layout: Layout, week: number) =>
    edit(layout, (l) => {
      const w = l.weeks[week];
      if (!w) return;
      const used = new Set(w.sessions.map((s) => s.day));
      const day = [1, 3, 5, 2, 4, 6, 7].find((d) => !used.has(d)) ?? 1;
      w.sessions.push({
        name: `Session ${String.fromCharCode(65 + w.sessions.length)}`,
        day,
        blocks: [],
      });
      w.sessions.sort(byDay);
    }),
  /** A copy of a session: in its own week, or into every later week (`toEveryWeek`). */
  copySession: (layout: Layout, at: At, toWeek?: number) =>
    edit(layout, (l) => {
      const session = clone(sessionAt(l, at));
      const week = l.weeks[toWeek ?? at.week];
      if (!week) return;
      if (toWeek === undefined && session.name) session.name = `${session.name} (copy)`;
      week.sessions.push(session);
      week.sessions.sort(byDay);
    }),
  removeSession: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      l.weeks[at.week]?.sessions.splice(at.session ?? -1, 1);
    }),
  moveSession: (layout: Layout, week: number, from: number, to: number) =>
    edit(layout, (l) => {
      const w = l.weeks[week];
      if (w) w.sessions = move(w.sessions, from, to);
    }),
  setSession: (layout: Layout, at: At, values: Partial<Pick<Session, "name" | "focus" | "day">>) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      if (values.name !== undefined) s.name = values.name;
      if (values.day !== undefined) s.day = values.day;
      if (values.focus !== undefined) {
        if (values.focus.trim()) s.focus = values.focus;
        else delete s.focus;
      }
    }),
  setWarmup: (layout: Layout, at: At, text: string) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      const warmup = { ...(s.warmup ?? {}) };
      if (text.trim()) warmup.text = text;
      else delete warmup.text;
      if (warmup.text || warmup.exercises?.length) s.warmup = warmup;
      else delete s.warmup;
    }),
  addBlock: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      s.blocks.push({ label: nextLabel(s.blocks.map((b) => b.label)), items: [] });
    }),
  removeBlock: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      sessionAt(l, at).blocks.splice(at.block ?? -1, 1);
    }),
  moveBlock: (layout: Layout, at: At, from: number, to: number) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      s.blocks = move(s.blocks, from, to);
    }),
  setBlock: (
    layout: Layout,
    at: At,
    values: {
      label?: string;
      name?: string | null;
      rounds?: number | null;
      roundsText?: string | null;
    },
  ) =>
    edit(layout, (l) => {
      const b = blockAt(l, at);
      if (values.label !== undefined) b.label = values.label;
      if (values.name !== undefined) {
        if (values.name === null || values.name.trim() === "") delete b.name;
        else b.name = values.name.trim();
      }
      if (values.rounds !== undefined) {
        if (values.rounds === null) delete b.rounds;
        else b.rounds = values.rounds;
      }
      if (values.roundsText !== undefined) {
        if (values.roundsText === null || values.roundsText === "") delete b.roundsText;
        else b.roundsText = values.roundsText;
      }
    }),
  /** An item for everyone with one exercise, or with levels (level 1 of the exercise). */
  addItem: (
    layout: Layout,
    at: At,
    exercise: string,
    measure?: NewSetFrom,
    kind: Item["kind"] = "all",
  ) =>
    edit(layout, (l) => {
      const b = blockAt(l, at);
      const label = nextLabel(
        b.items.map((i) => i.label),
        b.label,
      );
      const p = newPrescription(exercise, measure);
      b.items.push(
        kind === "all"
          ? { kind: "all", label, exercises: [p] }
          : { kind: "levels", label, levels: [{ mode: "one", level: 1, exercise: p }] },
      );
    }),
  /**
   * An item naming a progression (stage 93 step 2): each person does their own level. It covers
   * its first `upTo` levels, each with one set of the measure's default target to start from.
   */
  addProgressionItem: (
    layout: Layout,
    at: At,
    progression: string,
    upTo: number,
    measure?: NewSetFrom,
  ) =>
    edit(layout, (l) => {
      const b = blockAt(l, at);
      const label = nextLabel(
        b.items.map((i) => i.label),
        b.label,
      );
      const to = Math.max(1, Math.min(upTo, MAX_PROGRESSION_LEVELS));
      const sets = newPrescription("", measure).sets;
      b.items.push({
        kind: "progression",
        label,
        progression,
        from: 1,
        to,
        levels: Array.from({ length: to }, (_, i) => ({
          level: i + 1,
          sets: sets.map((x) => ({ ...x })),
        })),
      });
    }),
  /** The levels a progression item covers: a level's own sets outside the range are kept. */
  setProgressionRange: (layout: Layout, at: At, from: number, to: number) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind !== "progression") return;
      item.from = Math.min(from, to);
      item.to = Math.max(from, to);
    }),
  /**
   * A level of a progression item with sets of its own: the nearest below's, with its sides, notes
   * and exercises' own sets. Its written target stays behind: it would hide the sets typed next.
   */
  addProgressionLevel: (layout: Layout, at: At, level: number) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind !== "progression" || item.levels.some((x) => x.level === level)) return;
      const { rx: _rx, ...below } = clone(progressionEntry(item, level));
      item.levels.push({ ...below, level });
      item.levels.sort((a, b) => a.level - b.level);
    }),
  /** A level's own sets taken out (`at.level` its index): it does the nearest below's. */
  removeProgressionLevel: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind === "progression" && item.levels.length > 1) {
        item.levels.splice(at.level ?? -1, 1);
      }
    }),
  /** A copy of an item right after it in its block, with the next free label. */
  duplicateItem: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const b = blockAt(l, at);
      const item = clone(itemAt(l, at));
      item.label = nextLabel(
        b.items.map((i) => i.label),
        b.label,
      );
      b.items.splice((at.item ?? 0) + 1, 0, item);
      relabel(b);
    }),
  /**
   * An item copied into the same session of other weeks (by the session's place in each week): in
   * the block of its label, made there when the week has none, replacing an item of its label.
   * With a rule, each week's copy moves on from the one copied by the rule's step for every week
   * between them (`progressed`).
   */
  copyItemToWeeks: (layout: Layout, at: At, weeks: readonly number[], rule?: CopyRule) =>
    edit(layout, (l) => {
      const block = blockAt(l, at);
      const item = itemAt(l, at);
      for (const w of weeks) {
        if (w === at.week) continue;
        const session = l.weeks[w]?.sessions[at.session ?? -1];
        if (!session) continue;
        let there = session.blocks.find((b) => b.label === block.label);
        if (!there) {
          there = { ...clone(block), items: [], notes: undefined };
          delete there.notes;
          session.blocks.push(there);
          session.blocks.sort((a, b) => a.label.localeCompare(b.label));
        }
        const copy = progressed(item, rule, w - at.week);
        const i = there.items.findIndex((x) => x.label === item.label);
        if (i >= 0) there.items[i] = copy;
        else there.items.push(copy);
      }
    }),
  /**
   * A session copied into other weeks: in place of the session on its day there, or added to a
   * week with none on that day.
   */
  copySessionToWeeks: (layout: Layout, at: At, weeks: readonly number[]) =>
    edit(layout, (l) => {
      const session = sessionAt(l, at);
      for (const w of weeks) {
        const week = l.weeks[w];
        if (!week || w === at.week) continue;
        const i = week.sessions.findIndex((s) => s.day === session.day);
        if (i >= 0) week.sessions[i] = clone(session);
        else week.sessions.push(clone(session));
        week.sessions.sort(byDay);
      }
    }),
  /** A week's sessions copied into other weeks, in place of theirs; each week keeps its phase. */
  copyWeekToWeeks: (layout: Layout, week: number, weeks: readonly number[]) =>
    edit(layout, (l) => {
      const from = l.weeks[week];
      if (!from) return;
      for (const w of weeks) {
        const to = l.weeks[w];
        if (to && w !== week) to.sessions = clone(from.sessions);
      }
    }),
  /** A new block with its first item: a block is never left with nothing in it. */
  addBlockWithItem: (layout: Layout, at: At, exercise: string, measure?: NewSetFrom) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      const label = nextLabel(s.blocks.map((b) => b.label));
      s.blocks.push({
        label,
        items: [
          { kind: "all", label: `${label}1`, exercises: [newPrescription(exercise, measure)] },
        ],
      });
    }),
  /** Takes an item out; its block goes with its last item, and the items after it are named again. */
  takeItem: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      const b = blockAt(l, at);
      b.items.splice(at.item ?? -1, 1);
      if (b.items.length) relabel(b);
      else s.blocks.splice(at.block ?? -1, 1);
    }),
  /**
   * Moves an item to a place in its session (drag and drop, or a key) and names the items of the
   * blocks it left and joined again, in order: A1, A2, A3.
   */
  placeItem: (layout: Layout, at: At, to: { block: number; item: number }) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      const from = s.blocks[at.block ?? -1];
      const target = s.blocks[to.block];
      if (!from || !target) return;
      const [item] = from.items.splice(at.item ?? -1, 1);
      if (!item) return;
      // In another block it takes that block's next label, so the block's names stay its own.
      if (from !== target)
        item.label = nextLabel(
          target.items.map((i) => i.label),
          target.label,
        );
      target.items.splice(Math.max(0, Math.min(to.item, target.items.length)), 0, item);
      relabel(target);
      if (from === target) return;
      if (from.items.length) relabel(from);
      else s.blocks.splice(at.block ?? -1, 1);
    }),
  removeItem: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      blockAt(l, at).items.splice(at.item ?? -1, 1);
    }),
  /** Moves an item within its block, or into another block of the same session. */
  moveItem: (layout: Layout, at: At, to: { block: number; item: number }) =>
    edit(layout, (l) => {
      const s = sessionAt(l, at);
      const [item] = s.blocks[at.block ?? -1]?.items.splice(at.item ?? -1, 1) ?? [];
      const target = s.blocks[to.block];
      if (!item || !target) return;
      target.items.splice(Math.max(0, Math.min(to.item, target.items.length)), 0, item);
    }),
  setItemLabel: (layout: Layout, at: At, label: string) =>
    edit(layout, (l) => {
      itemAt(l, at).label = label;
    }),
  /** Everyone, or levels: an item's exercises become level 1, or level 1 becomes everyone's. */
  setItemKind: (layout: Layout, at: At, kind: Item["kind"]) =>
    edit(layout, (l) => {
      const b = blockAt(l, at);
      const index = at.item ?? -1;
      const item = b.items[index];
      if (!item || item.kind === kind) return;
      if (kind === "levels" && item.kind === "all") {
        const [first, ...rest] = item.exercises;
        const level: Level =
          rest.length && first
            ? { mode: "together", level: 1, exercises: item.exercises }
            : { mode: "one", level: 1, exercise: first as Prescription };
        b.items[index] = {
          kind: "levels",
          label: item.label,
          levels: [level],
          ...(item.notes ? { notes: item.notes } : {}),
        };
      } else if (kind === "all" && item.kind === "levels") {
        // Everyone's exercises stay everyone's; with none, level 1's become everyone's.
        const first = item.levels[0];
        b.items[index] = {
          kind: "all",
          label: item.label,
          exercises: item.exercises?.length ? item.exercises : first ? levelExercises(first) : [],
          ...(item.notes ? { notes: item.notes } : {}),
        };
      }
    }),
  /** A new level (the lowest free number) with one exercise. */
  addLevel: (layout: Layout, at: At, exercise: string, measure?: NewSetFrom, level?: number) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind !== "levels") return;
      const used = new Set(item.levels.map((x) => x.level));
      const number =
        level ??
        Array.from({ length: MAX_PROGRESSION_LEVELS }, (_, i) => i + 1).find((n) => !used.has(n));
      if (number === undefined) return;
      item.levels.push({
        mode: "one",
        level: number,
        exercise: newPrescription(exercise, measure),
      });
      item.levels.sort((a, b) => a.level - b.level);
    }),
  removeLevel: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind === "levels") item.levels.splice(at.level ?? -1, 1);
    }),
  setLevelNumber: (layout: Layout, at: At, number: number) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind !== "levels") return;
      const level = item.levels[at.level ?? -1];
      if (level) level.level = number;
      item.levels.sort((a, b) => a.level - b.level);
    }),
  /** One, together or alternatives: a level's exercises kept, its shape changed. */
  setLevelMode: (layout: Layout, at: At, mode: Level["mode"]) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      if (item.kind !== "levels") return;
      const index = at.level ?? -1;
      const level = item.levels[index];
      if (!level || level.mode === mode) return;
      const exercises = levelExercises(level);
      item.levels[index] =
        mode === "one"
          ? { mode, level: level.level, exercise: exercises[0] as Prescription }
          : { mode, level: level.level, exercises };
    }),
  /** Another exercise beside the ones at `at` (an "all" item's, everyone's, or a level's). */
  addExercise: (layout: Layout, at: At, exercise: string, measure?: NewSetFrom) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      const p = newPrescription(exercise, measure);
      if (item.kind === "progression") return;
      if (item.kind === "all") {
        item.exercises.push(p);
        return;
      }
      if (at.everyone) {
        item.exercises = [...(item.exercises ?? []), p];
        return;
      }
      const index = at.level ?? -1;
      const level = item.levels[index];
      if (!level) return;
      item.levels[index] =
        level.mode === "one"
          ? { mode: "together", level: level.level, exercises: [level.exercise, p] }
          : { ...level, exercises: [...level.exercises, p] };
    }),
  removeExercise: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const item = itemAt(l, at);
      const index = at.exercise ?? -1;
      if (item.kind === "progression") return;
      if (item.kind === "all") {
        item.exercises.splice(index, 1);
        return;
      }
      if (at.everyone) {
        const rest = (item.exercises ?? []).filter((_, i) => i !== index);
        if (rest.length) item.exercises = rest;
        else delete item.exercises;
        return;
      }
      const li = at.level ?? -1;
      const level = item.levels[li];
      if (!level || level.mode === "one") return;
      const rest = level.exercises.filter((_, i) => i !== index);
      item.levels[li] =
        rest.length === 1
          ? { mode: "one", level: level.level, exercise: rest[0] as Prescription }
          : { ...level, exercises: rest };
    }),
  /** The exercise at `at` replaced by another of the bank, keeping its sets and note. */
  swapExercise: (layout: Layout, at: At, exercise: string) =>
    edit(layout, (l) => {
      prescriptionAt(l, at).exercise = exercise;
    }),
  setSets: (layout: Layout, at: At, sets: SetTarget[]) =>
    edit(layout, (l) => {
      prescriptionAt(l, at).sets = sets;
    }),
  /** One more set, like the last. */
  addSet: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      const p = prescriptionAt(l, at);
      const last = p.sets.at(-1);
      p.sets.push(last ? clone(last) : newSet());
    }),
  removeSet: (layout: Layout, at: At) =>
    edit(layout, (l) => {
      prescriptionAt(l, at).sets.splice(at.set ?? -1, 1);
    }),
  /** One set's values: switching its kind keeps what the new kind has (load, rest). */
  setSet: (layout: Layout, at: At, values: Partial<SetTarget> & { kind?: SetTarget["kind"] }) =>
    edit(layout, (l) => {
      const p = prescriptionAt(l, at);
      const index = at.set ?? -1;
      const old = p.sets[index];
      if (!old) return;
      const kind = values.kind ?? old.kind;
      const merged = { ...old, ...values, kind } as Record<string, unknown>;
      const keep: Record<SetTarget["kind"], string[]> = {
        reps: ["kind", "reps", "repsMax", "load", "percent", "rpe", "tempo", "rest"],
        time: ["kind", "seconds", "load", "percent", "rpe", "rest"],
        hold: ["kind", "seconds", "holds", "load", "percent", "rpe", "rest"],
        distance: ["kind", "metres", "load", "rpe", "rest"],
        max: ["kind", "of", "load", "percent", "rpe", "rest"],
      };
      const next: Record<string, unknown> = {};
      for (const key of keep[kind]) {
        if (merged[key] !== undefined && merged[key] !== null && merged[key] !== "")
          next[key] = merged[key];
      }
      if (kind === "reps" && next.reps === undefined) next.reps = 8;
      if ((kind === "time" || kind === "hold") && next.seconds === undefined) next.seconds = 30;
      if (kind === "distance" && next.metres === undefined) next.metres = 100;
      if (kind === "max" && next.of === undefined) next.of = "reps";
      p.sets[index] = next as unknown as SetTarget;
    }),
  setPrescriptionNote: (layout: Layout, at: At, note: string) =>
    edit(layout, (l) => {
      const p = prescriptionAt(l, at);
      if (note.trim()) p.note = note;
      else delete p.note;
    }),
  /** A note on a session, a block or an item (whichever `at` reaches deepest). */
  addNote: (layout: Layout, at: At, text: string, members = false) =>
    edit(layout, (l) => {
      const target: { notes?: Note[] } =
        at.item !== undefined
          ? itemAt(l, at)
          : at.block !== undefined
            ? blockAt(l, at)
            : sessionAt(l, at);
      target.notes = [...(target.notes ?? []), { text, ...(members ? { members: true } : {}) }];
    }),
  setNote: (layout: Layout, at: At, index: number, note: Note | null) =>
    edit(layout, (l) => {
      const target: { notes?: Note[] } =
        at.item !== undefined
          ? itemAt(l, at)
          : at.block !== undefined
            ? blockAt(l, at)
            : sessionAt(l, at);
      const notes = [...(target.notes ?? [])];
      if (note) notes[index] = { text: note.text, ...(note.members ? { members: true } : {}) };
      else notes.splice(index, 1);
      if (notes.length) target.notes = notes;
      else delete target.notes;
    }),
};

/** How many sessions, items and exercises a layout has, for the builder's summary. */
export function layoutSummary(layout: Layout): { weeks: number; sessions: number; items: number } {
  let sessions = 0;
  let items = 0;
  for (const w of layout.weeks) {
    sessions += w.sessions.length;
    for (const s of w.sessions) for (const b of s.blocks) items += b.items.length;
  }
  return { weeks: layout.weeks.length, sessions, items };
}

/** The ids of every exercise a layout names. */
export function exercisesIn(layout: Layout): string[] {
  const ids = new Set<string>();
  for (const w of layout.weeks) {
    for (const s of w.sessions) {
      for (const p of s.warmup?.exercises ?? []) ids.add(p.exercise);
      for (const b of s.blocks) {
        for (const i of b.items) {
          const all =
            i.kind === "progression"
              ? i.levels.flatMap((l) => l.exercises ?? [])
              : i.kind === "all"
                ? i.exercises
                : [...(i.exercises ?? []), ...i.levels.flatMap(levelExercises)];
          for (const p of all) ids.add(p.exercise);
        }
      }
    }
  }
  return [...ids];
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The app's `useQuery`, as far as these hooks use it. */
export type UseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  enabled?: boolean;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** The app's `useMutation`, as far as these hooks use it. */
export type UseMutation = <I, O>(options: {
  mutationKey: readonly unknown[];
  mutationFn: (input: I) => Promise<O>;
  onSuccess?: (data: O) => void;
}) => {
  mutate(input: I): void;
  mutateAsync(input: I): Promise<O>;
  data: O | undefined;
  isPending: boolean;
  error: unknown;
};

/** The app's `useState`. */
export type UseState = <T>(initial: T) => [T, (next: T | ((previous: T) => T)) => void];

/** The app's `useEffect`. */
export type UseEffect = (effect: () => undefined | (() => void), deps: readonly unknown[]) => void;

/**
 * The operations each hook calls (ADR 0453). A member's customer client gets the training hooks
 * (today, a session, logging, history, progress, the class view), the staff client all of them.
 * Who may do what is still the host's: a coach whose grants (ADR 0449) do not cover an operation
 * is refused it there; `usePublishOffered` asks the host what the account holds.
 */
export const PROGRAMS_HOOKS_CALL = {
  useToday: ["x.programs.today"],
  useSession: ["x.programs.sessionGet"],
  useClassToday: ["x.programs.classToday"],
  useLogSet: ["x.programs.logAdd"],
  useUpdateSet: ["x.programs.logUpdate"],
  useRemoveSet: ["x.programs.logRemove"],
  useMarkSession: ["x.programs.sessionComplete"],
  useSessionLog: ["x.programs.sessionGet", "x.programs.logAdd", "x.programs.logRemove"],
  useUnsavedSets: [],
  useHistory: ["x.programs.history"],
  useProgress: ["x.programs.progress"],
  useStanding: ["x.programs.standing"],
  useLevelCounts: ["x.programs.levelCounts"],
  useClientSessions: ["record.list"],
  usePastSessions: ["my.list", "settings.timezone"],
  useClientPastSessions: ["record.list", "settings.timezone"],
  usePeople: ["person.find"],
  // Staff read them with record.list, a member with my.list (every signed-in member reads them).
  useClassTypes: { anyOf: [["record.list"], ["my.list"]] },
  useStreams: ["record.list"],
  useBank: ["record.list"],
  useBankUsage: ["x.programs.bankUsage"],
  useProgressions: ["record.list"],
  useProgressionPage: ["record.list"],
  useWriteProgression: ["x.programs.progressionWrite"],
  useSaveWarmup: ["record.create"],
  useProgramAssignments: ["record.list"],
  usePlanned: ["record.list"],
  useGymToday: ["settings.timezone"],
  useExercises: ["record.list"],
  useCreateExercise: ["record.create"],
  useUpdateExercise: ["record.update"],
  usePrograms: ["record.list"],
  useClassProgram: ["record.list"],
  useCreateProgram: ["record.create"],
  useRemoveProgram: ["record.delete"],
  useDraft: ["x.programs.draft"],
  useAssign: ["x.programs.assign"],
  useVersions: ["record.versions"],
  usePublishedVersion: ["record.version"],
  usePublishOffered: ["access.mine"],
  useProgramAccess: ["access.mine"],
  useBankAccess: ["access.mine"],
  usePublish: ["record.publish"],
  useRestoreVersion: ["record.restoreVersion"],
  useWorkingCopy: ["record.get", "record.update"],
  useClassQueue: ["x.programs.classQueue"],
  usePhases: ["x.programs.phaseList"],
  useSavePhase: { anyOf: [["record.create"], ["record.update"]] },
  useDeletePhase: ["x.programs.phaseDelete", "record.delete"],
  useWarmups: ["record.list"],
  useAddToBank: ["x.programs.exercisesUpsert"],
  useSetSeriesSession: ["record.update"],
  // The library and a class's next program (stage 100).
  useLibrary: ["record.list"],
  useLibraryFind: ["x.programs.libraryFind"],
  useLibrarySave: ["x.programs.librarySave"],
  useWriteLibraryItem: { anyOf: [["record.create"], ["record.update"]] },
  useRemoveLibraryItem: ["record.delete"],
  useRestoreLibraryItem: ["record.restore"],
  useClassNext: ["x.programs.classNext"],
  useClassRefresh: ["x.programs.classRefresh", "record.delete"],
  useClassUnqueue: ["x.programs.classUnqueue", "record.delete"],
  // A coach's clients and their programs (stage 101).
  useClients: ["x.programs.clients"],
  useClient: ["x.programs.clients"],
  useClientDid: ["x.programs.clientDid"],
  useAddClient: ["record.create", "person.createWith", "person.create", "record.update"],
  useUpdateClient: ["record.update", "x.programs.clientRefresh", "record.delete"],
  useClientProgram: ["x.programs.clientProgram", "record.delete"],
  useClientRefresh: ["x.programs.clientRefresh", "record.delete"],
  useClientUndo: ["x.programs.clientUndo", "x.programs.clientRefresh", "record.delete"],
  // The gym's online programs (stage 101).
  useOnlinePrograms: ["x.programs.onlineList"],
  useOnlineProgram: ["x.programs.onlineList"],
  useOnlineSettings: ["record.update"],
  useOnlineStartWaiting: ["x.programs.onlineStartWaiting"],
  useKeyDateSet: ["x.programs.keyDateSet"],
  useStartsMine: ["x.programs.startsMine"],
  // A member's own workouts (stage 143).
  useOwnWorkouts: [
    "x.programs.ownTraining",
    "x.programs.ownBank",
    "x.programs.ownSave",
    "x.programs.ownDelete",
    "x.programs.workoutSave",
    "x.programs.workoutDelete",
    "x.programs.goalSet",
  ],
  // Tests, whole-workout results, body scans and goals (stage 172).
  ...RESULTS_HOOKS_CALL,
  // Weekly updates (stage 176).
  ...UPDATES_HOOKS_CALL,
  useCoursesOffering: ["record.list"],
  // An online program's sales page (stage 101): the course that sells it, written from the program.
  useSalesPage: ["record.get", "record.list"],
  useSaveSalesPage: ["record.create", "record.update", "record.publish", "record.unpublish"],
  useLibraryPictures: ["media.list"],
  useReviewShown: ["record.publish", "record.unpublish"],
} as const;

type ProgramsReact = {
  useQuery: UseQuery;
  useMutation: UseMutation;
  useState: UseState;
  useEffect?: UseEffect;
};

/**
 * Hooks for a React or React Native app:
 * `const programs = createProgramsHooks({ useQuery, useMutation, useState, useEffect }, api)`.
 * `api` is any generated client; the hooks it cannot back are not there, and calling one does
 * not compile.
 */
export function createProgramsHooks<C extends ClientHolding>(react: ProgramsReact, client: C) {
  return packHooks(client, PROGRAMS_HOOKS_CALL, (api: ProgramsClient, holds) =>
    allProgramsHooks(react, api, holds),
  );
}

/** Today in the gym's time zone (`settings.timezone`); null until the zone is read. */
function useGymDay(useQuery: UseQuery, api: ProgramsClient): string | null {
  const zone = useQuery(api.query("settings.timezone", {}));
  return zone.data ? todayIn(zone.data.timezone) : null;
}

function allProgramsHooks(
  react: ProgramsReact,
  api: ProgramsClient,
  holds: (operation: Name) => boolean = () => true,
) {
  const { useQuery, useMutation, useState } = react;
  const useEffect: UseEffect = react.useEffect ?? (() => undefined);
  const logs = sessionLogs(api);
  const owns = ownStores(api);
  const copies = workingCopies(api);
  const needsEffect = () => {
    if (!react.useEffect) {
      throw new Error("Logging sets needs the app's useEffect: pass it to createProgramsHooks");
    }
  };
  /** A session read, with its percentages in the person's kilos (`withKilos`). */
  const sessionQuery = (input: In<"x.programs.sessionGet">) => {
    const call = api.query("x.programs.sessionGet", input);
    return {
      ...call,
      queryFn: async () => {
        const found = await call.queryFn();
        const plan = found.session.plan as unknown as Session | null;
        const kilos = withKilos(plan, found.exercises) as unknown as typeof found.session.plan;
        return { ...found, session: { ...found.session, plan: kilos } };
      },
    };
  };
  return {
    // The same client, seen as one of those operations alone.
    ...resultsHooks(react, api as unknown as PackClient<ResultsOperations>, holds),
    // A member's (or, for staff, a named client's) training.
    useToday(input: In<"x.programs.today"> = {}) {
      return useQuery(api.query("x.programs.today", input));
    },
    useSession(input: In<"x.programs.sessionGet">) {
      return useQuery(sessionQuery(input));
    },
    useClassToday(input: In<"x.programs.classToday">) {
      return useQuery(api.query("x.programs.classToday", input));
    },
    useLogSet() {
      return useMutation(api.mutation("x.programs.logAdd"));
    },
    useUpdateSet() {
      return useMutation(api.mutation("x.programs.logUpdate"));
    },
    /** Takes back a logged set (a correction that removes it): the host keeps it in the Trash. */
    useRemoveSet() {
      return useMutation(api.mutation("x.programs.logRemove"));
    },
    useMarkSession() {
      return useMutation(api.mutation("x.programs.sessionComplete"));
    },
    /**
     * Logging a session set by set (`./logging.ts`): the session from the host, and its log, a
     * queue that shows every tick and key press at once and saves them in order, one at a time,
     * retrying what fails. The log outlives the screen: leaving it drops nothing, and `flush`
     * sends what waits (the app going to the background, finishing). A coach names the client.
     */
    useSessionLog(input: In<"x.programs.sessionGet">) {
      const detail = useQuery(sessionQuery(input));
      const log = logs.of(input.sessionId, input.personId);
      needsEffect();
      // Re-rendered on every change of the log, whoever made it.
      const [, setSeen] = useState(0);
      useEffect(() => log.subscribe(() => setSeen((n) => n + 1)), [log]);
      const data = detail.data;
      useEffect(() => {
        if (!data) return undefined;
        log.dispatch({
          type: "load",
          exercises: logExercisesOf(data.session.plan as unknown as Session | null, data.exercises),
          logged: data.logged,
        });
        return undefined;
      }, [data, log]);
      return { detail, log, state: log.getState() };
    },
    /** The sets not yet saved in every session's log, and a flush of them all (Today, the app). */
    useUnsavedSets() {
      needsEffect();
      const [, setSeen] = useState(0);
      useEffect(() => logs.subscribe(() => setSeen((n) => n + 1)), []);
      return { count: logs.unsaved(), failure: logs.failure(), flush: logs.flush };
    },
    /**
     * A member's own workouts (`./own.ts`): theirs from the host with what waits on the device
     * over it, the exercises to pick from, and the workout under way. `kept` is where the app
     * keeps them (AsyncStorage, localStorage), with a key for each signed-in person: without it
     * they last as long as the app is open.
     */
    useOwnWorkouts(kept?: OwnKept) {
      needsEffect();
      const store = owns.of(kept);
      const [, setSeen] = useState(0);
      useEffect(() => store.subscribe(() => setSeen((n) => n + 1)), [store]);
      const state = store.getState();
      const training = useQuery(api.query("x.programs.ownTraining", {}));
      const under = state.draft?.mode === "now" ? { exceptKey: state.draft.key } : {};
      const bank = useQuery({
        ...api.query("x.programs.ownBank", under),
        enabled: state.ready,
      });
      const [answer, exercises] = [training.data, bank.data];
      useEffect(() => {
        if (answer) store.answered("training", answer);
        return undefined;
      }, [answer, store]);
      useEffect(() => {
        if (exercises) store.answered("bank", exercises);
        return undefined;
      }, [exercises, store]);
      // A finished save goes through the app's own mutations, so what it makes stale (today,
      // the history, the bests) is read again; one of a workout under way makes nothing stale.
      const save = useMutation(api.mutation("x.programs.ownSave")).mutateAsync;
      const remove = useMutation(api.mutation("x.programs.ownDelete")).mutateAsync;
      const keep = useMutation(api.mutation("x.programs.workoutSave")).mutateAsync;
      const forget = useMutation(api.mutation("x.programs.workoutDelete")).mutateAsync;
      const goal = useMutation(api.mutation("x.programs.goalSet")).mutateAsync;
      store.sendWith({
        "x.programs.ownSave": (input) =>
          input.state === "started"
            ? api.mutation("x.programs.ownSave").mutationFn(input)
            : save(input),
        "x.programs.ownDelete": remove,
        "x.programs.workoutSave": keep,
        "x.programs.workoutDelete": forget,
        "x.programs.goalSet": goal,
      });
      return {
        /** The device and the host are still being read, and there is nothing kept to show. */
        isPending: !state.ready || (training.isPending && !state.training),
        /** They could not be read, and nothing is kept: a refusal, or no signal yet. */
        error: state.training ? null : training.error,
        view: ownView(state, training.data),
        bank: exercises ?? state.bank ?? undefined,
        bankError: bank.error,
        /** The host could not be reached: what the device keeps is what is shown. */
        offline: outOfReach(training.error),
        state,
        store,
      };
    },
    useHistory(input: In<"x.programs.history">) {
      return useQuery(api.query("x.programs.history", input));
    },
    useProgress(input: In<"x.programs.progress"> = {}) {
      return useQuery(api.query("x.programs.progress", input));
    },
    /**
     * Where one person stands on each exercise named (`x.programs.standing`): the builder's
     * column beside each exercise of that person's program, and their name. Not asked until
     * there is a person.
     */
    useStanding(input: In<"x.programs.standing">, enabled = true) {
      return useQuery({
        ...api.query("x.programs.standing", input),
        enabled: enabled && Boolean(input.personId),
      });
    },
    /**
     * Where a program's people are on one progression (`x.programs.levelCounts`): how many of a
     * class at each level, or one person's level and since when. The builder's column beside
     * each level. Not asked without a program and a progression.
     */
    useLevelCounts(input: In<"x.programs.levelCounts">) {
      return useQuery({
        ...api.query("x.programs.levelCounts", input),
        enabled: Boolean(input.programId) && Boolean(input.progressionId),
      });
    },
    /** A client's sessions, newest first (staff): the coach's client view. */
    useClientSessions(personId: string) {
      return useQuery(
        api.query("record.list", {
          object: SESSION,
          filter: { field: "person", op: "eq", value: personId },
          sort: { field: "date", direction: "desc" },
          limit: 100,
        }),
      );
    },
    /**
     * A member's own past sessions, newest first (`loadPastSessions`): dated `until` (default
     * today, the gym's day; not asked until it is read) or before. Pass a page's `nextCursor` for
     * older.
     */
    usePastSessions(options: { until?: string; cursor?: string } = {}) {
      const gymDay = useGymDay(useQuery, api);
      const until = options.until ?? gymDay ?? "";
      return useQuery({
        enabled: Boolean(until),
        // The client's own key for the page of sessions (under my.list, and under a screen's
        // scope where the app gives one), so what makes those stale or forgets them does here too.
        queryKey: [
          ...api.query("my.list", { object: SESSION }).queryKey,
          { past: true, until, cursor: options.cursor ?? null },
        ],
        queryFn: () =>
          loadPastSessions((input) => api.query("my.list", input).queryFn(), {
            until,
            ...(options.cursor ? { cursor: options.cursor } : {}),
          }),
      });
    },
    /** A client's past sessions, newest first (staff): as `usePastSessions`, naming the client. */
    useClientPastSessions(personId: string, options: { until?: string; cursor?: string } = {}) {
      const gymDay = useGymDay(useQuery, api);
      const until = options.until ?? gymDay ?? "";
      return useQuery({
        enabled: Boolean(until),
        queryKey: [
          ...api.query("record.list", { object: SESSION }).queryKey,
          { past: true, personId, until, cursor: options.cursor ?? null },
        ],
        queryFn: () =>
          loadPastSessions((input) => api.query("record.list", input).queryFn(), {
            personId,
            until,
            ...(options.cursor ? { cursor: options.cursor } : {}),
          }),
      });
    },
    /**
     * People whose name or email contains `search`: whom to assign a program to. The host's
     * `person.find` (staff, and a coach through the role; assigning still holds a coach to the
     * clients they look after).
     */
    usePeople(search: string) {
      return useQuery({
        ...api.query("person.find", { query: search.trim() }),
        enabled: search.trim().length > 1,
      });
    },
    /**
     * The class types, for a member choosing their class (`my.list`) or a coach assigning one
     * (`record.list`): whichever read the client holds, staff's first.
     */
    useClassTypes(enabled = true) {
      const input: ListInput = {
        object: "bookings.classtype",
        sort: { field: "order", direction: "asc" },
      };
      return useQuery({
        ...api.query(holds("record.list") ? "record.list" : "my.list", input),
        enabled,
      });
    },

    /** The streams the classes are grouped in (Bookings', stage 102), in their order. */
    useStreams() {
      return useQuery({
        ...api.query("record.list", {
          object: "bookings.stream",
          sort: { field: "order", direction: "asc" },
          limit: 200,
        }),
        enabled: holds("record.list"),
      });
    },

    // The bank.
    useBank(search?: string) {
      return useQuery(
        api.query("record.list", {
          object: EXERCISE,
          // Never a member's own (stage 143), which their coach may read.
          filter: search?.trim()
            ? { and: [BANK_ONLY, { field: "name", op: "contains", value: search.trim() }] }
            : BANK_ONLY,
          sort: { field: "name", direction: "asc" },
          limit: 200,
        }),
      );
    },
    /** The progressions, by name, each with how many levels it has: what a program item names. */
    useProgressions() {
      const page = useQuery(api.query("record.list", PROGRESSION_LIST));
      return (page.data?.items ?? []).map((r) => {
        const ladder = r.values.ladder as Partial<Ladder> | null | undefined;
        return {
          id: r.id,
          name: typeof r.values.name === "string" ? r.values.name : "",
          levels: (ladder?.levels ?? []).map((x) => x.exercise),
          /** Each level as stored: every exercise it has, and whether all or one is done. */
          ladder: ladder?.levels ?? [],
          /** Each level's own name, where the progression gives one. */
          labels: (ladder?.levels ?? []).map((x) => x.label ?? ""),
          /** Each level's standard to move on, as the coach wrote it. */
          moveOn: (ladder?.levels ?? []).map((x) => x.moveOn ?? ""),
        };
      });
    },
    /**
     * The library's progressions as read (the same read as useProgressions, so its refetch
     * brings both up to date after a progression is written).
     */
    useProgressionPage() {
      return useQuery(api.query("record.list", PROGRESSION_LIST));
    },
    /**
     * A progression made or changed in the library (`x.programs.progressionWrite`, decision 51):
     * "Change it in the library" with its id, "Save to library" without.
     */
    useWriteProgression() {
      return useMutation(api.mutation("x.programs.progressionWrite"));
    },
    /** A warm-up written in a session, saved to reuse ("Save as a warm-up"). */
    useSaveWarmup() {
      const create = useMutation(api.mutation("record.create"));
      return {
        mutateAsync: async (input: { name: string; content: WarmupContent }) =>
          (await create.mutateAsync({
            object: WARMUP,
            values: { name: input.name.trim(), content: input.content },
          })) as { id: string },
        isPending: create.isPending,
      };
    },
    /** A program's assignments, the latest first: what it runs for and when. */
    useProgramAssignments(programId: string) {
      return useQuery(
        api.query("record.list", {
          object: "programs.assignment",
          filter: { field: "program", op: "eq", value: programId },
          sort: { field: "startDate", direction: "desc" },
          limit: 5,
        }),
      );
    },
    /**
     * When each class program runs: the assignments to classes that are not ended, the earliest
     * first. What tells two programs of one name apart where a program is chosen.
     */
    /**
     * Class programs' runs not over before `from` (this week's Monday), the earliest first: a
     * program's first one here is its next run (`nextRuns`). Past 200, the rest are not read,
     * and a program with no run read shows no dates, never a wrong one.
     */
    usePlanned(from?: string) {
      return useQuery(
        api.query("record.list", {
          object: "programs.assignment",
          filter: {
            and: [
              { field: "classType", op: "is_not_null" },
              { field: "state", op: "in", value: ["generating", "active"] },
              ...(from
                ? [
                    {
                      or: [
                        { field: "endDate", op: "is_null" },
                        { field: "endDate", op: "gte", value: from },
                      ],
                    },
                  ]
                : []),
            ],
          },
          sort: { field: "startDate", direction: "asc" },
          limit: 200,
        }),
      );
    },
    /** How many programs use each of these exercises (`x.programs.bankUsage`), by id. */
    useBankUsage(ids: readonly string[]) {
      const usage = useQuery(api.query("x.programs.bankUsage", { exerciseIds: [...ids] }));
      return new Map((usage.data?.usage ?? []).map((u) => [u.exerciseId, u.programs]));
    },
    /** The bank's exercises with these ids (a program's own, whatever the size of the bank). */
    useExercises(ids: readonly string[]) {
      const sorted = [...new Set(ids)].sort();
      return useQuery({
        ...api.query("record.list", {
          object: EXERCISE,
          filter: { field: "id", op: "in", value: sorted },
          limit: 200,
        }),
        enabled: sorted.length > 0,
      });
    },
    useCreateExercise() {
      return useMutation(api.mutation("record.create"));
    },
    useUpdateExercise() {
      return useMutation(api.mutation("record.update"));
    },

    // Programs.
    usePrograms() {
      return useQuery(
        api.query("record.list", {
          object: PROGRAM,
          sort: { field: "updatedAt", direction: "desc" },
          limit: 100,
        }),
      );
    },
    /**
     * The program a class's classes run now: the one its latest assignment that is not ended
     * follows. None for a class with no program assigned, and not asked without a class.
     */
    useClassProgram(classTypeId: string) {
      const found = useQuery({
        ...api.query("record.list", {
          object: "programs.assignment",
          filter: {
            and: [
              { field: "classType", op: "eq", value: classTypeId },
              { field: "state", op: "in", value: ["generating", "active"] },
            ],
          },
          sort: { field: "startDate", direction: "desc" },
          limit: 1,
        }),
        enabled: Boolean(classTypeId),
      });
      const program = found.data?.items[0]?.values.program;
      return { isPending: found.isPending, data: typeof program === "string" ? program : null };
    },
    useCreateProgram() {
      return useMutation(api.mutation("record.create"));
    },
    /** Moves a program to Trash (the host's `record.delete`): restored from there for 30 days. */
    useRemoveProgram() {
      return useMutation(api.mutation("record.delete"));
    },
    useDraft() {
      return useMutation(api.mutation("x.programs.draft"));
    },
    useAssign() {
      return useMutation(api.mutation("x.programs.assign"));
    },
    /** A class type's queue of programs, its current week and its weekly classes' numbers. */
    useClassQueue(input: In<"x.programs.classQueue">) {
      return useQuery({
        ...api.query("x.programs.classQueue", input),
        enabled: Boolean(input.classTypeId),
      });
    },
    /** The gym's phases, with how many programs use each. */
    usePhases(enabled = true) {
      // Asked only where phases are used: a coach, who writes one person's programs, reads none.
      return useQuery({ ...api.query("x.programs.phaseList", {}), enabled });
    },
    /**
     * A phase made (no id) or changed (its name, colour or what it is for): a change shows in
     * every program that uses it.
     */
    useSavePhase() {
      const create = useMutation(api.mutation("record.create"));
      const update = useMutation(api.mutation("record.update"));
      return {
        mutateAsync: (input: {
          id?: string;
          values: { name?: string; colour?: string; purpose?: string | null };
        }) =>
          input.id
            ? update.mutateAsync({ object: PHASE, id: input.id, values: input.values })
            : create.mutateAsync({ object: PHASE, values: input.values }),
        isPending: create.isPending || update.isPending,
      };
    },
    /** A phase deleted; one in use names the phase that replaces it. */
    useDeletePhase() {
      const ready = useMutation(api.mutation("x.programs.phaseDelete"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        // The tool puts the replacement in every working copy and names the phase; the person's
        // own call deletes it (a tool's delete would wait for an approval, issue #908).
        mutateAsync: async (input: In<"x.programs.phaseDelete">) => {
          const out = await ready.mutateAsync(input);
          await remove.mutateAsync({ object: PHASE, id: out.deletePhaseId });
          return out;
        },
        isPending: ready.isPending || remove.isPending,
      };
    },
    /** The saved warm-ups, by name. */
    useWarmups() {
      return useQuery(
        api.query("record.list", {
          object: WARMUP,
          sort: { field: "name", direction: "asc" },
          limit: 200,
        }),
      );
    },
    /**
     * "Create" in the exercise search (decision 58): an exercise added to the bank by its name
     * only, through the bank's own operation (an existing one of that name is found, not doubled).
     */
    useAddToBank() {
      const upsert = useMutation(api.mutation("x.programs.exercisesUpsert"));
      return {
        mutateAsync: async (name: string) => {
          const out = await upsert.mutateAsync({ exercises: [{ name: name.trim() }] });
          const made = out.exercises[0];
          if (!made?.id) throw new Error(made?.problem ?? "The exercise was not added");
          return { id: made.id, name: made.name, outcome: made.outcome };
        },
        isPending: upsert.isPending,
      };
    },
    // The library and a class's next program (stage 100).
    /** The library's blocks and sessions, by name. */
    useLibrary() {
      const page = useQuery(
        api.query("record.list", {
          object: LIBRARY_ITEM,
          sort: { field: "name", direction: "asc" },
          limit: 200,
        }),
      );
      const items: LibraryItem[] = (page.data?.items ?? []).map((r) => ({
        id: r.id,
        kind: r.values.kind === "session" ? "session" : "block",
        name: String(r.values.name ?? ""),
        blocks: ((r.values.content as { blocks?: Block[] } | null)?.blocks ?? []) as Block[],
        savedByName: typeof r.values.savedByName === "string" ? r.values.savedByName : null,
      }));
      return { items, isPending: page.isPending, error: page.error, refetch: page.refetch };
    },
    /** What the Add box finds for what is typed: the library, sessions and exercises. */
    useLibraryFind(input: In<"x.programs.libraryFind">, enabled = true) {
      const found = useQuery({ ...api.query("x.programs.libraryFind", input), enabled });
      return {
        results: found.data ? (found.data.results as unknown as FoundToAdd[]) : null,
        isPending: found.isPending,
        error: found.error,
      };
    },
    /** A block or a session saved to the library, with the three answers when it is there. */
    useLibrarySave() {
      const save = useMutation(api.mutation("x.programs.librarySave"));
      return {
        mutateAsync: async (input: {
          kind: "block" | "session";
          name: string;
          blocks: readonly Block[];
          answer?: "update" | "new";
          itemId?: string;
        }) =>
          (await save.mutateAsync({
            ...input,
            blocks: input.blocks as unknown as Record<string, unknown>[],
          })) as unknown as LibrarySaved,
        isPending: save.isPending,
      };
    },
    /** A library item made (no id) or changed on the library's own screen: its name, its blocks. */
    useWriteLibraryItem() {
      const create = useMutation(api.mutation("record.create"));
      const update = useMutation(api.mutation("record.update"));
      return {
        mutateAsync: async (input: {
          id?: string;
          kind?: "block" | "session";
          name?: string;
          blocks?: readonly Block[];
        }) => {
          const values = {
            ...(input.name !== undefined ? { name: input.name.trim() } : {}),
            ...(input.blocks ? { content: { blocks: input.blocks } } : {}),
          };
          return input.id
            ? update.mutateAsync({ object: LIBRARY_ITEM, id: input.id, values })
            : create.mutateAsync({
                object: LIBRARY_ITEM,
                values: { kind: input.kind ?? "block", content: { blocks: [] }, ...values },
              });
        },
        isPending: create.isPending || update.isPending,
      };
    },
    /** A library item moved to the Trash. No program that used it changes. */
    useRemoveLibraryItem() {
      const remove = useMutation(api.mutation("record.delete"));
      return {
        mutateAsync: (id: string) => remove.mutateAsync({ object: LIBRARY_ITEM, id }),
        isPending: remove.isPending,
      };
    },
    /** A library item deleted by mistake, brought back (Undo). */
    useRestoreLibraryItem() {
      const restore = useMutation(api.mutation("record.restore"));
      return {
        mutateAsync: (id: string) => restore.mutateAsync({ object: LIBRARY_ITEM, id }),
        isPending: restore.isPending,
      };
    },
    /**
     * Today's date in the gym's time zone (the organisation's, `settings.timezone`), as the
     * host's tools count it: null until the zone is read, so a screen offers no week or day
     * before it knows which is today.
     */
    useGymToday(): string | null {
      return useGymDay(useQuery, api);
    },
    /** A class's next program put in its queue from a start week. */
    useClassNext() {
      return useMutation(api.mutation("x.programs.classNext"));
    },
    /** A queued class program brought up to its published version (after Publish). */
    useClassRefresh() {
      const refresh = useMutation(api.mutation("x.programs.classRefresh"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        // The tool names the sessions the new version no longer has; the person's own call
        // deletes them (a tool's delete would wait for an approval).
        mutateAsync: async (input: In<"x.programs.classRefresh">) => {
          const out = await refresh.mutateAsync(input);
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
          return out;
        },
        isPending: refresh.isPending || remove.isPending,
      };
    },
    /** A program that has not started taken out of its class's queue: the way back. */
    useClassUnqueue() {
      const unqueue = useMutation(api.mutation("x.programs.classUnqueue"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        // The tool takes it out of the queue and names what is left to delete; the person's own
        // call deletes it (a tool's delete would wait for an approval).
        mutateAsync: async (input: In<"x.programs.classUnqueue">) => {
          const out = await unqueue.mutateAsync(input);
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
          if (out.removableProgramId)
            await remove.mutateAsync({ object: PROGRAM, id: out.removableProgramId });
          return out;
        },
        isPending: unqueue.isPending || remove.isPending,
      };
    },
    // A coach's clients (stage 101, ADR 1360).
    /** Every client: their people, days, the program they are on and what is up next. */
    useClients() {
      return useQuery(api.query("x.programs.clients", {}));
    },
    /** One client, with every session of the program they are on. */
    useClient(clientId: string | null) {
      return useQuery({
        ...api.query("x.programs.clients", { clientId: clientId ?? "" }),
        enabled: Boolean(clientId),
      });
    },
    /** What each person of a client did in one session, beside what was planned. */
    useClientDid(input: In<"x.programs.clientDid"> | null) {
      return useQuery({
        ...api.query(
          "x.programs.clientDid",
          input ?? { programId: "", clientId: "", week: 1, position: 0 },
        ),
        enabled: Boolean(input),
      });
    },
    /**
     * A client added: people already on file by id, and people who are not by their name (a
     * first name, and a last name when there is one), put on file first. One person is a client
     * by their own name; more are a small group, named by `name` or by their first names.
     */
    useAddClient() {
      const create = useMutation(api.mutation("record.create"));
      const withPerson = useMutation(api.mutation("person.createWith"));
      const person = useMutation(api.mutation("person.create"));
      const update = useMutation(api.mutation("record.update"));
      return {
        /**
         * `allowDuplicates` after the host answered that a new person may be on file already
         * (a conflict, rule `possible_duplicates`) and the coach said they are someone else.
         */
        mutateAsync: async (input: {
          people: readonly (
            | { id: string; name: string }
            | { givenName: string; familyName?: string | undefined }
          )[];
          name?: string | undefined;
          days: readonly number[];
          allowDuplicates?: boolean;
        }): Promise<{ id: string }> => {
          type OnFile = { id: string; name: string };
          type Fresh = { givenName: string; familyName?: string | undefined };
          const onFile = input.people.filter((p): p is OnFile => "id" in p);
          const fresh = input.people
            .filter((p): p is Fresh => !("id" in p))
            .map((p) => {
              const family = p.familyName?.trim();
              return { givenName: p.givenName.trim(), ...(family ? { familyName: family } : {}) };
            });
          const names = [
            ...onFile.map((p) => p.name),
            ...fresh.map((p) => [p.givenName, p.familyName].filter(Boolean).join(" ")),
          ];
          const values = {
            name: input.name?.trim() || (names.length === 1 ? names[0] : groupName(names)),
            days: dayKeys(input.days),
          };
          const ids = onFile.map((p) => p.id);
          const [first, ...rest] = fresh;
          if (!first) {
            return create.mutateAsync({ object: CLIENT, values: { ...values, people: ids } });
          }
          // The new person and the client are made together (person.createWith, ADR 0507): the
          // host checks for someone already on file first, and a refusal leaves no one behind.
          const made = await withPerson.mutateAsync({
            person: first,
            object: CLIENT,
            field: "people",
            values: { ...values, people: ids },
            ...(input.allowDuplicates ? { allowDuplicates: true } : {}),
          });
          // A small group's other new people follow, onto the client that now exists.
          if (rest.length) {
            const more: string[] = [];
            for (const who of rest) more.push((await person.mutateAsync(who)).id);
            await update.mutateAsync({
              object: CLIENT,
              id: made.id,
              values: { people: [...ids, made.personId, ...more] },
            });
          }
          return { id: made.id };
        },
        isPending: create.isPending || withPerson.isPending || person.isPending || update.isPending,
      };
    },
    /**
     * A client's training days, people or name changed. Their sessions that are not done move
     * to the new days at once, and the ones their program no longer has are deleted.
     */
    useUpdateClient() {
      const update = useMutation(api.mutation("record.update"));
      const refresh = useMutation(api.mutation("x.programs.clientRefresh"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        mutateAsync: async (input: {
          clientId: string;
          days?: readonly number[] | undefined;
          name?: string | undefined;
          people?: readonly string[] | undefined;
        }) => {
          await update.mutateAsync({
            object: CLIENT,
            id: input.clientId,
            values: {
              ...(input.days ? { days: dayKeys(input.days) } : {}),
              ...(input.name !== undefined ? { name: input.name.trim() } : {}),
              ...(input.people ? { people: [...input.people] } : {}),
            },
          });
          if (!input.days) return;
          const out = await refresh.mutateAsync({ clientId: input.clientId });
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
        },
        isPending: update.isPending || refresh.isPending || remove.isPending,
      };
    },
    /** A client's program started, or their next one lined up. */
    useClientProgram() {
      const start = useMutation(api.mutation("x.programs.clientProgram"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        // The tool names the sessions of the program it cut short that will not be done; the
        // person's own call deletes them (a tool's delete would wait for an approval).
        mutateAsync: async (input: In<"x.programs.clientProgram">) => {
          const out = await start.mutateAsync(input);
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
          return out;
        },
        isPending: start.isPending || remove.isPending,
      };
    },
    /** A client's sessions brought up to their program as it was just saved. */
    useClientRefresh() {
      const refresh = useMutation(api.mutation("x.programs.clientRefresh"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        mutateAsync: async (input: In<"x.programs.clientRefresh">) => {
          const out = await refresh.mutateAsync(input);
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
          return out;
        },
        isPending: refresh.isPending || remove.isPending,
      };
    },
    /** A client's program that has not started taken back: the way back from lining it up. */
    useClientUndo() {
      const undo = useMutation(api.mutation("x.programs.clientUndo"));
      const refresh = useMutation(api.mutation("x.programs.clientRefresh"));
      const remove = useMutation(api.mutation("record.delete"));
      return {
        mutateAsync: async (input: In<"x.programs.clientUndo">) => {
          const out = await undo.mutateAsync(input);
          for (const id of out.staleSessionIds) await remove.mutateAsync({ object: SESSION, id });
          if (out.removableProgramId)
            await remove.mutateAsync({ object: PROGRAM, id: out.removableProgramId });
          // The program given its last day back gets the sessions it lost made again.
          if (input.restore?.length) await refresh.mutateAsync({ clientId: input.clientId });
          return out;
        },
        isPending: undo.isPending || refresh.isPending || remove.isPending,
      };
    },
    // The gym's online programs (stage 101, ADR 1360).
    /** Every online program: its length, when people start, and its people by week. */
    useOnlinePrograms() {
      return useQuery(api.query("x.programs.onlineList", {}));
    },
    /** One online program, with the people who wait for a date, by name. */
    useOnlineProgram(programId: string | null) {
      return useQuery({
        ...api.query("x.programs.onlineList", { programId: programId ?? "" }),
        enabled: Boolean(programId),
      });
    },
    /**
     * When people start an online program, and the program they go on to. A setting of how it is
     * run, not part of what is published: it holds for whoever gets the program from then on.
     */
    useOnlineSettings() {
      const update = useMutation(api.mutation("record.update"));
      return {
        mutateAsync: (input: {
          programId: string;
          starts?: "join" | "date" | "rule" | undefined;
          startsOn?: string | null | undefined;
          rule?: StartRule | undefined;
          after?: string | null | undefined;
        }) =>
          update.mutateAsync({
            object: PROGRAM,
            id: input.programId,
            values: {
              ...(input.starts ? { starts: input.starts } : {}),
              ...(input.startsOn !== undefined ? { startsOn: input.startsOn } : {}),
              ...(input.rule ? { startRule: input.rule } : {}),
              ...(input.after !== undefined ? { after: input.after } : {}),
            },
          }),
        isPending: update.isPending,
      };
    },
    /** Starts whoever was waiting for a date and now has it. */
    useOnlineStartWaiting() {
      return useMutation(api.mutation("x.programs.onlineStartWaiting"));
    },
    /** A date kept for a person by name (Competition); whoever waited for it is started. */
    useKeyDateSet() {
      return useMutation(api.mutation("x.programs.keyDateSet"));
    },
    /** A member's online programs that have not started: what each waits for, or its day. */
    useStartsMine() {
      return useQuery(api.query("x.programs.startsMine", {}));
    },
    ...updatesHooks({ useQuery, useMutation }, api as unknown as PackClient<UpdateOperations>),
    /**
     * The courses that sell each online program (Courses, ADR 1280): a program is sold as the
     * course whose outline names it. Empty where the host has no Courses.
     */
    useCoursesOffering() {
      const found = useQuery(
        api.query("record.list", {
          object: COURSE,
          sort: { field: "title", direction: "asc" },
          limit: 200,
        }),
      );
      const by = new Map<
        string,
        { id: string; title: string; price: number | null; offered: boolean }[]
      >();
      for (const course of found.data?.items ?? []) {
        for (const programId of programsNamedIn(course.values.outline)) {
          const list = by.get(programId) ?? [];
          const price = course.values.price as { amount?: number } | number | null | undefined;
          list.push({
            id: course.id,
            title: String(course.values.title ?? course.title ?? ""),
            price: typeof price === "number" ? price : (price?.amount ?? null),
            offered: course.values.publishState === "published",
          });
          by.set(programId, list);
        }
      }
      return { isPending: found.isPending, data: by, refetch: found.refetch };
    },
    /**
     * An online program's sales page as the coach writes it: the course that sells it (none
     * until the page is first saved), its words, the sessions one can be chosen from to try
     * before buying, and the reviews members wrote of it, hidden ones too.
     */
    useSalesPage(programId: string | null): {
      isPending: boolean;
      data: SalesPageData | null;
      refetch: () => Promise<unknown>;
    } {
      const program = useQuery({
        ...api.query("record.get", { object: PROGRAM, id: programId ?? "" }),
        enabled: Boolean(programId),
      });
      const courses = useQuery({
        ...api.query("record.list", {
          object: COURSE,
          sort: { field: "title", direction: "asc" },
          limit: 200,
        }),
        enabled: Boolean(programId),
      });
      const course =
        (courses.data?.items ?? []).find((c) =>
          programsNamedIn(c.values.outline).includes(programId ?? ""),
        ) ?? null;
      const reviews = useQuery({
        ...api.query("record.list", {
          object: REVIEW,
          filter: { field: "course", op: "eq", value: course?.id ?? "" },
          sort: { field: "createdAt", direction: "desc" },
          limit: 100,
        }),
        enabled: Boolean(course),
      });
      const layout = (program.data?.values.layout as Layout | undefined) ?? { weeks: [] };
      const ids = exerciseIdsOf(layout);
      const exercises = useQuery({
        ...api.query("record.list", {
          object: EXERCISE,
          filter: { field: "id", op: "in", value: ids },
          limit: 200,
        }),
        enabled: ids.length > 0,
      });
      const refetch = () =>
        Promise.all([program.refetch?.(), courses.refetch?.(), reviews.refetch?.()]);
      if (!programId || !program.data || courses.isPending) {
        return { isPending: Boolean(programId), data: null, refetch };
      }
      const names = new Map(
        (exercises.data?.items ?? []).map((e) => [e.id, String(e.values.name ?? "")]),
      );
      const v = course?.values ?? {};
      const str = (value: unknown) => (typeof value === "string" ? value : "");
      const price = v.price as { amount?: number } | number | null | undefined;
      const words: SalesWords = {
        cover: (v.cover as { media?: string } | null | undefined)?.media ?? null,
        summary: str(v.summary),
        whoFor: str(v.whoFor),
        byTheEnd: str(v.byTheEnd),
        equipment: str(v.equipment),
        minutes: typeof v.minutes === "number" ? v.minutes : null,
        coachName: str(v.coachName),
        coachAbout: str(v.coachAbout),
        preview: previewOf(v.outline),
        showReviews: v.showReviews === true,
      };
      const title = String(program.data.values.title ?? program.data.title ?? "");
      const outline = (preview: string | null) =>
        salesOutline(programId, layout, {
          exerciseName: (id) => names.get(id),
          weekWord: (n) => t("gym.programs.sales.week", { n }),
          sessionWord: (n) => t("gym.programs.sessionNumber", { n }),
          preview,
        });
      return {
        isPending: false,
        refetch,
        data: {
          program: {
            id: programId,
            title,
            published: program.data.values.publishState === "published",
            weeks: weeksAsRun(layout).length,
            sessionsPerWeek: weeksAsRun(layout)[0]?.sessions.length ?? 0,
          },
          course: course
            ? {
                id: course.id,
                slug: str(course.values.slug) || null,
                offered: course.values.publishState === "published",
                sold:
                  course.values.publishState === "published" &&
                  (typeof price === "number" ? price : (price?.amount ?? 0)) > 0 &&
                  !(
                    typeof course.values.onSaleUntil === "string" &&
                    course.values.onSaleUntil < new Date().toISOString()
                  ),
                price: typeof price === "number" ? price : (price?.amount ?? null),
              }
            : null,
          words,
          outline,
          reviews: (reviews.data?.items ?? []).map((r) => ({
            id: r.id,
            by: str(r.values.by),
            stars: Number(r.values.stars) || 0,
            words: str(r.values.words) || null,
            hidden: r.values.publishState !== "published",
          })),
        },
      };
    },
    /**
     * The sales page saved: the course that sells the program is made the first time, and its
     * outline is written again from the program as it is now. It is published whenever its
     * program is, so its new words show. `sold` opens or closes its sale on its own.
     */
    useSaveSalesPage() {
      const create = useMutation(api.mutation("record.create"));
      const update = useMutation(api.mutation("record.update"));
      const publish = useMutation(api.mutation("record.publish"));
      const unpublish = useMutation(api.mutation("record.unpublish"));
      return {
        mutateAsync: async (input: {
          page: SalesPageData;
          words: SalesWords;
          price?: number | undefined;
          sold?: boolean | undefined;
          /** Only the working copy: nothing shown to buyers changes until the page is done. */
          draft?: boolean | undefined;
        }): Promise<{ courseId: string }> => {
          const { page, words } = input;
          const values = {
            title: page.program.title,
            summary: words.summary.trim() || null,
            cover: words.cover ? { media: words.cover } : null,
            whoFor: words.whoFor.trim() || null,
            byTheEnd: words.byTheEnd.trim() || null,
            equipment: words.equipment.trim() || null,
            minutes: words.minutes,
            coachName: words.coachName.trim() || null,
            coachAbout: words.coachName.trim() ? words.coachAbout.trim() || null : null,
            showReviews: words.showReviews,
            outline: page.outline(words.preview),
            ...(input.price !== undefined ? { price: input.price } : {}),
            // Taken off sale: its window closed a day ago, which the host refuses an order by.
            ...(input.sold === undefined
              ? {}
              : {
                  onSaleUntil: input.sold
                    ? null
                    : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
                }),
          };
          const courseId = page.course
            ? (await update.mutateAsync({ object: COURSE, id: page.course.id, values })).id
            : (
                await create.mutateAsync({
                  object: COURSE,
                  values: {
                    ...values,
                    price: input.price ?? 0,
                    // Not bought on its own until the gym says so.
                    ...(input.sold ? {} : { onSaleUntil: new Date(0).toISOString() }),
                  },
                })
              ).id;
          if (input.draft) return { courseId };
          // Offered once its program is published: on the gym's online list, and given by a
          // membership that includes online programs. Bought on its own only while `sold`.
          if (page.program.published) await publish.mutateAsync({ object: COURSE, id: courseId });
          else if (page.course?.offered) {
            await unpublish.mutateAsync({ object: COURSE, id: courseId });
          }
          return { courseId };
        },
        isPending: create.isPending || update.isPending || publish.isPending || unpublish.isPending,
      };
    },
    /** The media library's pictures, to choose a banner from. */
    useLibraryPictures() {
      return useQuery(
        api.query("media.list", {
          filter: { field: "kind", op: "eq", value: "image" },
          limit: 100,
        }),
      );
    },
    /**
     * A member's review shown on the page (published as they wrote it, which the host lets only
     * a person do) or hidden again.
     */
    useReviewShown() {
      const publish = useMutation(api.mutation("record.publish"));
      const unpublish = useMutation(api.mutation("record.unpublish"));
      return {
        mutateAsync: (input: { reviewId: string; shown: boolean }) =>
          (input.shown ? publish : unpublish).mutateAsync({ object: REVIEW, id: input.reviewId }),
        isPending: publish.isPending || unpublish.isPending,
      };
    },
    /** The session number a weekly class runs (Programs' field on it); null runs 1. */
    useSetSeriesSession() {
      const update = useMutation(api.mutation("record.update"));
      return {
        mutateAsync: (input: { seriesId: string; number: number | null }) =>
          update.mutateAsync({
            object: "bookings.series",
            id: input.seriesId,
            values: { "programs.sessionNumber": input.number },
          }),
        isPending: update.isPending,
      };
    },
    useVersions(programId: string) {
      return useQuery(api.query("record.versions", { object: PROGRAM, id: programId }));
    },
    /**
     * The layout people are given (the current published version), to set the working copy's
     * changes against; none until the program is published.
     */
    usePublishedVersion(programId: string, published: boolean) {
      return useQuery({
        ...api.query("record.version", { object: PROGRAM, id: programId }),
        enabled: published,
      });
    },
    /**
     * Whether to offer publishing this program: what the host says the person may do
     * (`access.mine`: `records:publish`, or a coach's own program, ADR 1001). Only an offer: the
     * host decides when it is asked (an AI actor's request waits for a person, ADR 0480).
     */
    usePublishOffered(programId: string) {
      const access = useQuery(
        api.query("access.mine", { records: [{ object: PROGRAM, ids: [programId] }] }),
      );
      return Boolean(access.data?.records[0]?.publish.includes(programId));
    },
    /**
     * What the person may do with programs (ADR 1001): start one, which of `ids` they may change,
     * whether they may draft one, and whether AI is on here. A coach starts client programs and
     * changes those they made or that a client they look after has; the host holds it on every
     * write.
     */
    useProgramAccess(ids: readonly string[]) {
      const access = useQuery(
        api.query("access.mine", {
          operations: ["x.programs.draft"],
          records: [{ object: PROGRAM, ids: [...ids] }],
        }),
      );
      const record = access.data?.records[0];
      return {
        isPending: access.isPending,
        create: Boolean(record?.create),
        change: new Set(record?.change ?? []),
        draft: Boolean(access.data?.operations.includes("x.programs.draft")),
        ai: Boolean(access.data?.ai),
      };
    },
    /** What the person may do with the bank (ADR 1001): add an exercise, and change which of `ids`. */
    useBankAccess(ids: readonly string[]) {
      const access = useQuery(
        api.query("access.mine", { records: [{ object: EXERCISE, ids: [...ids] }] }),
      );
      const record = access.data?.records[0];
      return {
        isPending: access.isPending,
        create: Boolean(record?.create),
        change: new Set(record?.change ?? []),
      };
    },
    usePublish() {
      return useMutation(api.mutation("record.publish"));
    },
    useRestoreVersion() {
      return useMutation(api.mutation("record.restoreVersion"));
    },

    /**
     * The builder's working copy of one program (`./working-copy.ts`): the layout as the coach
     * edits it, saved to the host shortly after the last edit, at once when the screen is left,
     * and again when it did not get there. Faults the host reports come back by path (`faults`);
     * the edit stays on screen so the coach fixes it where it is.
     */
    useWorkingCopy(programId: string) {
      const store = copies.of(programId);
      const program = useQuery(api.query("record.get", { object: PROGRAM, id: programId }));
      const [, setSeen] = useState(0);
      useEffect(() => store.subscribe(() => setSeen((n) => n + 1)), [store]);
      const read = program.data;
      useEffect(() => {
        if (read) store.offer(read);
        return undefined;
      }, [read, store]);
      const { state, faults, message, clash, doc, setup } = store.getState();
      // Until the program is read again, what this app already holds of it is not shown.
      const current = read ? (doc ?? workingDoc(read)) : null;
      return {
        program: program.data,
        isPending: program.isPending,
        error: program.error,
        layout: current?.layout ?? null,
        title: current?.title ?? "",
        guidance: current?.guidance ?? "",
        state,
        faults,
        /** Why the last save was not made, in words for the coach. */
        message,
        /** Someone saved a different change to the same thing: nothing is saved until `settle`. */
        clash,
        /** Whose change to keep where both changed the same thing (`WorkingCopyStore.settle`). */
        settle: store.settle,
        /** Applies an edit (one of `layoutEdits`) and saves it shortly after. */
        change(layout: Layout) {
          store.change({ layout });
        },
        rename(title: string, guidance?: string) {
          store.change({ title, ...(guidance === undefined ? {} : { guidance }) });
        },
        /** Saves what waits, now; whether the host then has everything. */
        saveNow: store.saveNow,
        /** Once the host has everything, however many tries that takes. */
        onceSaved: store.onceSaved,
        /**
         * An online program's set-up and whether the program is in the library (stage 93 step
         * 19), as changed here. Each change is saved at once, with what else waits.
         */
        setup: programSetupOf({ ...program.data?.values, ...setup }),
        async setSetup(values: Partial<ProgramSetup>) {
          await store.beside(values);
          await program.refetch?.();
        },
        /** Has the host put a version back and shows it; what waits is saved first. */
        putBack: store.putBack,
      };
    },
  };
}

/** The browser tab's storage and events. A phone app has neither; a browser may refuse the storage. */
function tabOf(): Pick<WorkingCopyOptions, "storage" | "page"> {
  const tab = globalThis as unknown as Partial<WorkingPage> & {
    sessionStorage?: WorkingCopyOptions["storage"];
  };
  const page = tab.addEventListener && tab.removeEventListener ? (tab as WorkingPage) : undefined;
  try {
    return { storage: tab.sessionStorage, page };
  } catch {
    return { page };
  }
}

/**
 * The working copies of one hooks object, by program: they live as long as the app, not the
 * screen, so a save still out when the screen is left lands.
 */
function workingCopies(api: ProgramsClient) {
  const stores = new Map<string, WorkingCopyStore>();
  const { storage, page } = tabOf();
  return {
    of(id: string): WorkingCopyStore {
      const found = stores.get(id);
      if (found) return found;
      const store = createWorkingCopy({
        key: id,
        read: () => api.query("record.get", { object: PROGRAM, id }).queryFn(),
        send: (values, unchangedSince, idempotencyKey) =>
          api.call(
            "record.update",
            { object: PROGRAM, id, values, ...(unchangedSince ? { unchangedSince } : {}) },
            { idempotencyKey },
          ),
        storage,
        page,
      });
      stores.set(id, store);
      return store;
    },
  };
}

/** An online program's set-up, and whether a program is in the library (stage 93 step 19). */
export interface ProgramSetup {
  kind: string | null;
  sessionsPerWeek: number | null;
  where: "home" | "gym" | null;
  startLevel: "pick" | "test" | "first" | null;
  library: boolean;
  copiedFrom: string | null;
  /** A class program: every class of the week runs session 1 (stage 100). */
  sameSession: boolean;
  /** A class program: its sessions are one list, each class taking the next (ADR 1680). */
  inTurn: boolean;
}

export function programSetupOf(values: Record<string, unknown>): ProgramSetup {
  const where = values.where;
  const start = values.startLevel;
  return {
    kind: typeof values.kind === "string" ? values.kind : null,
    sessionsPerWeek: typeof values.sessionsPerWeek === "number" ? values.sessionsPerWeek : null,
    where: where === "home" || where === "gym" ? where : null,
    startLevel: start === "pick" || start === "test" || start === "first" ? start : null,
    library: values.library === true,
    copiedFrom: typeof values.copiedFrom === "string" ? values.copiedFrom : null,
    sameSession: values.sameSession === true,
    inTurn: values.inTurn === true,
  };
}

/** The own workouts of one hooks object, by the person's key: they live as long as the app. */
function ownStores(api: ProgramsClient) {
  const stores = new Map<string, OwnStore>();
  return {
    of(kept: OwnKept | undefined): OwnStore {
      const key = kept?.key ?? "";
      const found = stores.get(key);
      if (found) return found;
      const store = createOwnStore({
        kept,
        send: {
          "x.programs.ownSave": api.mutation("x.programs.ownSave").mutationFn,
          "x.programs.ownDelete": api.mutation("x.programs.ownDelete").mutationFn,
          "x.programs.workoutSave": api.mutation("x.programs.workoutSave").mutationFn,
          "x.programs.workoutDelete": api.mutation("x.programs.workoutDelete").mutationFn,
          "x.programs.goalSet": api.mutation("x.programs.goalSet").mutationFn,
        },
      });
      stores.set(key, store);
      return store;
    },
  };
}

/**
 * The session logs of one hooks object, by session and person: they live as long as the app, not
 * the screen, so a save still out when the screen is left lands.
 */
function sessionLogs(api: ProgramsClient) {
  const logs = new Map<string, SessionLog>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  const add = api.mutation("x.programs.logAdd").mutationFn;
  const remove = api.mutation("x.programs.logRemove").mutationFn;
  const all = () => [...logs.values()];
  return {
    of(sessionId: string, personId?: string): SessionLog {
      const key = `${sessionId}|${personId ?? ""}`;
      const found = logs.get(key);
      if (found) return found;
      const who = personId ? { personId } : {};
      // One input object per save and revision, so a retry is sent with the same idempotency key.
      const inputs = new WeakMap<SaveOp, object>();
      const send = (op: SaveOp) => {
        if (op.kind === "remove") {
          const input = inputs.get(op) ?? {
            sessionId,
            item: op.item,
            exerciseId: op.exercise,
            setNumber: op.setNumber,
            ...who,
          };
          inputs.set(op, input);
          return remove(input as In<"x.programs.logRemove">);
        }
        const input = inputs.get(op) ?? {
          sessionId,
          item: op.item,
          exerciseId: op.exercise,
          ...(op.level !== null ? { level: op.level } : {}),
          setNumber: op.setNumber,
          actual: op.actual,
          ...(op.rpe !== null ? { rpe: op.rpe } : {}),
          ...who,
        };
        inputs.set(op, input);
        return add(input as In<"x.programs.logAdd">);
      };
      const log = createSessionLog({ send });
      log.subscribe(notify);
      logs.set(key, log);
      return log;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    unsaved: () => all().reduce((n, log) => n + unsavedOf(log), 0),
    failure: () =>
      all()
        .find((log) => log.getState().failure)
        ?.getState().failure ?? null,
    async flush(timeoutMs?: number): Promise<boolean> {
      const results = await Promise.all(all().map((log) => log.flush(timeoutMs)));
      return results.every(Boolean);
    },
  };
}

const unsavedOf = (log: SessionLog) => unsaved(log.getState());

/** Every hook of this entry, as a client of all its operations gets them. A block takes the ones it calls: `Pick<ProgramsHooks, "useToday">`. */
export type ProgramsHooks = ReturnType<typeof allProgramsHooks>;
