// The class program builder's logic (stage 93 steps 20 and 21, ADRs 1290 and 1300), as pure
// functions over a layout the screens call: the phase strip and its weeks, sessions numbered 1, 2, 3
// in every week, reordering blocks and cards (letters renumber, a new block below every block, an
// empty block removed) and applying it to every week of a repeating phase, filling a set's change
// down, the undo stack over the working copy with a label for each change, a card's summary and the
// list of changes Publish shows. Each returns new values and leaves those given unchanged. None
// holds a rule the host holds: what a layout may hold is the schema's, and a class program's
// refusals (a weekday, a load) are `classProblems`, which `programSave` applies.
import type { DocumentNumberNode, DocumentObjectNode, DocumentUnionNode } from "@composable-os/sdk";
import { displayRx } from "../display.ts";
import {
  type Block,
  type BlockFormat,
  type BlockKind,
  type EmptyBlock,
  type Item,
  LAYOUT_SCHEMA,
  type LadderLevel,
  type Layout,
  type Level,
  type LevelMode,
  ladderExercises,
  ladderMode,
  levelExercises,
  MAX_PROGRESSION_LEVELS,
  MAX_SESSIONS_PER_WEEK,
  MAX_WEEKS,
  type PhaseRun,
  type Prescription,
  type ProgressionItem,
  type ProgressionLevel,
  phaseRunOf,
  prescribedAt,
  progressionEntry,
  type Session,
  type SetTarget,
  sourceWeek,
  type Warmup,
  type Week,
} from "../layout.ts";
import { t } from "../messages/en.ts";
import { WEEKDAYS } from "../timetable.ts";
import { dayName, restText } from "./builder.ts";
import { equal, mergePrograms } from "./merge.ts";

/** The most weeks a program holds (the schema's), for a screen that adds them. */
export { MAX_WEEKS } from "../layout.ts";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// --- Letters and numbers ---------------------------------------------------------------------------

/** The letter of the block at an index: A, B, … Z, then AA. */
export function blockLetter(index: number): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return index < 26
    ? (letters[index] as string)
    : `${letters[Math.floor(index / 26) - 1]}${letters[index % 26]}`;
}

/** A session with its blocks lettered A, B, C in order and their cards A1, A2, B1. */
export function relettered(session: Session): Session {
  return {
    ...session,
    blocks: session.blocks.map((block, b) => {
      const letter = blockLetter(b);
      return {
        ...block,
        label: letter,
        items: block.items.map((item, i) => ({ ...item, label: `${letter}${i + 1}` })),
      };
    }),
  };
}

/** A session's number in its week: its place, from 1. */
export const sessionNumber = (index: number) => index + 1;

// --- Weeks and phases (decisions 46 to 49) ------------------------------------------------------------

/** One tile of the phase strip: a week, the phase it is in, and whether it repeats. */
export interface WeekTile {
  /** The week's index, from 0. */
  week: number;
  /** The phase run it is in (an index of `layout.phases`), or null. */
  run: number | null;
  phase: string | null;
  /** The first week of its phase run: written, drawn solid. */
  first: boolean;
  /** Repeats its phase's first week: drawn striped with ↻. */
  repeat: boolean;
  /** Its own copy of the phase's first week, made different. */
  different: boolean;
  /** The written week it runs (itself, or its phase's first). */
  source: number;
}

/** The phase strip: one tile a week, in order. */
export function weekTiles(layout: Layout): WeekTile[] {
  const runs = layout.phases ?? [];
  return layout.weeks.map((w, i) => {
    const run = runs.findIndex((r) => r.from <= i + 1 && i + 1 <= r.to);
    const r = runs[run];
    const first = r ? r.from === i + 1 : true;
    return {
      week: i,
      run: run >= 0 ? run : null,
      phase: r?.phase ?? null,
      first,
      repeat: Boolean(w.repeat),
      different: Boolean(r && !first && !w.repeat),
      source: sourceWeek(layout, i),
    };
  });
}

/** The weeks of a phase run, by index from 0. */
function runWeeks(run: PhaseRun): number[] {
  return Array.from({ length: run.to - run.from + 1 }, (_, i) => run.from - 1 + i);
}

/** The phases shifted for a week put in (`by` 1) or taken out (`by` -1) at index `at`. */
function shiftRuns(runs: readonly PhaseRun[], at: number, by: 1 | -1): PhaseRun[] {
  const week = at + 1;
  return runs
    .map((r) => {
      if (by === 1) {
        if (r.from >= week) return { ...r, from: r.from + 1, to: r.to + 1 };
        if (r.to >= week) return { ...r, to: r.to + 1 };
        return r;
      }
      if (r.from > week) return { ...r, from: r.from - 1, to: r.to - 1 };
      if (r.to >= week) return { ...r, to: r.to - 1 };
      return r;
    })
    .filter((r) => r.to >= r.from);
}

/** An empty week with the program's sessions: as many as week 1 has, each with no blocks. */
function blankWeek(layout: Layout): Week {
  const sessions = layout.weeks[sourceWeek(layout, 0)]?.sessions ?? [];
  return {
    sessions: sessions.map((s) => ({ ...(s.name ? { name: s.name } : {}), blocks: [] })),
  };
}

/**
 * A new program as the builder opens it (decision 58): one week in the gym's first phase
 * (`phase`, Base), with session 1 and nothing in it.
 */
export function newClassLayout(phase?: string): Layout {
  return {
    weeks: [{ sessions: [{ blocks: [] }] }],
    ...(phase ? { phases: [{ phase, from: 1, to: 1 }] } : {}),
  };
}

/**
 * A week added at the end ("+" after the strip): in the last phase, repeating its first week; or,
 * with `phase`, a new phase run of one written week.
 */
export function addWeek(layout: Layout, phase?: string): Layout {
  const copy = clone(layout);
  const runs = copy.phases ?? [];
  const last = runs.at(-1);
  const n = copy.weeks.length;
  if (!phase && last && last.to === n) {
    last.to = n + 1;
    copy.weeks.push({ repeat: true, sessions: [] });
  } else {
    copy.weeks.push(blankWeek(copy));
    if (phase) copy.phases = [...runs, { phase, from: n + 1, to: n + 1 }];
  }
  return copy;
}

/**
 * A week put in before week `at` (from 0; "+" between two phases): a written week, in `phase` as a
 * run of its own when given, else in no phase.
 */
export function insertWeek(layout: Layout, at: number, phase?: string): Layout {
  const copy = clone(layout);
  const runs = shiftRuns(copy.phases ?? [], at, 1);
  // Put in inside a run, the run is split around it.
  const inside = runs.findIndex((r) => r.from < at + 1 && at + 1 <= r.to);
  if (inside >= 0) {
    const r = runs[inside] as PhaseRun;
    runs.splice(inside, 1, { ...r, to: at }, { ...r, from: at + 2 });
  }
  copy.weeks.splice(at, 0, blankWeek(copy));
  if (phase) runs.push({ phase, from: at + 1, to: at + 1 });
  runs.sort((a, b) => a.from - b.from);
  copy.phases = runs;
  // A week left repeating at the start of a run now written as its copy.
  return writtenFirsts(copy);
}

/** Every phase run's first week written: a week that repeats there takes the sessions it ran. */
function writtenFirsts(layout: Layout): Layout {
  for (const r of layout.phases ?? []) {
    const w = layout.weeks[r.from - 1];
    if (w?.repeat) {
      const before = layout.weeks.slice(0, r.from - 1).findLast((x) => !x.repeat);
      w.sessions = clone(before?.sessions ?? []);
      delete w.repeat;
    }
  }
  return layout;
}

/** A week taken out; at least one week stays. */
export function removeWeek(layout: Layout, at: number): Layout {
  if (layout.weeks.length <= 1) return clone(layout);
  const copy = clone(layout);
  const run = phaseRunOf(copy, at + 1);
  // The first week of a phase going: the next week of the phase takes its sessions.
  if (run && run.from === at + 1 && run.to > run.from) {
    const next = copy.weeks[at + 1];
    if (next?.repeat) {
      next.sessions = clone(copy.weeks[at]?.sessions ?? []);
      delete next.repeat;
    }
  }
  copy.weeks.splice(at, 1);
  copy.phases = shiftRuns(copy.phases ?? [], at, -1);
  return copy;
}

/**
 * A phase run made `weeks` long (the phase menu's number of weeks): weeks added repeat its first,
 * and weeks taken off go from its end.
 */
export function setPhaseLength(layout: Layout, run: number, weeks: number): Layout {
  let copy = clone(layout);
  const runAt = (l: Layout) => l.phases?.[run];
  const r = runAt(copy);
  if (!r || weeks < 1) return copy;
  const now = r.to - r.from + 1;
  for (let i = now; i < weeks; i += 1) {
    const at = runAt(copy)?.to ?? copy.weeks.length;
    copy = insertWeek(copy, at);
    // The week put in just after the run joins it, as a repeat.
    copy.phases = (copy.phases ?? []).map((x, k) => (k === run ? { ...x, to: x.to + 1 } : x));
    copy.weeks[at] = { repeat: true, sessions: [] };
  }
  for (let i = now; i > weeks; i -= 1) {
    const end = runAt(copy)?.to;
    if (end === undefined) break;
    copy = removeWeek(copy, end - 1);
  }
  return copy;
}

/** A phase run given another of the gym's phases (picked on the strip). */
export function setRunPhase(layout: Layout, run: number, phase: string): Layout {
  const copy = clone(layout);
  const r = copy.phases?.[run];
  if (r) r.phase = phase;
  return copy;
}

