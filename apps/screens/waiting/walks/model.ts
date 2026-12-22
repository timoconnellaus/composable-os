// What the click-through holds (set-up-a-class.tsx), in memory (the owner, 2026-12-17). A class
// ("Morning Mobility") is on some weekdays at some times, and what it trains changes in stretches of
// weeks (`Block`). A stream ("Mobility") groups classes and gives them their colour and icon; a class
// need not be in one. What is written for a week carries on to the weeks after it until something else is
// written. Programs for people and online (`copies`) are apart: a stretch can start as one.

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const FIRST_WEEK = "2026-12-21";

/** The day it is, in the click-through. */
export const TODAY = FIRST_WEEK;

/** An exercise as it is written: "Cossack squat", "3 × 6 each side". */
export interface Line {
  name: string;
  sets: string;
}

/**
 * A day's training through a stretch: its exercises side by side, each written at the week it
 * changes ("5|a") and holding until it is written again. One with no name has stopped.
 */
export interface Training {
  cols: string[];
  cells: Record<string, Line>;
}

/** A stretch of weeks. */
export interface Block {
  id: string;
  name: string;
  /** Its first Monday. */
  from: string;
  /** None: it goes on, with no end. */
  weeks: number | null;
  /** By the class's day (ClassDay). */
  work: Record<string, Training>;
}

/** A weekday the class is on. Its programming goes with it when it moves to another weekday. */
export interface ClassDay {
  key: string;
  day: number;
  /** Taken off while the form is open; its programming is kept for a day put on in its place. */
  off?: boolean;
}

export interface Look {
  colour: string;
  icon: string;
  picture?: string;
}

export interface Stream extends Look {
  id: string;
  name: string;
}

export interface GymClass {
  id: string;
  name: string;
  /** Its stream's id; none is fine. */
  stream?: string;
  days: ClassDay[];
  /** In date order; empty for a class with no programming. */
  blocks: Block[];
}

export interface OneChange {
  date: string;
  starts: string;
  length: string;
  area: string;
  capacity: string;
}

/** A class at one time, every week or once. */
export interface WeeklyTime {
  id: string;
  cls: string;
  /** The class's day it is on (ClassDay). */
  key: string;
  day: number;
  starts: string;
  length: string;
  area: string;
  capacity: string;
  from: string;
  booked: number;
  coach: string;
  /** A one-off is on its date only. */
  once?: boolean;
  /** The time it took over from, when a weekly time was changed from a date. */
  was?: string;
  /** The date it ends: it isn't on that day or after. */
  until?: string;
  /** One date changed or cancelled (null), by the date it was to be on. */
  changes?: Record<string, OneChange | null>;
  /** Who takes it on one date, by the date it was to be on. */
  coaches?: Record<string, string>;
}

/** A class on a date, as it is that day. */
export interface Occurrence extends WeeklyTime {
  /** One of each: "id|original". */
  at: string;
  /** The date it was to be on, before it was moved. */
  original: string;
  moved: boolean;
}

/** A time of the class while it is being changed, with every weekday it is on ("mon"). */
export interface Row {
  id: string;
  days: string[];
  starts: string;
  length: string;
  /** The weekly times it was made from. */
  was?: string[];
}

/** One weekday of a row. */
export interface Single {
  id: string;
  day: number;
  starts: string;
  length: string;
  /** The weekly time it carries on from, with its bookings and its coach. */
  time?: string;
}

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const keyOfDay = (day: number) => DAY_KEYS[day] ?? "mon";
export const dayOfKey = (key: string) => DAY_KEYS.indexOf(key);

/** A program for people or online, which a block can be copied from. */
export interface Program {
  id: string;
  name: string;
  who: string;
  weeks: number;
  days: string[];
  /** By the day's place. */
  work: Training[];
}

export interface Gym {
  streams: Stream[];
  classes: GymClass[];
  times: WeeklyTime[];
  copies: Program[];
}

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
export const mondayOf = (iso: string) => addDays(iso, -weekdayOf(iso));
/** The first date on or after this one that falls on a weekday. */
export const firstOn = (iso: string, day: number) => addDays(iso, (day - weekdayOf(iso) + 7) % 7);
export const dateLine = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export const clock = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
export const minutesOf = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return h * 60 + m;
};
export const hourLine = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;

