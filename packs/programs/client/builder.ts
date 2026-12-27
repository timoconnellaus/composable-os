// The designed builder's reading of a layout (stage 96, step 11): what its contents column, its
// document, its side panel, the weeks overview, the history and the assign sheet show, as plain
// data a block draws. No markup and no rules: what a layout may hold is the host's schema (its
// faults come back by path, `faultsOf`), and the editing is `layoutEdits`.
import { addDays, formatDay, plural, weekOf } from "@composable-os/client";
import type { Block, Item, Layout, Level, Prescription, SetTarget } from "../layout.ts";
import { t } from "../messages/en.ts";

/** Where a part of the layout is: indexes from the week down (as `At` in the entry). */
interface Place {
  week: number;
  session?: number;
  block?: number;
  item?: number;
  level?: number;
  everyone?: boolean;
  exercise?: number;
  set?: number;
}

/** The bank's exercises a builder knows, by id: their names (and how each is measured). */
export type BankNames = ReadonlyMap<
  string,
  { name: string; measure?: string | null; equipment?: string }
>;

const DAY_KEYS = [
  "gym.programs.monday",
  "gym.programs.tuesday",
  "gym.programs.wednesday",
  "gym.programs.thursday",
  "gym.programs.friday",
  "gym.programs.saturday",
  "gym.programs.sunday",
];
const DAY_SHORT_KEYS = [
  "gym.programs.mondayShort",
  "gym.programs.tuesdayShort",
  "gym.programs.wednesdayShort",
  "gym.programs.thursdayShort",
  "gym.programs.fridayShort",
  "gym.programs.saturdayShort",
  "gym.programs.sundayShort",
];

/** A session's day by name: `Monday` (or its first three letters); none for a numbered session. */
export function dayName(day: number | undefined, short = false): string {
  const key = day ? (short ? DAY_SHORT_KEYS : DAY_KEYS)[day - 1] : undefined;
  return key ? t(key) : "";
}

/** A session by its day when it has one, else by its number: `Mon` or `Session 2`. */
function sessionWord(session: { day?: number }, index: number, short = false): string {
  return session.day ? dayName(session.day, short) : t("gym.programs.sessionN", { n: index + 1 });
}

// --- Sets as the builder words them --------------------------------------------------------------

/** Seconds of rest as a clock reads them: 90 is `1:30`, 180 is `3:00`. */
export function restText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** What one set asks for, without its load, tempo or rest: `5`, `6–8`, `30 s`, `8 s hold`. */
export function setTarget(set: SetTarget): string {
  if (set.kind === "reps") return set.repsMax ? `${set.reps}–${set.repsMax}` : String(set.reps);
  if (set.kind === "time") return t("gym.programs.secondsShort", { seconds: set.seconds });
  if (set.kind === "distance") return t("gym.programs.metres", { metres: set.metres });
  if (set.kind === "max") return t("gym.programs.max");
  return set.holds && set.holds > 1
    ? t("gym.programs.holdsHold", { holds: set.holds, seconds: set.seconds })
    : t("gym.programs.secondsHold", { seconds: set.seconds });
}

function setWords(set: SetTarget): string {
  const parts = [
    set.load
      ? t("gym.programs.atLoad", { target: setTarget(set), load: set.load })
      : set.percent
        ? t("gym.programs.atPercent", { target: setTarget(set), percent: set.percent })
        : setTarget(set),
  ];
  if (set.kind === "reps" && set.tempo)
    parts.push(t("gym.programs.tempoWords", { tempo: set.tempo }));
  if (set.rest) parts.push(t("gym.programs.restWords", { rest: restText(set.rest) }));
  return parts.join(" · ");
}

/** Runs of the same set: three of one, then two of another. */
function runsOf(sets: readonly SetTarget[]): { set: SetTarget; count: number }[] {
  const runs: { set: SetTarget; count: number; key: string }[] = [];
  for (const set of sets) {
    const key = JSON.stringify(set);
    const last = runs.at(-1);
    if (last?.key === key) last.count += 1;
    else runs.push({ set, count: 1, key });
  }
  return runs;
}

/**
 * A prescription's sets as a row of the document reads them: `4 × 5 at 70 kg · tempo 31X1 · rest
 * 3:00`; sets that differ, one run after another. None: `No sets`.
 */
export function setFacts(sets: readonly SetTarget[]): string {
  if (!sets.length) return t("gym.programs.noSets");
  return runsOf(sets)
    .map((r) => (r.count > 1 ? `${r.count} × ${setWords(r.set)}` : setWords(r.set)))
    .join(t("gym.programs.thenJoin"));
}

/** Whether every set is the same: the panel then shows one line for them all. */
export function sameSets(sets: readonly SetTarget[]): boolean {
  return runsOf(sets).length <= 1;
}

/** One value of a set line: its label, what it shows, its unit and whether it is a whole number. */
export interface SetCellData {
  key: "sets" | "reps" | "seconds" | "holds" | "load" | "tempo" | "rest";
  label: string;
  value: string;
  unit?: string;
  whole: boolean;
}

/**
 * The cells of one set line: how many sets (when one line stands for them all), what each asks for,
 * its load, tempo and rest. An empty value is one not given.
 */
export function setCells(set: SetTarget, count?: number): SetCellData[] {
  const cells: SetCellData[] = [];
  if (count !== undefined)
    cells.push({ key: "sets", label: "Sets", value: String(count), whole: true });
  if (set.kind === "reps")
    cells.push({
      key: "reps",
      label: t("gym.programs.reps"),
      value: set.repsMax ? `${set.reps}–${set.repsMax}` : String(set.reps),
      whole: true,
    });
  else if (set.kind === "time" || set.kind === "hold")
    cells.push({
      key: "seconds",
      label: set.kind === "hold" ? t("gym.programs.hold") : t("gym.programs.time"),
      value: String(set.seconds),
      unit: "s",
      whole: true,
    });
  if (set.kind === "hold")
    cells.push({
      key: "holds",
      label: t("gym.programs.holds"),
      value: set.holds ? String(set.holds) : "",
      whole: true,
    });
  cells.push({
    key: "load",
    label: t("gym.programs.load"),
    value: set.load ? String(set.load) : "",
    unit: "kg",
    whole: false,
  });
  if (set.kind === "reps")
    cells.push({
      key: "tempo",
      label: t("gym.programs.tempo"),
      value: set.tempo ?? "",
      whole: false,
    });
  cells.push({
    key: "rest",
    label: t("gym.programs.rest"),
    value: set.rest ? restText(set.rest) : "",
    whole: false,
  });
  return cells;
}

