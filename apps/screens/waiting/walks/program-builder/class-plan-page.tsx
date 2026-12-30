// Every class's plan: months, weeks or days across, a row for each class, a bar for each program and a mark for each other date. Among the days, each workout is under its own date.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, type PointerEvent as Pointer, useState } from "react";
import { hexOf, inkOn } from "../looks.ts";
import { addDays, dateLine, mondayOf, weekdayOf, weeksBetween } from "../model.ts";
import { ClassIcon } from "../parts.tsx";
import { DAYS, shortDay } from "./class-days.ts";
import {
  barText,
  type ClassDate,
  type ClassProgram,
  datesOf,
  daysBetween,
  daysText,
  emptyFrom,
  endOf,
  type GymClass,
  lengthOf,
  missingIn,
  mostWeeks,
  nameOf,
  programAt,
  type Stream,
  stretchesOf,
  THIS_WEEK,
  timesText,
  weeksLine,
} from "./class-plan.ts";
import {
  aroundToday,
  later,
  type Shown,
  shownFrom,
  startOf,
  stepOf,
  ZOOMS,
  type Zoom,
} from "./class-zoom.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { TODAY } from "./when.ts";
import { exerciseNames } from "./workout-heading.tsx";

const ROW = "grid grid-cols-[14rem_minmax(0,1fr)] phone:grid-cols-[minmax(0,1fr)]";
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** How high a bar is, and the workouts under it among the days. */
const barHeight = (zoom: Zoom) => (zoom === "days" ? 34 : 44);
const DAY = 84;

const monthName = (date: string) =>
  new Date(date).toLocaleDateString("en-AU", { month: "long", timeZone: "UTC" });

export interface Look {
  zoom: Zoom;
  /** Where the first column starts. */
  from: string;
}

interface Actions {
  onProgram: (c: GymClass, program: ClassProgram) => void;
  onDate: (c: GymClass, date: string) => void;
  /** To add a program from this Monday. */
  onPlan: (c: GymClass, monday: string) => void;
  onLength: (c: GymClass, program: ClassProgram, weeks: number) => void;
}

