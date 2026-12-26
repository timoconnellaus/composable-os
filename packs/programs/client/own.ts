// A member's own workouts on their device (stage 143; ADR 2032): the workout under way as they
// type it, kept at every press, and what waits to be sent. No React and no markup.
//
// - **The device holds the whole workout** and says what it is now (`x.programs.ownSave`), so with
//   no signal it goes on working and one call puts the host right. What waits is an outbox
//   (ADR 1388): one entry for each workout, the latest in place of the one before.
// - **What the host answered last** (their workouts, the exercises with last time and best) is
//   kept too, so a workout is started and shown with no signal.
// - It holds no rules. Whether a member may make a workout, what a set may hold and who reads it
//   are the host's; one it refuses stays on the device with the host's words, to be put right.
import {
  createOutbox,
  formatDay,
  type KeptWrite,
  type Outbox,
  type OutboxStorage,
  plural,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import {
  bestBy,
  type Measure,
  OWN_EXERCISES_MAX,
  OWN_SETS_MAX,
  type OwnSet,
  topSet,
} from "../own.ts";
import type {
  goalSet,
  ownBank,
  ownDelete,
  ownSave,
  ownTraining,
  workoutDelete,
  workoutSave,
} from "../own-tools.ts";
import { addDays, mondayOf } from "../timetable.ts";
import { numberIn } from "./logging.ts";

export { MEASURES, type Measure as OwnMeasure, OWN_EXERCISES_MAX, OWN_SETS_MAX } from "../own.ts";

/** The operations a member's own workouts call. */
export type OwnOperations = {
  "x.programs.ownTraining": { kind: "query" } & Io<typeof ownTraining>;
  "x.programs.ownBank": { kind: "query" } & Io<typeof ownBank>;
  "x.programs.ownSave": { kind: "mutation" } & Io<typeof ownSave>;
  "x.programs.ownDelete": { kind: "mutation" } & Io<typeof ownDelete>;
  "x.programs.workoutSave": { kind: "mutation" } & Io<typeof workoutSave>;
  "x.programs.workoutDelete": { kind: "mutation" } & Io<typeof workoutDelete>;
  "x.programs.goalSet": { kind: "mutation" } & Io<typeof goalSet>;
};
type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

export type OwnTraining = OwnOperations["x.programs.ownTraining"]["output"];
export type OwnSession = OwnTraining["done"][number];
export type OwnWorkout = OwnTraining["workouts"][number];
export type OwnBank = OwnOperations["x.programs.ownBank"]["output"];
export type OwnExercise = OwnBank["exercises"][number];
type SaveIn = OwnOperations["x.programs.ownSave"]["input"];

/** Where an app keeps a signed-in person's own workouts: theirs alone, on this device. */
export interface OwnKept {
  storage: OutboxStorage;
  /** One for each signed-in person and host, so nobody sees or sends another's. */
  key: string;
}

// --- A workout as it is typed ---------------------------------------------------------------------

export type OwnField = "load" | "reps" | "seconds" | "metres";

/** One set as typed: text, so "67." or "" while someone types. */
export type DraftSet = Record<OwnField, string> & { done: boolean };

export interface DraftItem {
  /** The exercise's id; for a new one of the member's own, its key until the host has made it. */
  id: string;
  /** It is new: the host makes it when the workout is saved. */
  fresh: boolean;
  name: string;
  measure: Measure;
  sets: DraftSet[];
}

export interface OwnDraft {
  key: string;
  /** `now`: under way. `later`: being set up for a day. `keep`: a saved workout being changed. */
  mode: "now" | "later" | "keep";
  /** Empty: not named yet. */
  name: string;
  /** The day it is done, or set for (YYYY-MM-DD). */
  date: string;
  /** When it was started (ms); null before. */
  startedAt: number | null;
  /** The day it was timed on: its minutes are for that day alone. */
  timedOn: string | null;
  /** When a set was last ticked (ms). */
  lastTick: number | null;
  /** When the rest now counting ends (ms), and how long it was (s). */
  rest: { ends: number; seconds: number } | null;
  /** The saved workout it was made from. */
  workoutKey: string | null;
  items: DraftItem[];
  /** Exercises taken off, with their sets: picked again, they come back as they were. */
  aside: DraftItem[];
  /** It was on the host (or waiting to be) before this change of it. */
  known: boolean;
}

/** An exercise to put in a workout: one of the picker's, or a new one by name. */
export type OwnPick = Pick<OwnExercise, "id" | "name" | "measure"> &
  Partial<Pick<OwnExercise, "last">> & { fresh?: boolean };

const FIELDS: Record<Measure, readonly OwnField[]> = {
  weight_reps: ["load", "reps"],
  reps: ["reps"],
  time: ["seconds"],
  hold: ["seconds"],
  distance: ["metres", "seconds"],
};

/** The numbers a set of an exercise has, in the order they are drawn. */
export const ownFields = (measure: Measure): readonly OwnField[] => FIELDS[measure];

/** A new record's key, made once on the device: the host makes one record from it. */
export function newKey(now = Date.now()): string {
  const some = () => Math.random().toString(36).slice(2, 10);
  return `w${now.toString(36)}${some()}${some()}`;
}

/** Seconds as a clock: "0:45", "12:05", "1:02:00". */
export function clockOf(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const [h, m, s] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** Seconds from what was typed: "0:45", "1:30", or a number of seconds; undefined when neither. */
export function secondsIn(text: string): number | undefined {
  const parts = text.trim().split(":");
  if (!parts[0] && parts.length === 1) return undefined;
  if (parts.length > 3) return undefined;
  let total = 0;
  for (const part of parts) {
    const n = part === "" ? 0 : Number(part);
    if (!Number.isInteger(n) || n < 0) return undefined;
    total = total * 60 + n;
  }
  return total;
}

const BLANK: DraftSet = { load: "", reps: "", seconds: "", metres: "", done: false };

/** A set's numbers as text. */
export function typedSet(set: OwnSet, done = false): DraftSet {
  const text = (n: number | undefined) => (n === undefined ? "" : String(n));
  return {
    load: text(set.load),
    reps: text(set.reps),
    seconds: set.seconds === undefined ? "" : clockOf(set.seconds),
    metres: text(set.metres),
    done,
  };
}

const within = (n: number | undefined, max: number) =>
  n === undefined ? undefined : Math.min(max, Math.max(0, n));

/** A typed set as the host takes it: only its measure's numbers, within what a set may hold. */
export function setIn(set: DraftSet, measure: Measure): OwnSet {
  const out: OwnSet = {};
  for (const field of ownFields(measure)) {
    const typed = field === "seconds" ? secondsIn(set.seconds) : numberIn(set[field]);
    const value =
      field === "load"
        ? within(typed === undefined ? undefined : Math.round(typed * 4) / 4, 1000)
        : within(
            typed === undefined ? undefined : Math.round(typed),
            field === "reps" ? 999 : field === "seconds" ? 7200 : 100_000,
          );
    if (value !== undefined) out[field] = value;
  }
  return out;
}

/** A new exercise's sets: last time's numbers, three at least, blank for one never done. */
function firstSets(last: readonly OwnSet[] | undefined): DraftSet[] {
  const before = (last ?? []).slice(0, OWN_SETS_MAX).map((s) => typedSet(s));
  while (before.length < 3) before.push({ ...(before.at(-1) ?? BLANK) });
  return before;
}

export const newDraft = (
  key: string,
  mode: OwnDraft["mode"],
  date: string,
  now: number,
): OwnDraft => ({
  key,
  mode,
  name: "",
  date,
  startedAt: mode === "now" ? now : null,
  timedOn: mode === "now" ? date : null,
  lastTick: null,
  rest: null,
  workoutKey: null,
  items: [],
  aside: [],
  known: false,
});

/**
 * The exercises of a workout done before, to do again: the sets it had, with the numbers of the
 * last time each exercise was done where the device knows them.
 */
export function itemsAgain(
  from: Pick<OwnWorkout, "exercises"> & { draft?: OwnDraft },
  bank: OwnBank | undefined,
): DraftItem[] {
  const known = new Map((bank?.exercises ?? []).map((e) => [e.id, e]));
  // One not at the host yet may hold an exercise only this device knows.
  const fresh = new Set(from.draft?.items.filter((i) => i.fresh).map((i) => i.id));
  return from.exercises.map((e) => {
    const last = known.get(e.exercise)?.last ?? [];
    return {
      id: e.exercise,
      fresh: fresh.has(e.exercise),
      name: e.name ?? known.get(e.exercise)?.name ?? "",
      measure: e.measure,
      sets: e.sets.map((s, i) => typedSet(last[i] ?? last.at(-1) ?? s)),
    };
  });
}

/** A workout the host has (started or set up elsewhere, or saved), as it is typed. */
export function itemsAsWritten(from: Pick<OwnWorkout, "exercises">): DraftItem[] {
  return from.exercises.map((e) => ({
    id: e.exercise,
    fresh: false,
    name: e.name ?? "",
    measure: e.measure,
    sets: e.sets.map((s) => typedSet(s, s.done === true)),
  }));
}

export type OwnAction =
  /** Pick an exercise, or take it off again. */
  | { type: "pick"; exercise: OwnPick }
  | { type: "addSet"; item: string }
  /** Takes the last set off. */
  | { type: "dropSet"; item: string }
  | { type: "edit"; item: string; set: number; field: OwnField; text: string }
  | { type: "tick"; item: string; set: number; now: number; rest: number }
  /** Moves an exercise to a place in the list, from 0. */
  | { type: "move"; item: string; to: number }
  | { type: "name"; name: string }
  | { type: "date"; date: string }
  | { type: "restLess"; seconds: number; now: number }
  | { type: "restOver" };

/** Applies one press or key press. Pure: the draft given is left as it was. */
export function ownReducer(draft: OwnDraft, action: OwnAction): OwnDraft {
  const change = (id: string, make: (item: DraftItem) => DraftItem): OwnDraft => ({
    ...draft,
    items: draft.items.map((i) => (i.id === id ? make(i) : i)),
  });
  switch (action.type) {
    case "pick": {
      const { exercise } = action;
      const on = draft.items.find((i) => i.id === exercise.id);
      if (on)
        return {
          ...draft,
          items: draft.items.filter((i) => i !== on),
          aside: [on, ...draft.aside.filter((i) => i.id !== on.id)],
        };
      if (draft.items.length >= OWN_EXERCISES_MAX) return draft;
      const before = draft.aside.find((i) => i.id === exercise.id);
      return {
        ...draft,
        items: [
          ...draft.items,
          before ?? {
            id: exercise.id,
            fresh: exercise.fresh === true,
            name: exercise.name,
            measure: exercise.measure,
            sets: firstSets(exercise.last),
          },
        ],
        aside: draft.aside.filter((i) => i !== before),
      };
    }
    case "addSet":
      return change(action.item, (i) =>
        i.sets.length >= OWN_SETS_MAX
          ? i
          : { ...i, sets: [...i.sets, { ...(i.sets.at(-1) ?? BLANK), done: false }] },
      );
    case "dropSet":
      return change(action.item, (i) =>
        i.sets.length > 1 ? { ...i, sets: i.sets.slice(0, -1) } : i,
      );
    case "edit":
      return change(action.item, (i) => {
        const was = i.sets[action.set]?.[action.field];
        if (was === undefined) return i;
        // A change flows down to the sets after it that said the same and aren't done.
        let flows = true;
        return {
          ...i,
          sets: i.sets.map((s, n) => {
            if (n < action.set) return s;
            if (n > action.set) flows &&= !s.done && s[action.field] === was;
            return flows ? { ...s, [action.field]: action.text } : s;
          }),
        };
      });
    case "tick": {
      const set = draft.items.find((i) => i.id === action.item)?.sets[action.set];
      if (!set) return draft;
      const done = !set.done;
      const next = change(action.item, (i) => ({
        ...i,
        sets: i.sets.map((s, n) => (n === action.set ? { ...s, done } : s)),
      }));
      return {
        ...next,
        ...(done ? { lastTick: action.now } : {}),
        rest: done ? { ends: action.now + action.rest * 1000, seconds: action.rest } : null,
      };
    }
    case "move": {
      const from = draft.items.findIndex((i) => i.id === action.item);
      const item = draft.items[from];
      const to = Math.max(0, Math.min(draft.items.length - 1, action.to));
      if (!item || from === to) return draft;
      const items = draft.items.filter((i) => i !== item);
      items.splice(to, 0, item);
      return { ...draft, items };
    }
    case "name":
      return { ...draft, name: action.name };
    case "date":
      return { ...draft, date: action.date };
    case "restLess": {
      if (!draft.rest) return draft;
      const ends = draft.rest.ends - action.seconds * 1000;
      return { ...draft, rest: ends > action.now ? { ...draft.rest, ends } : null };
    }
    case "restOver":
      return { ...draft, rest: null };
  }
}

/** Sets ticked, and sets in all. */
export function draftSets(draft: OwnDraft): { done: number; all: number } {
  const sets = draft.items.flatMap((i) => i.sets);
  return { done: sets.filter((s) => s.done).length, all: sets.length };
}

/** An exercise's name as two people would say the same one: case and spaces apart. */
const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** The picker's lists: what they did lately, and every exercise the words find, by name. */
export function pickerLists(bank: OwnBank | undefined, draft: OwnDraft, search: string) {
  // An exercise they have just made is in the list before the host has it, and is the same one
  // once it has.
  const fresh: OwnPick[] = [...draft.items, ...draft.aside].filter((i) => i.fresh);
  const known = (bank?.exercises ?? []).filter(
    (e) => !fresh.some((i) => plain(i.name) === plain(e.name)),
  );
  const all: OwnPick[] = [...known, ...fresh].sort((a, b) => a.name.localeCompare(b.name));
  const words = plain(search).split(" ").filter(Boolean);
  const found = words.length
    ? all.filter((e) => words.every((w) => plain(e.name).includes(w)))
    : all;
  const recent = known
    .filter((e) => e.lastDay)
    .sort(
      (a, b) => (b.lastDay ?? "").localeCompare(a.lastDay ?? "") || a.name.localeCompare(b.name),
    )
    .slice(0, 5);
  return {
    recent: words.length ? [] : (recent as OwnPick[]),
    found,
    /** The words name no exercise: it can be added as one of their own. */
    add: words.length > 0 && !all.some((e) => plain(e.name) === plain(search)),
  };
}

// --- In words -------------------------------------------------------------------------------------

const kilos = (n: number) => `${n} kg`;

/** A set in a few words: "5 at 67.5 kg", "10 reps", "0:45", "400 m in 1:50"; null with no number. */
export function ownSetWords(set: OwnSet, measure: Measure): string | null {
  if (measure === "weight_reps") {
    if (set.load) return set.reps ? `${set.reps} at ${kilos(set.load)}` : kilos(set.load);
    return set.reps ? plural(set.reps, "rep") : null;
  }
  if (measure === "reps") return set.reps ? plural(set.reps, "rep") : null;
  if (measure === "distance") {
    const time = set.seconds ? clockOf(set.seconds) : null;
    return set.metres ? [`${set.metres} m`, time].filter(Boolean).join(" in ") : time;
  }
  return set.seconds ? clockOf(set.seconds) : null;
}

/** An exercise's sets as one line: "3 sets, 5 at 65 kg". */
export function ownItemLine(sets: readonly OwnSet[], measure: Measure): string {
  const top = topSet(sets, measure);
  const words = top ? ownSetWords(top, measure) : null;
  return [plural(sets.length, "set"), words].filter(Boolean).join(", ");
}

const byWords = (by: number, measure: Measure) =>
  measure === "weight_reps"
    ? kilos(by)
    : measure === "reps"
      ? plural(by, "rep")
      : measure === "distance"
        ? `${by} m`
        : clockOf(by);

/** What a finished workout says of each exercise: its best set, and by how much it is a new best. */
export function doneRows(draft: OwnDraft, bank: OwnBank | undefined) {
  const best = new Map((bank?.exercises ?? []).map((e) => [e.id, e.best]));
  return draft.items.flatMap((i) => {
    const sets = i.sets.filter((s) => s.done).map((s) => setIn(s, i.measure));
    if (!sets.length) return [];
    const top = topSet(sets, i.measure);
    const by = bestBy(sets, best.get(i.id), i.measure);
    const line = (top && ownSetWords(top, i.measure)) ?? plural(sets.length, "set");
    return [{ id: i.id, name: i.name, line, up: by === null ? null : byWords(by, i.measure) }];
  });
}

/** How long it took: to now, or to the last set where it was left running for over an hour. */
export function minutesOf(draft: OwnDraft, now: number): number | null {
  if (draft.startedAt === null) return null;
  const left = draft.lastTick !== null && now - draft.lastTick > 3_600_000;
  const end = left ? (draft.lastTick ?? now) : now;
  return Math.min(1440, Math.max(1, Math.round((end - draft.startedAt) / 60_000)));
}

/** "Tuesday workout": the name of one nobody has named. */
export function ownDayName(date: string): string {
  const [day] = (formatDay(date, { weekday: "long", year: false }) ?? "").split(/[ ,]/);
  return day ? `${day} workout` : "Workout";
}

/** A day beside a workout: "Today", "Tomorrow", "Sat 30 Jan". */
export function ownDay(date: string | null, today: string): string {
  if (!date) return "";
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatDay(date, { weekday: "short", year: false }) ?? "";
}

// --- What waits to be sent ------------------------------------------------------------------------

/** One write waiting on the device, with the workout as typed where it is one. */
type Waiting =
  | { do: "save"; input: SaveIn; draft: OwnDraft }
  | { do: "delete"; key: string }
  | {
      do: "keep";
      input: OwnOperations["x.programs.workoutSave"]["input"];
      draft: OwnDraft;
    }
  | { do: "forget"; key: string }
  | { do: "goal"; perWeek: number };

/** The calls that send them. */
export type OwnSend = {
  [N in
    | "x.programs.ownSave"
    | "x.programs.ownDelete"
    | "x.programs.workoutSave"
    | "x.programs.workoutDelete"
    | "x.programs.goalSet"]: (input: OwnOperations[N]["input"]) => Promise<unknown>;
};

export interface OwnState {
  /** The device has been read: until then nothing is said to be empty. */
  ready: boolean;
  /** The workout under way or being set up: one at a time. */
  draft: OwnDraft | null;
  waiting: readonly KeptWrite<Waiting>[];
  /** The host's answers as last kept on the device. */
  training: OwnTraining | null;
  bank: OwnBank | null;
  /** The last thing done that can be taken back for a few seconds. */
  undo: { id: string; what: "set" | "deleted"; name: string; date: string } | null;
}

/** How long a delete, or a workout set for a day, waits on the device before it is sent. */
export const OWN_UNDO_MS = 6000;
/** How long after the last press a workout under way is sent. */
const SEND_AFTER_MS = 2000;

const memory = (): OutboxStorage => {
  const kept = new Map<string, string>();
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
};

export type OwnStore = ReturnType<typeof createOwnStore>;

/**
 * A person's own workouts on their device. Every press is stored before it is shown as kept;
 * `send` is swapped in by the screens (`sendWith`), so what is stale is read again after a save.
 */
export function createOwnStore(options: {
  kept?: OwnKept | undefined;
  send: OwnSend;
  now?: () => number;
  /** A new workout's key. */
  makeKey?: () => string;
}) {
  const storage = options.kept?.storage ?? memory();
  const base = options.kept?.key ?? "own";
  const now = options.now ?? Date.now;
  const makeKey = options.makeKey ?? (() => newKey(now()));
  let send = options.send;
  const listeners = new Set<() => void>();
  let state: OwnState = {
    ready: false,
    draft: null,
    waiting: [],
    training: null,
    bank: null,
    undo: null,
  };
  const set = (next: Partial<OwnState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };

  const outbox: Outbox<Waiting> = createOutbox<Waiting>({
    storage,
    key: `${base}.own.waiting`,
    send: ({ input }) => {
      switch (input.do) {
        case "save":
          return send["x.programs.ownSave"](input.input);
        case "delete":
          return send["x.programs.ownDelete"]({ key: input.key });
        case "keep":
          return send["x.programs.workoutSave"](input.input);
        case "forget":
          return send["x.programs.workoutDelete"]({ key: input.key });
        case "goal":
          return send["x.programs.goalSet"]({ perWeek: input.perWeek });
      }
    },
  });
  outbox.subscribe(() => set({ waiting: outbox.entries() }));

  // One store at a time, so the text on the device is always the latest press.
  let last: Promise<unknown> = Promise.resolve();
  const store = (name: string, value: unknown) => {
    last = last
      .then(() => storage.setItem(`${base}.own.${name}`, JSON.stringify(value)))
      // A full or closed device: the workout goes on in memory, and the next press tries again.
      .catch(() => undefined);
    return last;
  };
  const read = async <T>(
    name: string,
    holds: (value: Partial<T>) => boolean,
  ): Promise<T | null> => {
    try {
      const text = await storage.getItem(`${base}.own.${name}`);
      const found: unknown = text ? JSON.parse(text) : null;
      return found && typeof found === "object" && holds(found as Partial<T>) ? (found as T) : null;
    } catch {
      return null;
    }
  };
  const loaded = (async () => {
    const [draft, training, bank] = await Promise.all([
      read<OwnDraft>("draft", (d) => typeof d.key === "string" && Array.isArray(d.items)),
      read<OwnTraining>("training", (t) => Array.isArray(t.workouts) && Array.isArray(t.done)),
      read<OwnBank>("bank", (b) => Array.isArray(b.exercises)),
      outbox.ready(),
    ]);
    set({
      ready: true,
      // Anything pressed or answered while the device was being read is newer.
      draft: state.draft ?? draft,
      training: state.training ?? training,
      bank: state.bank ?? bank,
      waiting: outbox.entries(),
    });
  })();

  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  let undoTimer: ReturnType<typeof setTimeout> | undefined;
  /** What a delete took the place of on its way to the host, put back by Undo. */
  let before: Waiting | null = null;
  /** Sends what waits, unless the last thing done can still be taken back. */
  async function flush(): Promise<void> {
    await loaded;
    if (state.undo) return;
    await outbox.flush();
  }
  const quiet = () => undefined;

  /** Puts a write in the outbox in place of one for the same workout, refused or not. */
  async function queue(id: string, write: Waiting) {
    await loaded;
    if (outbox.entries().some((w) => w.id === id && w.refusal !== null)) await outbox.dismiss(id);
    await outbox.add(write.do, write, id);
  }

  const saveIn = (draft: OwnDraft, state: SaveIn["state"]): SaveIn => {
    const minutes = minutesOf(draft, now());
    return {
      key: draft.key,
      changedAt: now(),
      name: draft.name.trim() || ownDayName(draft.date),
      date: draft.date,
      state,
      ...(draft.startedAt !== null ? { startedAt: new Date(draft.startedAt).toISOString() } : {}),
      // One logged for a day gone by was not timed here.
      ...(state === "done" && minutes !== null && draft.timedOn === draft.date ? { minutes } : {}),
      ...(draft.workoutKey ? { workoutKey: draft.workoutKey } : {}),
      exercises: exercisesIn(draft, state === "done"),
    };
  };

  function setDraft(draft: OwnDraft | null) {
    set({ draft });
    void store("draft", draft);
  }

  /** The workout under way goes to the host a moment after the last press. */
  function sendSoon() {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(() => {
      const draft = state.draft;
      if (draft?.mode !== "now" || !draftSets(draft).done) return;
      void queue(`save.${draft.key}`, { do: "save", input: saveIn(draft, "started"), draft })
        .then(flush)
        .catch(quiet);
    }, SEND_AFTER_MS);
  }

  /** A press that can be taken back: it waits, then goes. */
  function undoable(undo: NonNullable<OwnState["undo"]>) {
    clearTimeout(undoTimer);
    set({ undo });
    undoTimer = setTimeout(() => {
      set({ undo: null });
      void flush().catch(quiet);
    }, OWN_UNDO_MS);
  }
  /** The next thing begins: what could be taken back is let go. */
  function settle() {
    clearTimeout(undoTimer);
    if (state.undo) set({ undo: null });
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    ready: () => loaded,
    /** A key for something new: a workout, an exercise of their own. */
    newKey: makeKey,
    sendWith(next: OwnSend) {
      send = next;
    },
    /** The host answered: kept for a time with no signal. */
    answered(name: "training" | "bank", value: OwnTraining | OwnBank) {
      if (state[name] === value) return;
      set({ [name]: value });
      void store(name, value);
    },
    /** Starts a workout, empty or with the exercises of another. */
    start(date: string, from?: { items: DraftItem[]; workoutKey: string | null; name?: string }) {
      const draft = newDraft(makeKey(), "now", date, now());
      setDraft({
        ...draft,
        items: from?.items ?? [],
        workoutKey: from?.workoutKey ?? null,
        name: from?.name ?? "",
      });
    },
    /** Sets one up for later. */
    plan(date: string) {
      setDraft(newDraft(makeKey(), "later", date, now()));
    },
    /** Opens one there already: started on another device or set for a day, or one that is kept. */
    open(from: OwnShown, mode: OwnDraft["mode"], date: string) {
      const session = from.record && "state" in from.record ? from.record : null;
      const started = session?.startedAt ? Date.parse(session.startedAt) : null;
      setDraft({
        ...newDraft(from.key, mode, from.date ?? date, now()),
        name: from.name,
        startedAt: mode === "now" ? (started ?? now()) : null,
        // Begun today, whatever day it was set for.
        ...(mode === "now" ? { timedOn: started ? (from.date ?? date) : date } : {}),
        ...(mode === "now" && !started ? { date } : {}),
        workoutKey: session?.workoutKey ?? null,
        // One still on its way to the host keeps what was typed: a new exercise is still new.
        items: from.draft?.items ?? itemsAsWritten(from),
        known: true,
      });
    },
    /** Opens one the host refused, as it was typed, to be put right. */
    reopen(draft: OwnDraft) {
      setDraft(draft);
    },
    act(action: OwnAction) {
      const draft = state.draft;
      if (!draft) return;
      const next = ownReducer(draft, action);
      if (next === draft) return;
      setDraft(next);
      if (next.mode === "now" && action.type !== "restLess" && action.type !== "restOver")
        sendSoon();
    },
    /** Leaves the workout as it is: nothing is kept of one never saved, and no set is logged. */
    async discard() {
      const draft = state.draft;
      clearTimeout(sendTimer);
      setDraft(null);
      if (draft?.mode === "now" && (draft.known || draft.lastTick !== null)) {
        // Part of it may be on the host: taken back. One set up before is taken off with it.
        await queue(`save.${draft.key}`, { do: "delete", key: draft.key });
        void flush().catch(quiet);
      }
    },
    /** Saves the workout as done, and keeps it to do again when asked. */
    async finish(keep: boolean) {
      const draft = state.draft;
      if (!draft || !draftSets(draft).done) return;
      clearTimeout(sendTimer);
      settle();
      const workoutKey = draft.workoutKey ?? (keep ? makeKey() : null);
      const done: OwnDraft = { ...draft, rest: null, workoutKey };
      const input = saveIn(done, "done");
      await queue(`save.${draft.key}`, { do: "save", input, draft: done });
      if (keep && workoutKey) {
        const kept = { ...done, name: input.name };
        await queue(`keep.${workoutKey}`, {
          do: "keep",
          input: {
            key: workoutKey,
            changedAt: input.changedAt,
            name: input.name,
            exercises: exercisesIn(kept, true).map((e) => ({
              ...e,
              sets: e.sets.map(({ done: _, ...s }) => s),
            })),
          },
          draft: kept,
        });
      }
      setDraft(null);
      void flush().catch(quiet);
    },
    /** Saves one set up for a day, or a kept one that was changed. */
    async savePlan() {
      const draft = state.draft;
      if (!draft?.items.length) return;
      settle();
      if (draft.mode === "keep") {
        const input = saveIn(draft, "planned");
        await queue(`keep.${draft.key}`, {
          do: "keep",
          input: {
            key: draft.key,
            changedAt: input.changedAt,
            name: input.name,
            exercises: input.exercises,
          },
          draft: { ...draft, name: input.name },
        });
        setDraft(null);
        void flush().catch(quiet);
        return;
      }
      const input = saveIn(draft, "planned");
      const id = `save.${draft.key}`;
      await queue(id, { do: "save", input, draft: { ...draft, name: input.name } });
      setDraft(null);
      // Changing one that was there is not taken back as a whole: only a new one is.
      if (draft.known) void flush().catch(quiet);
      else undoable({ id, what: "set", name: input.name, date: input.date });
    },
    /** Deletes a workout of theirs: a session (done or set for a day), or one kept to do again. */
    async remove(what: "session" | "workout", from: { key: string; name: string; date: string }) {
      settle();
      const id = `${what === "session" ? "save" : "keep"}.${from.key}`;
      await loaded;
      const replaced = outbox.entries().find((w) => w.id === id && w.refusal === null)?.input;
      await queue(id, { do: what === "session" ? "delete" : "forget", key: from.key });
      before = replaced ?? null;
      undoable({ id, what: "deleted", name: from.name, date: from.date });
    },
    async undo() {
      const undo = state.undo;
      if (!undo) return;
      const put = undo.what === "deleted" ? before : null;
      before = null;
      settle();
      await outbox.dismiss(undo.id);
      if (put) await queue(undo.id, put);
      void flush().catch(quiet);
    },
    /** Lets go of a write the host refused. */
    dismiss: (id: string) => outbox.dismiss(id),
    async goal(perWeek: number) {
      await queue("goal", { do: "goal", perWeek });
      void flush().catch(quiet);
    },
    flush,
  };
}

/** A draft's exercises as the host takes them; `doneOnly` leaves out what was not ticked. */
function exercisesIn(draft: OwnDraft, doneOnly: boolean): SaveIn["exercises"] {
  return draft.items.flatMap((i) => {
    const sets = i.sets
      .filter((s) => !doneOnly || s.done)
      .map((s) => ({ ...setIn(s, i.measure), ...(s.done ? { done: true } : {}) }));
    if (!sets.length) return [];
    return [
      {
        ...(i.fresh
          ? { own: { key: i.id, name: i.name.trim(), measure: i.measure } }
          : { exerciseId: i.id }),
        sets,
      },
    ];
  });
}

// --- What the screens show ------------------------------------------------------------------------

/** A workout as a row shows it, from the host or still waiting on the device. */
export interface OwnShown {
  key: string;
  name: string;
  /** The day it was done or is set for; for one kept, the day it was last done. */
  date: string | null;
  exercises: OwnWorkout["exercises"];
  minutes: number | null;
  /** As the host has it: null for one still on its way there. */
  record: OwnSession | OwnWorkout | null;
  /** As typed, for one still on its way. */
  draft?: OwnDraft;
}

const shownExercises = (draft: OwnDraft): OwnWorkout["exercises"] =>
  draft.items.map((i) => ({
    exercise: i.id,
    name: i.name,
    measure: i.measure,
    sets: i.sets.map((s) => ({ ...setIn(s, i.measure), ...(s.done ? { done: true } : {}) })),
  }));

/**
 * The host's answer with what still waits on the device put over it: a workout just finished,
 * set up, kept or deleted shows at once, with or without signal.
 */
export function ownView(state: OwnState, answer: OwnTraining | undefined) {
  const training = answer ?? state.training;
  if (!training) return null;
  const gone = new Set<string>();
  const saves = new Map<string, OwnShown & { state: SaveIn["state"] }>();
  const keeps = new Map<string, OwnShown>();
  const refused: { id: string; words: string; name: string; draft: OwnDraft | null }[] = [];
  let perWeek = training.goal.perWeek;
  for (const { id, input: w, refusal } of state.waiting) {
    if (refusal !== null) {
      const draft = "draft" in w ? w.draft : null;
      refused.push({ id, words: refusal, name: "input" in w ? w.input.name : "", draft });
      continue;
    }
    if (w.do === "goal") perWeek = w.perWeek;
    else if (w.do === "delete" || w.do === "forget") gone.add(id);
    else {
      const shown: OwnShown = {
        key: w.input.key,
        name: w.input.name,
        date: "date" in w.input ? w.input.date : null,
        exercises: shownExercises(w.draft),
        minutes: ("minutes" in w.input ? w.input.minutes : null) ?? null,
        record: null,
        draft: w.draft,
      };
      if (w.do === "save") saves.set(w.input.key, { ...shown, state: w.input.state });
      else keeps.set(w.input.key, shown);
    }
  }
  const sessions = [...training.open, ...training.done].flatMap((s) =>
    s.key && !gone.has(`save.${s.key}`) && !saves.has(s.key)
      ? [
          {
            key: s.key,
            name: s.name ?? "",
            date: s.date,
            exercises: s.exercises,
            minutes: s.minutes,
            record: s,
            state: s.state,
          },
        ]
      : [],
  );
  const all = [...saves.values(), ...sessions].filter((s) => s.key !== state.draft?.key);
  const newest = (a: { date: string | null }, b: { date: string | null }) =>
    (b.date ?? "").localeCompare(a.date ?? "");
  const done = all.filter((s) => s.state === "done").sort(newest);
  const lastOf = new Map<string, string>();
  for (const w of state.waiting) {
    if (w.refusal === null && w.input.do === "save" && w.input.input.state === "done") {
      const { workoutKey, date } = w.input.input;
      if (workoutKey) lastOf.set(workoutKey, date);
    }
  }
  const workouts: OwnShown[] = [
    ...[...keeps.values()].map((k) => {
      const was = training.workouts.find((w) => w.key === k.key);
      return { ...k, date: lastOf.get(k.key) ?? was?.lastDone ?? null };
    }),
    ...training.workouts.flatMap((w) =>
      w.key && !gone.has(`keep.${w.key}`) && !keeps.has(w.key)
        ? [
            {
              key: w.key,
              name: w.name ?? "",
              date: lastOf.get(w.key) ?? w.lastDone,
              exercises: w.exercises,
              minutes: null,
              record: w,
            },
          ]
        : [],
    ),
  ];
  // Finished here and not yet at the host: this week's count takes them in at once.
  const monday = mondayOf(training.today);
  const more = [...saves.values()].filter(
    (s) =>
      s.state === "done" &&
      s.date !== null &&
      s.date >= monday &&
      s.date <= training.today &&
      !training.done.some((d) => d.key === s.key),
  ).length;
  const thisWeek = training.goal.thisWeek + more;
  const metBefore = training.goal.thisWeek >= training.goal.perWeek;
  const metNow = thisWeek >= perWeek;
  return {
    today: training.today,
    allowed: training.allowed,
    ownExercises: training.ownExercises,
    goal: {
      perWeek,
      thisWeek,
      weeksInARow: training.goal.weeksInARow + (metNow ? 1 : 0) - (metBefore ? 1 : 0),
    },
    /** Started on another device and not finished. */
    started: all.filter((s) => s.state === "started"),
    /** Set for today or later, the soonest first. */
    planned: all
      .filter((s) => s.state === "planned" && (s.date ?? "") >= training.today)
      .sort((a, b) => newest(b, a)),
    doneToday: done.filter((s) => s.date === training.today),
    workouts,
    /** To do again, newest first: the kept ones, and those done that were not kept. */
    again: [
      ...workouts.map((w) => ({ ...w, workoutKey: w.key as string | null })),
      ...done
        .filter((d) => {
          const from = d.record && "workoutKey" in d.record ? d.record.workoutKey : null;
          return !workouts.some((w) => w.key === from || w.name === d.name);
        })
        .map((d) => ({ ...d, workoutKey: null as string | null })),
    ].sort(newest),
    refused,
  };
}
export type OwnView = NonNullable<ReturnType<typeof ownView>>;

/** Today by the device's own clock (YYYY-MM-DD): for when the gym's day can't be read. */
export function deviceDay(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Whether an error says the host could not be reached: what the device keeps is shown then. */
export const outOfReach = (error: unknown): boolean =>
  (error as { name?: unknown } | null)?.name === "NetworkError";
