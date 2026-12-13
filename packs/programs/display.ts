// How a class's session reads on a screen on the wall (stage 83): pure, no DOM. The host's
// `screenClass` tool shapes a session with these, so every screen shows the same thing and only
// notes written for everyone reach the wall. Ported from the first gym's TV: one lane per level,
// the block's movements as its columns; a movement for everyone gets an ALL lane of its own.
import type { Item, Level, Note, Prescription, SetTarget } from "./layout.ts";

/**
 * A prescription as the wall shows it: one compact style. It only tidies the coach's wording and
 * never adds meaning: no unit is invented, and what the rules don't know is shown as written.
 *   "3" → "× 3"   "4-6" → "× 4–6"   "1 reps" → "1 rep"
 *   "3 reps with a 5 sec hold each rep" → "3 reps · 5 sec hold each"
 *   "8-12 sec (legs as straight as possible)" → "8–12 sec · legs as straight as possible"
 *   "10/10/10" → "10 / 10 / 10"   "2-3 (each side)" → "2–3 each side"   "5 sec x 3" → "5 sec × 3"
 */
export function displayRx(rx: string | undefined | null): string {
  if (!rx) return "";
  let s = rx.trim().replace(/[\s,]+$/, "");
  s = s.replace(
    /^(.*?)\s+with an?\s+(\d+(?:\s*[-–]\s*\d+)?\s*sec)\s+hold(\s+each(?:\s+rep)?)?(?=$|[\s,(])/i,
    (_m, before: string, hold: string, each?: string) => {
      const bare = /^\d+(\s*[-–]\s*\d+)?$/.test(before.trim());
      return `${before.trim()} ${bare ? "×" : "·"} ${hold} hold${each ? " each" : ""}`;
    },
  );
  s = s.replace(/\s*\(((?:each|per)(?:\s+[a-z]+)?)\)/gi, " $1");
  s = s.replace(/\s*\(([^()]{3,80})\)\s*$/, " · $1");
  s = s.replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1–");
  if (/^\d+(\s*\/\s*\d+)+$/.test(s)) {
    const parts = s.split("/").map((p) => Number(p));
    if (!(parts.length === 2 && (parts[0] ?? 0) < (parts[1] ?? 0))) s = parts.join(" / ");
  }
  s = s.replace(/(\d|sec|reps?)\s+x\s+(\d)/gi, "$1 × $2");
  s = s.replace(/^1 reps\b/i, "1 rep");
  if (/^\d+(–\d+)?$/.test(s)) s = `× ${s}`;
  return s;
}

/** Typed sets read aloud, for a prescription without the coach's own wording. */
export function setsLine(sets: readonly SetTarget[]): string {
  const one = (set: SetTarget) => {
    const parts: string[] = [];
    if (set.kind === "reps")
      parts.push(set.repsMax ? `${set.reps}–${set.repsMax} reps` : `${set.reps} reps`);
    else if (set.kind === "time") parts.push(`${set.seconds} sec`);
    else if (set.kind === "distance") parts.push(`${set.metres} m`);
    else if (set.kind === "max") parts.push(set.of === "time" ? "max time" : "max reps");
    else
      parts.push(set.holds ? `${set.holds} × ${set.seconds} sec hold` : `${set.seconds} sec hold`);
    if (set.load) parts[0] = `${parts[0]} @ ${set.load} kg`;
    else if (set.percent) parts[0] = `${parts[0]} @ ${set.percent}%`;
    if (set.rest) parts.push(`rest ${set.rest} sec`);
    return parts.join(", ");
  };
  const groups: { text: string; count: number }[] = [];
  for (const set of sets) {
    const text = one(set);
    const last = groups.at(-1);
    if (last?.text === text) last.count += 1;
    else groups.push({ text, count: 1 });
  }
  return groups.map((g) => (g.count > 1 ? `${g.count} × ${g.text}` : g.text)).join(", then ");
}

/** "3 rounds, decent rest here as B1 and B2 are long sets" → the rounds, and the rest as a note. */
export function splitRounds(rounds: string | undefined | null): { rounds: string; note: string } {
  const s = (rounds ?? "").trim();
  const m = /^([^,]*\brounds?\b[^,]*),\s*(.+)$/i.exec(s);
  return m ? { rounds: (m[1] ?? "").trim(), note: (m[2] ?? "").trim() } : { rounds: s, note: "" };
}

export interface Loading {
  title: string;
  rounds: { round: number; count: string; unit: string }[];
  note: string;
}

/**
 * Loading across rounds written as "Title: Round 1 = 8 reps, Round 2 = 5 reps, …" (further lines
 * are a note). Anything else is null, and the wall shows the coach's sentence as written.
 */
export function parseLoading(text: string | undefined | null): Loading | null {
  const lines = (text ?? "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const first = lines[0];
  if (!first) return null;
  const m = /^(?:([^:]{1,40}):\s*)?(.+)$/.exec(first);
  if (!m) return null;
  const rounds: Loading["rounds"] = [];
  for (const p of (m[2] ?? "").split(/\s*[,;]\s*/).filter(Boolean)) {
    const r = /^round\s+(\d+)\s*[=:–-]\s*(\d+(?:\s*[–-]\s*\d+)?)\s*([a-z]*)$/i.exec(p);
    if (!r) return null;
    rounds.push({
      round: Number(r[1]),
      count: (r[2] ?? "").replace(/\s*[–-]\s*/, "–"),
      unit: (r[3] ?? "").toLowerCase(),
    });
  }
  if (rounds.length < 2) return null;
  return { title: (m[1] ?? "Loading").trim(), rounds, note: lines.slice(1).join(" ") };
}

// ---- Lanes --------------------------------------------------------------------------------------

/** One exercise as the wall shows it. */
export interface LaneExercise {
  name: string;
  rx: string;
  tempo: string;
  note: string;
}

export interface LaneLevel {
  level: number;
  /** The exercise, or those done together, in order. */
  exercises: LaneExercise[];
  /** Another choice at the same level ("or"). */
  alternatives: LaneExercise[];
  notes: string[];
}

export interface LaneMovement {
  label: string;
  /** The movement's own name, or "". */
  name: string;
  /**
   * all: for everyone; levels: a lane per level; setup: for everyone, the levels only a choice of
   * set-up (the target is the movement's, no level has its own), drawn inside its ALL lane.
   */
  kind: "all" | "levels" | "setup";
  /** For everyone: an ALL movement's exercises, or what everyone does beside the levels. */
  everyone: LaneExercise[];
  levels: LaneLevel[];
  notes: string[];
}

/** A row of a levelled group: a level some movement has, or a run of missing ones as one stub. */
export type LaneRow = { level: number; gap?: undefined } | { gap: number[]; level?: undefined };

export interface LaneGroup {
  kind: "all" | "levels";
  movements: LaneMovement[];
  /** Levelled groups: every level from 1 to the highest present, missing runs merged. */
  rows: LaneRow[];
}

/** Only the notes written for everyone: a wall is seen by anyone in the room. */
export function openNotes(notes: readonly Note[] | undefined): string[] {
  return (notes ?? []).filter((n) => n.members === true).map((n) => n.text);
}

/** The first tempo among a prescription's sets. */
function tempoOf(p: Prescription): string {
  for (const s of p.sets) if (s.kind === "reps" && s.tempo) return s.tempo;
  return "";
}

export function laneExercise(p: Prescription, name: (id: string) => string): LaneExercise {
  return {
    name: name(p.exercise),
    // Written: as written (empty: none here, the movement's own target applies); else the sets.
    rx: p.rx !== undefined ? displayRx(p.rx) : setsLine(p.sets),
    tempo: tempoOf(p),
    note: p.note ?? "",
  };
}

function laneLevel(l: Level, name: (id: string) => string): LaneLevel {
  const ex = (p: Prescription) => laneExercise(p, name);
  if (l.mode === "one")
    return {
      level: l.level,
      exercises: [ex(l.exercise)],
      alternatives: [],
      notes: openNotes(l.notes),
    };
  if (l.mode === "together")
    return {
      level: l.level,
      exercises: l.exercises.map(ex),
      alternatives: [],
      notes: openNotes(l.notes),
    };
  const [main, ...rest] = l.exercises;
  return {
    level: l.level,
    exercises: main ? [ex(main)] : [],
    alternatives: rest.map(ex),
    notes: openNotes(l.notes),
  };
}

export function laneMovement(item: Item, name: (id: string) => string): LaneMovement {
  const ex = (p: Prescription) => laneExercise(p, name);
  // A progression is shown once resolved for the wall (`resolveProgressions`, every level it
  // covers); one not resolved has nothing to draw.
  if (item.kind === "progression")
    return {
      label: item.label,
      name: item.name ?? "",
      kind: "all",
      everyone: [],
      levels: [],
      notes: [],
    };
  if (item.kind === "all")
    return {
      label: item.label,
      name: item.name ?? "",
      kind: "all",
      everyone: item.exercises.map(ex),
      levels: [],
      notes: openNotes(item.notes),
    };
  const everyone = (item.exercises ?? []).map(ex);
  const levels = item.levels.map((l) => laneLevel(l, name)).sort((a, b) => a.level - b.level);
  const setup =
    everyone.some((e) => e.rx || e.tempo) &&
    levels.every((l) => [...l.exercises, ...l.alternatives].every((e) => !e.rx && !e.tempo));
  return {
    label: item.label,
    name: item.name ?? "",
    kind: setup ? "setup" : "levels",
    everyone,
    levels,
    notes: openNotes(item.notes),
  };
}

export function levelRows(movements: readonly Pick<LaneMovement, "levels">[]): LaneRow[] {
  const present = new Set(movements.flatMap((m) => m.levels.map((l) => l.level)));
  const max = Math.max(0, ...present);
  const rows: LaneRow[] = [];
  for (let n = 1; n <= max; n++) {
    if (present.has(n)) rows.push({ level: n });
    else {
      const last = rows.at(-1);
      if (last?.gap) last.gap.push(n);
      else rows.push({ gap: [n] });
    }
  }
  return rows;
}

/** A block's items as lane groups, in order: each run of levelled movements shares one set of lanes. */
export function laneGroups(items: readonly Item[], name: (id: string) => string): LaneGroup[] {
  const out: LaneGroup[] = [];
  for (const m of items.map((i) => laneMovement(i, name))) {
    const kind = m.kind === "levels" ? "levels" : "all";
    const last = out.at(-1);
    if (last && last.kind === kind) last.movements.push(m);
    else out.push({ kind, movements: [m], rows: [] });
  }
  for (const g of out) if (g.kind === "levels") g.rows = levelRows(g.movements);
  return out;
}