interface Timed {
  starts: string;
  length: string;
}
const endsAt = (t: Timed) => minutesOf(t.starts) + (Number(t.length) || 0);

/** The hours a timetable shows: 6 am to 8 pm, and any earlier or later class. */
export function hoursOf(times: Timed[]): [from: number, to: number] {
  return [
    Math.min(6, ...times.map((t) => Math.floor(minutesOf(t.starts) / 60))),
    Math.min(24, Math.max(20, ...times.map((t) => Math.ceil(endsAt(t) / 60)))),
  ];
}

/** A day's classes with the column each takes: those that overlap share the width. */
export function laidOut<T extends Timed>(times: T[]): { item: T; column: number; of: number }[] {
  const out: { item: T; column: number; of: number }[] = [];
  let group: { item: T; column: number; of: number }[] = [];
  let until = -1;
  const close = () => {
    const of = Math.max(0, ...group.map((g) => g.column)) + 1;
    out.push(...group.map((g) => ({ ...g, of })));
    group = [];
  };
  for (const item of [...times].sort((a, b) => a.starts.localeCompare(b.starts))) {
    const start = minutesOf(item.starts);
    if (group.length && start >= until) close();
    const busy = group.filter((g) => endsAt(g.item) > start).map((g) => g.column);
    let column = 0;
    while (busy.includes(column)) column += 1;
    until = group.length ? Math.max(until, endsAt(item)) : endsAt(item);
    group.push({ item, column, of: 1 });
  }
  close();
  return out;
}
export const listed = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export const weeksBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 604_800_000);

export const classOf = (gym: Gym, id: string) => gym.classes.find((c) => c.id === id);
export const streamOf = (gym: Gym, c: GymClass | undefined) =>
  gym.streams.find((s) => s.id === c?.stream);
/** A class looks like its stream, and plain without one. */
export const lookOf = (gym: Gym, c: GymClass | undefined): Look =>
  streamOf(gym, c) ?? { colour: "grey", icon: "" };

/** The classes still on at a date, or starting after it: one that has ended is off the plan. */
export const stillOn = (gym: Gym, date: string) =>
  gym.classes.filter((c) =>
    gym.times.some((t) => t.cls === c.id && (t.once ? t.from >= date : !t.until || t.until > date)),
  );

/** When a class is on, in words: "Mon and Wed 9:30 am", "Mon 4:30 pm, Fri 6:15 am". */
export function whenOf(times: { day: number; starts: string }[]): string {
  const starts = [...new Set(times.map((t) => t.starts))].sort();
  const byDays = new Map<string, string[]>();
  const first = new Map<string, number>();
  for (const at of starts) {
    const days = [...new Set(times.filter((t) => t.starts === at).map((t) => t.day))].sort();
    const run = days.length > 2 && days.every((d, i) => i === 0 || d === (days[i - 1] ?? 0) + 1);
    const words = run
      ? `${DAYS[days[0] ?? 0]} to ${DAYS[days.at(-1) ?? 0]}`
      : listed(days.map((d) => DAYS[d] ?? ""));
    first.set(words, days[0] ?? 0);
    byDays.set(words, [...(byDays.get(words) ?? []), clock(at)]);
  }
  const inOrder = [...byDays].sort(([a], [b]) => (first.get(a) ?? 0) - (first.get(b) ?? 0));
  return inOrder.map(([days, at]) => `${days} ${listed(at)}`).join(", ");
}

/** The Monday a block is over: its weeks done, or the next one starting first. */
export function endOf(blocks: Block[], i: number): string | null {
  const block = blocks[i];
  if (!block) return null;
  const own = block.weeks ? addDays(block.from, 7 * block.weeks) : null;
  const next = blocks[i + 1]?.from ?? null;
  return [own, next].filter((d) => d !== null).sort()[0] ?? null;
}

export function blockOn(blocks: Block[], date: string): { block: Block; week: number } | null {
  const i = blocks.findLastIndex((b) => b.from <= date);
  const block = blocks[i];
  const end = endOf(blocks, i);
  if (!block || (end && date >= end)) return null;
  return { block, week: weeksBetween(block.from, mondayOf(date)) + 1 };
}

