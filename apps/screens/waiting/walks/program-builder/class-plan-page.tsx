// Every class's plan: the weeks across, a row for each class, a bar for each program, and a box for
// each day of the weeks planned a day at a time.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { type CSSProperties, type PointerEvent as Pointer, useState } from "react";
import { hexOf, inkOn } from "../looks.ts";
import { addDays, dateLine, weeksBetween } from "../model.ts";
import { ClassIcon } from "../parts.tsx";
import {
  type ClassProgram,
  DAYS,
  datesIn,
  daysText,
  endOf,
  type GymClass,
  isWritten,
  lengthOf,
  mostWeeks,
  type Stream,
  type Stretch,
  stretchesOf,
  THIS_WEEK,
  timesText,
} from "./class-plan.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { dateOf, TODAY } from "./when.ts";

const ROW = "grid grid-cols-[15rem_minmax(0,1fr)] phone:grid-cols-[2.25rem_minmax(0,1fr)]";
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const weeksLine = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;

interface Shown {
  from: string;
  weeks: number;
}

/** What is running now is seen from before this week, and a phone has less room for it. */
export const firstShown = (phone: boolean) => addDays(THIS_WEEK, phone ? -7 : -14);

export function ClassPlanPage({
  streams,
  classes,
  phone,
  from,
  onFrom,
  onProgram,
  onDay,
  onPlan,
  onLength,
  actionsFor,
}: {
  streams: Stream[];
  classes: GymClass[];
  phone: boolean;
  /** The first Monday shown. */
  from: string;
  onFrom: (monday: string) => void;
  onProgram: (c: GymClass, program: ClassProgram) => void;
  onDay: (c: GymClass, date: string) => void;
  /** To plan its weeks from this Monday. */
  onPlan: (c: GymClass, monday: string) => void;
  onLength: (c: GymClass, program: ClassProgram, weeks: number) => void;
  actionsFor: (c: GymClass) => CardAction[];
}) {
  const weeks = phone ? 7 : 18;
  const step = phone ? 5 : 9;
  const mondays = Array.from({ length: weeks }, (_, i) => addDays(from, 7 * i));
  const columns: CSSProperties = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
  return (
    <div className="flex min-w-0 flex-col">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Class plan</h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Earlier weeks"
          onClick={() => onFrom(addDays(from, -7 * step))}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button variant="outline" onClick={() => onFrom(firstShown(phone))}>
          Today
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Later weeks"
          onClick={() => onFrom(addDays(from, 7 * step))}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
      </header>
      <div className={cn(ROW, "border-b border-border")}>
        <span />
        <div className="grid" style={columns} aria-hidden>
          {mondays.map((m, i) => (
            <div key={m} className="relative flex h-12 flex-col justify-end pb-1.5">
              {i === 0 || Number(m.slice(8)) <= 7 ? (
                <span className="absolute top-0 left-1 text-xs font-semibold whitespace-nowrap">
                  {/* The next month would be on top of it. */}
                  {i === 0 && Number(mondays[1]?.slice(8)) <= 7
                    ? ""
                    : dateLine(m).replace(/^\d+ /, "")}
                </span>
              ) : null}
              <span
                className={cn(
                  "mx-0.5 rounded-sm py-0.5 text-center text-xs tabular-nums",
                  m === THIS_WEEK
                    ? "bg-foreground font-semibold text-background"
                    : "text-muted-foreground",
                )}
              >
                {Number(m.slice(8))}
              </span>
            </div>
          ))}
        </div>
      </div>
      {streams.map((s) => (
        <section key={s.id} aria-label={s.name} className="border-b border-border pt-4 pb-3">
          <h2 className="mb-1 flex items-center gap-2 font-semibold">
            <ClassIcon look={s} />
            {s.name}
          </h2>
          {classes
            .filter((c) => c.stream === s.id)
            .map((c) => (
              <ClassRow
                key={c.id}
                {...{ c, phone, columns, onLength }}
                hex={hexOf(s)}
                shown={{ from, weeks }}
                onProgram={(p) => onProgram(c, p)}
                onDay={(date) => onDay(c, date)}
                onPlan={(monday) => onPlan(c, monday)}
                actions={actionsFor(c)}
              />
            ))}
        </section>
      ))}
    </div>
  );
}