/** What a cell's words mean for its set, or why they cannot be read. */
export type CellReading =
  | { ok: true; count?: number; values: Record<string, number | string | undefined> }
  | { ok: false; message: string };

const WHOLE = /^\d+$/;

/**
 * Reads what was typed in a cell: `5` or `6–8` reps, a load in kilos, a tempo of four, a rest of
 * `90` seconds or `1:30`. Empty clears what may be left out. The host still checks the layout.
 */
export function readCell(key: SetCellData["key"], text: string): CellReading {
  const said = text.trim().replace(/\s+/g, "");
  if (key === "sets") {
    const n = Number(said);
    return WHOLE.test(said) && n >= 1 && n <= 12
      ? { ok: true, count: n, values: {} }
      : { ok: false, message: t("gym.programs.setsIsANumberFrom1") };
  }
  if (key === "reps") {
    const range = /^(\d+)[–-](\d+)$/.exec(said);
    if (range) return { ok: true, values: { reps: Number(range[1]), repsMax: Number(range[2]) } };
    if (WHOLE.test(said) && Number(said) >= 1)
      return { ok: true, values: { reps: Number(said), repsMax: undefined } };
    return { ok: false, message: t("gym.programs.repsError") };
  }
  if (key === "seconds") {
    const s = secondsFrom(said);
    return s && s >= 1
      ? { ok: true, values: { seconds: s } }
      : { ok: false, message: t("gym.programs.timeIsANumberOfSeconds") };
  }
  if (key === "holds") {
    if (!said) return { ok: true, values: { holds: undefined } };
    return WHOLE.test(said) && Number(said) >= 2
      ? { ok: true, values: { holds: Number(said) } }
      : { ok: false, message: t("gym.programs.holdsIsANumberFrom2") };
  }
  if (key === "load") {
    if (!said) return { ok: true, values: { load: undefined } };
    const n = Number(said.replace(",", ".").replace(/kg$/i, ""));
    return Number.isFinite(n) && n >= 0
      ? { ok: true, values: { load: n } }
      : { ok: false, message: t("gym.programs.loadIsANumberOfKilos") };
  }
  if (key === "tempo") {
    if (!said) return { ok: true, values: { tempo: undefined } };
    return /^[0-9Xx]{4}$/.test(said)
      ? { ok: true, values: { tempo: said.toUpperCase() } }
      : { ok: false, message: t("gym.programs.tempoIsFourNumbersOrX") };
  }
  if (!said) return { ok: true, values: { rest: undefined } };
  const s = secondsFrom(said);
  return s !== undefined
    ? { ok: true, values: { rest: s } }
    : { ok: false, message: t("gym.programs.restIsSecondsOrMinutes90") };
}

function secondsFrom(t: string): number | undefined {
  const clock = /^(\d+):(\d{2})$/.exec(t);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  return WHOLE.test(t) ? Number(t) : undefined;
}

// --- An exercise's set table ------------------------------------------------------------------------

/** A column of an exercise's set table. */
export type SetColumn = "reps" | "time" | "hold" | "holds" | "percent" | "load" | "tempo" | "rest";

const COLUMNS: SetColumn[] = ["reps", "time", "hold", "holds", "percent", "load", "tempo", "rest"];

/** Whether a block is done in rounds: its exercises then have one target a round, and no count. */
export function inRounds(block: Pick<Block, "rounds" | "roundsText">): boolean {
  return Boolean((block.rounds && block.rounds > 1) || block.roundsText);
}

function uses(set: SetTarget, column: SetColumn): boolean {
  if (column === "reps" || column === "time" || column === "hold") return set.kind === column;
  if (column === "holds") return set.kind === "hold" && Boolean(set.holds);
  if (column === "tempo") return set.kind === "reps" && Boolean(set.tempo);
  return Boolean(set[column]);
}

/**
 * The columns an exercise's set table shows: only what its sets use (Reps, Load, Tempo, Hold,
 * Rest), and those the coach asked for and has not filled in yet (`asked`). A column a kind of set
 * cannot have (a tempo on a hold) is never shown.
 */
export function setColumns(
  sets: readonly SetTarget[],
  asked: readonly SetColumn[] = [],
  narrow = false,
): { key: SetColumn; label: string }[] {
  const kinds = new Set(sets.map((set) => set.kind));
  const may = (column: SetColumn) =>
    column === "tempo" ? kinds.has("reps") : column === "holds" ? kinds.has("hold") : true;
  const shown = COLUMNS.filter(
    (column) => sets.some((set) => uses(set, column)) || (asked.includes(column) && may(column)),
  );
  const kilos = shown.includes("load");
  return shown.map((key) => ({
    key,
    label:
      key === "percent"
        ? t(
            narrow
              ? "gym.programs.percentShort"
              : kilos
                ? "gym.programs.percentOf1rm"
                : "gym.programs.loadPercentOf1rm",
          )
        : t(`gym.programs.${key}`),
  }));
}