/** Weeks put in a phase as a run of their own (`from`..`to`, from 0), taken out of any other. */
export function putInPhase(layout: Layout, from: number, to: number, phase: string): Layout {
  const copy = clone(layout);
  const a = from + 1;
  const b = to + 1;
  const runs: PhaseRun[] = [];
  for (const r of copy.phases ?? []) {
    if (r.to < a || r.from > b) runs.push(r);
    else {
      if (r.from < a) runs.push({ ...r, to: a - 1 });
      if (r.to > b) runs.push({ ...r, from: b + 1 });
    }
  }
  runs.push({ phase, from: a, to: b });
  runs.sort((x, y) => x.from - y.from);
  copy.phases = runs;
  return writtenFirsts(copy);
}

/** A phase run taken off the strip with its weeks (the phase menu's delete). */
export function removePhaseRun(layout: Layout, run: number): Layout {
  const r = layout.phases?.[run];
  if (!r) return clone(layout);
  let copy = clone(layout);
  for (let w = r.to - 1; w >= r.from - 1 && copy.weeks.length > 1; w -= 1)
    copy = removeWeek(copy, w);
  return copy;
}

/** A copy of a phase run, its weeks and all, right after it (the phase menu's duplicate after). */
export function duplicatePhaseAfter(layout: Layout, run: number): Layout {
  const r = layout.phases?.[run];
  if (!r) return clone(layout);
  const copy = clone(layout);
  const weeks = runWeeks(r).map((w) => clone(copy.weeks[w] as Week));
  const len = weeks.length;
  copy.weeks.splice(r.to, 0, ...weeks);
  copy.phases = (copy.phases ?? []).flatMap((x, k) =>
    k === run
      ? [x, { phase: x.phase, from: x.to + 1, to: x.to + len }]
      : x.from > r.to
        ? [{ ...x, from: x.from + len, to: x.to + len }]
        : [x],
  );
  return copy;
}

/**
 * A phase run moved, its weeks with it, to sit before run `to` (or last when `to` is past the end):
 * dragging a phase by its name.
 */
export function movePhaseRun(layout: Layout, run: number, to: number): Layout {
  const runs = layout.phases ?? [];
  const r = runs[run];
  if (!r || run === to) return clone(layout);
  // The program as blocks of weeks: each run, and each stretch of weeks in no phase.
  type Piece = { phase: string | null; weeks: Week[] };
  const pieces: Piece[] = [];
  let w = 0;
  const sorted = [...runs].sort((a, b) => a.from - b.from);
  const order: number[] = [];
  for (const x of sorted) {
    if (w < x.from - 1) pieces.push({ phase: null, weeks: layout.weeks.slice(w, x.from - 1) });
    order.push(pieces.length);
    pieces.push({ phase: x.phase, weeks: layout.weeks.slice(x.from - 1, x.to) });
    w = x.to;
  }
  if (w < layout.weeks.length) pieces.push({ phase: null, weeks: layout.weeks.slice(w) });
  const from = order[run] as number;
  const [moving] = pieces.splice(from, 1);
  const target = to >= runs.length ? pieces.length : (order[to] as number) - (to > run ? 1 : 0);
  pieces.splice(Math.max(0, target), 0, moving as Piece);
  const weeks: Week[] = [];
  const phases: PhaseRun[] = [];
  for (const p of pieces) {
    if (p.phase)
      phases.push({ phase: p.phase, from: weeks.length + 1, to: weeks.length + p.weeks.length });
    weeks.push(...clone(p.weeks));
  }
  return writtenFirsts({ ...clone(layout), weeks, phases });
}

/**
 * A repeating week made different (decision 48): it becomes a copy of its phase's first week, to
 * be changed on its own.
 */
export function makeWeekDifferent(layout: Layout, week: number): Layout {
  const copy = clone(layout);
  const w = copy.weeks[week];
  if (!w?.repeat) return copy;
  w.sessions = clone(copy.weeks[sourceWeek(copy, week)]?.sessions ?? []);
  delete w.repeat;
  return copy;
}

/** A week made different made to repeat its phase's first week again (its own changes dropped). */
export function repeatWeekAgain(layout: Layout, week: number): Layout {
  const copy = clone(layout);
  const run = phaseRunOf(copy, week + 1);
  const w = copy.weeks[week];
  if (!w || !run || run.from === week + 1) return copy;
  copy.weeks[week] = { ...(w.label ? { label: w.label } : {}), repeat: true, sessions: [] };
  return copy;
}

// --- Sessions: in every week (decision 56) ---------------------------------------------------------

/** Each written week's sessions changed the same way; a repeating week has none of its own. */
function everyWeek(layout: Layout, change: (sessions: Session[]) => Session[]): Layout {
  const copy = clone(layout);
  for (const w of copy.weeks) if (!w.repeat) w.sessions = change(w.sessions);
  return copy;
}

/** A session added to every week, numbered after the others, with its name when given. */
export function addSession(layout: Layout, name?: string): Layout {
  return everyWeek(layout, (s) => [
    ...s,
    { ...(name?.trim() ? { name: name.trim() } : {}), blocks: [] },
  ]);
}

/** A session taken out of every week; those after it are numbered one less. */
export function removeSession(layout: Layout, index: number): Layout {
  return everyWeek(layout, (s) => s.filter((_, i) => i !== index));
}

/** A session dragged to another place in every week, so session 2 is always the second pill. */
export function moveSession(layout: Layout, from: number, to: number): Layout {
  return everyWeek(layout, (s) => moveIn(s, from, to));
}

/** A copy of a session, after the last, in every week (the pill's duplicate). */
export function duplicateSession(layout: Layout, index: number): Layout {
  return everyWeek(layout, (s) => (s[index] ? [...s, clone(s[index] as Session)] : s));
}

/** A session's name, the same in every week; empty takes it off. */
export function renameSession(layout: Layout, index: number, name: string): Layout {
  return everyWeek(layout, (s) =>
    s.map((x, i) => {
      if (i !== index) return x;
      const { name: _old, ...rest } = x;
      return name.trim() ? { ...rest, name: name.trim() } : rest;
    }),
  );
}

/** A session's blocks and warm-up copied over another's in one week ("Copy a session"). */
export function copySessionInto(
  layout: Layout,
  from: { week: number; session: number },
  to: { week: number; session: number },
): Layout {
  const copy = clone(layout);
  const source = copy.weeks[sourceWeek(copy, from.week)]?.sessions[from.session];
  const target = copy.weeks[sourceWeek(copy, to.week)]?.sessions[to.session];
  if (!source || !target) return copy;
  target.blocks = clone(source.blocks);
  if (source.warmup) target.warmup = clone(source.warmup);
  else delete target.warmup;
  return copy;
}

/** Whether a session has anything written in it for a copy to go over. */
export function sessionFilled(session: Session | undefined): boolean {
  return Boolean(session && (session.blocks.length > 0 || warmupFilled(session.warmup)));
}

/** Whether a warm-up is more than an empty card. */
export function warmupFilled(warmup: Warmup | undefined): boolean {
  return Boolean(warmup && (warmup.saved || warmup.text?.trim() || warmup.exercises?.length));
}

/** What a set counts, for whether another exercise's sets are counted the same way. */
const counts = (set: SetTarget): Counted =>
  set.kind === "max" ? set.of : set.kind === "hold" ? "time" : set.kind;

/** The old card's sets for a new exercise: the same, or counted its way with the same loads and rest. */
function setsKept(old: readonly SetTarget[], next: readonly SetTarget[]): SetTarget[] {
  const like = next[0];
  if (!old.length || !like) return clone([...next]);
  return old.map((set) => {
    if (counts(set) === counts(like)) return clone(set);
    const { load: _l, percent: _p, rpe: _e, rest: _r, ...count } = like;
    const { load, percent, rpe, rest } = set;
    return {
      ...count,
      ...(load === undefined ? {} : { load }),
      ...(percent === undefined || like.kind === "distance" ? {} : { percent }),
      ...(rpe === undefined ? {} : { rpe }),
      ...(rest === undefined ? {} : { rest }),
    } as SetTarget;
  });
}

/**
 * The card that takes a card's place (Replace exercise): the new exercise with the old one's sets,
 * weights, rest and notes. One counted another way (reps, now a hold) keeps the number of sets, the
 * weights and the rest, and loses what was written of the old count (`rx`). From a card of levels
 * or a progression it is the first level's that are kept.
 */
export function replacement(old: Item, next: Item): Item {
  const [first] =
    old.kind === "progression" ? old.levels : old.kind === "all" ? old.exercises : levelsOf(old);
  if (!first) return next;
  const notes: { notes?: NonNullable<Item["notes"]> } = old.notes
    ? { notes: clone(old.notes) }
    : {};
  const into = <T extends { sets: SetTarget[] }>(to: T): T => {
    const {
      exercise: _x,
      level: _n,
      exercises: _own,
      notes: _notes,
      sets,
      rx,
      ...rest
    } = clone(first) as Prescription & Partial<ProgressionLevel>;
    const kept = setsKept(sets, to.sets);
    return { ...to, ...rest, ...(rx !== undefined && same(kept, sets) ? { rx } : {}), sets: kept };
  };
  if (next.kind === "progression") {
    // The coach's own note is said once, on the card, not at every level.
    const { sets, rx, note, coachNote, eachSide, byRound } = first as Prescription;
    const plain = {
      sets,
      ...(rx === undefined ? {} : { rx }),
      ...(note ? { note } : {}),
      ...(eachSide ? { eachSide } : {}),
      ...(byRound ? { byRound } : {}),
    };
    const own = coachNote ? [...(notes.notes ?? []), { ...coachNote }].slice(0, 10) : undefined;
    const levels = next.levels.map((l) => ({ ...l, ...clone(plain) }));
    return { ...next, ...notes, ...(own ? { notes: own } : {}), levels };
  }
  if (next.kind !== "all" || !next.exercises[0]) return next;
  // What is done beside it on the same card stays.
  const beside =
    old.kind === "all"
      ? clone(old.exercises.slice(1))
      : old.kind === "levels"
        ? clone(old.exercises ?? []).slice(0, 4)
        : [];
  return { ...next, ...notes, exercises: [into(next.exercises[0]), ...beside] };
}

