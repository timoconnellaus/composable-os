// What the click-through holds (set-up-a-class.tsx), in memory (the owner, 2026-12-16). A class
// ("Hips and Hammies") is what members book: it stays, on as many weekly times as it has. Its plan is
// the programs it runs, one after another, each for its own weeks. A type ("Mobility") is the look its
// classes share. A program knows no class and no day.

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const FIRST_WEEK = "2026-12-21";
export const NONE = "none";
export const NEW = "new";

/** The day it is, in the click-through. */
export const TODAY = FIRST_WEEK;

export interface Program {
  id: string;
  name: string;
  /** None: written week to week, with no end. */
  weeks: number | null;
  /** The sessions' names, in order; one when the program has one session a week. */
  sessions: string[];
}

/** A program in a class's plan, from a Monday until it has run its weeks. */
export interface Run {
  program: string;
  from: string;
  /** The session a weekday does, where it isn't the next in order. */
  sessions?: Record<number, number>;
}

export interface Look {
  colour: string;
  icon: string;
  picture?: string;
}

/** A kind of class ("Mobility"): the look its classes share, and what a membership can cover. */
export interface ClassType extends Look {
  name: string;
}

/** What members book ("Hips and Hammies"). Its programs change under it. */
export interface GymClass {
  name: string;
  type: string;
  /** In date order; empty for a class that follows no program. */
  plan: Run[];
}

export interface WeeklyTime {
  id: string;
  cls: string;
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
  /** The date it ends: it isn't on that day or after. */
  until?: string;
  /** One date changed or cancelled (null), by the date it was to be on. */
  changes?: Record<string, OneChange | null>;
}

export interface OneChange {
  date: string;
  starts: string;
  length: string;
  area: string;
  capacity: string;
}

/** A class on a date, as it is that day. */
export interface Occurrence extends WeeklyTime {
  key: string;
  /** The date it was to be on, before it was moved. */
  original: string;
  moved: boolean;
}

/** A day and time a class is added on. */
export interface Slot {
  day: number;
  starts: string;
  length: string;
}

export interface Gym {
  types: ClassType[];
  classes: GymClass[];
  programs: Program[];
  times: WeeklyTime[];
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

export const programOf = (gym: Gym, id: string | null | undefined) =>
  gym.programs.find((p) => p.id === id);
export const classOf = (gym: Gym, name: string) => gym.classes.find((c) => c.name === name);
export const lookOf = (gym: Gym, cls: string): Look =>
  gym.types.find((t) => t.name === classOf(gym, cls)?.type) ?? { colour: "grey", icon: "weight" };
export const lengthLine = (p: Program) => (p.weeks ? `${p.weeks} weeks` : "No end date");

const weeksBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 604_800_000);

/** The Monday a program in a plan is over: its weeks run, or the next one starting first. */
export function endOf(programs: Program[], plan: Run[], i: number): string | null {
  const run = plan[i];
  if (!run) return null;
  const weeks = programs.find((p) => p.id === run.program)?.weeks;
  const own = weeks ? addDays(run.from, 7 * weeks) : null;
  const next = plan[i + 1]?.from ?? null;
  return [own, next].filter((d) => d !== null).sort()[0] ?? null;
}

/** The program a class runs on a date, and the week it is up to. */
export function runOn(gym: Gym, cls: string, date: string): { run: Run; week: number } | null {
  const plan = classOf(gym, cls)?.plan ?? [];
  const i = plan.findLastIndex((r) => r.from <= date);
  const run = plan[i];
  const end = endOf(gym.programs, plan, i);
  if (!run || (end && date >= end)) return null;
  return { run, week: weeksBetween(run.from, mondayOf(date)) + 1 };
}

/** The classes on a date, with that date's own changes. */
export function onDate(gym: Gym, date: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const t of gym.times) {
    const usual = t.once
      ? t.from === date
      : t.day === weekdayOf(date) && t.from <= date && (!t.until || date < t.until);
    if (usual && t.changes?.[date] === undefined) {
      out.push({ ...t, key: `${t.id}|${date}`, original: date, moved: false });
    }
    for (const [original, change] of Object.entries(t.changes ?? {})) {
      if (change?.date !== date) continue;
      const { date: on, ...facts } = change;
      out.push({
        ...t,
        ...facts,
        day: weekdayOf(on),
        key: `${t.id}|${original}`,
        original,
        moved: true,
      });
    }
  }
  return out.sort((a, b) => a.starts.localeCompare(b.starts));
}