export function ClassPlanPage({
  streams,
  classes,
  phone,
  look: { zoom, from },
  onLook,
  actionsFor,
  ...actions
}: Actions & {
  streams: Stream[];
  classes: GymClass[];
  phone: boolean;
  look: Look;
  onLook: (look: Look) => void;
  actionsFor: (c: GymClass) => CardAction[];
}) {
  const shown = shownFrom(zoom, from, phone);
  const step = stepOf(zoom, phone);
  const go = (n: number) => onLook({ zoom, from: later(zoom, from, n) });
  /** What is around today stays so; anywhere else starts at the same date. */
  const zoomTo = (next: Zoom) => {
    const near = TODAY >= shown.from && TODAY < shown.until;
    onLook({ zoom: next, from: near ? aroundToday(next, phone) : startOf(next, from, phone) });
  };
  const zoomIn = (date: string) => {
    const next = zoom === "months" ? "weeks" : "days";
    onLook({ zoom: next, from: startOf(next, date, phone) });
  };
  return (
    <div className="flex min-w-0 flex-col">
      <header className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="text-xl font-semibold phone:w-full">Class plan</h1>
        <Tabs value={zoom} onValueChange={(v) => zoomTo(v as Zoom)}>
          <TabsList aria-label="Zoom">
            {ZOOMS.map(({ id, name }) => (
              <TabsTrigger key={id} value={id}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Earlier" onClick={() => go(-step)}>
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button
            variant="outline"
            onClick={() => onLook({ zoom, from: aroundToday(zoom, phone) })}
          >
            Today
          </Button>
          <Button variant="ghost" size="icon" aria-label="Later" onClick={() => go(step)}>
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
      </header>
      <div className={cn(ROW, "sticky top-0 z-20 border-b border-border bg-background")}>
        <span className="self-center text-sm text-muted-foreground phone:hidden">
          {zoom === "weeks" ? "Week starting" : null}
        </span>
        <Dates shown={shown} onZoomIn={zoom === "days" ? undefined : zoomIn} />
      </div>
      {streams.map((s) => (
        <section key={s.id} aria-label={s.name} className="border-b border-border pt-4 pb-2">
          <h2 className="mb-1 flex items-center gap-2 font-semibold">
            <ClassIcon look={s} />
            {s.name}
          </h2>
          {classes
            .filter((c) => c.stream === s.id)
            .map((c) => (
              <ClassRow
                key={c.id}
                {...{ ...actions, c, phone, shown }}
                hex={hexOf(s)}
                onDays={(date) => onLook({ zoom: "days", from: startOf("days", date, phone) })}
                actions={actionsFor(c)}
              />
            ))}
        </section>
      ))}
    </div>
  );
}

const widthsOf = ({ columns, until, total }: Shown): CSSProperties => ({
  gridTemplateColumns: columns
    .map((d, i) => `${(daysBetween(d, columns[i + 1] ?? until) / total) * 100}%`)
    .join(" "),
});

function Dates({
  shown,
  onZoomIn,
}: {
  shown: Shown;
  /** Not among the days, which are as near as it goes. */
  onZoomIn: ((date: string) => void) | undefined;
}) {
  const { zoom, columns, until } = shown;
  const nextOf = (i: number) => columns[i + 1] ?? until;
  return (
    <div className="grid" style={widthsOf(shown)}>
      {columns.map((date, i) => {
        const now = date <= TODAY && TODAY < nextOf(i);
        const text =
          zoom === "months" ? (
            <>
              {monthName(date)}
              {i === 0 || date.slice(5, 7) === "01" ? ` ${date.slice(0, 4)}` : null}
            </>
          ) : zoom === "weeks" ? (
            dateLine(date)
          ) : (
            <>
              <span className="font-semibold">{DAYS[weekdayOf(date)]}</span> {dateLine(date)}
            </>
          );
        const look = cn(
          "my-2 w-fit rounded-md px-1.5 py-1 text-left text-sm whitespace-nowrap tabular-nums",
          now ? "bg-foreground font-semibold text-background" : "text-muted-foreground",
        );
        return onZoomIn ? (
          <button
            key={date}
            type="button"
            title={zoom === "months" ? "Zoom in to weeks" : "Zoom in to days"}
            className={cn(look, RING, "cursor-pointer hover:underline")}
            onClick={() => onZoomIn(date)}
          >
            {text}
          </button>
        ) : (
          <span key={date} className={look}>
            {text}
          </span>
        );
      })}
    </div>
  );
}

/** How high the days are under a bar, and where there is only days. */
const UNDER = 12;
const FREE = 26;

function ClassRow({
  c,
  phone,
  hex,
  shown,
  actions,
  onDays,
  onProgram,
  onDate,
  onPlan,
  onLength,
}: Actions & {
  c: GymClass;
  phone: boolean;
  hex: string;
  shown: Shown;
  actions: CardAction[];
  /** To the days from this date. */
  onDays: (date: string) => void;
}) {
  const { from, until, total, zoom, columns } = shown;
  const byDay = zoom === "days";
  const stretches = stretchesOf(c, from, until).flatMap((s) => {
    if (s.kind === "program") return [s];
    const start = emptyFrom(c, s.from, s.to);
    return start < s.to ? [{ ...s, from: start }] : [];
  });
  const dates = datesOf(c, from, until);
  // A program's dates are its bar. The rest are drawn one by one.
  const loose = byDay
    ? []
    : dates.filter(
        (d) =>
          !d.workout?.from &&
          (d.workout?.written || d.date >= THIS_WEEK) &&
          !stretches.some((s) => s.kind === "free" && s.from <= d.date && d.date < s.to),
      );
  const under = loose.filter((d) => programAt(c, d.date));
  const row = byDay ? (stretches.length > 0 ? barHeight(zoom) : 0) : barHeight(zoom);
  const bar = under.length > 0 ? row - UNDER - 2 : row;
  const place = (a: string, b: string): CSSProperties => {
    const start = Math.max(0, daysBetween(from, a));
    const end = Math.min(total, daysBetween(from, b));
    return {
      left: `${(start / total) * 100}%`,
      width: `${((end - start) / total) * 100}%`,
      height: bar,
    };
  };
  const marks = columns.flatMap((column, i) => {
    const its = loose.filter((d) => d.date >= column && d.date < (columns[i + 1] ?? until));
    const [below, free] = [
      its.filter((d) => under.includes(d)),
      its.filter((d) => !under.includes(d)),
    ];
    return [
      { its: below, top: row - UNDER, height: UNDER },
      { its: free, top: (row - FREE) / 2, height: FREE },
    ].filter((m) => m.its.length > 0);
  });
  const times = [...new Set(c.days.map((d) => timesText(d.times)))];
  return (
    <div className={cn(ROW, "phone:py-1")} data-class={c.name}>
      <div className="flex min-w-0 items-start gap-2 py-1.5 pl-8 phone:items-center phone:py-0 phone:pl-0">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium">{c.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {daysText(c)}
            {times.length === 1 ? ` ${times[0]}` : null}
          </p>
        </div>
        <CardMenu
          actions={actions}
          label={`Options for ${c.name}`}
          className="mr-1 size-8 phone:mr-0"
        />
      </div>
      <div className="relative py-1" data-line="">
        <div className="absolute inset-0 grid" style={widthsOf(shown)} aria-hidden>
          {shown.columns.map((d) => (
            <span key={d} className="border-l border-border/60" />
          ))}
        </div>
        <div className="relative" style={{ height: row + (byDay ? DAY : 0) }}>
          {stretches.map((s) => {
            const style = place(s.from, s.to);
            if (s.kind === "free")
              return (
                <Empty
                  key={s.from}
                  name={c.name}
                  from={s.from}
                  label={
                    c.programs.length > 0 || (dates.length > 0 && Object.keys(c.own).length > 0)
                      ? "Plan more weeks"
                      : "Plan this class"
                  }
                  wide={daysBetween(s.from, s.to) / total > (phone ? 0.35 : 0.15)}
                  style={style}
                  onPlan={() => onPlan(c, mondayOf(s.from))}
                  onDays={byDay ? undefined : () => onDays(s.from)}
                />
              );
            return (
              <Bar
                key={s.program.id}
                {...{ c, program: s.program, hex, shown, place }}
                most={mostWeeks(c, s.program)}
                onOpen={() => onProgram(c, s.program)}
                onLength={(n) => onLength(c, s.program, n)}
              />
            );
          })}
          {marks.map(({ its, top, height }) => (
            <Marks
              key={`${its[0]?.date} ${top}`}
              {...{ its, hex, place }}
              name={c.name}
              top={top}
              height={height}
              onOpen={() => onDays((its.find((d) => d.missing) ?? its[0])?.date ?? from)}
            />
          ))}
          {byDay
            ? dates.map((d) => (
                <Day
                  key={d.date}
                  {...{ d, hex }}
                  style={{ ...place(d.date, addDays(d.date, 1)), top: row, height: DAY }}
                  onOpen={() => onDate(c, d.date)}
                />
              ))
            : null}
        </div>
      </div>
    </div>
  );
}

/** Dates one by one: filled with a workout, open without, red when it is due. */
function Marks({
  its,
  name,
  hex,
  top,
  height,
  place,
  onOpen,
}: {
  its: ClassDate[];
  name: string;
  hex: string;
  top: number;
  height: number;
  place: (from: string, to: string) => CSSProperties;
  onOpen: () => void;
}) {
  const [first] = its;
  const last = its.at(-1);
  if (!first || !last) return null;
  const missing = its.filter((d) => d.missing).map((d) => shortDay(d.date));
  const all = daysBetween(first.date, last.date) + 1;
  const label = [
    `${name}, ${shortDay(first.date)}${all > 1 ? ` to ${shortDay(last.date)}` : ""}`,
    `${its.filter((d) => d.workout?.written).length} of ${its.length} written`,
    ...(missing.length > 0 ? [`${missing.join(", ")} missing`] : []),
  ].join(", ");
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn("absolute cursor-pointer rounded-sm hover:brightness-110", RING)}
      style={{ ...place(first.date, addDays(last.date, 1)), top, height }}
      onClick={onOpen}
    >
      {its.map((d) => (
        <span
          key={d.date}
          className={cn(
            "absolute inset-y-0 rounded-[3px] border",
            d.missing
              ? "border-destructive bg-destructive/10"
              : "border-muted-foreground/40 bg-background",
          )}
          style={{
            left: `calc(${(daysBetween(first.date, d.date) / all) * 100}% + 1px)`,
            width: `calc(${100 / all}% - 2px)`,
            ...(d.workout?.written ? { backgroundColor: hex, borderColor: hex } : {}),
          }}
        />
      ))}
    </button>
  );
}

const barLook = "flex size-full cursor-pointer items-center overflow-hidden rounded-md text-left";

function Bar({
  c,
  program,
  hex,
  shown: { zoom, from, until, total },
  most,
  place,
  onOpen,
  onLength,
}: {
  c: GymClass;
  program: ClassProgram;
  hex: string;
  shown: Shown;
  /** The longest it can be pulled. */
  most: number;
  place: (from: string, to: string) => CSSProperties;
  onOpen: () => void;
  onLength: (weeks: number) => void;
}) {
  const [pulled, setPulled] = useState<number>();
  const had = lengthOf(program.phases);
  const end = pulled ? addDays(program.from, 7 * pulled) : endOf(program);
  // It can't be made to end before this week.
  const least = Math.max(1, weeksBetween(program.from, THIS_WEEK) + 1);

  /** Its end follows the pointer, a week at a time. */
  const pull = (e: Pointer<HTMLElement>) => {
    e.preventDefault();
    const handle = e.currentTarget;
    const wide = handle.closest("[data-line]")?.getBoundingClientRect().width ?? 1;
    const x = e.clientX;
    let now = had;
    const stop = new AbortController();
    const done = (keep: boolean) => {
      stop.abort();
      setPulled(undefined);
      if (keep && now !== had) onLength(now);
    };
    const { signal } = stop;
    handle.setPointerCapture(e.pointerId);
    setPulled(had);
    handle.addEventListener(
      "pointermove",
      (m) => {
        const to = had + Math.round((((m.clientX - x) / wide) * total) / 7);
        now = Math.min(Math.max(most, had), Math.max(Math.min(least, had), to));
        setPulled(now);
      },
      { signal },
    );
    handle.addEventListener("pointerup", () => done(true), { signal });
    handle.addEventListener("pointercancel", () => done(false), { signal });
  };
  const last = dateLine(addDays(end, -1));
  // Too short for its name, or for more than that.
  const short = daysBetween(program.from, end) / total;
  const tiny = short < 0.08;
  // From far away it only says how far it goes.
  const missing = zoom !== "months" && missingIn(c, program) > 0;
  const text = zoom === "months" ? nameOf(program) : barText(c, program, short > 0.3);
  const label = `${text}, ${dateLine(program.from)} to ${last}`;
  const week = weeksBetween(program.from, mondayOf(from)) + 1;
  return (
    <div className={cn("absolute top-0 p-0.5", pulled && "z-10")} style={place(program.from, end)}>
      <button
        type="button"
        title={label}
        aria-label={label}
        className={cn(
          barLook,
          "font-semibold",
          short < 0.12 ? "px-1.5 text-xs" : "px-2.5 text-sm",
          short < 0.3 && "phone:px-1.5 phone:text-xs",
          missing
            ? "border border-destructive bg-background text-destructive hover:bg-muted"
            : "hover:brightness-110",
          RING,
          program.from < from && "rounded-l-none",
          end > until && "rounded-r-none",
        )}
        style={missing ? undefined : { backgroundColor: hex, color: inkOn(hex) }}
        onClick={onOpen}
      >
        <span className="truncate">
          {tiny ? null : pulled ? `${weeksLine(pulled)}, to ${last}` : text}
          {zoom === "days" && had > 1 ? (
            <span className="ml-2 font-normal">
              Week {Math.max(1, week)} of {had}
            </span>
          ) : null}
        </span>
      </button>
      {end <= until && zoom !== "days" && !tiny ? (
        <span
          aria-hidden
          data-pull=""
          className="absolute inset-y-0 right-0 flex w-2.5 cursor-ew-resize touch-none items-center justify-center phone:w-6"
          onPointerDown={pull}
        >
          <span
            className="h-4 w-0.5 rounded-full opacity-70"
            style={{ backgroundColor: missing ? "var(--destructive)" : inkOn(hex) }}
          />
        </span>
      ) : null}
    </div>
  );
}

function Empty({
  name,
  from,
  label,
  wide,
  style,
  onPlan,
  onDays,
}: {
  name: string;
  from: string;
  label: string;
  /** There is room for words. */
  wide: boolean;
  style: CSSProperties;
  onPlan: () => void;
  /** To write workouts for its dates. Not among the days, where they are in view. */
  onDays: (() => void) | undefined;
}) {
  const says = onDays ? label : "Add a program";
  const button = (
    <button
      type="button"
      title={says}
      aria-label={`${says}: ${name} from ${dateLine(from)}`}
      className={cn(
        barLook,
        "gap-1 border border-dashed border-input bg-background px-2 text-sm font-medium text-muted-foreground hover:bg-muted",
        RING,
      )}
      onClick={onDays ? undefined : onPlan}
    >
      <PlusIcon aria-hidden className="size-4 shrink-0" />
      {wide ? <span className="truncate">{says}</span> : null}
    </button>
  );
  return (
    <div className="absolute top-0 p-0.5" style={style}>
      {onDays ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {/* Once the menu has gone, so the two don't fight over the keys. */}
            <DropdownMenuItem onSelect={() => setTimeout(onPlan)}>Add a program</DropdownMenuItem>
            <DropdownMenuItem onSelect={onDays}>Write workouts for single days</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        button
      )}
    </div>
  );
}