function levelsOf(item: Extract<Item, { kind: "levels" }>): Prescription[] {
  return item.levels.flatMap(levelExercises);
}

function moveIn<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const [entry] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, entry as T);
  return out;
}

// --- Reordering (decision 50) ------------------------------------------------------------------------

/** Where a card is in a session: its block and its place in it, from 0. */
export interface CardAt {
  block: number;
  item: number;
}

/** A block dragged by its letter to another place; the letters renumber. */
export function moveBlock(session: Session, from: number, to: number): Session {
  return relettered({ ...session, blocks: moveIn(session.blocks, from, to) });
}

/**
 * A card dragged to another place: within its block, into another block (`to.item` its place
 * there), or below every block (`to: "new"`), which makes it a block of its own. A block it leaves
 * empty is removed, and the letters renumber.
 */
export function moveCard(session: Session, from: CardAt, to: CardAt | "new"): Session {
  const blocks = clone(session.blocks);
  const source = blocks[from.block];
  const card = source?.items[from.item];
  if (!source || !card) return clone(session);
  source.items.splice(from.item, 1);
  if (to === "new") blocks.push({ label: "", items: [card] });
  else {
    const target = blocks[to.block];
    if (!target) return clone(session);
    target.items.splice(Math.max(0, Math.min(to.item, target.items.length)), 0, card);
  }
  return relettered({ ...session, blocks: blocks.filter((b) => b.items.length > 0) });
}

/** What a session's cards are, in order, so two weeks' sessions can be told to be the same shape. */
function shapeOf(session: Session | undefined): string {
  return JSON.stringify(
    (session?.blocks ?? []).map((b) => b.items.map((i) => itemExercises(i).join("+"))),
  );
}

/**
 * A reorder made in one week's session, applied to every week of its phase (decision 50): the
 * phase's first week (which its repeats run) and each week made different whose session had the
 * same cards in the same order before it. Outside a phase, only that week.
 */
export function reorderInPhase(
  layout: Layout,
  at: { week: number; session: number },
  reorder: (session: Session) => Session,
): Layout {
  const copy = clone(layout);
  const run = phaseRunOf(copy, at.week + 1);
  const own = sourceWeek(copy, at.week);
  const before = shapeOf(copy.weeks[own]?.sessions[at.session]);
  const weeks = run ? runWeeks(run).map((w) => sourceWeek(copy, w)) : [own];
  for (const w of new Set(weeks)) {
    const sessions = copy.weeks[w]?.sessions;
    const session = sessions?.[at.session];
    if (!sessions || !session) continue;
    if (w !== own && shapeOf(session) !== before) continue;
    sessions[at.session] = reorder(session);
  }
  return copy;
}

/** A card moved to a session of another week or another session (a spring-loaded drop). */
export function moveCardTo(
  layout: Layout,
  from: { week: number; session: number } & CardAt,
  to: { week: number; session: number; block: number | "new" },
): Layout {
  const copy = clone(layout);
  const a = copy.weeks[sourceWeek(copy, from.week)]?.sessions[from.session];
  const b = copy.weeks[sourceWeek(copy, to.week)]?.sessions[to.session];
  const card = a?.blocks[from.block]?.items[from.item];
  if (!a || !b || !card) return copy;
  if (a === b) return copy;
  a.blocks[from.block]?.items.splice(from.item, 1);
  a.blocks = a.blocks.filter((x) => x.items.length > 0);
  const target = to.block === "new" ? undefined : b.blocks[to.block];
  if (target) target.items.push(card);
  else b.blocks.push({ label: "", items: [card] });
  Object.assign(a, relettered(a));
  Object.assign(b, relettered(b));
  return copy;
}

// --- Blocks (decision 55) -------------------------------------------------------------------------

/** Each kind of block with its first settings, in the order "+ Block" lists them. */
export const BLOCK_STARTS: Record<BlockKind, BlockFormat> = {
  rounds: { kind: "rounds", rounds: 3, rest: 90 },
  everyMinute: { kind: "everyMinute", every: 1, minutes: 10 },
  amrap: { kind: "amrap", minutes: 8 },
  intervals: { kind: "intervals", rounds: 8, work: 20, rest: 10 },
  forTime: { kind: "forTime" },
  practice: { kind: "practice", minutes: 15 },
  ladder: { kind: "ladder", from: 1, to: 10, step: 1 },
  deathBy: { kind: "deathBy" },
};

/** The kinds "+ Block" offers, each with its name and what it is (its tooltip, or under it on a phone). */
export function blockKinds(): { kind: BlockKind; name: string; about: string }[] {
  return (Object.keys(BLOCK_STARTS) as BlockKind[]).map((kind) => ({
    kind,
    name: t(`gym.programs.block.${kind}`),
    about: t(`gym.programs.block.${kind}.about`),
  }));
}

/** A block of a kind added at the end of a session, lettered after the others. */
export function addBlock(session: Session, kind?: BlockKind): Session {
  return relettered({
    ...session,
    blocks: [
      ...session.blocks,
      { label: "", ...(kind ? { format: clone(BLOCK_STARTS[kind]) } : {}), items: [] },
    ],
  });
}

/** A block's settings as its header reads them: `3 rounds · 1:30 rest`, `EMOM 10`, `Ladder 1 → 10`. */
export function blockFacts(block: Pick<Block, "format" | "rounds" | "roundsText">): string {
  const f = block.format;
  if (!f)
    return (
      block.roundsText ??
      (block.rounds && block.rounds > 1 ? t("gym.programs.nRounds", { n: block.rounds }) : "")
    );
  switch (f.kind) {
    case "rounds":
      return f.rest
        ? t("gym.programs.block.roundsRest", { n: f.rounds, rest: restText(f.rest) })
        : t("gym.programs.nRounds", { n: f.rounds });
    case "everyMinute":
      return f.every === 1
        ? t("gym.programs.block.emom", { minutes: f.minutes })
        : t("gym.programs.block.everyN", { every: f.every, minutes: f.minutes });
    case "amrap":
      return t("gym.programs.block.amrapN", { minutes: f.minutes });
    case "intervals":
      return t("gym.programs.block.intervalsN", {
        rounds: f.rounds,
        work: restText(f.work),
        rest: restText(f.rest),
      });
    case "forTime":
      return f.cap
        ? t("gym.programs.block.forTimeCap", { cap: restText(f.cap * 60) })
        : t("gym.programs.block.forTime");
    case "practice":
      return t("gym.programs.block.practiceN", { minutes: f.minutes });
    case "ladder":
      return t("gym.programs.block.ladderN", { from: f.from, to: f.to });
    case "deathBy":
      return t("gym.programs.block.deathBy");
  }
}

/** What a block's setting may be, as the layout has it: its least and most, and if it can be empty. */
export function formatLimits(kind: BlockKind, field: string) {
  const block = LAYOUT_SCHEMA.defs?.block as DocumentObjectNode;
  const settings = (block.fields.format as DocumentUnionNode).variants[kind]?.fields[field];
  const { min = 0, max = 0, optional = false } = settings as DocumentNumberNode;
  return { min, max, optional };
}

/** Whether a block is done in rounds: its cards then show one amount a round. */
export function roundsOf(block: Pick<Block, "format" | "rounds">): number | null {
  const f = block.format;
  if (f?.kind === "rounds" || f?.kind === "intervals") return f.rounds;
  if (!f && block.rounds && block.rounds > 1) return block.rounds;
  return null;
}

/**
 * A card in a rounds block changed by round ("Change by round"): one set a round, each starting
 * as its one set; or back to one set done every round (the first round's).
 */
export function changeByRound(p: Prescription, rounds: number, on: boolean): Prescription {
  const copy = clone(p);
  if (on) {
    const first = copy.sets[0];
    if (!first) return copy;
    copy.sets = Array.from({ length: rounds }, (_, i) => clone(copy.sets[i] ?? first));
    copy.byRound = true;
  } else {
    copy.sets = copy.sets.slice(0, 1);
    delete copy.byRound;
  }
  return copy;
}

// --- Cards: the set table (decisions 52 and 53) ---------------------------------------------------

/** What a card's sets count, as the column's name picks it. */
export type Counted = "reps" | "time" | "distance";

/** A set turned to count something else: reps, time or distance, keeping its % of best, RPE and rest. */
export function countAs(set: SetTarget, counted: Counted): SetTarget {
  const { percent, rpe, rest, load } = set;
  const extras = {
    ...(percent !== undefined && counted !== "distance" ? { percent } : {}),
    ...(rpe !== undefined ? { rpe } : {}),
    ...(rest !== undefined ? { rest } : {}),
    ...(load !== undefined ? { load } : {}),
  };
  if (counted === "reps") {
    if (set.kind === "reps") return clone(set);
    if (set.kind === "max") return { ...extras, kind: "max", of: "reps" };
    return { ...extras, kind: "reps", reps: 8 };
  }
  if (counted === "time") {
    if (set.kind === "time" || set.kind === "hold") return clone(set);
    if (set.kind === "max") return { ...extras, kind: "max", of: "time" };
    return { ...extras, kind: "time", seconds: 30 };
  }
  if (set.kind === "distance") return clone(set);
  const { percent: _p, ...noPercent } = extras as { percent?: number };
  return { ...noPercent, kind: "distance", metres: 100 };
}