/** A class whose programming has begun and has no block on a date. One with none at all needs none. */
export const needsBlock = (c: GymClass, date: string) =>
  c.blocks.some((b) => b.from <= date) && !blockOn(c.blocks, date);

/** Where the next block starts: when the last one ends, and never before `from`'s week. */
export function nextFrom(blocks: Block[], from: string): string {
  const last = blocks.at(-1);
  if (!last) return mondayOf(from);
  const end = endOf(blocks, blocks.length - 1);
  return [end ?? addDays(last.from, 7), mondayOf(from)].sort()[1] ?? last.from;
}

/** A block given other weeks or another start; those after it move as far as its end does. */
export function changeBlock(blocks: Block[], i: number, change: Partial<Block>): Block[] {
  const before = endOf(blocks, i);
  const all = blocks.map((b, k) => (k === i ? { ...b, ...change } : b));
  const block = all[i];
  const next = blocks[i + 1];
  if (!block || !next || !before || !block.weeks) return all;
  const by = weeksBetween(before, addDays(block.from, 7 * block.weeks)) * 7;
  return all.map((b, k) => (k > i ? { ...b, from: addDays(b.from, by) } : b));
}

/** A block moved to another Monday, after the one before it begins. */
export function moveBlock(blocks: Block[], i: number, to: string): Block[] {
  const before = blocks[i - 1];
  const floor = before ? addDays(before.from, 7) : mondayOf(to);
  return changeBlock(blocks, i, { from: [mondayOf(to), floor].sort()[1] ?? floor });
}

/** A new block put in at a Monday, shorter than usual if the next one starts first. */
export function addBlock(blocks: Block[], block: Block): Block[] {
  const next = blocks.find((b) => b.from > block.from);
  const room = next ? weeksBetween(block.from, next.from) : null;
  const weeks = room ? Math.min(room, block.weeks ?? room) : block.weeks;
  return [...blocks.filter((b) => b.from !== block.from), { ...block, weeks }].sort((a, b) =>
    a.from.localeCompare(b.from),
  );
}

/** A key for a day added, the same each time it is worked out. */
const freeKey = (days: ClassDay[], day: number) => {
  let key = `on-${day}`;
  while (days.some((d) => d.key === key)) key += "+";
  return key;
};

let made = 0;
export const newId = () => `n${++made}`;

/**
 * The class's days brought into line with the weekdays its times are on. A weekday put on takes the
 * place of one taken off, so moving Monday to Tuesday takes its programming along.
 */
export function syncDays(days: ClassDay[], wanted: number[]): ClassDay[] {
  const out = days.map((d) => ({ ...d, off: !wanted.includes(d.day) }));
  for (const day of [...new Set(wanted)].sort()) {
    if (out.some((d) => !d.off && d.day === day)) continue;
    const spare = out.find((d) => d.off);
    if (spare) Object.assign(spare, { day, off: false });
    else out.push({ key: freeKey(out, day), day, off: false });
  }
  return out;
}

export const daysOn = (days: ClassDay[]) =>
  days.filter((d) => !d.off).sort((a, b) => a.day - b.day);

/** The classes on a date, with that date's own changes. */
export function onDate(gym: Gym, date: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const t of gym.times) {
    const usual = t.once
      ? t.from === date
      : t.day === weekdayOf(date) && t.from <= date && (!t.until || date < t.until);
    if (usual && t.changes?.[date] === undefined) {
      const coach = t.coaches?.[date] ?? t.coach;
      out.push({ ...t, coach, at: `${t.id}|${date}`, original: date, moved: false });
    }
    for (const [original, change] of Object.entries(t.changes ?? {})) {
      if (change?.date !== date) continue;
      const { date: on, ...facts } = change;
      out.push({
        ...t,
        ...facts,
        coach: t.coaches?.[original] ?? t.coach,
        day: weekdayOf(on),
        at: `${t.id}|${original}`,
        original,
        moved: true,
      });
    }
  }
  return out.sort((a, b) => a.starts.localeCompare(b.starts));
}