function Day({
  d: { date, workout, missing },
  hex,
  style,
  onOpen,
}: {
  d: ClassDate;
  hex: string;
  style: CSSProperties;
  onOpen: () => void;
}) {
  const written = !!workout?.written;
  const text = workout && written ? workout.name || "Workout" : "No workout";
  const names = workout?.week.blocks
    .filter((b) => b.workout === workout.id)
    .map((b) => exerciseNames(workout.week, b))
    .filter(Boolean)
    .join(", ");
  // Not for classes that are over.
  const toWrite = date >= TODAY ? (workout?.toWrite ?? []) : [];
  return (
    <div className="absolute p-0.5" style={style}>
      <button
        type="button"
        aria-label={[`${shortDay(date)}: ${text}`, ...toWrite.map((b) => `${b} to write`)].join(
          ", ",
        )}
        title={names}
        className={cn(
          "flex size-full cursor-pointer flex-col gap-0.5 overflow-hidden rounded-md px-2 py-1.5 text-left text-xs",
          RING,
          written
            ? "hover:brightness-95"
            : "border border-dashed border-input text-muted-foreground hover:bg-muted",
          missing && "border-destructive font-medium text-destructive",
        )}
        style={
          written
            ? { backgroundColor: `color-mix(in oklab, ${hex} 14%, var(--background))` }
            : undefined
        }
        onClick={onOpen}
      >
        <span
          className={cn(
            toWrite.length > 0 ? "line-clamp-1" : "line-clamp-2",
            written && "text-sm leading-tight font-semibold",
          )}
        >
          {text}
        </span>
        {toWrite.length > 0 ? (
          <span className="font-medium text-destructive">{toWrite.join(", ")} to write</span>
        ) : null}
        {written && toWrite.length === 0 ? (
          <span className="line-clamp-2 text-muted-foreground">{names}</span>
        ) : null}
      </button>
    </div>
  );
}
