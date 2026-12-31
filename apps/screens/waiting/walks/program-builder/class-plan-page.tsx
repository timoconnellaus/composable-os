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
import {
  type CSSProperties,
  type PointerEvent as Pointer,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
  insteadOf,
  laterOf,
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
  columnOf,
  DAYS_IN_ALL,
  daysAcross,
  FIRST,
  later,
  type Shown,
  shownAround,
  startOf,
  stepOf,
  ZOOMS,
  type Zoom,
} from "./class-zoom.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { type PhaseLabel, phaseName } from "./phases.ts";
import { TODAY } from "./when.ts";
import { exerciseNames } from "./workout-heading.tsx";

/** The names stay on the left while the calendar goes under them. On a phone they are above their line. */
const NAMES = 224;
const NAME = "sticky left-0 z-20 w-56 shrink-0 bg-background phone:w-(--screen)";
/** What a bar says stays in view as long as any of the bar does. */
const STAYS = "sticky left-[calc(14rem+10px)] phone:left-2";
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** How high a bar is, and the workouts under it among the days. */
const barHeight = (zoom: Zoom) => (zoom === "days" ? 34 : 44);
const DAY = 84;

const monthName = (date: string) =>
  new Date(date).toLocaleDateString("en-AU", { month: "short", year: "numeric", timeZone: "UTC" });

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
  labels,
  phone,
  look: { zoom, from },
  onLook,
  actionsFor,
  onStream,
  onAddClass,
  onAddStream,
  ...actions
}: Actions & {
  streams: Stream[];
  classes: GymClass[];
  labels: PhaseLabel[];
  phone: boolean;
  look: Look;
  onLook: (look: Look) => void;
  actionsFor: (c: GymClass) => CardAction[];
  onStream: (stream: Stream) => void;
  onAddClass: (stream: Stream) => void;
  onAddStream: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  /** How wide the calendar is on the screen, next to the names. */
  const [width, setWidth] = useState(0);
  const perDay = width / daysAcross(zoom, phone);
  const leftOf = (date: string) => daysBetween(FIRST, date) * perDay;
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const measure = () => setWidth(box.clientWidth - (phone ? 0 : NAMES));
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    measure();
    return () => watch.disconnect();
  }, [phone]);
  // Only when the scale changes: after that, it is where it was scrolled to.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolling changes the date itself
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ left: leftOf(from) });
  }, [zoom, perDay]);

  const shown = shownAround(zoom, from, phone);
  const step = stepOf(zoom, phone);
  const scrollTo = (date: string) => {
    const box = scroller.current;
    if (!box) return;
    // A long way is not worth watching.
    const far = Math.abs(leftOf(date) - box.scrollLeft) > 2 * width;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ left: leftOf(date), behavior: far || still ? "instant" : "smooth" });
  };
  const onScroll = () => {
    const at = scroller.current?.scrollLeft ?? 0;
    const seen = columnOf(zoom, addDays(FIRST, Math.floor((at + 2) / perDay)));
    if (perDay > 0 && seen !== from) onLook({ zoom, from: seen });
  };
  /** What is around today stays so; anywhere else starts at the same date. */
  const zoomTo = (next: Zoom) => {
    const near = TODAY >= from && TODAY < addDays(from, Math.floor(shown.across));
    onLook({ zoom: next, from: near ? aroundToday(next, phone) : startOf(next, from, phone) });
  };
  const zoomIn = (date: string) => {
    const next = zoom === "months" ? "weeks" : "days";
    onLook({ zoom: next, from: startOf(next, date, phone) });
  };
  /** The part that is drawn, where it belongs on the whole line. */
  const drawn: CSSProperties = { left: leftOf(shown.from), width: shown.total * perDay };
  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 phone:gap-x-2">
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
          <Button
            variant="ghost"
            size="icon"
            aria-label="Earlier"
            className="phone:hidden"
            onClick={() => scrollTo(later(zoom, from, -step))}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button variant="outline" onClick={() => scrollTo(aroundToday(zoom, phone))}>
            Today
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Later"
            className="phone:hidden"
            onClick={() => scrollTo(later(zoom, from, step))}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
      </header>
      <div
        ref={scroller}
        data-calendar=""
        className="-mb-8 min-h-0 flex-1 overflow-auto overscroll-x-contain pb-8 phone:-mb-4"
        style={{ "--screen": `${width}px` } as CSSProperties}
        onScroll={onScroll}
      >
        {width > 0 ? (
          <div style={{ width: DAYS_IN_ALL * perDay + (phone ? 0 : NAMES) }}>
            <div className="sticky top-0 z-30 flex border-b border-border bg-background">
              <span
                className={cn(
                  NAME,
                  "flex items-center text-sm text-muted-foreground tabular-nums phone:hidden",
                )}
              >
                {zoom === "weeks" ? `Week starting, ${from.slice(0, 4)}` : null}
              </span>
              <div className="relative h-13 flex-1">
                <div className="absolute" style={drawn}>
                  <Dates shown={shown} onZoomIn={zoom === "days" ? undefined : zoomIn} />
                </div>
              </div>
            </div>
            {streams.map((s) => (
              <section key={s.id} aria-label={s.name} className="border-b border-border pt-4 pb-2">
                <div className={cn(NAME, "mb-1 flex items-center justify-between gap-1")}>
                  <h2 className="min-w-0 font-semibold">
                    <button
                      type="button"
                      aria-label={`Edit ${s.name}`}
                      className={cn(
                        "flex max-w-full cursor-pointer items-center gap-2 rounded-sm hover:underline phone:min-h-11",
                        RING,
                      )}
                      onClick={() => onStream(s)}
                    >
                      <ClassIcon look={s} />
                      <span className="truncate">{s.name}</span>
                    </button>
                  </h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Add a class to ${s.name}`}
                    className="px-2 text-muted-foreground phone:min-h-11"
                    onClick={() => onAddClass(s)}
                  >
                    <PlusIcon aria-hidden />
                    Add class
                  </Button>
                </div>
                {classes
                  .filter((c) => c.stream === s.id)
                  .map((c) => (
                    <ClassRow
                      key={c.id}
                      {...{ ...actions, c, labels, phone, shown, drawn }}
                      hex={hexOf(s)}
                      onDays={(date) =>
                        onLook({ zoom: "days", from: startOf("days", date, phone) })
                      }
                      actions={actionsFor(c)}
                    />
                  ))}
              </section>
            ))}
            <div className={cn(NAME, "py-4")}>
              <Button variant="outline" onClick={onAddStream}>
                <PlusIcon aria-hidden />
                Add stream
              </Button>
            </div>
          </div>
        ) : null}
      </div>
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
            monthName(date)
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
const UNDER = 16;
const FREE = 26;

function ClassRow({
  c,
  labels,
  phone,
  hex,
  shown,
  drawn,
  actions,
  onDays,
  onProgram,
  onDate,
  onPlan,
  onLength,
}: Actions & {
  c: GymClass;
  labels: PhaseLabel[];
  phone: boolean;
  hex: string;
  shown: Shown;
  drawn: CSSProperties;
  actions: CardAction[];
  /** To the days from this date. */
  onDays: (date: string) => void;
}) {
  const { from, until, total, zoom, columns, seen, across } = shown;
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
  // Among the weeks there is room to say what is done instead of the program's.
  const instead = zoom === "weeks" ? under.filter((d) => insteadOf(c, d.date)) : [];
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
      its.filter((d) => under.includes(d) && !instead.includes(d)),
      its.filter((d) => !under.includes(d)),
    ];
    return [
      { its: below, top: row - UNDER, height: UNDER },
      { its: free, top: (row - FREE) / 2, height: FREE },
    ].filter((m) => m.its.length > 0);
  });
  const times = [...new Set(c.days.map((d) => timesText(d.times)))];
  return (
    <div className="flex phone:block phone:py-1" data-class={c.name}>
      <div
        className={cn(
          NAME,
          "flex min-w-0 items-start gap-2 py-1.5 pl-8 phone:items-center phone:py-0 phone:pl-0",
        )}
      >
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
      <div className="relative" style={{ height: row + (byDay ? DAY : 0) + 8 }}>
        <div className="absolute py-1" data-line="" style={drawn}>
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
                    from={laterOf(s.from, mondayOf(seen))}
                    label={
                      c.programs.length > 0 || (dates.length > 0 && Object.keys(c.own).length > 0)
                        ? "Plan more weeks"
                        : "Plan this class"
                    }
                    wide={daysBetween(laterOf(s.from, seen), s.to) / across > (phone ? 0.35 : 0.15)}
                    style={style}
                    onPlan={() => onPlan(c, laterOf(mondayOf(s.from), mondayOf(seen)))}
                    onDays={byDay ? undefined : () => onDays(laterOf(s.from, mondayOf(seen)))}
                  />
                );
              return (
                <Bar
                  key={s.program.id}
                  {...{ c, program: s.program, labels, hex, shown, place }}
                  most={mostWeeks(c, s.program)}
                  onOpen={() => onProgram(c, s.program)}
                  onLength={(n) => onLength(c, s.program, n)}
                />
              );
            })}
            {instead.map((d) => {
              const next = under.find((x) => x.date > d.date)?.date;
              return (
                <Instead
                  key={d.date}
                  {...{ d, hex }}
                  program={programAt(c, d.date)?.name ?? ""}
                  named={!next || daysBetween(d.date, next) > (phone ? 9 : 12)}
                  style={{ left: place(d.date, until).left, top: row - UNDER, height: UNDER }}
                  width={`calc(var(--screen) / ${across} - 2px)`}
                  onOpen={() => onDate(c, d.date)}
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
    </div>
  );
}

/** A date with a workout of its own in place of the program's. */
function Instead({
  d: { date, workout },
  program,
  named,
  hex,
  style,
  width,
  onOpen,
}: {
  d: ClassDate;
  program: string;
  /** There is room for its name. */
  named: boolean;
  hex: string;
  style: CSSProperties;
  /** Of one day. */
  width: string;
  onOpen: () => void;
}) {
  const name = workout?.name || "Another workout";
  const label = `${shortDay(date)}: ${name} instead of ${program || "the program"}`;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        "absolute flex cursor-pointer items-center gap-1 rounded-sm text-xs whitespace-nowrap hover:underline",
        RING,
      )}
      style={style}
      onClick={onOpen}
    >
      <span className="h-3 rounded-[3px]" style={{ width, backgroundColor: hex }} />
      {named ? name : null}
    </button>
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

const barLook = "flex size-full cursor-pointer items-center overflow-clip rounded-md text-left";

function Bar({
  c,
  program,
  labels,
  hex,
  shown: { zoom, from, until, total, seen, across },
  most,
  place,
  onOpen,
  onLength,
}: {
  c: GymClass;
  program: ClassProgram;
  labels: PhaseLabel[];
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
  const short = daysBetween(program.from, end) / across;
  const tiny = short < 0.08;
  // From far away it only says how far it goes.
  const missing = zoom !== "months" && missingIn(c, program) > 0;
  const text = zoom === "months" ? nameOf(program) : barText(c, program, short > 0.3);
  const week = weeksBetween(program.from, mondayOf(seen)) + 1;
  // Where each phase starts and ends. One phase is the whole bar, so its name says nothing more.
  let next = program.from;
  const phases = (program.phases.length > 1 ? program.phases : []).map((p) => {
    const start = next;
    next = addDays(next, 7 * p.weeks.length);
    return { id: p.id, name: phaseName(program.phases, p, labels), start, end: next };
  });
  const label = [
    `${text}, ${dateLine(program.from)} to ${last}`,
    ...phases.map((p) => `${p.name} from ${dateLine(p.start)}`),
  ].join(", ");
  const inPhase = phases.findLast((p) => p.start <= laterOf(seen, program.from))?.name;
  const inView =
    zoom === "weeks" && !pulled ? phases.filter((p) => p.end > from && p.start < until) : [];
  const barFrom = laterOf(program.from, from);
  const barDays = daysBetween(barFrom, end > until ? until : end);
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
          inView.length > 0 && "px-0 phone:px-0",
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
        {inView.length > 0 ? (
          inView.map((p, i) => {
            const days = daysBetween(laterOf(p.start, barFrom), p.end > until ? until : p.end);
            // The program's name goes along with the first phase in view.
            const first = p === (inView.find((x) => x.end > seen) ?? inView.at(-1));
            return (
              <span
                key={p.id}
                className={cn(
                  "h-full shrink-0 content-center overflow-clip pl-2.5 font-normal whitespace-nowrap",
                  i > 0 && "border-l-2 border-background",
                )}
                style={{ width: `${(days / barDays) * 100}%` }}
              >
                <span className={STAYS}>
                  {first ? <span className="mr-2 font-semibold">{text}</span> : null}
                  {p.name}
                </span>
              </span>
            );
          })
        ) : (
          <span className={cn(STAYS, "truncate")}>
            {tiny ? null : pulled ? `${weeksLine(pulled)}, to ${last}` : text}
            {zoom === "days" && had > 1 ? (
              <span className="ml-2 font-normal">
                Week {Math.min(had, Math.max(1, week))} of {had}
                {inPhase ? `, ${inPhase}` : null}
              </span>
            ) : null}
          </span>
        )}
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
      <span className={cn(STAYS, "flex items-center gap-1")}>
        <PlusIcon aria-hidden className="size-4 shrink-0" />
        {wide ? says : null}
      </span>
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