const changeTime = (gym: Gym, id: string, to: (t: WeeklyTime) => WeeklyTime): Gym => ({
  ...gym,
  times: gym.times.map((t) => (t.id === id ? to(t) : t)),
});

/** One date changed, or cancelled with null; undefined puts it back as it was. */
export const changeOne = (
  gym: Gym,
  id: string,
  original: string,
  change: OneChange | null | undefined,
): Gym =>
  changeTime(gym, id, (t) => {
    const { [original]: _, ...rest } = t.changes ?? {};
    return { ...t, changes: change === undefined ? rest : { ...rest, [original]: change } };
  });

export const coachOne = (gym: Gym, id: string, original: string, coach: string): Gym =>
  changeTime(gym, id, (t) => ({ ...t, coaches: { ...t.coaches, [original]: coach } }));

/** The weekly times of a class in a date's week. */
export const timesIn = (gym: Gym, cls: string, date: string) =>
  gym.times.filter((t) => {
    const on = addDays(mondayOf(date), t.day);
    return t.cls === cls && !t.once && t.from <= on && (!t.until || t.until > on);
  });

/** Those times, one weekday each. */
export const singlesOf = (times: WeeklyTime[]): Single[] =>
  times.map((t) => ({ id: t.id, day: t.day, starts: t.starts, length: t.length, time: t.id }));

/** Those times as rows to change: the weekdays with the same start and length are one row. */
export function rowsOf(times: WeeklyTime[]): Row[] {
  const rows = new Map<string, Row & { was: string[] }>();
  const inOrder = [...times].sort((a, b) => a.starts.localeCompare(b.starts) || a.day - b.day);
  for (const t of inOrder) {
    const at = `${t.starts} ${t.length}`;
    const row = rows.get(at) ?? { id: t.id, days: [], starts: t.starts, length: t.length, was: [] };
    row.days.push(keyOfDay(t.day));
    row.was.push(t.id);
    rows.set(at, row);
  }
  return [...rows.values()];
}

/** Every weekday the rows are on. */
export const daysOfRows = (rows: Row[]) => [
  ...new Set(rows.flatMap((r) => r.days.map(dayOfKey)).sort()),
];

/** Those rows' days and starts, for `whenOf`. */
export const heldOf = (rows: Row[]) =>
  rows.flatMap((r) =>
    r.starts ? r.days.map((d) => ({ day: dayOfKey(d), starts: r.starts })) : [],
  );

/**
 * The rows as single weekdays, each with the time it carries on from: the same day at the same
 * time, else its row's own on that day, else that day in another row, else a day its row no longer
 * has. So a changed time or a swapped day keeps its bookings.
 */
export function spread(rows: Row[], times: WeeklyTime[]): Single[] {
  const left = new Map(times.map((t) => [t.id, t]));
  const out = rows.flatMap((row) =>
    row.days.map((key) => {
      const day = dayOfKey(key);
      const single: Single = {
        id: `${row.id}-${day}`,
        day,
        starts: row.starts,
        length: row.length,
      };
      return { row, single };
    }),
  );
  const match = (fits: (t: WeeklyTime, row: Row, s: Single) => boolean) => {
    for (const { row, single } of out) {
      if (single.time) continue;
      const found = [...left.values()].find((t) => fits(t, row, single));
      if (!found) continue;
      single.time = found.id;
      single.id = found.id;
      left.delete(found.id);
    }
  };
  match((t, _, s) => t.day === s.day && t.starts === s.starts);
  match((t, row, s) => t.day === s.day && (row.was ?? []).includes(t.id));
  match((t, _, s) => t.day === s.day);
  match((t, row) => (row.was ?? []).includes(t.id));
  return out.map(({ single }) => single);
}

export interface Place {
  area: string;
  capacity: string;
}