/** One date changed, or cancelled with null; undefined puts it back as it was. */
export const changeOne = (
  gym: Gym,
  id: string,
  original: string,
  change: OneChange | null | undefined,
): Gym => ({
  ...gym,
  times: gym.times.map((t) => {
    if (t.id !== id) return t;
    const { [original]: _, ...rest } = t.changes ?? {};
    return { ...t, changes: change === undefined ? rest : { ...rest, [original]: change } };
  }),
});

/** A weekly class changed from a date on: the old one ends there and the new one begins. */
export function changeFrom(
  gym: Gym,
  id: string,
  from: string,
  facts: Slot & { area: string; capacity: string },
): Gym {
  return {
    ...gym,
    times: gym.times.flatMap((t) => {
      if (t.id !== id) return [t];
      const kept = Object.entries(t.changes ?? {}).filter(([d]) => d < from);
      const begins = firstOn(mondayOf(from), facts.day);
      const next: WeeklyTime = {
        ...t,
        ...facts,
        id: `${t.id}+${from}`,
        from: begins,
        changes: {},
      };
      return from <= t.from
        ? [next]
        : [{ ...t, until: from, changes: Object.fromEntries(kept) }, next];
    }),
  };
}

export const endFrom = (gym: Gym, id: string, from: string): Gym => ({
  ...gym,
  times: gym.times.flatMap((t) =>
    t.id !== id ? [t] : from <= t.from ? [] : [{ ...t, until: from }],
  ),
});

/** A class whose programs have begun and has none on a date. One with no plan needs none. */
export const needsProgram = (gym: Gym, cls: string, date: string) =>
  (classOf(gym, cls)?.plan ?? []).some((r) => r.from <= date) && !runOn(gym, cls, date);

/** The weekdays a class is on, in order. */
export const daysOf = (gym: Gym, cls: string) =>
  [
    ...new Set(
      gym.times
        .filter((t) => t.cls === cls && !t.once && !(t.until && t.until <= TODAY))
        .map((t) => t.day),
    ),
  ].sort();

/** The session a weekday does: the days in order, so every class on a day does the same one. */
export const sessionOn = (program: Program, run: Run, days: number[], day: number) =>
  run.sessions?.[day] ?? Math.max(0, days.indexOf(day)) % program.sessions.length;

/** Where the next program would start: when the last one ends, and not before `from`'s week. */
export function nextStart(programs: Program[], plan: Run[], from: string): string {
  const last = plan.at(-1);
  if (!last) return mondayOf(from);
  const end = endOf(programs, plan, plan.length - 1) ?? addDays(mondayOf(from), 7 * 8);
  return [end, mondayOf(from)].sort()[1] ?? end;
}

/** A program's start moved: those after it keep their distance from it. */
export function moveStart(plan: Run[], i: number, to: string): Run[] {
  const run = plan[i];
  if (!run) return plan;
  const floor = plan[i - 1] ? addDays(plan[i - 1]?.from ?? to, 7) : mondayOf(to);
  const start = [mondayOf(to), floor].sort()[1] ?? floor;
  const by = weeksBetween(run.from, start) * 7;
  return plan.map((r, k) => (k < i ? r : { ...r, from: addDays(r.from, by) }));
}

/** A program taken out: those after it move up into its place. */
export function takeOut(programs: Program[], plan: Run[], i: number): Run[] {
  const run = plan[i];
  const next = plan[i + 1];
  const rest = plan.filter((_, k) => k !== i);
  const end = endOf(programs, plan, i);
  if (!run || !next || !end) return rest;
  const by = weeksBetween(run.from, end) * 7;
  return rest.map((r, k) => (k < i ? r : { ...r, from: addDays(r.from, -by) }));
}

export interface Added {
  cls: GymClass;
  type?: ClassType;
  programs: Program[];
  slots: Slot[];
  once: boolean;
  area: string;
  capacity: string;
  from: string;
}

export const withType = (types: ClassType[], type?: ClassType) =>
  type && !types.some((t) => t.name === type.name) ? [...types, type] : types;

export function addTimes(gym: Gym, a: Added): { gym: Gym; ids: string[] } {
  const times = a.slots.map(
    (slot, i): WeeklyTime => ({
      id: `t-${gym.times.length + i}-${a.cls.name}-${slot.day}`,
      cls: a.cls.name,
      ...slot,
      area: a.area,
      capacity: a.capacity,
      from: a.from,
      booked: 0,
      coach: "",
      once: a.once,
    }),
  );
  return {
    ids: times.map((t) => t.id),
    gym: {
      types: withType(gym.types, a.type),
      programs: a.programs,
      times: [...gym.times, ...times],
      classes: classOf(gym, a.cls.name)
        ? gym.classes.map((c) => (c.name === a.cls.name ? a.cls : c))
        : [...gym.classes, a.cls],
    },
  };
}

