// Team home (stage 96 step 4): what the team needs from the office today. Tiles for who is working
// today, the timesheets and the time off waiting, and last week's rostered hours; then the time off
// to answer, the timesheets to approve and who is away this week. The view (home-view.tsx) draws
// it; this file holds its data: the host's own reads (x.rostering.me, week, timeWaiting,
// leavePending, awayList), nothing worked out here that the host decides. Times are the business's
// (the roster's zone), never the device's.

import { formatMinutes } from "@composable-os/client";
import {
  addDays,
  awayKind,
  awayWhen,
  dateIn,
  dayLabel,
  type RosteringHooks,
  rosterRefusal,
  weekOf,
} from "@composable-os/pack-rostering/client";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { TeamHomeView, type TeamHomeViewProps } from "./home-view.tsx";

type Hooks = Pick<
  RosteringHooks,
  "useMe" | "useWeek" | "useTimeWaiting" | "useLeavePending" | "useAwayList"
>;

type Waiting = NonNullable<ReturnType<Hooks["useTimeWaiting"]>["data"]>;
type Pending = NonNullable<ReturnType<Hooks["useLeavePending"]>["data"]>;
type Away = NonNullable<ReturnType<Hooks["useAwayList"]>["data"]>;
type Week = NonNullable<ReturnType<Hooks["useWeek"]>["data"]>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A shift's rostered minutes (none for an open-ended one). */
const minutesOf = (s: Week["shifts"][number]) =>
  s.endsAt ? Math.max(0, (Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000) : 0;

/** The view's props from the host's answers. */
export function homeProps(
  {
    today,
    week,
    lastWeek,
    waiting,
    pending,
    away,
  }: {
    today: string;
    week: Week | undefined;
    lastWeek: Week | undefined;
    waiting: Waiting | undefined;
    pending: Pending | undefined;
    away: Away | undefined;
  },
  locale = "en-AU",
): TeamHomeViewProps {
  // A shift is on the date it starts in the business's zone (the roster's), never UTC's: a 6 am
  // shift in Sydney starts the evening before in UTC.
  const zone = week?.zone;
  const todays = (week?.shifts ?? []).filter(
    (s) => dateIn(s.startsAt, zone) === today && !s.uncovered,
  );
  const people = new Set(todays.map((s) => s.account ?? s.name));
  const lastMinutes = (lastWeek?.shifts ?? []).reduce((sum, s) => sum + minutesOf(s), 0);
  // One row a person: their entries waiting, added up.
  const byPerson = new Map<
    string,
    { name: string; entries: number; minutes: number; differ: number; last: string }
  >();
  for (const item of waiting?.items ?? []) {
    const row = byPerson.get(item.account) ?? {
      name: item.name,
      entries: 0,
      minutes: 0,
      differ: 0,
      last: "",
    };
    row.entries += 1;
    row.minutes += item.entry?.minutes ?? 0;
    if (!item.matches) row.differ += 1;
    if (item.entry && item.entry.localDate > row.last) row.last = item.entry.localDate;
    byPerson.set(item.account, row);
  }
  const timesheets = [...byPerson.entries()].map(([account, r], i) => ({
    id: account,
    title: r.name,
    line: plural(r.entries, "entry", "entries"),
    fact1: formatMinutes(r.minutes) || "0 h",
    fact2: r.differ ? `${r.differ} differ` : "As rostered",
    fact3: r.last ? `Last ${dayLabel(r.last, locale)}` : "",
    divider: i > 0,
  }));
  const leave = (pending?.items ?? []).map((r) => ({
    id: r.id,
    title: r.name,
    line: `${r.type.name}, ${dayLabel(r.startDate, locale)}${r.endDate !== r.startDate ? ` to ${dayLabel(r.endDate, locale)}` : ""}`,
    fact1: `Asked ${dayLabel(dateIn(r.askedAt, r.zone), locale)}`,
    fact2: r.shiftCount ? `${plural(r.shiftCount, "shift")} then` : "No shifts then",
    fact3: r.balanceAfter === null ? "" : `${r.balanceAfter} left after it`,
  }));
  const awayRows = (away?.items ?? []).map((a) => ({
    id: a.id,
    title: a.name,
    line: awayWhen(a, locale),
    fact1: awayKind(a.kind),
    fact2: a.note ?? "",
    fact3: "",
  }));
  return {
    workingToday: String(people.size),
    timeToApprove: String(byPerson.size),
    hoursLastWeek: formatMinutes(lastMinutes) || "0 h",
    timeOffToAnswer: String(leave.length),
    detail: plural(todays.length, "shift"),
    attentionLabel: "Working today",
    detail2: waiting ? `${dayLabel(waiting.from, locale)} to ${dayLabel(waiting.to, locale)}` : "",
    attentionLabel2: "Timesheets to approve",
    detail3: `${plural(lastWeek?.shifts.length ?? 0, "shift")} rostered`,
    attentionLabel3: "Hours last week",
    detail4: leave[0] ? leave[0].fact1 : "Nothing waiting",
    attentionLabel4: "Time off to answer",
    workRows: leave,
    count: leave.length,
    workRows2: timesheets,
    count2: timesheets.length,
    workRows3: awayRows,
    count3: awayRows.length,
  };
}

export function TeamHome({ rostering, locale = "en-AU" }: { rostering: Hooks; locale?: string }) {
  const me = rostering.useMe();
  const today = me.data?.today ?? "";
  const monday = today ? weekOf(today) : "";
  const ready = today !== "";
  const week = rostering.useWeek({ from: monday, to: monday ? addDays(monday, 6) : "" }, ready);
  const last = monday ? addDays(monday, -7) : "";
  const lastWeek = rostering.useWeek({ from: last, to: last ? addDays(last, 6) : "" }, ready);
  const waiting = rostering.useTimeWaiting({}, ready);
  const pending = rostering.useLeavePending({}, ready);
  const away = rostering.useAwayList(
    { from: monday || undefined, to: monday ? addDays(monday, 6) : undefined },
    ready,
  );
  if (me.isPending) return <PageSkeleton shape="cards" label="the team" />;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  const error = week.error ?? waiting.error ?? pending.error ?? away.error;
  if (error) return <FieldError>{rosterRefusal(error).message}</FieldError>;
  return (
    <TeamHomeView
      {...homeProps(
        {
          today,
          week: week.data,
          lastWeek: lastWeek.data,
          waiting: waiting.data,
          pending: pending.data,
          away: away.data,
        },
        locale,
      )}
    />
  );
}