/** A class's times as the form has them from a date on; before it they stay as they were. */
export function changeFrom(
  gym: Gym,
  cls: string,
  rows: Single[],
  days: ClassDay[],
  place: Place,
  from: string,
): Gym {
  const keyOn = (day: number) => daysOn(days).find((d) => d.day === day)?.key ?? "";
  const mine = gym.times.filter((t) => t.cls === cls && !t.once);
  const next: WeeklyTime[] = [];
  const kept = new Set<string>();
  for (const row of rows) {
    const { day, starts, length } = row;
    const old = mine.find((t) => t.id === row.time);
    if (
      old &&
      old.day === day &&
      old.starts === starts &&
      old.length === length &&
      old.area === place.area &&
      old.capacity === place.capacity
    ) {
      kept.add(old.id);
      continue;
    }
    const { until: _, ...carried } = old ?? { booked: 0, coach: "" };
    next.push({
      ...carried,
      ...(old ? { was: old.id } : {}),
      day,
      starts,
      length,
      ...place,
      id: `${row.id}+${from}`,
      cls,
      key: keyOn(day),
      from: firstOn(old && old.from > from ? old.from : from, day),
      changes: {},
    });
  }
  // A later change of a time left as it is stays too.
  const stays = (t: WeeklyTime): boolean => {
    const before = mine.find((x) => x.id === t.was);
    return kept.has(t.id) || Boolean(before && stays(before));
  };
  return {
    ...gym,
    times: [
      ...gym.times.flatMap((t) => {
        if (t.cls !== cls || t.once || stays(t)) return [t];
        if (t.until && t.until <= from) return [t];
        return t.from >= from ? [] : [{ ...t, until: from }];
      }),
      ...next,
    ],
  };
}

const NOTHING: Training = { cols: [], cells: {} };
export const trainingOf = (block: Block | undefined, key: string) => block?.work[key] ?? NOTHING;

/** An exercise as it is in a week: the last thing written for it, and the week that was. */
export function cellAt(t: Training, col: string, week: number): (Line & { since: number }) | null {
  for (let w = week; w > 0; w -= 1) {
    const line = t.cells[`${w}|${col}`];
    if (line) return { ...line, since: w };
  }
  return null;
}

export const linesAt = (t: Training, week: number): Line[] =>
  t.cols.flatMap((c) => {
    const line = cellAt(t, c, week);
    return line?.name ? [line] : [];
  });

/** Written from a week on, or for that week alone: the next then goes back to what it was. */
export function writeCell(
  t: Training,
  col: string,
  week: number,
  line: Line,
  alone: boolean,
): Training {
  const cells = { ...t.cells };
  const before = cellAt(t, col, week - 1);
  const after = `${week + 1}|${col}`;
  if (alone) cells[after] ??= before ?? { name: "", sets: "" };
  cells[`${week}|${col}`] = line;
  return { ...t, cells };
}

/** A program's days put on the class's, in order. */
export const workFrom = (program: Program, days: ClassDay[]): Block["work"] =>
  Object.fromEntries(
    days.flatMap((d, i) => {
      const t = program.work[i];
      return t ? [[d.key, t] as const] : [];
    }),
  );

/** The days of a stretch with nothing written. */
export const unwritten = (c: GymClass, block: Block) =>
  daysOn(c.days).filter((d) => !Object.values(trainingOf(block, d.key).cells).some((l) => l.name));

/** Sample training: the exercises at the week they begin or change, "Cossack squat: 3 × 8". */
const train = (weeks: Record<number, string[]>): Training => {
  const cols = (weeks[1] ?? []).map((_, i) => `c${i}`);
  const cells: Training["cells"] = {};
  for (const [w, lines] of Object.entries(weeks)) {
    lines.forEach((l, i) => {
      const [name = "", sets = ""] = l.split(": ");
      if (name) cells[`${w}|c${i}`] = { name, sets };
    });
  }
  return { cols, cells };
};

const held = (
  cls: string,
  key: string,
  day: number,
  starts: string,
  booked: number,
  coach: string,
  length = "60",
  area = "The floor",
): WeeklyTime => ({
  id: `${cls}-${day}-${starts}`,
  cls,
  key,
  day,
  starts,
  length,
  area,
  capacity: "14",
  from: "2026-11-02",
  booked,
  coach,
});

const day = (key: string, on: number): ClassDay => ({ key, day: on });