/** What was typed in a set table's cell: the change it makes, or why it makes none. */
export type TypedSet = { change: Partial<SetTarget> } | { why: string };

/** A number as a person writes it (`80`, `80.5`, `80,5`, `.5`), its unit already off; or NaN. */
const numberOf = (text: string) => {
  const m = /^(\d*)(?:[.,](\d{0,2}))?$/.exec(text);
  return m && (m[1] || m[2]) ? Number(`${m[1] || 0}.${m[2] || 0}`) : Number.NaN;
};
const within = (n: number, min: number, max: number, step: number) =>
  n >= min && n <= max && Number.isInteger(n / step);

/**
 * What was typed in a card's counted column, read: `8`, `8–12`, `8-12` or `max` for reps; `20`,
 * `0:20`, `20 s`, `2 min` or `max` for time; `30` or `30 m` for distance. Null when it cannot be
 * read, or the host would refuse it (the limits are the layout's own). A space inside a number is
 * not read past: `8 12` is no number, never 812.
 */
export function readAmount(counted: Counted, text: string): Partial<SetTarget> | null {
  const said = text.trim().toLowerCase();
  if (said === "max") return counted === "distance" ? null : { kind: "max", of: counted };
  if (counted === "reps") {
    const m = /^(\d+)(?:\s*(?:[–-]|to)\s*(\d+))?\s*(?:reps?)?$/.exec(said);
    if (!m || !within(Number(m[1]), 1, 999, 1)) return null;
    const reps = Number(m[1]);
    if (m[2] === undefined) return { kind: "reps", reps };
    const repsMax = Number(m[2]);
    return repsMax > reps && repsMax <= 999 ? { kind: "reps", reps, repsMax } : null;
  }
  if (counted === "time") {
    const clock = /^(\d+):([0-5]\d)$/.exec(said);
    const m = /^(\d+)\s*(s|secs?|seconds?|m|mins?|minutes?)?$/.exec(said);
    const seconds = clock
      ? Number(clock[1]) * 60 + Number(clock[2])
      : m
        ? Number(m[1]) * (m[2]?.startsWith("m") ? 60 : 1)
        : Number.NaN;
    return within(seconds, 1, 7200, 1) ? { kind: "time", seconds } : null;
  }
  const m = /^(\d+|\d{1,3}(?:,\d{3})+)\s*(?:m|met(?:re|er)s?)?$/.exec(said);
  const metres = Number(m?.[1]?.replaceAll(",", ""));
  return within(metres, 1, 100_000, 1) ? { kind: "distance", metres } : null;
}

/** A tempo's four parts, written together (`32X1`) or each apart (`3-2-x-1`); null if it is not. */
function readTempo(said: string): string | null {
  // What parts them is the same all through: `1.5-0-1` is three parts, one of them a half.
  const m = /^([0-9x])(\s*[-–/.]\s*|\s+|)([0-9x])\2([0-9x])\2([0-9x])$/.exec(said);
  return m ? `${m[1]}${m[3]}${m[4]}${m[5]}`.toUpperCase() : null;
}

/** The longest one hold of a set can be, in seconds. */
const LONGEST_HOLD = 600;

/**
 * What was typed in any cell of a set table, read. What the host would refuse is refused here, in
 * words, so that one number never holds up the saving of the rest; and so is what the set (`of`)
 * has no place for, which would be dropped. An empty cell beside the counted column takes its
 * value off.
 */
export function readSetText(
  column: Counted | TableColumn,
  text: string,
  of?: SetTarget | undefined,
): TypedSet {
  const why = { why: t(`gym.programs.builder.use.${column}`) };
  if (column === "reps" || column === "time" || column === "distance") {
    const change = readAmount(column, text);
    if (change?.kind !== "time" || of?.kind !== "hold") return change ? { change } : why;
    // A set of holds stays one: the time typed is each hold's.
    const { seconds } = change as { seconds: number };
    if (seconds <= LONGEST_HOLD) return { change: { seconds } as Partial<SetTarget> };
    return of.holds ? { why: t("gym.programs.builder.use.hold") } : { change };
  }
  const said = text.trim().toLowerCase();
  if (!said) return { change: { [column]: undefined } as Partial<SetTarget> };
  if (column === "tempo") {
    if (of && of.kind !== "reps") return { why: t("gym.programs.builder.use.tempoReps") };
    const tempo = readTempo(said);
    return tempo ? { change: { tempo } as Partial<SetTarget> } : why;
  }
  if (column === "percent" && of?.kind === "distance")
    return { why: t("gym.programs.builder.use.percentDistance") };
  const [bare, min, max, step] =
    column === "load"
      ? ([said.replace(/\s*kgs?$/, ""), 0.25, 1000, 0.25] as const)
      : column === "percent"
        ? ([said.replace(/\s*%$/, ""), 30, 110, 0.5] as const)
        : ([said.replace(/^(rpe|@)\s*/, ""), 1, 10, 0.5] as const);
  const n = numberOf(bare);
  return within(n, min, max, step) ? { change: { [column]: n } as Partial<SetTarget> } : why;
}

/** A set with a change applied, dropping what its new kind cannot hold. */
function applied(set: SetTarget, change: Partial<SetTarget>): SetTarget {
  const merged = { ...set, ...change } as Record<string, unknown>;
  const kind = merged.kind as SetTarget["kind"];
  const keep: Record<SetTarget["kind"], string[]> = {
    reps: ["reps", "repsMax", "tempo"],
    time: ["seconds"],
    hold: ["seconds", "holds"],
    distance: ["metres"],
    max: ["of"],
  };
  const shared = ["load", "rpe", "rest", ...(kind === "distance" ? [] : ["percent"])];
  const out: Record<string, unknown> = { kind };
  for (const key of [...keep[kind], ...shared]) {
    const v = merged[key];
    if (v !== undefined && v !== null && v !== "") out[key] = v;
  }
  // A range's top or a hold count left from before that the change took away.
  if ("reps" in change && !("repsMax" in change)) delete out.repsMax;
  return out as unknown as SetTarget;
}

/**
 * A change to one set of a card, filled down (decision 53): changing set 1 changes each set below
 * it that still matched it; a set already made different keeps its value. Changing any other set
 * changes it alone. Values set to undefined are taken off (a column cleared).
 */
export function fillDown(
  sets: readonly SetTarget[],
  index: number,
  change: Partial<SetTarget>,
): SetTarget[] {
  const before = sets[index];
  if (!before) return sets.map(clone);
  const after = applied(before, change);
  return sets.map((set, i) => {
    if (i === index) return after;
    if (index === 0 && i > 0 && same(set, before)) return clone(after);
    return clone(set);
  });
}

/** The most blocks a session holds (the layout's limit). */
export const MAX_SESSION_BLOCKS = 10;
/** The most sets a card holds, and the most cards a block does. */
export const MAX_SETS = 12;
export const MAX_BLOCK_ITEMS = 12;
/** The most levels a card written here holds (as many as the library's, so a copy fits), and the most exercises a warm-up does. */
export const MAX_CARD_LEVELS = MAX_PROGRESSION_LEVELS;
export const MAX_WARMUP_EXERCISES = 15;

/**
 * Why the host would refuse a program: more of something than it holds, in words for the coach.
 * Asked of every change, as a card or a session gets in many ways (added, copied, dragged).
 */
export function tooMany(layout: Layout): string | null {
  if (layout.weeks.length > MAX_WEEKS)
    return t("gym.programs.builder.most.weeks", { max: MAX_WEEKS });
  for (const week of layout.weeks) {
    if (week.sessions.length > MAX_SESSIONS_PER_WEEK)
      return t("gym.programs.builder.most.sessions", { max: MAX_SESSIONS_PER_WEEK });
    for (const { blocks } of week.sessions) {
      if (blocks.length > MAX_SESSION_BLOCKS)
        return t("gym.programs.palette.full", { max: MAX_SESSION_BLOCKS });
      for (const { items } of blocks) {
        if (items.length > MAX_BLOCK_ITEMS)
          return t("gym.programs.builder.most.exercises", { max: MAX_BLOCK_ITEMS });
        if (items.some((x) => x.kind === "levels" && x.levels.length > MAX_CARD_LEVELS))
          return t("gym.programs.builder.most.levels", { max: MAX_CARD_LEVELS });
      }
    }
  }
  return null;
}

/** A level's exercises in one line: one then the next, or one or another. */
export function levelNames(names: readonly string[], mode: LevelMode | null | undefined): string {
  if (!names.length) return "";
  return names.reduce((first, next) =>
    mode === "alternatives"
      ? t("gym.programs.builder.levelOr", { first, next })
      : t("gym.programs.builder.levelThen", { first, next }),
  );
}

/** The level one added to a card is: above the highest, or the first that is free. */
export function freeLevel(levels: readonly { level: number }[]): number {
  const next = Math.max(0, ...levels.map((l) => l.level)) + 1;
  if (next <= MAX_CARD_LEVELS) return next;
  for (let n = 1; ; n++) if (!levels.some((l) => l.level === n)) return n;
}

/** A set added under the last, the same as it. */
export function addSet(sets: readonly SetTarget[]): SetTarget[] {
  if (sets.length >= MAX_SETS) return sets.map(clone);
  const last = sets.at(-1);
  return last ? [...sets.map(clone), clone(last)] : [{ kind: "reps", reps: 8 }];
}

/** A set's columns beside what it counts: weight in kilograms, % of best, RPE and tempo. */
export type TableColumn = "load" | "percent" | "rpe" | "tempo";

