// One class: its weeks down the page, and a workout for each of its days across.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { addDays, dateLine } from "../model.ts";
import { ClassIcon } from "../parts.tsx";
import type { Week } from "./blocks.ts";
import {
  contentOf,
  DAYS,
  datesIn,
  different,
  filled,
  type GymClass,
  gapsIn,
  isEmptyWeek,
  isPressing,
  isWritten,
  latest,
  moved,
  nextStart,
  repeating,
  THIS_WEEK,
  whenText,
  withWeekAt,
  workoutOn,
} from "./class-plan.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { colourOf } from "./phase-look.ts";
import type { PhaseLabel } from "./phases.ts";
import { TODAY } from "./when.ts";
import { exerciseNames } from "./workout-heading.tsx";

const NAMES: Record<string, string> = {
  [addDays(THIS_WEEK, -7)]: "Last week",
  [THIS_WEEK]: "This week",
  [addDays(THIS_WEEK, 7)]: "Next week",
};
const nameOf = (monday: string) => NAMES[monday] ?? `Week of ${dateLine(monday)}`;
/** Empty weeks after what is planned, to write in. */
const ROOM = 4;

export function ClassWeeks({
  c,
  labels,
  near,
  onBack,
  onDay,
  onProgram,
  onLabel,
  onChange,
}: {
  c: GymClass;
  labels: PhaseLabel[];
  /** The week somebody was in, to come back to. */
  near?: string | undefined;
  onBack: () => void;
  onDay: (date: string) => void;
  /** To add one from this Monday. */
  onProgram: (monday: string) => void;
  /** To say which phase this week is in. */
  onLabel: (monday: string) => void;
  onChange: (change: (now: GymClass) => GymClass, said?: string) => void;
}) {
  const lastWeek = addDays(THIS_WEEK, -7);
  const [from, setFrom] = useState(() => {
    // On a phone last week would take the whole screen.
    const first = innerWidth < 768 ? THIS_WEEK : lastWeek;
    return near && near < first ? near : first;
  });
  const [more, setMore] = useState(0);
  const mondays = Object.keys(c.weeks).sort();
  const [oldest = lastWeek] = mondays;
  const until = addDays(latest(nextStart(c), near ?? ""), 7 * (ROOM + more));
  const shown: string[] = [];
  for (let m = from; m < until; m = addDays(m, 7)) shown.push(m);
  const columns = { "--days": c.days.length } as CSSProperties;

  const back = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (near)
      back.current?.querySelector(`[data-week="${near}"]`)?.scrollIntoView({ block: "center" });
  }, [near]);

  const actionsFor = (monday: string): CardAction[] => {
    const week = c.weeks[monday];
    const empty = isEmptyWeek(c, monday);
    const gaps = gapsIn(c, monday).length;
    const later = mondays.some((m) => m > monday);
    return [
      ...(empty && gaps > 0
        ? [
            {
              label: "Same as last week",
              onSelect: () =>
                onChange(
                  (now) => repeating(now, monday),
                  `${nameOf(monday)} is the same as the one before`,
                ),
            },
          ]
        : []),
      ...(!empty && !week?.repeats && gaps > 0
        ? [
            {
              label: "Fill the gaps from last week",
              onSelect: () =>
                onChange((now) => filled(now, monday), "Gaps filled from the week before"),
            },
          ]
        : []),
      ...(week?.repeats
        ? [
            {
              label: "Make this week different",
              onSelect: () => onChange((now) => different(now, monday)),
            },
          ]
        : []),
      { label: "Add a program from here", onSelect: () => setTimeout(() => onProgram(monday)) },
      ...(week && !empty
        ? [{ label: "Set phase", onSelect: () => setTimeout(() => onLabel(monday)) }]
        : []),
      ...(!empty || later
        ? [
            {
              label: "Push back a week from here",
              onSelect: () =>
                onChange((now) => moved(now, monday, 7), "Everything from here is a week later"),
            },
          ]
        : []),
      ...(empty && later
        ? [
            {
              label: "Close this gap",
              onSelect: () =>
                onChange(
                  (now) => moved(withWeekAt(now, monday, undefined), addDays(monday, 7), -7),
                  "Everything after is a week sooner",
                ),
            },
          ]
        : []),
      ...(empty
        ? []
        : [
            {
              label: "Clear this week",
              onSelect: () =>
                onChange((now) => withWeekAt(now, monday, undefined), `${nameOf(monday)} cleared`),
            },
          ]),
    ];
  };

  return (
    <div ref={back} className="mx-auto flex w-full max-w-6xl flex-col gap-4" style={columns}>
      <header className="flex flex-col gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 self-start text-muted-foreground"
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden />
          Classes
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <ClassIcon look={c.look} className="size-9 rounded-md" />
          <div className="mr-auto">
            <h1 className="text-xl font-semibold">{c.name}</h1>
            <p className="text-sm text-muted-foreground">{whenText(c)}</p>
          </div>
          <Button variant="outline" onClick={() => onProgram(nextStart(c))}>
            <PlusIcon aria-hidden />
            Add a program
          </Button>
        </div>
      </header>
      {oldest < from ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={() => setFrom(latest(addDays(from, -28), oldest))}
        >
          Show earlier weeks
        </Button>
      ) : null}
      <div>
        <div
          aria-hidden
          className="grid grid-cols-[8.5rem_repeat(var(--days),minmax(0,1fr))_2.25rem] gap-2 pb-1 pl-4 text-sm font-medium text-muted-foreground phone:hidden"
        >
          <span />
          {c.days.map(({ day }) => (
            <span key={day} className="px-3">
              {DAYS[day]}
            </span>
          ))}
        </div>
        <ol className="flex flex-col">
          {shown.map((monday) => {
            const id = c.weeks[monday]?.label;
            const label = labels.find((l) => l.id === id);
            const before = c.weeks[addDays(monday, -7)]?.label;
            return (
              <WeekRow
                key={monday}
                c={c}
                monday={monday}
                label={label}
                starts={!!label && (before !== id || monday === from)}
                actions={actionsFor(monday)}
                onDay={onDay}
              />
            );
          })}
        </ol>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        onClick={() => setMore((n) => n + 8)}
      >
        Show more weeks
      </Button>
    </div>
  );
}