/** The columns a coach may add to an exercise's table: those its sets may have and do not show. */
export function columnsToAdd(
  sets: readonly SetTarget[],
  shown: readonly SetColumn[],
): { key: SetColumn; label: string }[] {
  const kinds = new Set(sets.map((set) => set.kind));
  const offered: SetColumn[] = [
    "load",
    "percent",
    ...(kinds.has("reps") ? ["tempo" as const] : []),
    "rest",
  ];
  return offered
    .filter((key) => !shown.includes(key))
    .map((key) => ({ key, label: t(`gym.programs.add.${key}`) }));
}

/** What a set shows in a column: `5`, `6–8`, `0:08`, `60%`, `10 kg`, `31X1`, `2:00`; empty: none. */
export function columnValue(set: SetTarget, column: SetColumn): string {
  if (column === "reps")
    return set.kind === "reps"
      ? set.repsMax
        ? `${set.reps}–${set.repsMax}`
        : String(set.reps)
      : "";
  if (column === "time" || column === "hold")
    return set.kind === column ? restText(set.seconds) : "";
  if (column === "holds") return set.kind === "hold" && set.holds ? String(set.holds) : "";
  if (column === "percent") return set.percent ? `${set.percent}%` : "";
  if (column === "load") return set.load ? t("gym.programs.loadKg", { load: set.load }) : "";
  if (column === "tempo") return set.kind === "reps" ? (set.tempo ?? "") : "";
  return set.rest ? restText(set.rest) : "";
}

/**
 * Reads what was typed in a column's cell, as `readCell` does: `5` or `6–8` reps, a hold or a time
 * as `8` seconds or `0:08`, `60` or `60%` of a one-rep max, `10` or `10 kg`, a tempo of four, a
 * rest of `90` or `1:30`. Empty clears what may be left out.
 */
export function readColumn(column: SetColumn, text: string): CellReading {
  if (column === "time" || column === "hold") return readCell("seconds", text);
  if (column === "percent") {
    const said = text.trim().replace(/\s+/g, "").replace(/%$/, "").replace(",", ".");
    if (!said) return { ok: true, values: { percent: undefined } };
    const n = Number(said);
    return Number.isFinite(n) && n >= 30 && n <= 110
      ? { ok: true, values: { percent: n } }
      : { ok: false, message: t("gym.programs.percentIsFrom30To110") };
  }
  return readCell(column, text);
}

/** The first value a column takes when a coach adds it: a load of 20 kg, 70%, tempo 30X1, 1:30. */
export function columnStart(column: SetColumn): Record<string, number | string> {
  if (column === "load") return { load: 20 };
  if (column === "percent") return { percent: 70 };
  if (column === "tempo") return { tempo: "30X1" };
  if (column === "rest") return { rest: 90 };
  return {};
}

// --- Copying to other weeks -------------------------------------------------------------------------

/** How a copy moves on each week (as `CopyRule` in the entry). */
type Rule = { kind: "same" } | { kind: "percent" | "load" | "reps" | "seconds"; step: number };

/**
 * The rules a coach may copy an item with: the same every week, and a step for each number its
 * sets have (a percentage of a one-rep max, kilograms, reps, seconds).
 */
export function copyRulesOf(
  item: Item,
): { id: string; rule: Rule; label: string; aWeek: string }[] {
  const sets = prescriptionsOf(item).flatMap((x) => x.p.sets);
  const rules: { id: string; rule: Rule }[] = [{ id: "same", rule: { kind: "same" } }];
  if (sets.some((set) => set.percent))
    rules.push({ id: "percent", rule: { kind: "percent", step: 2.5 } });
  if (sets.some((set) => set.load)) rules.push({ id: "load", rule: { kind: "load", step: 2.5 } });
  if (sets.some((set) => set.kind === "reps"))
    rules.push({ id: "reps", rule: { kind: "reps", step: 1 } });
  if (sets.some((set) => set.kind === "time" || set.kind === "hold"))
    rules.push({ id: "seconds", rule: { kind: "seconds", step: 5 } });
  return rules.map((r) => ({
    ...r,
    label: t(`gym.programs.rule.${r.id}`),
    aWeek: t(`gym.programs.ruleAWeek.${r.id}`),
  }));
}

/** Some sets on one line, as a copy's preview reads them: `5 at 62.5%, 67.5%, 72.5%, 72.5%`. */
export function previewLine(sets: readonly SetTarget[]): string {
  const first = sets[0];
  if (!first) return t("gym.programs.noSets");
  const target = cellTarget(first);
  const loads = sets.map((set) =>
    set.percent ? `${set.percent}%` : set.load ? `${set.load} kg` : "",
  );
  const oneTarget = sets.every((set) => cellTarget(set) === target);
  if (oneTarget && loads.every(Boolean) && new Set(loads).size > 1)
    return t("gym.programs.targetAtLoads", { target, loads: loads.join(", ") });
  return runsOf(sets.map(({ rest: _rest, ...set }) => set as SetTarget))
    .map((r) => {
      const load = r.set.percent ? `${r.set.percent}%` : r.set.load ? `${r.set.load} kg` : "";
      const what = load
        ? t("gym.programs.targetAtLoads", { target: cellTarget(r.set), loads: load })
        : cellTarget(r.set);
      return r.count > 1 ? `${r.count} × ${what}` : what;
    })
    .join(", ");
}

/** The weeks a copy may go to, in their phases (a week's label), as its panel lists them. */
export function weeksByPhase(
  layout: Layout,
  weeks: readonly number[],
): { id: string; phase: string; weeks: { week: number; label: string }[] }[] {
  const groups: { id: string; phase: string; weeks: { week: number; label: string }[] }[] = [];
  let before = -2;
  for (const w of weeks) {
    const phase = layout.weeks[w]?.label?.trim() ?? "";
    const last = groups.at(-1);
    // One phase is weeks next to each other with one label.
    if (last && last.phase === phase && sameRun(layout, before, w))
      last.weeks.push({ week: w, label: String(w + 1) });
    else groups.push({ id: `phase-${w}`, phase, weeks: [{ week: w, label: String(w + 1) }] });
    before = w;
  }
  return groups;
}