function ClassRow({
  c,
  phone,
  columns,
  hex,
  shown,
  actions,
  onProgram,
  onDay,
  onPlan,
  onLength,
}: {
  c: GymClass;
  phone: boolean;
  columns: CSSProperties;
  hex: string;
  shown: Shown;
  actions: CardAction[];
  onProgram: (program: ClassProgram) => void;
  onDay: (date: string) => void;
  onPlan: (monday: string) => void;
  onLength: (c: GymClass, program: ClassProgram, weeks: number) => void;
}) {
  const { from, weeks } = shown;
  const until = addDays(from, 7 * weeks);
  const stretches = stretchesOf(c, from, until);
  const daily = stretches.some((s) => s.kind === "days");
  const line = phone ? 38 : 30;
  const height = daily ? c.days.length * line : 44;
  const at = (date: string) => Math.min(weeks, Math.max(0, weeksBetween(from, date)));
  const place = (a: string, b: string): CSSProperties => ({
    left: `${(at(a) / weeks) * 100}%`,
    width: `${((at(b) - at(a)) / weeks) * 100}%`,
  });
  const times = [...new Set(c.days.map((d) => timesText(d.times)))];
  return (
    <div className={cn(ROW, "py-1.5")} data-class={c.name}>
      <div className="flex min-w-0 items-start gap-2 pl-8 phone:col-span-2 phone:items-center phone:pl-0">
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="truncate text-sm font-medium">{c.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {daysText(c)}
            {times.length === 1 && !daily ? ` ${times[0]}` : null}
          </p>
        </div>
        <CardMenu
          actions={actions}
          label={`Options for ${c.name}`}
          className="mr-1 size-8 phone:mr-0"
        />
        {daily && !phone ? <DayNames c={c} line={line} /> : null}
      </div>
      {phone ? daily ? <DayNames c={c} line={line} /> : <span /> : null}
      <div className="relative" data-line="" style={{ height }}>
        <div className="absolute inset-0 grid" style={columns} aria-hidden>
          {Array.from({ length: weeks }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place
            <span key={i} className="border-l border-border/50" />
          ))}
        </div>
        {stretches.map((s) =>
          s.kind === "program" ? (
            <Bar
              key={s.program.id}
              {...{ program: s.program, hex, shown, place }}
              most={mostWeeks(c, s.program)}
              onOpen={() => onProgram(s.program)}
              onLength={(n) => onLength(c, s.program, n)}
            />
          ) : s.kind === "days" ? (
            <Days
              key={s.from}
              {...{ c, hex, line, onDay }}
              stretch={s}
              style={place(s.from, s.to)}
            />
          ) : (
            <Empty
              key={s.from}
              name={c.name}
              stretch={s}
              style={place(s.from, s.to)}
              onPlan={onPlan}
            />
          ),
        )}
      </div>
    </div>
  );
}

function DayNames({ c, line }: { c: GymClass; line: number }) {
  return (
    <div aria-hidden className="shrink-0 pr-2 text-right text-xs text-muted-foreground">
      {c.days.map(({ day }) => (
        <div key={day} className="flex items-center justify-end" style={{ height: line }}>
          {DAYS[day]}
        </div>
      ))}
    </div>
  );
}

