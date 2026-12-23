// The schedule by crew (stage 104 step 7): a crew is the people who usually go out together,
// named for their vehicle, and a person on no crew is a crew of one. The schedule has a row for
// each. A visit is still booked to people (their crew places on the roster): a crew only groups
// the rows, so nothing here writes. A job booked for whole days is one visit a day, sharing a
// span, and is drawn as one bar across the days that follow each other.

import { addDays, dateIn, formatClockRange, formatDay, momentAt } from "@composable-os/client";
import type { DayVisit, ListedRecord, Run, ScheduleShift, Visit } from "./index.ts";

export const CREW_TEAM_OBJECT = "jobs.crewteam";
export const CREW_MEMBER_OBJECT = "jobs.crewmember";

/** A crew and the people usually on it, the one who leads it first. */
export interface Crew {
  id: string;
  name: string;
  vehicle: string | null;
  members: { account: string; lead: boolean }[];
}

const str = (x: unknown) => (typeof x === "string" && x.length ? x : null);
const ref = (x: unknown) =>
  str(x) ?? (x && typeof x === "object" && "id" in x ? str((x as { id: unknown }).id) : null);

/** The crews as record.list answers them and their members, in the schedule's order. */
export function crewsOf(teams: ListedRecord[], members: ListedRecord[]): Crew[] {
  const order = (r: ListedRecord) =>
    typeof r.values.sort === "number" ? r.values.sort : Number.POSITIVE_INFINITY;
  return [...teams]
    .sort(
      (a, b) =>
        order(a) - order(b) ||
        (str(a.values.name) ?? "").localeCompare(str(b.values.name) ?? "", undefined, {
          numeric: true,
        }),
    )
    .map((team) => ({
      id: team.id,
      name: str(team.values.name) ?? "",
      vehicle: str(team.values.vehicle),
      members: members
        .filter((m) => ref(m.values.crew) === team.id)
        .flatMap((m) => {
          const account = ref(m.values.staff);
          return account ? [{ account, lead: m.values.lead === true }] : [];
        })
        .sort((a, b) => Number(b.lead) - Number(a.lead)),
    }));
}

/** A row of the schedule: a crew, or a person on no crew. */
export interface CrewRow<S extends ScheduleShift = ScheduleShift> {
  /** The crew's id, or the person's account. */
  key: string;
  /** Null for a person on no crew. */
  crewId: string | null;
  /** The crew's name, or the person's. */
  name: string;
  /** Who is on it: a crew's usual people, the one who leads it first. A name is "" until known. */
  people: { account: string; name: string; lead: boolean }[];
  /** Each day's visits in time order, a visit two of its people are on counted once. */
  days: DayVisit<S>[][];
}

/**
 * The week by crew, from each day's runs (one a person): every crew has a row, with visits or
 * without, in the crews' order; then each person on no crew who has a visit, by name. `names`
 * gives a name to a crew member with no visit in the week.
 */
export function crewsOfWeek<S extends ScheduleShift>(
  runsByDay: Run<S>[][],
  crews: Crew[],
  names: ReadonlyMap<string, string> = new Map(),
): CrewRow<S>[] {
  const crewOf = new Map<string, Crew>();
  for (const crew of crews) for (const m of crew.members) crewOf.set(m.account, crew);
  const seen = new Map<string, string>();
  for (const runs of runsByDay)
    for (const run of runs) for (const p of run.crew) if (p.name) seen.set(p.account, p.name);
  const nameOf = (account: string) => seen.get(account) ?? names.get(account) ?? "";
  const empty = () => runsByDay.map((): DayVisit<S>[] => []);

  const rows = new Map<string, CrewRow<S>>();
  for (const crew of crews) {
    rows.set(crew.id, {
      key: crew.id,
      crewId: crew.id,
      name: crew.name,
      people: crew.members.map((m) => ({ ...m, name: nameOf(m.account) })),
      days: empty(),
    });
  }
  const alone: CrewRow<S>[] = [];
  runsByDay.forEach((runs, day) => {
    for (const run of runs) {
      const person = run.crew[0];
      if (!person) continue;
      const crew = crewOf.get(person.account);
      let row = rows.get(crew?.id ?? person.account);
      if (!row) {
        row = {
          key: person.account,
          crewId: null,
          name: nameOf(person.account),
          people: [{ account: person.account, name: nameOf(person.account), lead: true }],
          days: empty(),
        };
        rows.set(person.account, row);
        alone.push(row);
      }
      const visits = row.days[day];
      if (!visits) continue;
      for (const visit of run.visits) {
        if (!visits.some((v) => v.key === visit.key)) visits.push(visit);
      }
    }
  });
  for (const row of rows.values())
    for (const visits of row.days) visits.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  alone.sort((a, b) => a.name.localeCompare(b.name));
  return [...[...rows.values()].filter((r) => r.crewId !== null), ...alone];
}

