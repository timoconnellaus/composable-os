// The timetable as one click-through, for the owner to try before the screens are built (stage 99
// steps 6 to 8 wait for it; the plan is .kim/plans/2026-12-16-designing-from-the-users-objects-*.md):
// a class is one form, added or opened, with its days, times and programming (class-sheet.tsx).
// Everything is held in memory (model.ts).
import { Button } from "@composable-os/ui/components/button";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "./calendar.tsx";
import { ClassIcon, ClassSheet, type Opened } from "./class-sheet.tsx";
import { hexOf } from "./looks.ts";
import {
  addDays,
  blockOn,
  classOf,
  clock,
  DAYS,
  dateLine,
  FIRST_WEEK,
  type Gym,
  LONG,
  mondayOf,
  needsBlock,
  type Occurrence,
  onDate,
  TODAY,
  weekdayOf,
} from "./model.ts";
import { PlanView } from "./plan.tsx";

/** The classes laid out three ways, with the same facts in each, and their programming by the week. */
type View = "day" | "week" | "list" | "plan";

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [date, setDate] = useState(FIRST_WEEK);
  const narrowScreen = innerWidth < 768;
  const [chosen, setView] = useState<View>(narrowScreen ? "day" : "week");
  // Seven days don't fit a phone: it has the others.
  const view = narrowScreen && chosen === "week" ? "day" : chosen;
  const week = mondayOf(date);
  const today = weekdayOf(date);
  const [open, show] = useState<Opened | null>(null);
  const setOpen = (next: Opened) => {
    toast.dismiss();
    show(next);
  };
  const close = () => show(null);

  const change = (after: Gym, words: string) => {
    const before = gym;
    setGym(after);
    close();
    toast.dismiss();
    toast.success(words, { action: { label: "Undo", onClick: () => setGym(before) } });
  };

  /**
   * A class: its name and the day's, its block, coach and bookings, and what it is missing; drawn in
   * the calendar (a place with a height) or as a row of the list. Pressed, it opens.
   */
  const block = (t: Occurrence, on: string, place: { height: number; narrow: boolean } | "row") => {
    const cls = classOf(gym, t.cls);
    if (!cls) return null;
    const running = blockOn(cls.blocks, on);
    const day = cls.days.find((d) => d.key === t.key)?.title ?? "";
    const missing = needsBlock(cls, on);
    const doing = running
      ? `${running.block.name}, week ${running.week}`
      : missing
        ? "No programming"
        : "";
    const line = "w-full shrink-0 truncate";
    const under = (
      <>
        {day ? <span className={line}>{day}</span> : null}
        {doing ? (
          <span
            className={cn(line, missing ? "font-medium text-destructive" : "text-muted-foreground")}
          >
            {doing}
          </span>
        ) : null}
      </>
    );
    const coach = t.coach ? "text-muted-foreground" : "font-medium text-destructive";
    const openIt = () => setOpen({ cls: t.cls, occ: t, date: on });
    return place === "row" ? (
      <button
        key={t.at}
        type="button"
        className="grid w-full cursor-pointer grid-cols-[4.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[4.5rem_auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem]"
        onClick={openIt}
      >
        <span className="text-muted-foreground tabular-nums">{clock(t.starts)}</span>
        <ClassIcon look={cls} className="size-8 [&_svg]:size-5" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{cls.name}</span>
          {under}
          <span className={cn("truncate md:hidden", coach)}>{t.coach || "No coach"}</span>
        </span>
        <span className={cn("truncate max-md:hidden", coach)}>{t.coach || "No coach"}</span>
        <span className="truncate text-muted-foreground max-md:hidden">
          {t.area}, {t.length} min
        </span>
        <span className="text-right tabular-nums">
          {t.booked} of {t.capacity}
        </span>
      </button>
    ) : (
      <button
        key={t.at}
        type="button"
        title={[
          clock(t.starts),
          cls.name,
          day,
          doing,
          t.coach || "No coach",
          `${t.booked} of ${t.capacity} booked`,
          t.moved ? "Changed on this date only" : "",
        ]
          .filter(Boolean)
          .join("\n")}
        className="flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-sm border border-l-4 bg-card px-1.5 py-0.5 text-left text-xs leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        style={{ borderLeftColor: hexOf(cls) }}
        onClick={openIt}
      >
        <span className="flex w-full shrink-0 justify-between gap-1 text-muted-foreground tabular-nums">
          {place.narrow ? null : <span className="truncate">{clock(t.starts)}</span>}
          <span className="shrink-0">
            {t.booked}/{t.capacity}
          </span>
        </span>
        <span className={cn(line, "font-semibold")}>{cls.name}</span>
        {under}
        <span className={cn(line, coach)}>{t.coach || "No coach"}</span>
      </button>
    );
  };

  const days = DAYS.map((name, i) => {
    const on = addDays(week, i);
    return { name, i, date: on, times: onDate(gym, on) };
  });
  const shown = days.flatMap((d) => d.times);
  const addAt = (day: number, at: string) => setOpen({ date: addDays(week, day), starts: at });
  const one = days[today];
  const step = view === "day" ? 1 : view === "plan" ? 28 : 7;
  const by = view === "day" ? "day" : view === "plan" ? "four weeks" : "week";
  const firstStart = (times: Occurrence[]) => times.map((t) => t.starts).sort()[0] ?? "06:00";
  const title =
    view === "day"
      ? `${LONG[today]} ${dateLine(date)}`
      : view === "plan"
        ? `Plan from ${dateLine(week)}`
        : `Week of Monday ${dateLine(week)}`;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={title}
        count={false}
        actions={
          <>
            <Button className="h-9 max-md:hidden" variant="outline" onClick={() => setDate(TODAY)}>
              Today
            </Button>
            <Button
              className="size-9"
              size="icon"
              variant="outline"
              aria-label={`Previous ${by}`}
              onClick={() => setDate(addDays(date, -step))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              className="size-9"
              size="icon"
              variant="outline"
              aria-label={`Next ${by}`}
              onClick={() => setDate(addDays(date, step))}
            >
              <ChevronRightIcon />
            </Button>
            <Button className="h-9" onClick={() => setOpen({ date })}>
              Add class
            </Button>
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pt-3 max-md:px-4">
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="View"
            value={view}
            onValueChange={(v) => v && setView(v as View)}
          >
            <ToggleGroupItem value="day">Day</ToggleGroupItem>
            {narrowScreen ? null : <ToggleGroupItem value="week">Week</ToggleGroupItem>}
            <ToggleGroupItem value="list">List</ToggleGroupItem>
            <ToggleGroupItem value="plan">Plan</ToggleGroupItem>
          </ToggleGroup>
          {/* A phone's header has no room for it. */}
          <Button
            className="ml-auto h-9 md:hidden"
            variant="outline"
            onClick={() => setDate(TODAY)}
          >
            Today
          </Button>
          {view === "day" ? (
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={1}
              aria-label="Day"
              className="max-md:w-full"
              value={String(today)}
              onValueChange={(v) => v && setDate(addDays(week, Number(v)))}
            >
              {DAYS.map((d, i) => (
                <ToggleGroupItem
                  key={d}
                  value={String(i)}
                  className="max-md:min-w-0 max-md:flex-1 max-md:px-0"
                >
                  {d}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : null}
        </div>
        {view === "week" ? (
          <Calendar
            days={days}
            all={shown}
            opensAt={firstStart(shown)}
            block={block}
            onAdd={addAt}
            onDay={(d) => {
              setDate(d);
              setView("day");
            }}
          />
        ) : view === "day" && one ? (
          <Calendar
            key={one.date}
            days={[one]}
            all={shown}
            opensAt={firstStart(one.times)}
            block={block}
            onAdd={addAt}
          />
        ) : view === "plan" ? (
          <div className="min-h-0 flex-1 overflow-y-auto pb-8">
            <PlanView
              gym={gym}
              from={week}
              weeks={narrowScreen ? 12 : 24}
              onOpen={(cls, gap) => setOpen({ cls, date: TODAY, programming: Boolean(gap) })}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto pb-8">
            {days.map((d) => (
              <section key={d.name} className="flex flex-col">
                <h2 className="sticky top-0 border-b bg-background pt-3 pb-2 text-sm font-semibold">
                  {LONG[d.i]} {dateLine(d.date)}
                </h2>
                {d.times.length ? (
                  d.times.map((t) => block(t, d.date, "row"))
                ) : (
                  <span className="py-2.5 text-sm text-muted-foreground">No classes</span>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
      {open ? (
        <ClassSheet
          gym={gym}
          opened={open}
          onSave={(after, words, on) => {
            change(after, words);
            setDate(on);
          }}
          onBooked={() => outside("Who is booked")}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