/** The columns a card may add with "+" in its header: % of best, RPE and tempo it does not show. */
export function columnsToOffer(
  sets: readonly SetTarget[],
  shown: readonly TableColumn[],
  loads = false,
): { key: TableColumn; label: string }[] {
  const reps = sets.some((s) => s.kind === "reps");
  const has = (k: TableColumn) =>
    shown.includes(k) ||
    sets.some((s) => (s as unknown as Record<string, unknown>)[k] !== undefined);
  return (["load", "percent", "rpe", "tempo"] as const)
    .filter(
      (k) =>
        !has(k) &&
        // Kilograms are a person's: a class program's table never offers them (ADR 1300).
        (k !== "load" || loads) &&
        (k !== "tempo" || reps) &&
        (k !== "percent" || !sets.every((s) => s.kind === "distance")),
    )
    .map((key) => ({ key, label: t(`gym.programs.column.${key}`) }));
}

/** Every set's rest set from the clock under the card's name (− and + step by 15 seconds). */
export function setRest(sets: readonly SetTarget[], seconds: number | null): SetTarget[] {
  return sets.map((s) => {
    const copy = clone(s);
    if (seconds === null || seconds <= 0) delete copy.rest;
    else copy.rest = Math.min(1800, Math.round(seconds));
    return copy;
  });
}

// --- A card's summary (decision 52) -----------------------------------------------------------------

/** A tempo as a card reads it: `3 s down` when only the lowering is slow, else as written. */
export function tempoWords(tempo: string): string {
  const [down, ...rest] = tempo.split("");
  return down && down !== "0" && rest.every((c) => c === "0")
    ? t("gym.programs.tempoDown", { seconds: down })
    : tempo;
}

/** What one set counts, as a card reads it: `8`, `8–12`, `0:20`, `30 m`, `max`. */
export function amountOf(set: SetTarget): string {
  switch (set.kind) {
    case "reps":
      return set.repsMax ? `${set.reps}–${set.repsMax}` : String(set.reps);
    case "time":
      return restText(set.seconds);
    case "hold":
      return set.holds && set.holds > 1
        ? `${set.holds} × ${restText(set.seconds)}`
        : restText(set.seconds);
    case "distance":
      return t("gym.programs.metres", { metres: set.metres });
    case "max":
      return t("gym.programs.max");
  }
}

/** A card's summary: the line under its name, and its rest by the name. */
export interface CardSummary {
  /** `4 × 8`, `5 · 4 · 3 · 2`, `3 × 8–12 each side`, `5 @ 70% · 3 @ 78%`, `3 × 5 75%`. */
  text: string;
  /** The rest between sets, `2:00`, when every set has the same; else null. */
  rest: string | null;
}

/**
 * A card's summary as the mockups draw it (decision 52): the same set every time as `4 × 8`; sets
 * that change as their amounts in a row, `5 · 4 · 3 · 2`, each with its % of best when that
 * changes too (`5 @ 70% · 3 @ 78%`); then what is the same for every set: `each side`, its % of
 * best, `RPE 8` and its tempo. In a rounds block a card not changed by round is its one amount
 * (done every round), and sets that differ their amounts in order, round by round. A person's
 * program carries kilograms (stage 101): `4 × 5 @ 67.5 kg`, or each set's when they differ. A class
 * program has none to show (ADR 1300).
 */
export function cardSummary(p: Prescription, inRounds = false): CardSummary {
  const sets = p.sets;
  const first = sets[0];
  if (!first) return { text: t("gym.programs.noSets"), rest: null };
  const allSame = <T>(f: (s: SetTarget) => T) => sets.every((s) => same(f(s), f(first)));
  const sameAmount = allSame(amountOf);
  const samePercent = allSame((s) => s.percent ?? null);
  const sameLoad = allSame((s) => s.load ?? null);
  const kilos = (s: SetTarget) => t("gym.programs.loadKg", { load: s.load ?? 0 });
  const each = (s: SetTarget) => {
    const a = amountOf(s);
    const at = [
      !sameLoad && s.load !== undefined ? kilos(s) : null,
      !samePercent && s.percent !== undefined ? `${s.percent}%` : null,
    ].filter(Boolean);
    return at.length ? `${a} @ ${at.join(" ")}` : a;
  };
  const head =
    sameAmount && samePercent && sameLoad
      ? inRounds || sets.length === 1
        ? amountOf(first)
        : `${sets.length} × ${amountOf(first)}`
      : sets.map(each).join(" · ");
  const tail: string[] = [];
  // A person's kilograms, the same for every set: `4 × 5 @ 67.5 kg` (stage 101).
  if (sameLoad && first.load !== undefined) tail.push(`@ ${kilos(first)}`);
  if (p.eachSide) tail.push(t("gym.programs.eachSide"));
  if (samePercent && first.percent !== undefined) tail.push(`${first.percent}%`);
  const rpes = sets.map((s) => s.rpe);
  if (rpes.some((r) => r !== undefined))
    tail.push(
      allSame((s) => s.rpe ?? null)
        ? t("gym.programs.rpeN", { rpe: first.rpe ?? "" })
        : t("gym.programs.rpeN", { rpe: rpes.map((r) => r ?? "–").join(" · ") }),
    );
  const tempo = first.kind === "reps" ? first.tempo : undefined;
  if (tempo && allSame((s) => (s.kind === "reps" ? (s.tempo ?? null) : null)))
    tail.push(tempoWords(tempo));
  const rest = allSame((s) => s.rest ?? null) && first.rest ? restText(first.rest) : null;
  // The coach's own wording stands in for the sets, as on the gym's TV.
  return { text: p.rx ? displayRx(p.rx) : [head, ...tail].join(" "), rest };
}

// --- What a person did, beside the plan (stage 101) ---------------------------------------------

/** One set as it was logged. */
export interface DidSet {
  reps: number | null;
  seconds: number | null;
  load: number | null;
}

/** Logged sets as the plan words its own: `4 × 5 @ 67.5 kg`. Empty: nothing was logged. */
export function didText(sets: readonly DidSet[]): string {
  const targets: SetTarget[] = [];
  for (const s of sets) {
    const load = s.load === null ? {} : { load: s.load };
    if (s.reps !== null) targets.push({ kind: "reps", reps: s.reps, ...load });
    else if (s.seconds !== null) targets.push({ kind: "time", seconds: s.seconds, ...load });
  }
  return targets.length ? cardSummary({ exercise: "", sets: targets }).text : "";
}

/**
 * What goes beside an exercise in a person's program: what they did in this session (`off` when
 * it is not what was planned), or, before it is done, what they did the last time.
 */
export function didBeside(
  planned: Prescription | null,
  did: readonly DidSet[] | undefined,
  last: readonly DidSet[] | undefined,
): { words: string; off: boolean } | null {
  const now = did ? didText(did) : "";
  if (now) {
    const plan = planned
      ? cardSummary({
          exercise: "",
          sets: planned.sets.map((s) => {
            const { rest: _rest, rpe: _rpe, percent: _percent, ...kept } = s;
            return (kept.kind === "reps" ? { ...kept, tempo: undefined } : kept) as SetTarget;
          }),
        }).text
      : "";
    return { words: t("gym.programs.did", { sets: now }), off: now !== plan };
  }
  const then = last ? didText(last) : "";
  return then ? { words: t("gym.programs.lastTime", { sets: then }), off: false } : null;
}

// --- Undo (decision 58) -----------------------------------------------------------------------------

/** One change of the working copy: what it was before, and the words that name it. */
interface Done<T> {
  before: T;
  after: T;
  label: string;
}

/** One undo for the whole page: the working copy, and the changes either side of it. */
export interface UndoStack<T> {
  present: T;
  past: Done<T>[];
  future: Done<T>[];
}

/** The most changes kept to undo. */
export const UNDO_LIMIT = 100;

export function undoStack<T>(present: T): UndoStack<T> {
  return { present, past: [], future: [] };
}

/** A change made: the working copy becomes `next`, named by `label`; what was redone is gone. */
export function pushEdit<T>(stack: UndoStack<T>, next: T, label: string): UndoStack<T> {
  if (same(next, stack.present)) return stack;
  return {
    present: next,
    past: [...stack.past, { before: stack.present, after: next, label }].slice(-UNDO_LIMIT),
    future: [],
  };
}

export function undo<T>(stack: UndoStack<T>): UndoStack<T> {
  const last = stack.past.at(-1);
  if (!last) return stack;
  return { present: last.before, past: stack.past.slice(0, -1), future: [last, ...stack.future] };
}

export function redo<T>(stack: UndoStack<T>): UndoStack<T> {
  const next = stack.future[0];
  if (!next) return stack;
  return { present: next.after, past: [...stack.past, next], future: stack.future.slice(1) };
}

/**
 * The stack when the working copy became `doc` by no edit of the coach's: what was saved somewhere
 * else came in. Each step is put on top of that, so undo takes back the coach's own change and not
 * the other's; one the other's change is in the way of is dropped, with the steps beyond it.
 */
export function rebaseUndo<T extends { layout: Layout }>(
  stack: UndoStack<T>,
  doc: T,
): UndoStack<T> {
  if (equal(stack.present, doc)) return stack;
  const over = (
    steps: Done<T>[],
    beyond: (step: Done<T>) => T,
    made: (from: T, to: T) => object,
  ) => {
    const out: Done<T>[] = [];
    let from = doc;
    for (const step of steps) {
      const { value, clash } = mergePrograms(stack.present, beyond(step), doc);
      if (clash) break;
      if (!equal(value, from)) out.push({ ...step, ...made(from, value) });
      from = value;
    }
    return out;
  };
  return {
    present: doc,
    past: over(
      [...stack.past].reverse(),
      (step) => step.before,
      (after, before) => ({ before, after }),
    ).reverse(),
    future: over(
      stack.future,
      (step) => step.after,
      (before, after) => ({ before, after }),
    ),
  };
}