/** The line under a crew's name: "Dale Nguyen with Liam Kelly"; "" for a person on no crew. */
export function crewPeople(row: Pick<CrewRow, "crewId" | "people">): string {
  if (row.crewId === null) return "";
  const named = row.people.map((p) => p.name).filter(Boolean);
  const [first, ...rest] = named;
  if (!first) return "";
  if (!rest.length) return first;
  const last = rest.pop();
  return `${first} with ${rest.length ? `${rest.join(", ")} and ${last}` : last}`;
}

/** A job booked for whole days, as one bar: the days of `dates` it covers without a gap. */
export interface DayBar {
  span: string;
  /** Index into the dates of its first and last day. */
  first: number;
  last: number;
  /** One visit a day, in date order. */
  visits: Visit[];
}

/**
 * The bars of a week: the whole-day visits that share a span, on days that follow each other. A
 * day moved or cancelled out of the middle leaves two bars; a whole day on its own is a bar of
 * one day.
 */
export function dayBars(visits: Visit[], dates: string[], zone: string): DayBar[] {
  const bars: DayBar[] = [];
  const open = new Map<string, DayBar>();
  const placed = visits
    .filter((v) => v.wholeDay && v.starts)
    .map((v) => ({ visit: v, day: dates.indexOf(dateIn(v.starts, zone)) }))
    .filter((p) => p.day >= 0)
    .sort((a, b) => a.day - b.day);
  for (const { visit, day } of placed) {
    const span = visit.span ?? visit.id;
    const bar = open.get(span);
    if (bar && bar.last === day - 1) {
      bar.last = day;
      bar.visits.push(visit);
    } else if (!bar || bar.last !== day) {
      const next = { span, first: day, last: day, visits: [visit] };
      bars.push(next);
      open.set(span, next);
    }
  }
  return bars;
}

/** One crew's day, or the day of a person on no crew: a column of the day. */
export interface CrewRun<S extends ScheduleShift = ScheduleShift> extends Run<S> {
  /** The crew's name; null for a person on no crew. */
  name: string | null;
}

/**
 * A day by crew, from the day's runs (one a person): a column for each crew with a visit that
 * day, in the crews' order, then each person on no crew. A crew's people are who is on its visits
 * that day (an apprentice at college is not on them), the one who leads the crew first.
 */
export function crewRunsOfDay<S extends ScheduleShift>(
  runs: Run<S>[],
  crews: Crew[],
): CrewRun<S>[] {
  return crewsOfWeek([runs], crews).flatMap((row): CrewRun<S>[] => {
    const visits = row.days[0] ?? [];
    if (!visits.length) return [];
    if (row.crewId === null) {
      return [{ key: row.key, name: null, crew: [{ account: row.key, name: row.name }], visits }];
    }
    const rank = new Map(row.people.map((p, i) => [p.account, i]));
    const on = new Map<string, { account: string; name: string }>();
    for (const visit of visits)
      for (const p of visit.crew) on.set(p.account, { account: p.account, name: p.name });
    const crew = [...on.values()].sort(
      (a, b) =>
        (rank.get(a.account) ?? rank.size) - (rank.get(b.account) ?? rank.size) ||
        a.name.localeCompare(b.name),
    );
    return [{ key: row.key, name: row.name, crew, visits }];
  });
}

