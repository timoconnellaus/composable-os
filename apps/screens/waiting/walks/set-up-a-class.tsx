// The job "put a program on the timetable" (and a class with none) as one click-through, for the
// owner to try before the screens are built (stage 99 steps 6 to 8 wait for it; the plan is
// .kim/plans/2026-12-16-designing-from-the-users-objects-*.md). It starts from either end: a day on
// the timetable, or a program. Everything is held in memory (model.ts).
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "./calendar.tsx";
import { hexOf } from "./looks.ts";
import {
  type Added,
  addDays,
  addTimes,
  clock,
  DAYS,
  dateLine,
  FIRST_WEEK,
  firstOn,
  type Gym,
  LONG,
  listed,
  mondayOf,
  needsProgram,
  onDate,
  type Pick,
  programOf,
  runOn,
  type WeeklyTime,
  weekdayOf,
} from "./model.ts";
import { AddSheet, ClassIcon, LookSheet, ProgramSheet, TimeSheet } from "./sheets.tsx";

type Open =
  | { sheet: "add"; day: number; at?: string; program?: Pick }
  | { sheet: "program" }
  | { sheet: "time" | "look"; time: WeeklyTime; date: string };

/** The same classes and the same facts about each, laid out three ways. */
type View = "day" | "week" | "list";

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [date, setDate] = useState(FIRST_WEEK);
  const narrowScreen = innerWidth < 768;
  const [chosen, setView] = useState<View>(narrowScreen ? "day" : "week");
  // Seven days don't fit a phone: it has Day and List.
  const view = narrowScreen && chosen === "week" ? "day" : chosen;
  const week = mondayOf(date);
  const today = weekdayOf(date);
  const [open, show] = useState<Open | null>(null);
  const setOpen = (next: Open) => {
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

  const add = (a: Added) => {
    change(
      addTimes(gym, a).gym,
      `${a.cls.name} added, ${a.once ? dateLine(a.from) : listed(a.days.map((d) => DAYS[d] ?? ""))} at ${clock(a.starts)}`,
    );
    setDate(a.once ? a.from : firstOn(a.from, a.days[0] ?? 0));
  };

  /**
   * A class: its program, class, coach and bookings, and what it is missing; drawn in the calendar
   * (a place with a height) or as a row of the list, with the same menu.
   */
  const block = (
    t: WeeklyTime,
    date: string,
    place: { height: number; narrow: boolean } | "row",
  ) => {
    const r = runOn(gym, t, date);
    const program = programOf(gym, r?.program);
    const look = gym.classes.find((c) => c.name === t.cls);
    const missing = needsProgram(gym, t, date);
    const session =
      r && program && program.sessions.length > 1
        ? `${program.sessions[r.session] || `Session ${r.session + 1}`} · `
        : "";
    return (
      <DropdownMenu key={t.id}>
        <DropdownMenuTrigger asChild>
          {place === "row" ? (
            <button
              type="button"
              className="grid w-full cursor-pointer grid-cols-[4.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[4.5rem_auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem]"
            >
              <span className="text-muted-foreground tabular-nums">{clock(t.starts)}</span>
              {look ? <ClassIcon look={look} className="size-8 [&_svg]:size-5" /> : <span />}
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{program?.name ?? t.cls}</span>
                {program ? (
                  <span className="truncate text-muted-foreground">
                    {session}
                    {t.cls}
                  </span>
                ) : missing ? (
                  <span className="truncate font-medium text-destructive">No program</span>
                ) : null}
                <span
                  className={cn(
                    "truncate md:hidden",
                    t.coach ? "text-muted-foreground" : "font-medium text-destructive",
                  )}
                >
                  {t.coach || "No coach"}
                </span>
              </span>
              <span
                className={cn(
                  "truncate max-md:hidden",
                  t.coach ? "" : "font-medium text-destructive",
                )}
              >
                {t.coach || "No coach"}
              </span>
              <span className="truncate text-muted-foreground max-md:hidden">
                {t.area}, {t.length} min
              </span>
              <span className="text-right tabular-nums">
                {t.booked} of {t.capacity}
              </span>
            </button>
          ) : (
            <button
              type="button"
              title={[
                clock(t.starts),
                program?.name ?? (missing ? "No program" : ""),
                `${session}${t.cls}`,
                t.coach || "No coach",
                `${t.booked} of ${t.capacity} booked`,
              ]
                .filter(Boolean)
                .join("\n")}
              className="flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-sm border border-l-4 bg-card px-1.5 py-0.5 text-left text-xs leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              style={{ borderLeftColor: look ? hexOf(look) : undefined }}
            >
              <span className="flex w-full shrink-0 justify-between gap-1 text-muted-foreground tabular-nums">
                {place.narrow ? null : <span className="truncate">{clock(t.starts)}</span>}
                <span className="shrink-0">
                  {t.booked}/{t.capacity}
                </span>
              </span>
              <span
                className={cn(
                  "w-full shrink-0 font-semibold",
                  place.height >= 80 ? "line-clamp-2" : "truncate",
                )}
              >
                {program?.name ?? t.cls}
              </span>
              {program ? (
                <span className="w-full shrink-0 truncate text-muted-foreground">
                  {session}
                  {t.cls}
                </span>
              ) : missing ? (
                <span className="w-full shrink-0 truncate font-medium text-destructive">
                  No program
                </span>
              ) : null}
              <span
                className={cn(
                  "w-full shrink-0 truncate",
                  t.coach ? "text-muted-foreground" : "font-medium text-destructive",
                )}
              >
                {t.coach || "No coach"}
              </span>
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem onSelect={() => outside("Who is booked")}>Open class</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => outside("Changing one date")}>
            Change this class
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen({ sheet: "time", time: t, date })}>
            {missing ? "Add a program" : "Change every week"}
          </DropdownMenuItem>
          {program ? (
            <DropdownMenuItem onSelect={() => outside("The program builder")}>
              Open {program.name}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setOpen({ sheet: "look", time: t, date })}>
            Name and look of {t.cls}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              change(
                { ...gym, times: gym.times.filter((x) => x.id !== t.id) },
                `${t.cls} on ${LONG[t.day]} ended`,
              )
            }
          >
            End this weekly class
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const days = DAYS.map((name, i) => {
    const on = addDays(week, i);
    return { name, i, date: on, times: onDate(gym, on) };
  });
  const shown = days.flatMap((d) => d.times);
  const addAt = (day: number, at: string) => setOpen({ sheet: "add", day, at });
  const one = days[today];
  const step = view === "day" ? 1 : 7;
  const by = view === "day" ? "day" : "week";

  return (
    <div className="flex flex-col">
      <PageHeader
        title={
          view === "day" ? `${LONG[today]} ${dateLine(date)}` : `Week of Monday ${dateLine(week)}`
        }
        count={false}
        actions={
          <>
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
            <Button className="h-9" variant="outline" onClick={() => setOpen({ sheet: "program" })}>
              Schedule a program
            </Button>
            <Button className="h-9" onClick={() => setOpen({ sheet: "add", day: today })}>
              Add class
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-3 px-6 pt-3 pb-8 max-md:px-4">
        <div className="flex flex-wrap items-center gap-3">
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
          </ToggleGroup>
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
            block={block}
            onAdd={addAt}
            onDay={(d) => {
              setDate(d);
              setView("day");
            }}
          />
        ) : view === "day" && one ? (
          <Calendar days={[one]} all={shown} block={block} onAdd={addAt} />
        ) : (
          days.map((d) => (
            <section key={d.name} className="flex flex-col">
              <h2 className="border-b pt-3 pb-2 text-sm font-semibold">
                {LONG[d.i]} {dateLine(d.date)}
              </h2>
              {d.times.length ? (
                d.times.map((t) => block(t, d.date, "row"))
              ) : (
                <span className="py-2.5 text-sm text-muted-foreground">No classes</span>
              )}
            </section>
          ))
        )}
      </div>
      {open?.sheet === "add" ? (
        <AddSheet
          gym={gym}
          day={open.day}
          {...(open.at ? { at: open.at } : {})}
          from={week}
          {...(open.program ? { program: open.program } : {})}
          onAdd={add}
          onClose={close}
        />
      ) : null}
      {open?.sheet === "program" ? (
        <ProgramSheet
          gym={gym}
          from={week}
          onPut={(after, name, count, date) => {
            change(
              after,
              `${name} on ${count === 1 ? "1 class" : `${count} classes`} from ${dateLine(date)}`,
            );
            setDate(date);
          }}
          onNewTime={(program) => setOpen({ sheet: "add", day: 0, program })}
          onClose={close}
        />
      ) : null}
      {open?.sheet === "time" ? (
        <TimeSheet
          gym={gym}
          time={open.time}
          date={open.date}
          onSave={(after) => change(after, "Saved")}
          onClose={close}
        />
      ) : null}
      {open?.sheet === "look" ? (
        <LookSheet
          gym={gym}
          time={open.time}
          date={open.date}
          onSave={(after) => change(after, "Saved")}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