/** The undo button's tooltip: `Undo Compression lift 8 → 10`; null with nothing to undo. */
export function undoLabel<T>(stack: UndoStack<T>): string | null {
  const last = stack.past.at(-1);
  return last ? t("gym.programs.undoChange", { change: last.label }) : null;
}

/** The redo button's tooltip, or null. */
export function redoLabel<T>(stack: UndoStack<T>): string | null {
  const next = stack.future[0];
  return next ? t("gym.programs.redoChange", { change: next.label }) : null;
}

/** The words a change is named by in undo's tooltip and in Publish's list. */
/** Why a program with an empty block is not published, in words that name the block. */
export function emptyBlockWords(empty: EmptyBlock): string {
  return t("gym.programs.emptyBlock", {
    block: empty.name ? `${empty.label} (${empty.name})` : empty.label,
    week: empty.week,
    session: empty.sessionName ?? t("gym.programs.sessionN", { n: empty.session }),
  });
}

export const changeWords = {
  /** `Compression lift 8 → 10`. */
  value: (what: string, from: string, to: string) => `${what} ${from} → ${to}`,
  added: (name: string) => t("gym.programs.nameAdded", { name }),
  removed: (name: string) => t("gym.programs.nameRemoved", { name }),
  moved: (name: string) => t("gym.programs.nameMoved", { name }),
  renamed: (from: string, to: string) => t("gym.programs.renamedTo", { from, to }),
  madeDifferent: (week: number) => t("gym.programs.weekMadeDifferent", { n: week + 1 }),
  weekAdded: () => t("gym.programs.aWeekAdded"),
  weekRemoved: (week: number) => t("gym.programs.weekNRemoved", { n: week + 1 }),
  /** A card's summary changed: `Compression lift 3 × 8 → 3 × 10`. */
  card: (name: string, before: Prescription, after: Prescription, inRounds = false) =>
    changeWords.value(name, cardSummary(before, inRounds).text, cardSummary(after, inRounds).text),
};

// --- What Publish lists (decision 58) ------------------------------------------------------------------

/** Every exercise a card names, whatever its kind (a progression's is the progression). */
function itemExercises(item: Item): string[] {
  if (item.kind === "progression") return [`progression:${item.progression}`];
  const out = (item.exercises ?? []).map((p) => p.exercise);
  if (item.kind === "levels")
    for (const l of item.levels) out.push(...levelExercises(l).map((p) => p.exercise));
  return out;
}

/** A card as Publish names it: its exercise's name, or the progression's. */
function cardName(item: Item, name: (id: string) => string): string {
  if (item.name) return item.name;
  const [first] = itemExercises(item);
  return first ? name(first) : item.label;
}

/** One line of Publish's list: where, and what changed. */
export interface PublishChange {
  id: string;
  where: string;
  what: string;
}

/**
 * What changed between the published version and the working copy, for Publish's list (decision
 * 58): weeks and phases, sessions added or taken out (once, as they are in every week), and in
 * each week's sessions the cards added, taken out, moved or changed, a changed card with its
 * summary before and after. Repeating weeks are compared as they run. `name` gives an exercise's
 * (or a progression's, `progression:<id>`) name, `phase` a phase's, and `session` what a session's tab
 * reads: the day the class runs it, or its number.
 */
export function publishChanges(
  published: Layout | null,
  working: Layout,
  name: (id: string) => string,
  phase: (id: string) => string = (id) => id,
  session: (index: number) => string = (n) => t("gym.programs.sessionN", { n: n + 1 }),
): PublishChange[] {
  const out: PublishChange[] = [];
  const before = published ?? { weeks: [] };
  const week = (n: number) => t("gym.programs.weekN", { n: n + 1 });
  // Phases.
  const runsA = (before.phases ?? []).map((r) => `${phase(r.phase)} ${r.from}–${r.to}`);
  const runsB = (working.phases ?? []).map((r) => `${phase(r.phase)} ${r.from}–${r.to}`);
  if (!same(runsA, runsB))
    out.push({
      id: "phases",
      where: t("gym.programs.phases"),
      what: runsB.join(" · ") || t("gym.programs.noPhases"),
    });
  // Weeks added or taken out.
  if (working.weeks.length !== before.weeks.length)
    out.push({
      id: "weeks",
      where: t("gym.programs.weeks"),
      what: t("gym.programs.weeksFromTo", { from: before.weeks.length, to: working.weeks.length }),
    });
  // Sessions, as numbered in every week.
  const count = (l: Layout) =>
    Math.max(0, ...l.weeks.filter((w) => !w.repeat).map((w) => w.sessions.length));
  const sa = count(before);
  const sb = count(working);
  for (let n = sb; n < sa; n += 1)
    out.push({
      id: `session-${n}`,
      // A session is added or removed in every week.
      where: t("gym.programs.builder.everyWeek"),
      what: changeWords.removed(session(n)),
    });
  for (let n = sa; n < sb; n += 1)
    out.push({
      id: `session-${n}`,
      // A session is added or removed in every week.
      where: t("gym.programs.builder.everyWeek"),
      what: changeWords.added(session(n)),
    });
  // Each week's sessions, as they run.
  const weeks = Math.min(before.weeks.length, working.weeks.length);
  for (let w = 0; w < weeks; w += 1) {
    const wa = before.weeks[w] as Week;
    const wb = working.weeks[w] as Week;
    if (Boolean(wa.repeat) !== Boolean(wb.repeat))
      out.push({
        id: `w${w}-repeat`,
        where: week(w),
        what: wb.repeat ? t("gym.programs.repeatsItsPhase") : t("gym.programs.madeDifferent"),
      });
    // A week that repeats in both is its phase's first week's: said there.
    if (wa.repeat && wb.repeat) continue;
    const runA = before.weeks[sourceWeek(before, w)]?.sessions ?? [];
    const runB = working.weeks[sourceWeek(working, w)]?.sessions ?? [];
    for (let s = 0; s < Math.min(runA.length, runB.length); s += 1) {
      const a = runA[s] as Session;
      const b = runB[s] as Session;
      const where = `${week(w)} · ${session(s)}`;
      if ((a.name ?? "") !== (b.name ?? ""))
        out.push({
          id: `w${w}s${s}-name`,
          where,
          what: b.name
            ? t("gym.programs.nowCalled", { name: b.name })
            : t("gym.programs.nameTakenOff"),
        });
      if (!same(a.warmup ?? null, b.warmup ?? null))
        out.push({ id: `w${w}s${s}-warmup`, where, what: t("gym.programs.warmupChanged") });
      cardChanges(a, b, `w${w}s${s}`, where, name, out);
    }
  }
  return out;
}

/** The cards of two versions of a session compared: by exercise, then by place. */
function cardChanges(
  a: Session,
  b: Session,
  id: string,
  where: string,
  name: (id: string) => string,
  out: PublishChange[],
): void {
  type Card = { item: Item; block: Block; key: string; at: string };
  const cards = (s: Session): Card[] =>
    s.blocks.flatMap((block) =>
      block.items.map((item) => ({
        item,
        block,
        key: itemExercises(item).join("+"),
        at: item.label,
      })),
    );
  const ca = cards(a);
  const cb = cards(b);
  const used = new Set<number>();
  for (const card of cb) {
    const i = ca.findIndex((x, k) => !used.has(k) && x.key === card.key);
    const title = cardName(card.item, name);
    if (i < 0) {
      out.push({
        id: `${id}-${card.at}-added`,
        where: `${where} · ${card.at}`,
        what: t("gym.programs.nameAdded", { name: title }),
      });
      continue;
    }
    used.add(i);
    const was = ca[i] as Card;
    if (was.at !== card.at)
      out.push({
        id: `${id}-${card.at}-moved`,
        where: `${where} · ${card.at}`,
        what: t("gym.programs.nameMovedFrom", { name: title, from: was.at }),
      });
    if (!same(was.item, { ...card.item, label: was.item.label })) {
      const pa = firstPrescription(was.item);
      const pb = firstPrescription(card.item);
      const rounds = roundsOf(card.block) !== null;
      out.push({
        id: `${id}-${card.at}-changed`,
        where: `${where} · ${card.at}`,
        what:
          pa && pb && !same(pa.sets, pb.sets)
            ? changeWords.card(title, pa, pb, rounds)
            : t("gym.programs.nameChanged", { name: title }),
      });
    }
  }
  ca.forEach((card, k) => {
    if (!used.has(k))
      out.push({
        id: `${id}-${card.at}-removed`,
        where: `${where} · ${card.at}`,
        what: t("gym.programs.nameRemoved", { name: cardName(card.item, name) }),
      });
  });
  if (
    !same(
      a.blocks.map((x) => x.format ?? null),
      b.blocks.map((x) => x.format ?? null),
    )
  )
    out.push({ id: `${id}-blocks`, where, what: t("gym.programs.blocksChanged") });
}

/** A card's first prescription, for its summary. */
function firstPrescription(item: Item): Prescription | null {
  if (item.kind === "all") return item.exercises[0] ?? null;
  if (item.kind === "levels") {
    const l = item.levels[0];
    return item.exercises?.[0] ?? (l ? (levelExercises(l)[0] ?? null) : null);
  }
  const l = item.levels[0];
  return l ? { exercise: "", sets: l.sets } : null;
}

// --- A class program's sessions, as the timetable reads them (ADR 1290) ------------------------------