function sameRun(layout: Layout, from: number, to: number): boolean {
  const label = layout.weeks[to]?.label?.trim() ?? "";
  for (let w = from; w <= to; w += 1)
    if ((layout.weeks[w]?.label?.trim() ?? "") !== label) return false;
  return from >= 0;
}

/** "Copy to 2 weeks", "Copy to 1 week". */
export function copyToWords(count: number): string {
  return t("gym.programs.copyToCount", { weeks: plural(count, "week") });
}

// --- Where things are -----------------------------------------------------------------------------

/** The place a host's fault names (`weeks.0.sessions.1.blocks.0.items.2.levels.0…`). */
export function placeOfPath(path: string): Place | null {
  const parts = path.split(".");
  if (parts[0] !== "weeks" || parts[1] === undefined) return null;
  const at: Place = { week: Number(parts[1]) };
  const keys: Record<string, keyof Place> = {
    sessions: "session",
    blocks: "block",
    items: "item",
    levels: "level",
    exercises: "exercise",
    sets: "set",
  };
  for (let i = 2; i < parts.length - 1; i += 1) {
    const key = keys[parts[i] ?? ""];
    const n = Number(parts[i + 1]);
    if (key && Number.isInteger(n)) {
      (at as unknown as Record<string, number>)[key] = n;
      i += 1;
    } else if (parts[i] === "exercise") at.exercise = 0;
  }
  return at;
}

/** Where a part is, as a person says it: `Week 1, Mon C2`. */
export function placeWords(layout: Layout, at: Place): string {
  const words = [t("gym.programs.weekN", { n: at.week + 1 })];
  const session =
    at.session !== undefined ? layout.weeks[at.week]?.sessions[at.session] : undefined;
  if (!session) return words[0] ?? "";
  const block = at.block !== undefined ? session.blocks[at.block] : undefined;
  const item = block && at.item !== undefined ? block.items[at.item] : undefined;
  const label = item?.label ?? block?.label;
  return `${words[0]}, ${sessionWord(session, at.session ?? 0, true)}${label ? ` ${label}` : ""}`;
}