const COPIES: Program[] = [
  {
    id: "c1",
    name: "Front lever basics",
    who: "Online",
    weeks: 8,
    days: ["Day 1", "Day 2", "Day 3"],
    work: [
      train({
        1: ["Tuck front lever hold: 4 × 10 s", "Scap pull-up: 3 × 8", "Hollow hold: 3 × 20 s"],
        4: ["Tuck front lever hold: 5 × 15 s", "", "Hollow hold: 3 × 30 s"],
      }),
      train({
        1: ["Front lever raise: 3 × 5", "Inverted row: 3 × 8", "Arch hold: 3 × 20 s"],
        5: ["Front lever raise: 4 × 6"],
      }),
      train({
        1: ["Band front lever hold: 4 × 10 s", "Chin-up: 3 × 6", "Hanging leg raise: 3 × 8"],
        5: ["", "Chin-up: 4 × 6"],
      }),
    ],
  },
  {
    id: "c2",
    name: "First pull-up",
    who: "Online",
    weeks: 6,
    days: ["Day 1", "Day 2"],
    work: [
      train({ 1: ["Band pull-up: 4 × 5", "Dead hang: 3 × 20 s", "Ring row: 3 × 10"] }),
      train({
        1: ["Slow lowering pull-up: 4 × 3", "Flexed hang: 3 × 10 s", "Biceps curl: 3 × 10"],
      }),
    ],
  },
];