/** A week's session pills: number and name, for the strip under the phases. */
export function sessionPills(
  layout: Layout,
  week: number,
): { number: number; name: string | null }[] {
  const sessions = layout.weeks[sourceWeek(layout, week)]?.sessions ?? [];
  return sessions.map((s, i) => ({ number: i + 1, name: s.name ?? null }));
}

/**
 * The whole program as a grid (decision 57): a row per session number, a column per week, each
 * cell its blocks and their cards by name; a repeating week's cell is its phase's first week's.
 * A cell also says whether its session has a warm-up and whether its week was made different, and
 * each block gives its name and its exercises' names alone, as the grid's cell lists them.
 */
export function programGrid(
  layout: Layout,
  name: (id: string) => string,
): {
  weeks: WeekTile[];
  rows: {
    number: number;
    name: string | null;
    cells: {
      week: number;
      repeat: boolean;
      different: boolean;
      empty: boolean;
      warmup: boolean;
      blocks: { label: string; name: string | null; cards: string[]; exercises: string[] }[];
    }[];
  }[];
} {
  const tiles = weekTiles(layout);
  const rowsCount = Math.max(0, ...layout.weeks.map((w) => w.sessions.length));
  const rows = Array.from({ length: rowsCount }, (_, s) => ({
    number: s + 1,
    name: layout.weeks.map((w) => w.sessions[s]?.name).find(Boolean) ?? null,
    cells: tiles.map((tile) => {
      const session = layout.weeks[tile.source]?.sessions[s];
      const blocks = (session?.blocks ?? []).map((b) => ({
        label: b.label,
        name: b.name ?? null,
        cards: b.items.map((i) => `${i.label} ${cardName(i, name)}`),
        exercises: b.items.map((i) => cardName(i, name)),
      }));
      return {
        week: tile.week,
        repeat: tile.repeat,
        different: tile.different,
        empty: !blocks.length,
        warmup: Boolean(session?.warmup),
        blocks,
      };
    }),
  }));
  return { weeks: tiles, rows };
}

/**
 * One session across the weeks (tapping its pill on the whole program): for each written week,
 * each card's summary, so a coach sees it build through the phases.
 */
export function sessionAcrossWeeks(
  layout: Layout,
  index: number,
  name: (id: string) => string,
): {
  week: number;
  phase: string | null;
  cards: { label: string; name: string; summary: string }[];
}[] {
  return weekTiles(layout)
    .filter((tile) => !tile.repeat)
    .map((tile) => {
      const session = layout.weeks[tile.week]?.sessions[index];
      return {
        week: tile.week,
        phase: tile.phase,
        cards: (session?.blocks ?? []).flatMap((b) =>
          b.items.map((i) => {
            const p = firstPrescription(i);
            return {
              label: i.label,
              name: cardName(i, name),
              summary: p ? cardSummary(p, roundsOf(b) !== null).text : "",
            };
          }),
        ),
      };
    });
}

// --- A new card's sets (decision 54) ------------------------------------------------------------------

/**
 * The sets an exercise was last given, for a new card of it (decision 54): in this program first,
 * then in the gym's other programs in the order given (the most recently changed first). In each,
 * the last card naming it, reading the written weeks from the last back and each session's cards
 * from the end. Null when no program uses it yet.
 */
export function lastUsedSets(
  layout: Layout,
  exercise: string,
  others: readonly Layout[] = [],
): SetTarget[] | null {
  for (const program of [layout, ...others]) {
    const found = lastIn(program, exercise);
    if (found) return found;
  }
  return null;
}

function lastIn(layout: Layout, exercise: string): SetTarget[] | null {
  for (let w = (layout.weeks ?? []).length - 1; w >= 0; w -= 1) {
    const week = layout.weeks[w] as Week;
    if (week.repeat) continue;
    for (let s = (week.sessions ?? []).length - 1; s >= 0; s -= 1) {
      const blocks = (week.sessions[s] as Session).blocks ?? [];
      for (let b = blocks.length - 1; b >= 0; b -= 1) {
        const items = (blocks[b] as Block).items ?? [];
        for (let i = items.length - 1; i >= 0; i -= 1) {
          const item = items[i] as Item;
          if (item.kind === "progression") continue;
          const found = [
            ...(item.exercises ?? []),
            ...(item.kind === "levels" ? item.levels.flatMap(levelExercises) : []),
          ].findLast((p) => p.exercise === exercise);
          if (found?.sets.length) return clone(found.sets);
        }
      }
    }
  }
  return null;
}

// --- A progression's levels (decision 51) -------------------------------------------------------------

/** What a level's first exercise (`first`) is given: its own sets when it has them, or the level's. */
function firstOf(level: ProgressionLevel, first: string | undefined) {
  return level.exercises?.find((p) => p.exercise === first) ?? level;
}

/** A progression level with what its first exercise is given changed, wherever that is kept. */
function firstWith(
  level: ProgressionLevel,
  first: string | undefined,
  change: <T extends Pick<Prescription, "sets" | "rx">>(x: T) => T,
): ProgressionLevel {
  if (!level.exercises?.some((p) => p.exercise === first)) return change(level);
  return {
    ...level,
    exercises: level.exercises.map((p) => (p.exercise === first ? change(p) : p)),
  };
}

/**
 * The sets a level of a progression card asks of its first exercise. For a library progression
 * `first` names that exercise, as the card holds only the sets.
 */
export function levelSets(item: Item, level: number, first?: string): SetTarget[] {
  if (item.kind === "progression") {
    const found = item.levels.find((l) => l.level === level);
    return found ? firstOf(found, first).sets : [];
  }
  if (item.kind === "levels") {
    const found = item.levels.find((l) => l.level === level);
    return found ? (levelExercises(found)[0]?.sets ?? []) : [];
  }
  return [];
}

/** A progression card with one level's sets changed (the program sets each level's sets). */
export function withLevelSets(item: Item, level: number, sets: SetTarget[], first?: string): Item {
  if (item.kind === "progression")
    return {
      ...item,
      levels: item.levels.map((l) =>
        l.level === level ? firstWith(l, first, (x) => ({ ...x, sets: clone(sets) })) : l,
      ),
    };
  if (item.kind === "levels")
    return {
      ...item,
      levels: item.levels.map((l) => (l.level === level ? levelWith(l, { sets }) : l)),
    };
  return item;
}

/** A level's target as the coach wrote it: its first exercise's, or a progression level's own. */
export function levelRx(item: Item, level: number, first?: string): string {
  if (item.kind === "progression") {
    const found = item.levels.find((l) => l.level === level);
    return (found && firstOf(found, first).rx) ?? "";
  }
  if (item.kind !== "levels") return "";
  const found = item.levels.find((l) => l.level === level);
  return (found ? levelExercises(found)[0]?.rx : undefined) ?? "";
}

/**
 * A target as written after the coach's line is committed: the words; with no words, the empty
 * target it already was (saved empty, it means no target is shown, and an empty line leaves that
 * alone), otherwise none, so the sets are read out again.
 */
export function rxAfter(was: string | undefined, text: string): string | undefined {
  const words = text.trim();
  if (words) return words;
  return was === "" ? "" : undefined;
}

/** A level with its target as written set; with no words it follows `rxAfter`. */
export function withLevelRx(item: Item, level: number, text: string, first?: string): Item {
  const set = <T extends { rx?: string }>(x: T): T => {
    const { rx: was, ...rest } = x;
    const next = rxAfter(was, text);
    return (next === undefined ? rest : { ...rest, rx: next }) as T;
  };
  if (item.kind === "progression")
    return {
      ...item,
      levels: item.levels.map((l) => (l.level === level ? firstWith(l, first, set) : l)),
    };
  if (item.kind !== "levels") return item;
  return {
    ...item,
    levels: item.levels.map((l): Level => {
      if (l.level !== level) return l;
      if (l.mode === "one") return { ...l, exercise: set(l.exercise) };
      const [first, ...rest] = l.exercises;
      return first ? { ...l, exercises: [set(first), ...rest] } : l;
    }),
  };
}

/** A program's own progression with one level's exercise changed, its sets kept. */
export function withLevelExercise(item: Item, level: number, exercise: string): Item {
  if (item.kind !== "levels") return item;
  return {
    ...item,
    levels: item.levels.map((l) => (l.level === level ? levelWith(l, { exercise }) : l)),
  };
}

/** A level's first exercise changed (its sets or which exercise it is). */
function levelWith(level: Level, change: Partial<Pick<Prescription, "exercise" | "sets">>): Level {
  if (level.mode === "one") return { ...level, exercise: { ...level.exercise, ...clone(change) } };
  const [first, ...rest] = level.exercises;
  return first ? { ...level, exercises: [{ ...first, ...clone(change) }, ...rest] } : level;
}

/**
 * "Make a copy for this program" (decision 51): a library progression's card as the program's own
 * progression, each level it covers with its library exercises (`ladder`, level 1 first) and the
 * sets the program gives them (a level with none of its own has the level below's, as members do).
 * Changing it changes only this program.
 */
export function copyOfProgression(item: ProgressionItem, ladder: readonly LadderLevel[]): Item {
  return {
    kind: "levels",
    label: item.label,
    ...(item.name ? { name: item.name } : {}),
    levels: Array.from({ length: item.to - item.from + 1 }, (_, i): Level => {
      const level = item.from + i;
      const l = progressionEntry(item, level);
      const at = ladder[level - 1] ?? { exercise: "" };
      const mode = ladderMode(at);
      const exercises = ladderExercises(at).map((id) => clone(prescribedAt(l, id)));
      const notes = l.notes?.length ? { notes: clone(l.notes) } : {};
      return mode === "one"
        ? { mode, level, exercise: exercises[0] as Prescription, ...notes }
        : { mode, level, exercises, ...notes };
    }),
    ...(item.notes ? { notes: clone(item.notes) } : {}),
  };
}