/** A session's place in the program: `Base · Week 1 · Monday` (a week's label is its phase). */
export function sessionWhen(layout: Layout, week: number, session: number): string {
  const w = layout.weeks[week];
  const s = w?.sessions[session];
  return [
    w?.label?.trim(),
    t("gym.programs.weekN", { n: week + 1 }),
    s ? sessionWord(s, session) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A session as a picker lists it: `Week 1 · Monday · Push and planche`. */
export function sessionChoice(
  layout: Layout,
  week: number,
  session: number,
  withWeek = true,
): string {
  const s = layout.weeks[week]?.sessions[session];
  if (!s) return "";
  return [withWeek ? t("gym.programs.weekN", { n: week + 1 }) : "", sessionWord(s, session), s.name]
    .filter(Boolean)
    .join(" · ");
}

// --- The contents column --------------------------------------------------------------------------

export interface ContentsEntry {
  id: string;
  title: string;
  detail?: string;
  level: "top" | "inner";
  state: "open" | "current" | "rest";
  week: number;
  session?: number;
}

/**
 * The contents down the builder's left: the weeks in their phases (a week's label; weeks next to
 * each other with one label are one phase), the open week's sessions under it, the one shown
 * current.
 */
export function contentsOf(
  layout: Layout,
  open: { week: number; session?: number },
): { id: string; label: string; rows: ContentsEntry[] }[] {
  const groups: { id: string; label: string; rows: ContentsEntry[] }[] = [];
  layout.weeks.forEach((week, w) => {
    const label = week.label?.trim() || "Weeks";
    let group = groups.at(-1);
    if (!group || group.label !== label) {
      group = { id: `phase-${w}`, label, rows: [] };
      groups.push(group);
    }
    const isOpen = w === open.week;
    group.rows.push({
      id: `week-${w}`,
      title: t("gym.programs.weekN", { n: w + 1 }),
      level: "top",
      state: isOpen ? "open" : "rest",
      week: w,
    });
    if (!isOpen) return;
    week.sessions.forEach((session, s) => {
      group?.rows.push({
        id: `week-${w}-session-${s}`,
        title: session.name ?? t("gym.programs.sessionN", { n: s + 1 }),
        detail: dayName(session.day),
        level: "inner",
        state: s === (open.session ?? 0) ? "current" : "rest",
        week: w,
        session: s,
      });
    });
  });
  return groups;
}

// --- The document's rows --------------------------------------------------------------------------

const quoted = (text: string) => `“${text}”`;

/** An exercise's name, or what was written for one the bank does not have. */
export function exerciseName(p: Prescription, names: BankNames | null): string {
  const found = names?.get(p.exercise)?.name;
  if (found) return found;
  if (!names) return "";
  return p.rx ? quoted(p.rx) : t("gym.programs.notInTheExerciseBank");
}

/** Whether a prescription names an exercise the bank does not have (known once the bank is read). */
export function notInBank(p: Prescription, names: BankNames | null): boolean {
  return Boolean(names) && !names?.has(p.exercise);
}

function exercisesTitle(list: readonly Prescription[], names: BankNames | null, join: string) {
  return list.map((p) => exerciseName(p, names)).join(join);
}

function levelTitle(level: Level, names: BankNames | null): string {
  return exercisesTitle(
    levelExercises(level),
    names,
    level.mode === "alternatives" ? " or " : " then ",
  );
}

function levelExercises(level: Level): Prescription[] {
  return level.mode === "one" ? [level.exercise] : level.exercises;
}

/** Every prescription of an item, with where it is under the item. */
export function prescriptionsOf(item: Item): { p: Prescription; at: Omit<Place, "week"> }[] {
  // A progression's exercises are its levels', each person's own: none is in the layout.
  if (item.kind === "progression") return [];
  if (item.kind === "all") return item.exercises.map((p, exercise) => ({ p, at: { exercise } }));
  return [
    ...(item.exercises ?? []).map((p, exercise) => ({ p, at: { everyone: true, exercise } })),
    ...item.levels.flatMap((level, l) =>
      levelExercises(level).map((p, exercise) => ({ p, at: { level: l, exercise } })),
    ),
  ];
}

export interface RowData {
  label: string;
  title: string;
  tag?: string;
  facts?: string;
  tone: "plain" | "check";
  note?: string;
  noteFor?: string;
  under: { id: string; label: string; title: string; facts: string }[];
}

/** An item as a row of the document reads: its label, name, sets, levels under it and its note. */
export function itemRow(
  item: Item,
  names: BankNames | null,
  faults: readonly string[] = [],
): RowData {
  const all = prescriptionsOf(item).map((x) => x.p);
  const missing = all.some((p) => notInBank(p, names));
  const note = item.notes?.[0];
  const firstNote = note
    ? {
        note: note.text,
        noteFor: note.members ? t("gym.programs.members") : t("gym.programs.coaches"),
      }
    : all.length === 1 && all[0]?.note
      ? { note: all[0].note, noteFor: t("gym.programs.members") }
      : {};
  if (item.kind === "all") {
    const one = item.exercises.length === 1 ? item.exercises[0] : undefined;
    return {
      label: item.label,
      title: item.name || exercisesTitle(item.exercises, names, " + "),
      ...(one
        ? {
            facts: notInBank(one, names)
              ? t("gym.programs.notInTheExerciseBank")
              : setFacts(one.sets),
          }
        : faults.length
          ? { facts: faults[0] }
          : {}),
      ...(faults.length && one
        ? { facts: one.sets.length ? faults[0] : t("gym.programs.noSets") }
        : {}),
      tone: missing || faults.length ? "check" : "plain",
      ...firstNote,
      under: one
        ? []
        : item.exercises.map((p, i) => ({
            id: `e${i}`,
            label: "",
            title: exerciseName(p, names),
            facts: setFacts(p.sets),
          })),
    };
  }
  if (item.kind === "progression") {
    const levels = [...item.levels].sort((a, b) => a.level - b.level);
    return {
      label: item.label,
      title: item.name || t("gym.programs.progression"),
      tag: t("gym.programs.levelsFromTo", { from: item.from, to: item.to }),
      ...(faults.length ? { facts: faults[0] } : {}),
      tone: faults.length ? "check" : "plain",
      ...firstNote,
      under: levels.map((level) => ({
        id: `l${level.level}`,
        label: `L${level.level}`,
        title: level.rx ?? "",
        facts: setFacts(level.sets),
      })),
    };
  }
  const levels = [...item.levels].sort((a, b) => a.level - b.level);
  return {
    label: item.label,
    title: item.name || (levels[0] ? levelTitle(levels[0], names) : ""),
    tag: plural(item.levels.length, "level"),
    ...(faults.length ? { facts: faults[0] } : {}),
    tone: missing || faults.length ? "check" : "plain",
    ...firstNote,
    under: [
      ...(item.exercises ?? []).map((p, i) => ({
        id: `all${i}`,
        label: t("gym.programs.all"),
        title: exerciseName(p, names),
        facts: setFacts(p.sets),
      })),
      ...levels.map((level) => ({
        id: `l${level.level}`,
        label: `L${level.level}`,
        title: levelTitle(level, names),
        facts: setFacts(levelExercises(level)[0]?.sets ?? []),
      })),
    ],
  };
}

/** A block's rounds as its group says them: `3 rounds`, or as the coach wrote them. */
export function roundsWords(block: { rounds?: number; roundsText?: string }): string {
  if (block.roundsText) return block.roundsText;
  return block.rounds && block.rounds > 1 ? plural(block.rounds, "round") : "";
}

// --- To check -------------------------------------------------------------------------------------

export interface CheckData {
  id: string;
  where: string;
  problem: string;
  action: string;
  at: Place;
}

/**
 * What the working copy still needs: each exercise the bank does not have (once the bank is read),
 * and each fault the host gave the last save, where it is.
 */
export function toCheckOf(
  layout: Layout,
  names: BankNames | null,
  faults: ReadonlyMap<string, string>,
): CheckData[] {
  const out: CheckData[] = [];
  // The host's faults first: they keep the last change from being saved.
  for (const [path, message] of faults) {
    const at = placeOfPath(path) ?? { week: 0 };
    const item =
      layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[
        at.item ?? -1
      ];
    // A prescription with no sets is said with its exercise, and its action is to add them.
    const p = item && /\.sets$/.test(path) ? prescriptionsOf(item)[0]?.p : undefined;
    out.push({
      id: `fault-${path}`,
      where: placeWords(layout, at),
      problem:
        p && !p.sets.length
          ? t("gym.programs.hasNoSets", { name: exerciseName(p, names) })
          : message,
      action:
        p && !p.sets.length
          ? t("gym.programs.addSets")
          : at.item !== undefined
            ? t("gym.programs.open")
            : "",
      at,
    });
  }
  if (!names) return out;
  // An exercise not in the bank is one line however many weeks it is in: the same item, the
  // same words, in the weeks it is written in.
  const missing = new Map<string, { weeks: number[]; at: Place; rx?: string }>();
  for (const [w, week] of layout.weeks.entries())
    for (const [s, session] of week.sessions.entries())
      for (const [b, block] of session.blocks.entries())
        for (const [i, item] of block.items.entries())
          for (const { p } of prescriptionsOf(item)) {
            if (!notInBank(p, names)) continue;
            const key = `${s}|${block.label}|${item.label}|${p.exercise}|${p.rx ?? ""}`;
            const found = missing.get(key);
            if (found) found.weeks.push(w);
            else
              missing.set(key, {
                weeks: [w],
                at: { week: w, session: s, block: b, item: i },
                ...(p.rx ? { rx: p.rx } : {}),
              });
          }
  for (const [key, m] of missing) {
    const where = placeWords(layout, m.at);
    const words = weeksWords(m.weeks);
    out.push({
      id: `bank-${key}`,
      where:
        m.weeks.length > 1
          ? where.replace(/^Week \d+/, words.charAt(0).toUpperCase() + words.slice(1))
          : where,
      problem: t("gym.programs.isNotInTheBank", {
        name: m.rx ? quoted(m.rx) : t("gym.programs.anExercise"),
      }),
      action: t("gym.programs.chooseAnExercise"),
      at: m.at,
    });
  }
  return out;
}

// --- Other weeks ----------------------------------------------------------------------------------

function sameItemIn(layout: Layout, week: number, at: Place): Item | undefined {
  const here = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  const item = here?.items[at.item ?? -1];
  if (!here || !item) return undefined;
  const block = layout.weeks[week]?.sessions[at.session ?? -1]?.blocks.find(
    (b) => b.label === here.label,
  );
  return block?.items.find((i) => i.label === item.label);
}

/** "weeks 2 and 3", "week 4", "weeks 2 to 6". */
export function weeksWords(weeks: readonly number[]): string {
  const n = weeks.map((w) => w + 1);
  if (n.length === 1) return t("gym.programs.weekLower", { n: n[0] });
  const run = n.every((v, i) => i === 0 || v === (n[i - 1] ?? 0) + 1);
  if (run && n.length > 2) return t("gym.programs.weeksTo", { first: n[0], last: n.at(-1) });
  return t("gym.programs.weeksAnd", { first: n.slice(0, -1).join(", "), last: n.at(-1) });
}

/**
 * The item in the weeks after its own: those it is the same in, and those it may be copied to
 * (a later week with the session; its block is made there when it has none).
 */
export function otherWeeksOf(
  layout: Layout,
  at: Place,
): { same: number[]; later: number[]; text: string; copy: string } {
  const item =
    layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[at.item ?? -1];
  const later: number[] = [];
  const same: number[] = [];
  for (let w = at.week + 1; w < layout.weeks.length; w += 1) {
    if (!layout.weeks[w]?.sessions[at.session ?? -1]) continue;
    later.push(w);
    const there = sameItemIn(layout, w, at);
    if (item && there && JSON.stringify(there) === JSON.stringify(item)) same.push(w);
  }
  const differ = later.filter((w) => !same.includes(w));
  const text = !later.length
    ? t("gym.programs.theLastWeekWithThisSession")
    : same.length === later.length
      ? t("gym.programs.theSameIn", { weeks: weeksWords(same) })
      : same.length
        ? t("gym.programs.sameAndDifferent", { same: weeksWords(same), differ: weeksWords(differ) })
        : t("gym.programs.differentIn", { weeks: weeksWords(differ) });
  return {
    same,
    later,
    text,
    copy: later.length ? t("gym.programs.copyToWeeksWords", { weeks: weeksWords(later) }) : "",
  };
}

// --- The weeks overview ---------------------------------------------------------------------------

export interface GridCell {
  id: string;
  value: string;
  second?: string;
  state: "changed" | "same" | "none" | "check";
  week: number;
  at?: Place;
}

export interface GridRow {
  id: string;
  level: "item" | "sub";
  label: string;
  title: string;
  tag?: string;
  cells: GridCell[];
}

function cellOf(p: Prescription | undefined, names: BankNames | null, rounds = false) {
  if (!p) return { value: "—", state: "none" as const };
  if (notInBank(p, names))
    return { value: t("gym.programs.notInTheBank"), state: "check" as const };
  if (!p.sets.length) return { value: t("gym.programs.addTheSets"), state: "check" as const };
  const runs = runsOf(p.sets.map(({ kind, ...set }) => mainOnly(kind, set)));
  // In a block done in rounds an exercise has no count of its own.
  const value = runs
    .map((r) => (rounds ? cellTarget(r.set) : `${r.count} × ${cellTarget(r.set)}`))
    .join(", ");
  const second = loadRange(p.sets);
  return { value, ...(second ? { second } : {}), state: "changed" as const };
}

/** A set with only what it asks for (reps, a time, a hold), so sets that differ in load run together. */
function mainOnly(kind: SetTarget["kind"], set: Record<string, unknown>): SetTarget {
  if (kind === "distance") return { kind, metres: set.metres } as SetTarget;
  if (kind === "max") return { kind, of: set.of } as SetTarget;
  return (
    kind === "reps"
      ? { kind, reps: set.reps, ...(set.repsMax ? { repsMax: set.repsMax } : {}) }
      : { kind, seconds: set.seconds, ...(set.holds ? { holds: set.holds } : {}) }
  ) as SetTarget;
}

/** What a set asks for as a table cell reads it: `5`, `6–8`, `0:08`. */
function cellTarget(set: SetTarget): string {
  if (set.kind === "reps") return set.repsMax ? `${set.reps}–${set.repsMax}` : String(set.reps);
  if (set.kind === "time" || set.kind === "hold") return restText(set.seconds);
  return setTarget(set);
}

/** The loads of some sets on one line: `60–70%`, `10 kg`, nothing when none has one. */
function loadRange(sets: readonly SetTarget[]): string {
  const range = (values: number[], unit: string) => {
    if (!values.length) return "";
    const low = Math.min(...values);
    const high = Math.max(...values);
    return low === high ? `${low}${unit}` : `${low}–${high}${unit}`;
  };
  const percent = range(
    sets.flatMap((set) => (set.percent ? [set.percent] : [])),
    "%",
  );
  const kilos = range(
    sets.flatMap((set) => (set.load ? [set.load] : [])),
    " kg",
  );
  return [percent, kilos].filter(Boolean).join(" · ");
}

/**
 * One session (by its place in each week) across the weeks: a row an item (and a row a level of
 * one with levels), a column a week, each cell what that week asks for; a cell the same as the week
 * before it is muted.
 */
export function weeksGrid(
  layout: Layout,
  session: number,
  names: BankNames | null,
): {
  phases: { id: string; label: string; weeks: number }[];
  columns: { id: string; label: string }[];
  rows: GridRow[];
} {
  const phases: { id: string; label: string; weeks: number }[] = [];
  layout.weeks.forEach((week, w) => {
    const label = week.label?.trim() ?? "";
    const last = phases.at(-1);
    if (last && last.label === label) last.weeks += 1;
    else phases.push({ id: `phase-${w}`, label, weeks: 1 });
  });
  const keys: {
    block: string;
    item: string;
    kind: Item["kind"];
    title: string;
    levels: Set<number>;
  }[] = [];
  for (const week of layout.weeks)
    for (const block of week.sessions[session]?.blocks ?? [])
      for (const item of block.items) {
        let key = keys.find((k) => k.block === block.label && k.item === item.label);
        if (!key) {
          key = {
            block: block.label,
            item: item.label,
            kind: item.kind,
            title: itemRow(item, names).title,
            levels: new Set(),
          };
          keys.push(key);
        }
        if (item.kind === "levels") for (const l of item.levels) key.levels.add(l.level);
      }
  const rows: GridRow[] = [];
  const find = (w: number, k: (typeof keys)[number]) => {
    const s = layout.weeks[w]?.sessions[session];
    const b = s?.blocks.findIndex((x) => x.label === k.block) ?? -1;
    const block = b >= 0 ? s?.blocks[b] : undefined;
    const i = block?.items.findIndex((x) => x.label === k.item) ?? -1;
    const item = i >= 0 ? block?.items[i] : undefined;
    return { item, at: item ? { week: w, session, block: b, item: i } : undefined };
  };
  const mute = (cells: GridCell[]) => {
    cells.forEach((c, i) => {
      const before = cells[i - 1];
      if (c.state === "changed" && before && before.value === c.value && before.second === c.second)
        c.state = "same";
    });
    return cells;
  };
  for (const k of keys) {
    const levels = [...k.levels].sort((a, b) => a - b);
    rows.push({
      id: `${k.block}-${k.item}`,
      level: "item",
      label: k.item,
      title: k.title,
      ...(levels.length ? { tag: plural(levels.length, "level") } : {}),
      cells: mute(
        layout.weeks.map((_, w) => {
          const { item, at } = find(w, k);
          const cell =
            item?.kind === "all"
              ? cellOf(item.exercises[0], names, roundsOf(layout, w, session, k.block))
              : item
                ? { value: "", state: "none" as const }
                : cellOf(undefined, names);
          return { id: `w${w}`, week: w, ...cell, ...(at ? { at } : {}) };
        }),
      ),
    });
    for (const level of levels)
      rows.push({
        id: `${k.block}-${k.item}-L${level}`,
        level: "sub",
        label: `L${level}`,
        title: (() => {
          for (let w = 0; w < layout.weeks.length; w += 1) {
            const item = find(w, k).item;
            const l =
              item?.kind === "levels" ? item.levels.find((x) => x.level === level) : undefined;
            if (l) return levelTitle(l, names);
          }
          return "";
        })(),
        cells: mute(
          layout.weeks.map((_, w) => {
            const { item, at } = find(w, k);
            const index =
              item?.kind === "levels" ? item.levels.findIndex((x) => x.level === level) : -1;
            const l = item?.kind === "levels" ? item.levels[index] : undefined;
            const cell = cellOf(
              l ? levelExercises(l)[0] : undefined,
              names,
              roundsOf(layout, w, session, k.block),
            );
            return {
              id: `w${w}`,
              week: w,
              ...cell,
              ...(at && l ? { at: { ...at, level: index } } : {}),
            };
          }),
        ),
      });
  }
  return {
    phases,
    columns: layout.weeks.map((_, w) => ({
      id: `w${w}`,
      label: t("gym.programs.weekN", { n: w + 1 }),
    })),
    rows,
  };
}

/** Whether the block of that label in a week's session is done in rounds. */
function roundsOf(layout: Layout, week: number, session: number, label: string): boolean {
  const block = layout.weeks[week]?.sessions[session]?.blocks.find((b) => b.label === label);
  return Boolean(block && inRounds(block));
}

// --- History --------------------------------------------------------------------------------------

/** What changed between two layouts, where: the history's changes not published. */
export function layoutChanges(
  before: Layout | null,
  after: Layout,
  names: BankNames | null,
): { id: string; where: string; what: string }[] {
  const out: { id: string; where: string; what: string }[] = [];
  const old = before ?? { weeks: [] };
  const weeks = Math.max(old.weeks.length, after.weeks.length);
  for (let w = 0; w < weeks; w += 1) {
    const a = old.weeks[w];
    const b = after.weeks[w];
    if (!a || !b) {
      out.push({
        id: `w${w}`,
        where: t("gym.programs.weekN", { n: w + 1 }),
        what: b ? t("gym.programs.added") : t("gym.programs.removed"),
      });
      continue;
    }
    if ((a.label ?? "") !== (b.label ?? ""))
      out.push({
        id: `w${w}-label`,
        where: t("gym.programs.weekN", { n: w + 1 }),
        what: b.label
          ? t("gym.programs.nowPhase", { phase: b.label })
          : t("gym.programs.itsPhaseTakenOff"),
      });
    const sessions = Math.max(a.sessions.length, b.sessions.length);
    for (let s = 0; s < sessions; s += 1) {
      const sa = a.sessions[s];
      const sb = b.sessions[s];
      const where = placeWords(sb ? after : old, { week: w, session: s });
      if (!sa || !sb) {
        out.push({
          id: `w${w}s${s}`,
          where,
          what: sb
            ? t("gym.programs.nameAdded", { name: sb.name })
            : t("gym.programs.nameRemoved", { name: sa?.name ?? t("gym.programs.aSession") }),
        });
        continue;
      }
      if (
        sa.name !== sb.name ||
        sa.day !== sb.day ||
        (sa.focus ?? "") !== (sb.focus ?? "") ||
        JSON.stringify(sa.warmup ?? null) !== JSON.stringify(sb.warmup ?? null)
      )
        out.push({
          id: `w${w}s${s}`,
          where,
          what: t("gym.programs.nameChanged", { name: sb.name }),
        });
      const items = (x: typeof sa) =>
        new Map(x.blocks.flatMap((bl) => bl.items.map((it) => [`${it.label}`, it] as const)));
      const ia = items(sa);
      const ib = items(sb);
      for (const [label, item] of ib) {
        const was = ia.get(label);
        const title = itemRow(item, names).title;
        if (!was)
          out.push({
            id: `w${w}s${s}${label}`,
            where: `${where} ${label}`,
            what: t("gym.programs.nameAdded", { name: title }),
          });
        else if (JSON.stringify(was) !== JSON.stringify(item))
          out.push({
            id: `w${w}s${s}${label}`,
            where: `${where} ${label}`,
            what: t("gym.programs.nameChanged", { name: title }),
          });
      }
      for (const [label, item] of ia)
        if (!ib.has(label))
          out.push({
            id: `w${w}s${s}${label}`,
            where: `${where} ${label}`,
            what: t("gym.programs.nameRemoved", { name: itemRow(item, names).title }),
          });
    }
  }
  return out;
}

// --- Assigning ------------------------------------------------------------------------------------

/** The first week's sessions, as the assign sheet lists them: `Mon` Push and planche. */
export function firstWeekSessions(
  layout: Layout,
): { id: string; label: string; name: string; facts: string }[] {
  return (layout.weeks[0]?.sessions ?? []).map((s, i) => ({
    id: `s${i}`,
    label: sessionWord(s, i, true),
    name: s.name ?? "",
    facts: s.focus ?? "",
  }));
}

/**
 * The days a program may start on, from `today`: the next eight Mondays for classes (a class
 * program's week 1 is a week of the timetable), the next fourteen days for a person.
 */
export function startDays(today: string, forClasses: boolean): { value: string; label: string }[] {
  if (forClasses) {
    const monday = weekOf(today);
    const first = monday < today ? addDays(monday, 7) : monday;
    return Array.from({ length: 8 }, (_, i) => {
      const value = addDays(first, i * 7);
      return { value, label: formatDay(value, { weekday: "short", year: false }) };
    });
  }
  return Array.from({ length: 14 }, (_, i) => {
    const value = addDays(today, i);
    return { value, label: formatDay(value, { weekday: "short", year: false }) };
  });
}

/** The last day of a program of `weeks` weeks that starts on `start`. */
export function endDay(start: string, weeks: number): string {
  return addDays(start, Math.max(1, weeks) * 7 - 1);
}

// --- The header ------------------------------------------------------------------------------------

/** A program's kind as its lines say it. */
export function kindWords(kind: unknown): string {
  return kind === "class"
    ? t("gym.programs.classProgram")
    : kind === "client"
      ? t("gym.programs.personalProgram")
      : kind === "course"
        ? t("gym.programs.course")
        : "Program";
}

/** "8 weeks · 3 sessions a week": a program's length from its layout. */
export function lengthWords(layout: unknown): string {
  const weeks = (layout as Layout | undefined)?.weeks;
  if (!Array.isArray(weeks) || weeks.length === 0) return t("gym.programs.noWeeksYet");
  const most = Math.max(...weeks.map((w) => w.sessions.length));
  return t("gym.programs.lengthWords", {
    weeks: plural(weeks.length, "week"),
    sessions: plural(most, "session"),
  });
}

/** Whether a layout has nothing in it yet: one week, no session (a program just started). */
export function isEmptyLayout(layout: Layout): boolean {
  return layout.weeks.length <= 1 && layout.weeks.every((w) => w.sessions.length === 0);
}

/**
 * How the header says where the working copy is: saving, saved at a time, not saved, or the same
 * as the version people are given.
 */
export function statusWords(s: {
  state: "saved" | "saving" | "unsaved" | "refused";
  savedAt: string | null;
  version: number | null;
  changed: boolean;
}): string {
  if (s.state === "refused")
    return s.savedAt
      ? t("gym.programs.notSavedLastSaved", { at: s.savedAt })
      : t("gym.programs.notSaved");
  if (s.state === "saving") return t("gym.programs.draftSaving");
  if (s.state === "unsaved") return t("gym.programs.draftChanged");
  if (s.version && !s.changed) return t("gym.programs.publishedVersion", { version: s.version });
  return s.savedAt ? t("gym.programs.draftSaved", { at: s.savedAt }) : t("gym.programs.draft");
}

/** The builder's states as its design draws them, one at a time (BuilderView's booleans). */
export type BuilderState =
  | "assign"
  | "publishCheck"
  | "toCheck"
  | "newProgram"
  | "published"
  | "notSaved"
  | "nothingToCheck"
  | null;

/**
 * Which of the design's states the builder is in: a sheet open over it first, then the list of
 * what is still to check, a program with nothing in it, one published and unchanged (Assign comes
 * first), the last change not saved, nothing left to check; else the program as it is.
 */
export function builderState(s: {
  sheet: "publish" | "assign" | null;
  toCheckOpen: boolean;
  empty: boolean;
  untitled: boolean;
  publishedUnchanged: boolean;
  notSaved: boolean;
  checks: number;
}): BuilderState {
  if (s.sheet === "assign") return "assign";
  if (s.sheet === "publish") return "publishCheck";
  if (s.empty && s.untitled) return "newProgram";
  if (s.toCheckOpen && s.checks > 0) return "toCheck";
  if (s.checks === 0 && s.publishedUnchanged) return "published";
  if (s.notSaved) return "notSaved";
  if (s.checks === 0) return "nothingToCheck";
  return null;
}