/** Who a visit can be given to: a crew (its usual people), or a person on no crew. */
export interface CrewChoice {
  /** "crew:<id>" or "person:<account>". */
  value: string;
  crewId: string | null;
  /** The crew's name, or the person's. */
  title: string;
  /** A crew's people, the one who leads first; "" for a person. */
  line: string;
  accounts: string[];
}

/**
 * The choices for a booking's crew, from the crews and the people on the roster: each crew with
 * someone on it, in the crews' order, then everyone on no crew, by name. A crew whose people are
 * not on the roster any more is left out.
 */
export function crewChoices(
  crews: Crew[],
  people: readonly { account: string; name: string }[],
): CrewChoice[] {
  const names = new Map(people.map((p) => [p.account, p.name]));
  const taken = new Set<string>();
  const out: CrewChoice[] = [];
  for (const crew of crews) {
    const members = crew.members.filter((m) => names.has(m.account));
    if (!members.length) continue;
    for (const m of members) taken.add(m.account);
    out.push({
      value: `crew:${crew.id}`,
      crewId: crew.id,
      title: crew.name,
      line: crewPeople({
        crewId: crew.id,
        people: members.map((m) => ({ ...m, name: names.get(m.account) ?? "" })),
      }),
      accounts: members.map((m) => m.account),
    });
  }
  const alone = people
    .filter((p) => !taken.has(p.account))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const p of alone) {
    out.push({
      value: `person:${p.account}`,
      crewId: null,
      title: p.name,
      line: "",
      accounts: [p.account],
    });
  }
  return out;
}

/** One working day of a booking for whole days. */
export interface WorkingDay {
  date: string;
  starts: string;
  ends: string;
}

/**
 * The working days a booking for whole days covers: `count` days from `date` on, Saturdays and
 * Sundays skipped, each from 7 am to 3:30 pm in the zone. The hours are a stand-in until a crew's
 * usual hours say them (stage 104 step 8); the host still refuses anyone booked elsewhere.
 */
export function workingDaysFrom(date: string, count: number, zone: string): WorkingDay[] {
  const out: WorkingDay[] = [];
  for (let day = date; out.length < count && out.length < 31; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    out.push({ date: day, starts: momentAt(day, 7, 0, zone), ends: momentAt(day, 15, 30, zone) });
  }
  return out;
}

/** How busy a crew is over a booking: who is asked, and what they are already on. */
export interface CrewLoad {
  /** For a window: the crew is on nothing that overlaps it. */
  free: boolean;
  /** For whole days: each day's date and the visits the crew is already on that day. */
  days: { date: string; visits: number }[];
}

/**
 * What a crew is already on, from the roster's shifts: for a window (`at`), whether any of its
 * people is on something that overlaps it; for whole days (`dates`), how many visits its people
 * are on each day, a visit two of them share counted once. The host still decides on booking:
 * this only says what the office will see refused or have to move.
 */
export function crewLoad(
  accounts: readonly string[],
  shifts: readonly ScheduleShift[],
  zone: string,
  over: { at?: { startsAt: string; endsAt: string }; dates?: readonly string[] },
): CrewLoad {
  const mine = shifts.filter((s) => !s.uncovered && s.account && accounts.includes(s.account));
  const from = over.at ? Date.parse(over.at.startsAt) : Number.NaN;
  const to = over.at ? Date.parse(over.at.endsAt) : Number.NaN;
  const free = !mine.some((s) => {
    const start = Date.parse(s.startsAt);
    const end = s.endsAt ? Date.parse(s.endsAt) : start;
    return start < to && end > from;
  });
  const days = (over.dates ?? []).map((date) => ({
    date,
    visits: new Set(
      mine
        .filter((s) => dateIn(s.startsAt, zone) === date)
        .map((s) => [s.startsAt, s.endsAt ?? "", s.place ?? "", s.title].join("|")),
    ).size,
  }));
  return { free, days };
}

