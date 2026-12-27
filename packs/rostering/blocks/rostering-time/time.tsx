// Timesheets (stage 96 step 4): the time waiting for approval, a row a person, sorted into longer
// than rostered, shorter than rostered and as rostered. The view (time-view.tsx) draws it; this
// file holds its data, the host's own read (x.rostering.timeWaiting): each entry beside its shift
// and the tolerance either way.
import { formatMinutes } from "@composable-os/client";
import { dayLabel, type RosteringHooks, rosterRefusal } from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { TimesheetsView, type TimesheetsViewProps } from "./time-view.tsx";

type Hooks = Pick<RosteringHooks, "useTimeWaiting">;
type Waiting = NonNullable<ReturnType<Hooks["useTimeWaiting"]>["data"]>;

const span = (a: string, b: string) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 60000);
const hours = (m: number) => formatMinutes(Math.round(m)) || "0 h";
/** "1 entry" or "3 entries": the words under `key`, by how many there are. */
const counted = (key: string, count: number) =>
  t(`${key}.${count === 1 ? "one" : "many"}`, { count });

/** One person's waiting time, added up: what they recorded and what they were rostered. */
export function timesheets(waiting: Waiting | undefined) {
  const people = new Map<
    string,
    { name: string; entries: number; worked: number; rostered: number; last: string }
  >();
  // A shift may hold several entries (a morning and an afternoon): its rostered time counts once.
  const counted = new Set<string>();
  for (const item of waiting?.items ?? []) {
    const p = people.get(item.account) ?? {
      name: item.name,
      entries: 0,
      worked: 0,
      rostered: 0,
      last: "",
    };
    if (item.entry) {
      p.entries += 1;
      p.worked += item.entry.minutes ?? 0;
      if (item.entry.localDate > p.last) p.last = item.entry.localDate;
    }
    const shift = item.shift
      ? `${item.account}\u0000${item.shift.object}\u0000${item.shift.id}`
      : "";
    if (item.shift && !counted.has(shift)) {
      counted.add(shift);
      p.rostered += span(item.shift.startsAt, item.shift.endsAt);
    }
    people.set(item.account, p);
  }
  const tolerance = waiting?.tolerance ?? 0;
  return [...people.entries()].map(([account, p]) => ({
    account,
    ...p,
    over: p.worked - p.rostered > tolerance ? p.worked - p.rostered : 0,
    under: p.rostered - p.worked > tolerance ? p.rostered - p.worked : 0,
  }));
}

/** The view's props from the host's answer. */
export function timeProps(waiting: Waiting | undefined, locale = "en-AU"): TimesheetsViewProps {
  const sheets = timesheets(waiting);
  const row = (s: (typeof sheets)[number]) => ({
    id: s.account,
    title: s.name,
    line: counted("trade.time.entries", s.entries),
    fact1: hours(s.worked),
    fact2: t("trade.time.rostered", { hours: hours(s.rostered) }),
    fact3: s.last ? t("trade.time.lastWorked", { day: dayLabel(s.last, locale) }) : "",
  });
  const longer = sheets.filter((s) => s.over);
  const shorter = sheets.filter((s) => s.under);
  const asRostered = sheets.filter((s) => !s.over && !s.under);
  const worked = sheets.reduce((sum, s) => sum + s.worked, 0);
  const rostered = sheets.reduce((sum, s) => sum + s.rostered, 0);
  const overtime = sheets.reduce((sum, s) => sum + s.over, 0);
  return {
    weekTitle: waiting
      ? t("trade.time.weekEnding", { day: dayLabel(waiting.to, locale) })
      : t("trade.time.title"),
    toApprove: String(sheets.length),
    detail: counted("trade.time.waiting", sheets.length),
    attentionLabel: t("trade.time.attention"),
    detail2: t("trade.time.rostered", { hours: hours(rostered) }),
    hoursWorked: hours(worked),
    attentionLabel2: t("trade.time.attention"),
    detail3:
      longer.map((s) => `${s.name} ${hours(s.over)}`).join(", ") || t("trade.time.noOvertime"),
    overtime: hours(overtime),
    attentionLabel3: t("trade.time.attention"),
    detail4: waiting
      ? t("trade.time.payPeriod", {
          from: dayLabel(waiting.from, locale),
          to: dayLabel(waiting.to, locale),
        })
      : "",
    payRun: waiting?.to ?? "",
    attentionLabel4: t("trade.time.attention"),
    workRows: longer.map((s, i) => ({
      ...row(s),
      attention: t("trade.time.over", { hours: hours(s.over) }),
      divider: i > 0,
    })),
    count: longer.length,
    workRows2: shorter.map((s) => ({
      ...row(s),
      attention: t("trade.time.short", { hours: hours(s.under) }),
    })),
    count2: shorter.length,
    workRows3: asRostered.map((s, i) => ({ ...row(s), divider: i > 0 })),
    count3: asRostered.length,
    // A timesheet open, approved, all approved (the view's open, approved and allApproved states,
    // drawn for the frames): this screen opens none until stage 58 step 6 builds them.
    title6: "",
    description: "",
    label: "",
    name: "",
    day: "",
    hours: "",
    day2: "",
    hours2: "",
    day3: "",
    hours3: "",
    day4: "",
    hours4: "",
    day5: "",
    hours5: "",
    total: "",
    note: "",
    when: "",
    timeZone: null,
    what: "",
    workRows4: [],
    workRows5: [],
    count4: 0,
    approved2: "",
  };
}

export function Timesheets({ rostering, locale = "en-AU" }: { rostering: Hooks; locale?: string }) {
  const waiting = rostering.useTimeWaiting({});
  if (waiting.isPending) return <PageSkeleton shape="table" label={t("trade.time.title")} />;
  if (waiting.error) return <FieldError>{rosterRefusal(waiting.error).message}</FieldError>;
  return <TimesheetsView {...timeProps(waiting.data, locale)} />;
}