function WeekRow({
  c,
  monday,
  label,
  starts,
  actions,
  onDay,
}: {
  c: GymClass;
  monday: string;
  label: PhaseLabel | undefined;
  /** It is the first of its phase. */
  starts: boolean;
  actions: CardAction[];
  onDay: (date: string) => void;
}) {
  const dates = datesIn(c, monday);
  const { from } = contentOf(c, monday);
  const repeated = from !== monday;
  const now = monday === THIS_WEEK;
  const near = monday in NAMES;
  return (
    <li
      data-week={monday}
      aria-label={nameOf(monday)}
      className={cn(
        "relative grid grid-cols-[8.5rem_repeat(var(--days),minmax(0,1fr))_2.25rem] gap-2 py-1.5 pl-4",
        "phone:grid-cols-[minmax(0,1fr)_2.25rem] phone:gap-x-2 phone:gap-y-1 phone:py-3",
        monday < THIS_WEEK && "opacity-70",
      )}
    >
      {label ? (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ backgroundColor: colourOf(label.colour) }}
        />
      ) : null}
      <div className="py-1.5 text-sm phone:flex phone:flex-wrap phone:items-baseline phone:gap-x-2 phone:py-0 phone:text-base">
        <h2 className={cn("font-medium", now && "font-bold")}>{nameOf(monday)}</h2>
        {near ? <p className="text-sm text-muted-foreground">{dateLine(monday)}</p> : null}
        {repeated ? (
          <p className="text-sm text-muted-foreground">Repeats {dateLine(from)}</p>
        ) : null}
        {starts ? <p className="text-sm font-medium">{label?.name}</p> : null}
      </div>
      <CardMenu
        actions={actions}
        label={`Options for ${nameOf(monday)}`}
        className="mr-0 self-start phone:mr-0 md:order-last"
      />
      {dates.map(({ date }) => (
        <DayCell
          key={date}
          date={date}
          week={workoutOn(c, date)}
          repeated={repeated}
          detailed={!repeated || near}
          onOpen={() => onDay(date)}
        />
      ))}
    </li>
  );
}

function DayCell({
  date,
  week,
  repeated,
  detailed,
  onOpen,
}: {
  date: string;
  week: Week | undefined;
  /** It is written in another week. */
  repeated: boolean;
  /** Its exercises too, not only its name. */
  detailed: boolean;
  onOpen: () => void;
}) {
  const full = isWritten(week);
  // On a phone, one line.
  const short = !full || !detailed;
  const pressing = !full && isPressing(date);
  const on = new Date(date)
    .toLocaleDateString("en-AU", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
    .split(",")[0];
  return (
    <button
      type="button"
      className={cn(
        "flex min-h-11 min-w-0 cursor-pointer flex-col gap-0.5 rounded-lg border px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring phone:col-span-2",
        short && "phone:flex-row phone:items-baseline phone:gap-3",
        !full
          ? "border-dashed border-input hover:bg-muted"
          : repeated
            ? "border-transparent bg-muted hover:bg-accent"
            : "border-border bg-card hover:bg-accent",
        pressing && "border-destructive/60",
        date === TODAY && "border-foreground",
      )}
      onClick={onOpen}
    >
      <span className={cn("text-xs text-muted-foreground", short && "phone:w-20 phone:shrink-0")}>
        <span className="md:sr-only">{on} </span>
        {date === TODAY ? "Today" : dateLine(date)}
      </span>
      {full ? (
        <>
          <span className={repeated ? "font-medium" : "font-semibold"}>
            {week.workouts[0]?.name || "Workout"}
          </span>
          {detailed ? (
            <span className="line-clamp-2 text-muted-foreground">
              {week.blocks
                .map((b) => exerciseNames(week, b))
                .filter(Boolean)
                .join(", ")}
            </span>
          ) : null}
        </>
      ) : (
        <span className={pressing ? "font-medium text-destructive" : "text-muted-foreground"}>
          Nothing yet
        </span>
      )}
    </button>
  );
}
