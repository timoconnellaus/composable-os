// What the click-through holds (set-up-a-class.tsx), in memory. Three things that don't own each
// other (the owner, 2026-12-16): a time on the timetable, a program, and the run that puts a
// program on a time from a date. A class ("Strength") is a name and a look its times share.

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const FIRST_WEEK = "2026-12-21";
export const NONE = "none";
export const NEW = "new";

export interface Program {
  id: string;
  name: string;
  /** None: written week to week, with no end. */
  weeks: number | null;
  /** The sessions' names, in order; one when the program has one session a week. */
  sessions: string[];
  draft?: boolean;
}

/** A program on a weekly time from a date; no program is a choice too. */
export interface Run {
  program: string | null;
  session: number;
  from: string;
}

export interface Look {
  colour: string;
  icon: string;
  picture?: string;
}

export interface GymClass extends Look {
  name: string;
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
  /** In date order. */
  runs: Run[];
  /** A one-off is on its date only. */
  once?: boolean;
}

export interface Gym {
  classes: GymClass[];
  programs: Program[];
  times: WeeklyTime[];
}

/** What a program pick holds while a sheet is open. */
export interface Pick {
  value: string;
  name: string;
  session: number;
}
export const noPick: Pick = { value: NONE, name: "", session: 0 };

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
export const sessionName = (p: Program, i: number) =>
  p.sessions[i] ? `${i + 1} · ${p.sessions[i]}` : String(i + 1);

const endOf = (gym: Gym, r: Run) => {
  const weeks = programOf(gym, r.program)?.weeks;
  return weeks ? addDays(mondayOf(r.from), 7 * weeks) : null;
};

/** The run a time follows on a date: the latest begun, while its program still has weeks left. */
export function runOn(gym: Gym, t: WeeklyTime, date: string): Run | null {
  const r = t.runs.filter((x) => x.from <= date).at(-1);
  if (!r?.program) return null;
  const end = endOf(gym, r);
  return end && date >= end ? null : r;
}
export const nextRun = (t: WeeklyTime, date: string) => t.runs.find((r) => r.from > date) ?? null;

/** Where a run is up to on a date: "Week 3 of 8, ends 1 Feb". */
export function weekLine(gym: Gym, r: Run, date: string) {
  const weeks = programOf(gym, r.program)?.weeks;
  const days = Date.parse(mondayOf(date)) - Date.parse(mondayOf(r.from));
  const week = Math.max(1, Math.round(days / 604_800_000) + 1);
  const end = endOf(gym, r);
  return weeks && end
    ? `Week ${week} of ${weeks}, ends ${dateLine(addDays(end, -1))}`
    : `Since ${dateLine(r.from)}, no end date`;
}

export const onDate = (gym: Gym, date: string) =>
  gym.times
    .filter((t) => t.day === weekdayOf(date) && (t.once ? t.from === date : t.from <= date))
    .sort((a, b) => a.starts.localeCompare(b.starts));

/** A time that had a program, or whose class follows one at its other times, and has none now. */
export const needsProgram = (gym: Gym, t: WeeklyTime, date: string) =>
  !runOn(gym, t, date) &&
  (t.runs.some((r) => r.program && r.from <= date) ||
    gym.times.some((x) => x.id !== t.id && x.cls === t.cls && runOn(gym, x, date)));

/**
 * The session a weekday gets: the one the program already runs that day, else the next in order.
 * So every class on a day does the same session.
 */
export function sessionFor(gym: Gym, program: Program, day: number, order: number) {
  for (const t of gym.times) {
    const r = t.day === day ? t.runs.findLast((x) => x.program === program.id) : undefined;
    if (r) return r.session;
  }
  return order % program.sessions.length;
}

/** What a new time of a class starts with: that day's program, else the one all its times share. */
export function usualPick(gym: Gym, cls: string, day: number, date: string): Pick {
  const runs = gym.times
    .filter((t) => t.cls === cls)
    .map((t) => ({ day: t.day, run: runOn(gym, t, addDays(mondayOf(date), t.day)) }))
    .filter((x): x is { day: number; run: Run } => Boolean(x.run));
  const same = runs.find((x) => x.day === day);
  const shared = new Set(runs.map((x) => x.run.program)).size === 1 ? runs[0] : undefined;
  const found = same ?? shared;
  const program = programOf(gym, found?.run.program);
  if (!found || !program) return noPick;
  return {
    value: program.id,
    name: "",
    session: same ? found.run.session : sessionFor(gym, program, day, 0),
  };
}

/** A pick as a program, made when it is started by name (the same name once). */
function take(gym: Gym, pick: Pick): { gym: Gym; program: string | null } {
  if (pick.value === NONE || !pick.value) return { gym, program: null };
  if (pick.value !== NEW) return { gym, program: pick.value };
  const name = pick.name.trim() || "New program";
  const held = gym.programs.find((p) => p.name === name);
  if (held) return { gym, program: held.id };
  const made: Program = { id: `new-${name}`, name, weeks: 8, sessions: [""], draft: true };
  return { gym: { ...gym, programs: [...gym.programs, made] }, program: made.id };
}

export interface Added {
  cls: GymClass;
  days: number[];
  once: boolean;
  starts: string;
  length: string;
  area: string;
  capacity: string;
  from: string;
  picks: Pick[];
}