function Bar({
  program,
  hex,
  shown: { from, weeks },
  most,
  place,
  onOpen,
  onLength,
}: {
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
  const until = addDays(from, 7 * weeks);
  const end = pulled ? addDays(program.from, 7 * pulled) : endOf(program);
  const colour = { backgroundColor: hex, color: inkOn(hex) };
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
        const to = had + Math.round(((m.clientX - x) / wide) * weeks);
        now = Math.min(Math.max(most, had), Math.max(Math.min(least, had), to));
        setPulled(now);
      },
      { signal },
    );
    handle.addEventListener("pointerup", () => done(true), { signal });
    handle.addEventListener("pointercancel", () => done(false), { signal });
  };
  const last = dateLine(addDays(end, -1));
  return (
    <div
      className={cn("absolute inset-y-1 px-px", pulled && "z-10")}
      style={place(program.from, end)}
    >
      <button
        type="button"
        title={`${program.name}, ${dateLine(program.from)} to ${last}`}
        aria-label={`${program.name}, ${dateLine(program.from)} to ${last}`}
        className={cn(
          "flex size-full cursor-pointer items-center overflow-hidden rounded-md pr-4 pl-2.5 text-left text-sm font-semibold hover:brightness-110",
          RING,
          program.from < from && "rounded-l-none",
          end > until && "rounded-r-none",
        )}
        style={colour}
        onClick={onOpen}
      >
        <span className="truncate">
          {pulled ? `${weeksLine(pulled)}, to ${last}` : program.name}
        </span>
      </button>
      {end <= until ? (
        <span
          aria-hidden
          data-pull=""
          className="absolute inset-y-0 right-0 flex w-4 cursor-ew-resize touch-none items-center justify-center phone:w-6"
          onPointerDown={pull}
        >
          <span
            className="h-4 w-0.5 rounded-full opacity-70"
            style={{ backgroundColor: inkOn(hex) }}
          />
        </span>
      ) : null}
    </div>
  );
}

function Empty({
  name,
  stretch: { from, to, follows },
  style,
  onPlan,
}: {
  name: string;
  stretch: Extract<Stretch, { kind: "empty" }>;
  style: CSSProperties;
  onPlan: (monday: string) => void;
}) {
  const label = follows ? "Next program" : "Plan this class";
  return (
    <div className="absolute inset-y-1 px-px" style={style}>
      <button
        type="button"
        title={label}
        aria-label={`${label}: ${name} from ${dateLine(from)}`}
        className={cn(
          "flex size-full cursor-pointer items-center gap-1 overflow-hidden rounded-md border border-dashed border-input bg-background px-2 text-left text-sm font-medium text-muted-foreground hover:bg-muted",
          RING,
          // Only a program that ends soon is a worry.
          follows && weeksBetween(THIS_WEEK, from) < 4 && "border-destructive/60 text-destructive",
        )}
        onClick={() => onPlan(from)}
      >
        <PlusIcon aria-hidden className="size-4 shrink-0" />
        {weeksBetween(from, to) > 2 ? <span className="truncate">{label}</span> : null}
      </button>
    </div>
  );
}

function Days({
  c,
  stretch: { from, to },
  hex,
  line,
  style,
  onDay,
}: {
  c: GymClass;
  stretch: Stretch;
  hex: string;
  line: number;
  style: CSSProperties;
  onDay: (date: string) => void;
}) {
  const weeks = weeksBetween(from, to);
  const soon = addDays(TODAY, 7);
  return (
    <div
      className="absolute inset-y-0 grid grid-flow-col"
      style={{
        ...style,
        gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${c.days.length}, ${line}px)`,
      }}
    >
      {Array.from({ length: weeks }, (_, i) =>
        datesIn(c, addDays(from, 7 * i)).map(({ date }) => {
          const week = c.written[date];
          const full = isWritten(week);
          const name = full ? week.workouts[0]?.name || "Workout" : "Nothing written";
          const label = `${dateOf(date).replace(/ \d{4}$/, "")}: ${name}`;
          return (
            <button
              key={date}
              type="button"
              title={label}
              aria-label={label}
              className={cn(
                "m-0.5 cursor-pointer rounded-md border text-xs tabular-nums",
                RING,
                full
                  ? "border-transparent font-semibold hover:brightness-110"
                  : "border-dashed border-input bg-background text-muted-foreground hover:bg-muted",
                !full &&
                  date >= TODAY &&
                  date < soon &&
                  "border-destructive/60 font-medium text-destructive",
              )}
              style={
                full
                  ? date < TODAY
                    ? { backgroundColor: `color-mix(in oklab, ${hex} 25%, var(--background))` }
                    : { backgroundColor: hex, color: inkOn(hex) }
                  : undefined
              }
              onClick={() => onDay(date)}
            >
              {Number(date.slice(8))}
            </button>
          );
        }),
      )}
    </div>
  );
}
