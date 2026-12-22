// Dummy data for the Hours previews: a small plumbing business's week (Monday 2 March 2026). Jo in
// the office reads it. Liam, the apprentice, is at TAFE on Thursdays; Pat in the warehouse works
// Monday to Thursday and has one Friday morning this week only.
import type { RosteringOperations } from "@composable-os/pack-rostering/client";
import { type Answers, at, dayAfter, TIME_ZONE, TODAY } from "../../src/fake.ts";

type Out<K extends keyof RosteringOperations> = RosteringOperations[K]["output"];
type Person = Out<"x.rostering.hoursWeek">["people"][number];
type Line = Person["lines"][number];
type Day = Person["days"][number];
type Weekday = Day["weekday"];

const KEYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const dates = KEYS.map((_, i) => dayAfter(i));
const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri"];

const line = (id: string, days: Weekday[], starts: string, length = 510): Line => ({
  id,
  days,
  starts,
  length,
  breakMinutes: 30,
  firstDate: "2026-01-05",
  lastDate: null,
});
const finish = (starts: string, length: number) => {
  const [h = 0, m = 0] = starts.split(":").map(Number);
  const end = h * 60 + m + length;
  return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
};

function person(
  account: string,
  name: string,
  lines: Line[],
  extra: {
    off?: Partial<Record<Weekday, Day["off"]>>;
    also?: Partial<Record<Weekday, [string, number]>>;
  } = {},
): Person {
  let weekMinutes = 0;
  const days = KEYS.map((weekday, i): Day => {
    const date = dates[i] as string;
    const usual = lines.find((l) => l.days.includes(weekday));
    const other = extra.also?.[weekday];
    const shifts: Day["shifts"] = [];
    if (usual) {
      shifts.push({
        id: `${account}-${weekday}`,
        startsAt: at(usual.starts, date),
        endsAt: at(finish(usual.starts, usual.length), date),
        breakMinutes: usual.breakMinutes,
        paidMinutes: usual.length - usual.breakMinutes,
        asUsual: true,
      });
    } else if (other) {
      shifts.push({
        id: `${account}-${weekday}`,
        startsAt: at(other[0], date),
        endsAt: at(finish(other[0], other[1]), date),
        breakMinutes: 0,
        paidMinutes: other[1],
        asUsual: false,
      });
    }
    weekMinutes += shifts.reduce((sum, s) => sum + s.paidMinutes, 0);
    return {
      date,
      weekday,
      usual: usual
        ? { starts: usual.starts, length: usual.length, breakMinutes: usual.breakMinutes }
        : null,
      off: extra.off?.[weekday] ?? null,
      shifts,
    };
  });
  return {
    account,
    name,
    lines,
    usualMinutes: lines.reduce((sum, l) => sum + (l.length - l.breakMinutes) * l.days.length, 0),
    weekMinutes,
    days,
  };
}

export const hoursPeople: Person[] = [
  person("acc_dale", "Dale Nguyen", [line("l_dale", WEEKDAYS, "07:00")]),
  person("acc_jo", "Jo Marsh", [line("l_jo", WEEKDAYS, "08:00")]),
  person("acc_liam", "Liam Kelly", [line("l_liam", ["mon", "tue", "wed", "fri"], "07:00")], {
    off: { thu: "tafe" },
  }),
  person("acc_pat", "Pat Marsh", [line("l_pat", ["mon", "tue", "wed", "thu"], "07:30")], {
    also: { fri: ["07:30", 240] },
  }),
  person("acc_priya", "Priya Shah", [line("l_priya", WEEKDAYS, "07:00")]),
  person("acc_sam", "Sam Okafor", [line("l_sam", WEEKDAYS, "07:00")]),
];

const names = hoursPeople.map((p) => ({ account: p.account, name: p.name ?? "" }));
const usualOf = (account: string): Out<"x.rostering.usualHours"> => {
  const who = hoursPeople.find((p) => p.account === account);
  return {
    account,
    lines: who?.lines ?? [],
    later: [],
    daysOff: (who?.days ?? []).flatMap((d) =>
      d.off ? [{ weekday: d.weekday, reason: d.off }] : [],
    ),
    paidMinutes: who?.usualMinutes ?? 0,
  };
};

export const hoursAnswers: Answers<RosteringOperations> = {
  "x.rostering.me": {
    account: "acc_jo",
    name: "Jo Marsh",
    rosters: true,
    pays: true,
    zone: TIME_ZONE,
    today: TODAY,
    cutoffMinutes: 120,
    uncoveredDays: 14,
  },
  "x.rostering.people": { people: names, kinds: [], truncated: false },
  "x.rostering.hoursWeek": { zone: TIME_ZONE, dates, people: hoursPeople },
  "x.rostering.usualHours": (input: { account: string }) => usualOf(input.account),
};