export function addTimes(before: Gym, a: Added): { gym: Gym; ids: string[] } {
  let gym = before;
  const ids: string[] = [];
  const times = a.days.map((day, i): WeeklyTime => {
    const pick = a.picks[i] ?? noPick;
    const taken = take(gym, pick);
    gym = taken.gym;
    const id = `t-${before.times.length + i}-${a.cls.name}-${day}-${a.starts}`;
    ids.push(id);
    return {
      id,
      cls: a.cls.name,
      day,
      starts: a.starts,
      length: a.length,
      area: a.area,
      capacity: a.capacity,
      from: a.from,
      booked: 0,
      coach: "",
      runs: taken.program ? [{ program: taken.program, session: pick.session, from: a.from }] : [],
      once: a.once,
    };
  });
  const known = gym.classes.some((c) => c.name === a.cls.name);
  return {
    ids,
    gym: {
      ...gym,
      times: [...gym.times, ...times],
      classes: known ? gym.classes : [...gym.classes, a.cls],
    },
  };
}

const withRun = (runs: Run[], run: Run) =>
  [...runs.filter((r) => r.from !== run.from), run].sort((a, b) => a.from.localeCompare(b.from));

/** A program on the times ticked, from a date; what they ran before stops then. */
export function putProgram(
  before: Gym,
  pick: Pick,
  from: string,
  ids: string[],
  sessions: Record<number, number>,
): Gym {
  const { gym, program } = take(before, pick);
  return {
    ...gym,
    times: gym.times.map((t) =>
      ids.includes(t.id)
        ? { ...t, runs: withRun(t.runs, { program, session: sessions[t.day] ?? 0, from }) }
        : t,
    ),
  };
}

/** A weekly time changed: its own facts, the program it runs on a date and the one after. */
export function saveTime(
  before: Gym,
  time: WeeklyTime,
  date: string,
  now: Pick,
  next: Pick,
  nextFrom: string,
): Gym {
  const held = runOn(before, time, date);
  const a = take(before, now);
  const b = take(a.gym, next);
  let runs = time.runs.filter((r) => r.from <= date);
  if (held && held.program === a.program) {
    runs = runs.map((r) => (r === held ? { ...r, session: now.session } : r));
  } else if (held || a.program) {
    const from = [mondayOf(date), time.from].sort()[1] ?? date;
    runs = withRun(runs, { program: a.program, session: now.session, from });
  }
  if (b.program)
    runs = withRun(runs, { program: b.program, session: next.session, from: nextFrom });
  return { ...b.gym, times: b.gym.times.map((t) => (t.id === time.id ? { ...time, runs } : t)) };
}

const held = (
  cls: string,
  day: number,
  starts: string,
  booked: number,
  coach: string,
  program: string | null = null,
  session = 0,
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
  runs: program ? [{ program, session, from: "2026-12-07" }] : [],
});

export const GYMS: { key: string; label: string; business: string; gym: Gym }[] = [
  {
    key: "own",
    label: "Your gym",
    business: "Ghetto Movement",
    gym: {
      classes: [
        { name: "Handstands", colour: "orange", icon: "person" },
        { name: "Mobility", colour: "teal", icon: "waves" },
        { name: "Open gym", colour: "grey", icon: "door" },
      ],
      programs: [
        { id: "p1", name: "Planche and front lever", weeks: 8, sessions: [""] },
        { id: "p2", name: "Handstand push-ups and chin-ups", weeks: 8, sessions: [""] },
        { id: "p3", name: "Dips and pull-ups", weeks: 8, sessions: [""] },
        { id: "p4", name: "Handstand basics", weeks: 8, sessions: ["Balance", "Press"] },
        { id: "p5", name: "Hips and shoulders", weeks: 6, sessions: [""] },
      ],
      times: [
        held("Handstands", 0, "17:30", 14, "Kai Mercer", "p4", 0),
        held("Mobility", 1, "09:30", 5, "Rosa Delgado", "p5"),
        held("Handstands", 3, "17:30", 12, "Kai Mercer", "p4", 1),
        held("Mobility", 3, "09:30", 6, "Rosa Delgado", "p5"),
        held("Open gym", 5, "09:00", 8, "Tess Walker"),
      ],
    },
  },
  {
    key: "daily",
    label: "Same workout all day",
    business: "Northside Fitness",
    gym: {
      classes: [
        { name: "Group training", colour: "blue", icon: "flame" },
        { name: "Open gym", colour: "grey", icon: "door" },
      ],
      programs: [
        { id: "d1", name: "Daily workouts", weeks: null, sessions: ["", "", "", "", "", ""] },
        { id: "d2", name: "Olympic lifting", weeks: 6, sessions: [""] },
      ],
      times: [
        ...[0, 1, 2, 3, 4].flatMap((day) =>
          ["06:00", "09:30", "17:30"].map((starts, i) =>
            held("Group training", day, starts, 9 + ((day + i) % 5), "Tess Walker", "d1", day),
          ),
        ),
        held("Group training", 5, "08:00", 14, "Kai Mercer", "d1", 5),
        held("Open gym", 6, "09:00", 6, "Kai Mercer"),
      ],
    },
  },
  {
    key: "yoga",
    label: "Yoga studio",
    business: "Still Yoga",
    gym: {
      classes: [
        { name: "Vinyasa", colour: "pink", icon: "flower" },
        { name: "Yin", colour: "indigo", icon: "moon" },
      ],
      programs: [
        {
          id: "y1",
          name: "Beginners course",
          weeks: 6,
          sessions: [""],
        },
      ],
      times: [
        held("Vinyasa", 0, "06:30", 11, "Rosa Delgado", null, 0, "60", "Studio"),
        held("Yin", 1, "19:00", 9, "Rosa Delgado", null, 0, "75", "Studio"),
        held("Vinyasa", 2, "06:30", 12, "Rosa Delgado", null, 0, "60", "Studio"),
        held("Vinyasa", 4, "17:30", 10, "Kai Mercer", null, 0, "60", "Studio"),
        held("Yin", 6, "17:00", 13, "Rosa Delgado", null, 0, "75", "Studio"),
      ],
    },
  },
];