/** A program's own progression's levels, level 1 first, as the library is given them. */
export function ladderOf(item: Item): LevelWritten[] {
  if (item.kind !== "levels") return [];
  return [...item.levels]
    .sort((a, b) => a.level - b.level)
    .map((l) => ({ exercises: levelExercises(l).map((p) => p.exercise), ...modeOf(l) }));
}

/** A progression's level as the library is written it (`x.programs.progressionWrite`). */
export interface LevelWritten {
  exercises: string[];
  mode?: "together" | "alternatives";
  label?: string;
  moveOn?: string;
}

const modeOf = (l: Pick<Level, "mode">) => (l.mode === "one" ? {} : { mode: l.mode });

/** A library progression's levels as they are written back, one level's first exercise changed. */
export function ladderWith(
  ladder: readonly LadderLevel[],
  level: number,
  exercise: string,
): LevelWritten[] {
  return ladder.map((l, i) => {
    const changed = i === level - 1;
    const all = ladderExercises(l);
    // A new exercise that was already another of the level's takes the first's place.
    const exercises = changed ? [...new Set([exercise, ...all.slice(1)])] : all;
    const mode = ladderMode(l);
    return {
      exercises,
      ...(exercises.length > 1 && mode !== "one" ? { mode } : {}),
      // Its name and standard were the old exercise's.
      ...(l.label && !changed ? { label: l.label } : {}),
      ...(l.moveOn && !changed ? { moveOn: l.moveOn } : {}),
    };
  });
}

/**
 * "Save to library" (decision 51): a program's own progression, once the library holds it as
 * `progression`, as a card naming it, each level keeping the sets the program gave its exercises.
 * The library numbers its levels from 1 with none left out, so the card's are numbered so too.
 * What everyone does beside the levels is no level's, so it becomes a card of its own after it.
 */
export function savedToLibrary(item: Item, progression: string): Item[] {
  if (item.kind !== "levels") return [item];
  const levels = [...item.levels].sort((a, b) => a.level - b.level);
  const saved: Item = {
    kind: "progression",
    label: item.label,
    ...(item.name ? { name: item.name } : {}),
    progression,
    from: 1,
    to: Math.max(1, levels.length),
    levels: levels.map((l, i) => {
      const [first, ...others] = levelExercises(l);
      const { exercise: _x, ...shared } = first as Prescription;
      return {
        level: i + 1,
        ...clone(shared),
        ...(others.length ? { exercises: clone(others) } : {}),
        ...(l.notes?.length ? { notes: clone(l.notes) } : {}),
      };
    }),
    ...(item.notes ? { notes: clone(item.notes) } : {}),
  };
  return item.exercises?.length
    ? [saved, { kind: "all", label: item.label, exercises: clone(item.exercises) }]
    : [saved];
}

/** Every set of a card at one rest (the clock under its name), each level's too. */
export function withItemRest(item: Item, seconds: number | null): Item {
  const rest = (p: Prescription) => ({ ...p, sets: setRest(p.sets, seconds) });
  if (item.kind === "progression")
    return {
      ...item,
      levels: item.levels.map((l) => ({
        ...l,
        sets: setRest(l.sets, seconds),
        ...(l.exercises ? { exercises: l.exercises.map(rest) } : {}),
      })),
    };
  if (item.kind === "levels")
    return {
      ...item,
      ...(item.exercises ? { exercises: item.exercises.map(rest) } : {}),
      levels: item.levels.map((l) =>
        l.mode === "one"
          ? { ...l, exercise: rest(l.exercise) }
          : { ...l, exercises: l.exercises.map(rest) },
      ),
    };
  return { ...item, exercises: item.exercises.map(rest) };
}

// --- One session across the weeks -----------------------------------------------------------------

/** One week's cell of a card's row across the weeks: its amount, a repeat of its phase, or none. */
export type AcrossCell =
  | {
      kind: "value";
      amount: string;
      /** Its level bars: how many levels, solid for a library progression, outlined for its own. */
      levels: { count: number; library: boolean } | null;
    }
  | { kind: "repeat" }
  | { kind: "none" };

/**
 * One session across the weeks as its grid draws it (decision 57): its blocks down, each with its
 * letter, name and settings (or the one week it is in), each card a row with a cell for every
 * week: the card's amount in a written week, a repeat in a week that repeats a week holding it,
 * and none where the week does not hold it. A card is the same row in every week when its block
 * has the same letter and name and it names the same exercises.
 */
export function acrossTheWeeks(
  layout: Layout,
  index: number,
  name: (id: string) => string,
): {
  weeks: WeekTile[];
  blocks: {
    key: string;
    letter: string;
    name: string | null;
    facts: string;
    rows: { key: string; label: string; name: string; cells: AcrossCell[] }[];
  }[];
} {
  const tiles = weekTiles(layout);
  type Row = { key: string; label: string; name: string; found: Map<number, AcrossCell> };
  type Group = {
    key: string;
    letter: string;
    name: string | null;
    facts: string;
    weeks: Set<number>;
    rows: Row[];
  };
  const groups: Group[] = [];
  for (const tile of tiles) {
    if (tile.repeat) continue;
    for (const block of layout.weeks[tile.week]?.sessions[index]?.blocks ?? []) {
      const key = `${block.label}|${block.name ?? ""}`;
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = {
          key,
          letter: block.label,
          name: block.name ?? null,
          facts: blockFacts(block),
          weeks: new Set(),
          rows: [],
        };
        groups.push(group);
      }
      group.weeks.add(tile.week);
      const inRounds = roundsOf(block) !== null;
      for (const item of block.items) {
        const rowKey = itemExercises(item).join("+") || item.label;
        let row = group.rows.find((r) => r.key === rowKey);
        if (!row) {
          row = { key: rowKey, label: item.label, name: cardName(item, name), found: new Map() };
          group.rows.push(row);
        }
        const p = firstPrescription(item);
        row.found.set(tile.week, {
          kind: "value",
          amount: p ? cardSummary(p, inRounds).text : "",
          levels:
            item.kind === "progression"
              ? { count: item.levels.length, library: true }
              : item.kind === "levels"
                ? { count: item.levels.length, library: false }
                : null,
        });
      }
    }
  }
  return {
    weeks: tiles,
    blocks: groups.map((g) => {
      // The weeks it runs in: those that hold it and those that repeat one that does.
      const runs = tiles.filter((x) => g.weeks.has(x.repeat ? x.source : x.week));
      const only = runs.length === 1 ? runs[0]?.week : undefined;
      return {
        key: g.key,
        letter: g.letter,
        name: g.name,
        facts: only !== undefined ? t("gym.programs.weekN", { n: only + 1 }) : g.facts,
        rows: g.rows.map((r) => ({
          key: r.key,
          label: r.label,
          name: r.name,
          cells: tiles.map((tile): AcrossCell => {
            if (tile.repeat)
              return r.found.has(tile.source) ? { kind: "repeat" } : { kind: "none" };
            return r.found.get(tile.week) ?? { kind: "none" };
          }),
        })),
      };
    }),
  };
}

// --- The exercise picker ------------------------------------------------------------------------

/** What a picker row adds: a bank exercise or a progression, by its id. */
export interface PickerRow {
  kind: "exercise" | "progression";
  id: string;
}

/**
 * A picker row's key: what it adds, never the list it is in. An exercise shown under both Recent
 * and All is one row (issue #910).
 */
export function pickerKey(row: PickerRow): string {
  return row.kind === "progression" ? `p:${row.id}` : row.id;
}

/**
 * When each class program runs next (review 2, finding 8): of its runs (queue entries), the first
 * not over before `from` (this week's Monday), whatever order they are given in. What tells two
 * programs of one name apart in the Next program box.
 */
export function nextRuns(
  runs: readonly { program: string; startDate: string; endDate: string | null }[],
  from: string,
): Map<string, { startDate: string; endDate: string | null }> {
  const next = new Map<string, { startDate: string; endDate: string | null }>();
  for (const r of runs) {
    if (!r.program || !r.startDate || (r.endDate && r.endDate < from)) continue;
    const had = next.get(r.program);
    if (!had || r.startDate < had.startDate)
      next.set(r.program, { startDate: r.startDate, endDate: r.endDate });
  }
  return next;
}

// --- A class's days ------------------------------------------------------------------------------

/**
 * The days a class runs a session on, from its weekly classes (`x.programs.classQueue`): session 1
 * of a Tuesday and Thursday class whose Tuesday runs 1 is `Tuesday`. Each day once, Monday first.
 * Null when no weekly class runs that number, so the session is named by its number.
 */
export function classDays(
  series: readonly { weekdays: readonly string[]; number: number }[],
  index: number,
): { short: string; long: string } | null {
  const on = new Set(series.filter((s) => s.number === index + 1).flatMap((s) => s.weekdays));
  const days = WEEKDAYS.flatMap((day, i) => (on.has(day) ? [i + 1] : []));
  if (!days.length) return null;
  return {
    short: days.map((d) => dayName(d, true)).join(", "),
    long: days.map((d) => dayName(d)).join(", "),
  };
}

/**
 * What a session is called where it is written about: the day it runs (`day`), with its number when
 * another of the `count` sessions runs that day too (`Tuesday, session 2`), or its number alone.
 */
export function sessionPlace(
  day: (index: number) => string | null,
  index: number,
  count: number,
): string {
  const n = index + 1;
  const own = day(index);
  if (!own) return t("gym.programs.sessionN", { n });
  const shared = Array.from({ length: count }, (_, i) => i).some(
    (i) => i !== index && day(i) === own,
  );
  return shared ? t("gym.programs.builder.daySessionN", { day: own, n }) : own;
}