const held = (
  cls: string,
  day: number,
  starts: string,
  booked: number,
  coach: string,
  length = "60",
  area = "The floor",
): WeeklyTime => ({
  id: `${cls}-${day}-${starts}`,
  cls,
  day,
  starts,
  length,
  area,
  capacity: "14",
  from: "2026-11-02",
  booked,
  coach,
});

export const GYMS: { key: string; label: string; business: string; gym: Gym }[] = [
  {
    key: "own",
    label: "Your gym",
    business: "Ghetto Movement",
    gym: {
      types: [
        { name: "Strength", colour: "purple", icon: "weight" },
        { name: "Mobility", colour: "teal", icon: "waves" },
        { name: "Handstands", colour: "orange", icon: "person" },
      ],
      programs: [
        { id: "p1", name: "Front levers, block 1", weeks: 8, sessions: [""] },
        { id: "p2", name: "Front levers, block 2", weeks: 12, sessions: [""] },
        { id: "p3", name: "Pull-ups, block 1", weeks: 8, sessions: [""] },
        { id: "p4", name: "Hips, block 1", weeks: 8, sessions: [""] },
        { id: "p5", name: "Hips, block 2", weeks: 12, sessions: [""] },
        { id: "p6", name: "Shoulders, block 1", weeks: 6, sessions: [""] },
        { id: "p7", name: "Balance and press", weeks: 8, sessions: ["Balance", "Press"] },
      ],
      classes: [
        {
          name: "Hips and Hammies",
          type: "Mobility",
          plan: [
            { program: "p4", from: "2026-12-07" },
            { program: "p5", from: "2027-02-01" },
          ],
        },
        {
          name: "Shoulders and spine",
          type: "Mobility",
          plan: [{ program: "p6", from: "2026-12-07" }],
        },
        {
          name: "Handstand basics",
          type: "Handstands",
          plan: [{ program: "p7", from: "2026-11-30" }],
        },
        { name: "Open gym", type: "", plan: [] },
      ],
      times: [
        held("Hips and Hammies", 0, "09:30", 9, "Rosa Delgado"),
        held("Handstand basics", 0, "17:30", 14, "Kai Mercer"),
        held("Shoulders and spine", 2, "09:30", 6, "Rosa Delgado", "45"),
        held("Handstand basics", 3, "17:30", 12, "Kai Mercer"),
        held("Open gym", 5, "09:00", 8, "Tess Walker", "120"),
      ],
    },
  },
  {
    key: "daily",
    label: "Same workout all day",
    business: "Northside Fitness",
    gym: {
      types: [{ name: "Group training", colour: "blue", icon: "flame" }],
      programs: [
        { id: "d1", name: "Daily workouts", weeks: null, sessions: ["", "", "", "", "", ""] },
        { id: "d2", name: "Olympic lifting", weeks: 6, sessions: [""] },
      ],
      classes: [
        {
          name: "Workout of the day",
          type: "Group training",
          plan: [{ program: "d1", from: "2026-11-30" }],
        },
        { name: "Open gym", type: "", plan: [] },
      ],
      times: [
        ...[0, 1, 2, 3, 4].flatMap((day) =>
          ["06:00", "09:30", "17:30"].map((starts, i) =>
            held("Workout of the day", day, starts, 9 + ((day + i) % 5), "Tess Walker"),
          ),
        ),
        held("Workout of the day", 5, "08:00", 14, "Kai Mercer"),
        held("Open gym", 6, "09:00", 6, "Kai Mercer", "120"),
      ],
    },
  },
  {
    key: "yoga",
    label: "Yoga studio",
    business: "Still Yoga",
    gym: {
      types: [
        { name: "Flow", colour: "pink", icon: "flower" },
        { name: "Slow", colour: "indigo", icon: "moon" },
      ],
      programs: [{ id: "y1", name: "Beginners course", weeks: 6, sessions: [""] }],
      classes: [
        { name: "Vinyasa", type: "Flow", plan: [] },
        { name: "Yin", type: "Slow", plan: [] },
      ],
      times: [
        held("Vinyasa", 0, "06:30", 11, "Rosa Delgado", "60", "Studio"),
        held("Yin", 1, "19:00", 9, "Rosa Delgado", "75", "Studio"),
        held("Vinyasa", 2, "06:30", 12, "Rosa Delgado", "60", "Studio"),
        held("Vinyasa", 4, "17:30", 10, "Kai Mercer", "60", "Studio"),
        held("Yin", 6, "17:00", 13, "Rosa Delgado", "75", "Studio"),
      ],
    },
  },
];