export const GYMS: { key: string; label: string; business: string; gym: Gym }[] = [
  {
    key: "own",
    label: "Your gym",
    business: "Ghetto Movement",
    gym: {
      copies: COPIES,
      streams: [
        { id: "strength", name: "Strength", colour: "purple", icon: "weight" },
        { id: "mobility", name: "Mobility", colour: "teal", icon: "waves" },
        { id: "handstands", name: "Handstands", colour: "orange", icon: "person" },
      ],
      classes: [
        {
          id: "legs",
          name: "Squat and hinge",
          stream: "strength",
          days: [day("a", 1), day("b", 4)],
          blocks: [
            {
              id: "s1",
              name: "Base",
              from: "2026-12-14",
              weeks: 8,
              work: {
                a: train({
                  1: ["Back squat: 4 × 8", "Split squat: 3 × 10", "Calf raise: 3 × 15"],
                  5: ["Back squat: 5 × 6"],
                }),
                b: train({
                  1: ["Romanian deadlift: 4 × 8", "Step-up: 3 × 10", "Side plank: 3 × 30 s"],
                }),
              },
            },
          ],
        },
        {
          id: "hips",
          name: "Morning Mobility",
          stream: "mobility",
          days: [day("a", 0)],
          blocks: [
            {
              id: "m1",
              name: "Open the hips",
              from: "2026-12-07",
              weeks: 8,
              work: {
                a: train({
                  1: [
                    "90/90 hip switch: 3 × 8",
                    "Cossack squat: 3 × 6",
                    "Jefferson curl: 3 × 5",
                    "Pancake hold: 2 × 45 s",
                  ],
                  4: ["", "Cossack squat: 3 × 8"],
                  6: ["", "", "Jefferson curl: 3 × 8"],
                }),
              },
            },
            { id: "m2", name: "Load the range", from: "2027-02-01", weeks: 12, work: {} },
          ],
        },
        {
          id: "spine",
          name: "Shoulders and spine",
          stream: "mobility",
          days: [day("a", 2)],
          blocks: [
            {
              id: "p1",
              name: "Overhead",
              from: "2026-12-07",
              weeks: 8,
              work: {
                a: train({
                  1: ["Cat cow: 2 × 10", "Wall slide: 3 × 8", "Bridge hold: 3 × 20 s"],
                  5: ["", "", "Bridge hold: 3 × 30 s"],
                }),
              },
            },
          ],
        },
        {
          id: "balance",
          name: "Balance",
          stream: "handstands",
          days: [day("a", 0)],
          blocks: [
            {
              id: "h1",
              name: "Wall work",
              from: "2026-11-30",
              weeks: 8,
              work: {
                a: train({
                  1: ["Chest to wall hold: 4 × 30 s", "Heel pull: 3 × 6", "Shoulder tap: 3 × 10"],
                  5: ["Chest to wall hold: 4 × 45 s"],
                }),
              },
            },
          ],
        },
        {
          id: "press",
          name: "Press",
          stream: "handstands",
          days: [day("a", 3)],
          blocks: [],
        },
        { id: "open", name: "Open gym", days: [day("a", 5)], blocks: [] },
      ],
      times: [
        held("hips", "a", 0, "09:30", 9, "Rosa Delgado"),
        held("balance", "a", 0, "17:30", 14, "Kai Mercer"),
        held("legs", "a", 1, "06:00", 12, "Tess Walker"),
        held("spine", "a", 2, "09:30", 6, "Rosa Delgado", "45"),
        held("press", "a", 3, "17:30", 12, "Kai Mercer"),
        held("legs", "b", 4, "06:00", 10, "Tess Walker"),
        held("open", "a", 5, "09:00", 8, "Tess Walker", "120"),
      ],
    },
  },
  {
    key: "daily",
    label: "Same workout all day",
    business: "Northside Fitness",
    gym: {
      copies: COPIES,
      streams: [{ id: "group", name: "Group training", colour: "blue", icon: "flame" }],
      classes: [
        {
          id: "wod",
          name: "Workout of the day",
          stream: "group",
          days: [0, 1, 2, 3, 4, 5].map((d) => day(`d${d}`, d)),
          blocks: [
            {
              id: "w1",
              name: "Daily workouts",
              from: "2026-11-30",
              weeks: null,
              work: {
                d0: train({ 1: ["Back squat: 5 × 5", "Wall ball: 3 × 15", "Row: 4 × 500 m"] }),
                d1: train({ 1: ["Strict press: 5 × 5", "Burpee: 4 × 10", "Ring row: 4 × 10"] }),
                d2: train({ 1: ["Deadlift: 5 × 3", "Box jump: 4 × 8", "Plank: 3 × 60 s"] }),
                d3: train({ 1: ["Front squat: 4 × 6", "Kettlebell swing: 4 × 15"] }),
                d4: train({ 1: ["Power clean: 6 × 2", "Pull-up: 4 × 8", "Run: 4 × 400 m"] }),
                d5: train({ 1: ["Partner row: 5 × 500 m", "Sandbag carry: 5 × 40 m"] }),
              },
            },
          ],
        },
        { id: "open", name: "Open gym", days: [day("a", 6)], blocks: [] },
      ],
      times: [
        ...[0, 1, 2, 3, 4].flatMap((d) =>
          ["06:00", "09:30", "17:30"].map((starts, i) =>
            held("wod", `d${d}`, d, starts, 9 + ((d + i) % 5), "Tess Walker"),
          ),
        ),
        held("wod", "d5", 5, "08:00", 14, "Kai Mercer"),
        held("open", "a", 6, "09:00", 6, "Kai Mercer", "120"),
      ],
    },
  },
  {
    key: "yoga",
    label: "Yoga studio",
    business: "Still Yoga",
    gym: {
      copies: [],
      streams: [
        { id: "flow", name: "Flow", colour: "pink", icon: "flower" },
        { id: "slow", name: "Slow", colour: "indigo", icon: "moon" },
      ],
      classes: [
        {
          id: "vinyasa",
          name: "Vinyasa",
          stream: "flow",
          days: [day("a", 0), day("b", 2), day("c", 4)],
          blocks: [],
        },
        {
          id: "yin",
          name: "Yin",
          stream: "slow",
          days: [day("a", 1), day("b", 6)],
          blocks: [],
        },
      ],
      times: [
        held("vinyasa", "a", 0, "06:30", 11, "Rosa Delgado", "60", "Studio"),
        held("yin", "a", 1, "19:00", 9, "Rosa Delgado", "75", "Studio"),
        held("vinyasa", "b", 2, "06:30", 12, "Rosa Delgado", "60", "Studio"),
        held("vinyasa", "c", 4, "17:30", 10, "Kai Mercer", "60", "Studio"),
        held("yin", "b", 6, "17:00", 13, "Rosa Delgado", "75", "Studio"),
      ],
    },
  },
];

/** The days of a stretch with nothing written, in words; empty when every day has something. */
export const toWrite = (c: GymClass, b: Block) => {
  const days = unwritten(c, b);
  if (!days.length) return "";
  return days.length === c.days.length
    ? "Nothing written"
    : `${listed(days.map((d) => DAYS[d.day] ?? ""))} not written`;
};