/** Someone a booking left off its crew, and the visits' starts on the days they do not work. */
export interface LeftOff {
  name: string;
  starts: string[];
}

/** A list in words: "Thu 5 Jun", "Thu 5 Jun or Fri 6 Jun", "Tue, Wed or Thu". */
const either = (items: readonly string[]) =>
  items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;

/**
 * When a visit is, for the note after it is booked or moved: "Thu 5 Jun, 7:00 am to 9:00 am". The
 * day is the business's: 7 am in Sydney is still the day before in UTC.
 */
export function visitWhen(startsAt: string, endsAt: string, zone: string): string {
  const day = formatDay(dateIn(startsAt, zone), { weekday: "short", year: false });
  return `${day}, ${formatClockRange(startsAt, endsAt, zone)}`;
}

/** One day a crew is asked about before booking (`x.jobs.crewDays`). */
export interface CrewDay {
  starts: string;
  notWorking: string[];
  nobody: boolean;
}

/**
 * What a crew's line says, before booking, about who does not work the days asked for (stage 104
 * step 8): "Liam Kelly does not work that day", for several days "Liam Kelly does not work Thu 5
 * Jun", and "Nobody on this crew works that day" when booking it would be refused. Everyone
 * works: "".
 */
export function notWorkingWords(
  days: readonly CrewDay[],
  people: readonly { account: string; name: string }[],
  zone: string,
): string {
  const day = (at: string) => formatDay(dateIn(at, zone), { weekday: "short", year: false });
  const one = days.length < 2;
  const empty = days.filter((d) => d.nobody).map((d) => d.starts);
  if (empty.length) return `Nobody on this crew works ${one ? "that day" : either(empty.map(day))}`;
  return people
    .flatMap((person) => {
      const off = days.filter((d) => d.notWorking.includes(person.account)).map((d) => d.starts);
      if (!off.length) return [];
      return [`${person.name} does not work ${one ? "that day" : either(off.map(day))}`];
    })
    .join(". ");
}

/**
 * Who of a crew does not work one day, as the week says it in that day's box: their names, or
 * "The whole crew" when nobody on it works. Everyone works: "".
 */
export function awayWords(
  day: Pick<CrewDay, "notWorking" | "nobody"> | undefined,
  people: readonly { account: string; name: string }[],
): string {
  if (!day) return "";
  if (day.nobody && people.length > 1) return "The whole crew";
  const names = people
    .filter((person) => day.nobody || day.notWorking.includes(person.account))
    .map((person) => person.name)
    .filter(Boolean);
  const last = names.pop();
  // Nobody works and no name is known yet: the day still says so.
  if (!last) return day.nobody ? "The whole crew" : "";
  return names.length ? `${names.join(", ")} and ${last}` : last;
}

/**
 * The same for a crew's column on the day, as one line under its name: "Not working: Liam Kelly",
 * "Not working: the whole crew". Everyone works: "".
 */
export function awayLine(
  day: Pick<CrewDay, "notWorking" | "nobody"> | undefined,
  people: readonly { account: string; name: string }[],
): string {
  const who = awayWords(day, people);
  if (!who) return "";
  return `Not working: ${who === "The whole crew" ? "the whole crew" : who}`;
}

/**
 * Who a booking left off, in words, for the note after it: a crew follows its people's usual
 * hours, so someone who does not work a day is not on that day's visit (stage 104 step 8). One
 * visit says "that day"; a booking for several days names each person's days. Nobody: "".
 */
export function leftOffWords(left: readonly LeftOff[], days: number, zone: string): string {
  return left
    .filter((person) => person.starts.length)
    .map((person) => {
      if (days < 2) return `${person.name} does not work that day and is not on it.`;
      const dates = person.starts.map((at) =>
        formatDay(dateIn(at, zone), { weekday: "short", year: false }),
      );
      const then = dates.length < 2 ? "that day" : "those days";
      return `${person.name} does not work ${either(dates)} and is not on it ${then}.`;
    })
    .join(" ");
}
