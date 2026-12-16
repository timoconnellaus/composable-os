// The timetable as one click-through, for the owner to try before the screens are built (stage 99
// steps 6 to 8 wait for it; the plan is .kim/plans/2026-12-16-designing-from-the-users-objects-*.md):
// add a class on its days, change one date or every week from a date, and plan the programs a class
// runs one after another. Everything is held in memory (model.ts).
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
  changeOne,
  classOf,
  clock,
  DAYS,
  dateLine,
  daysOf,
  endFrom,
  FIRST_WEEK,
  firstOn,
  type Gym,
  LONG,
  listed,
  lookOf,
  mondayOf,
  needsProgram,
  type Occurrence,
  onDate,
  programOf,
  runOn,
  sessionOn,
  TODAY,
  weekdayOf,
} from "./model.ts";
import { PlanView } from "./plan.tsx";
import { AddSheet, ChangeSheet, ClassIcon, ClassSheet, LookSheet } from "./sheets.tsx";

type Open =
  | { sheet: "add"; day: number; at?: string }
  | { sheet: "class"; cls: string; date: string }
  | { sheet: "change" | "look"; time: Occurrence; date: string };

/** The classes laid out three ways, with the same facts in each, and their programs by the week. */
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
    const when = a.once
      ? `${dateLine(a.from)} at ${clock(a.slots[0]?.starts ?? "06:00")}`
      : listed(a.slots.map((s) => `${DAYS[s.day]} ${clock(s.starts)}`));
    change(addTimes(gym, a).gym, `${a.cls.name} added, ${when}`);
    setDate(a.once ? a.from : firstOn(a.from, a.slots[0]?.day ?? 0));
  };

  /**
   * A class: its name, program, coach and bookings, and what it is missing; drawn in the calendar
   * (a place with a height) or as a row of the list, with the same menu.
   */
  const block = (t: Occurrence, on: string, place: { height: number; narrow: boolean } | "row") => {
    const running = runOn(gym, t.cls, on);
    const program = programOf(gym, running?.run.program);
    const type = classOf(gym, t.cls)?.type;
    const look = lookOf(gym, t.cls);
    const missing = needsProgram(gym, t.cls, on);
    const n = running && program ? sessionOn(program, running.run, daysOf(gym, t.cls), t.day) : 0;
    const session =
      program && program.sessions.length > 1
        ? `, ${program.sessions[n] || `session ${n + 1}`}`
        : "";
    const runs = program ? `${program.name}${session}` : "";
    const weekday = LONG[weekdayOf(t.original)];
    const under = runs ? (
      <span className="w-full shrink-0 truncate text-muted-foreground">{runs}</span>
    ) : missing ? (
      <span className="w-full shrink-0 truncate font-medium text-destructive">No program</span>
    ) : null;
    const coach = t.coach ? "text-muted-foreground" : "font-medium text-destructive";
    return (
      <DropdownMenu key={t.key}>
        <DropdownMenuTrigger asChild>
          {place === "row" ? (
            <button
              type="button"
              className="grid w-full cursor-pointer grid-cols-[4.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[4.5rem_auto_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_6rem]"
            >
              <span className="text-muted-foreground tabular-nums">{clock(t.starts)}</span>
              <ClassIcon look={look} className="size-8 [&_svg]:size-5" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{t.cls}</span>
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
              type="button"
              title={[
                clock(t.starts),
                t.cls,
                type,
                runs || (missing ? "No program" : ""),
                t.coach || "No coach",
                `${t.booked} of ${t.capacity} booked`,
                t.moved ? "Changed on this date only" : "",
              ]
                .filter(Boolean)
                .join("\n")}
              className="flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-sm border border-l-4 bg-card px-1.5 py-0.5 text-left text-xs leading-tight outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              style={{ borderLeftColor: hexOf(look) }}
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
                {t.cls}
              </span>
              {under}
              <span className={cn("w-full shrink-0 truncate", coach)}>{t.coach || "No coach"}</span>
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuItem onSelect={() => outside("Who is booked")}>Open class</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen({ sheet: "change", time: t, date: on })}>
            Change the time
          </DropdownMenuItem>
          {t.moved ? (
            <DropdownMenuItem
              onSelect={() =>
                change(changeOne(gym, t.id, t.original, undefined), `${t.cls} is back as it was`)
              }
            >
              Put back to its usual time
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setOpen({ sheet: "class", cls: t.cls, date: on })}>
            {missing ? "Plan the next program" : `Programs for ${t.cls}`}
          </DropdownMenuItem>
          {program ? (
            <DropdownMenuItem onSelect={() => outside("The program builder")}>
              Open {program.name}
            </DropdownMenuItem>
          ) : null}
          {type ? (
            <DropdownMenuItem onSelect={() => setOpen({ sheet: "look", time: t, date: on })}>
              Look of {type}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              change(
                changeOne(gym, t.id, t.original, null),
                `${t.cls} on ${dateLine(on)} cancelled`,
              )
            }
          >
            Cancel only {dateLine(on)}
          </DropdownMenuItem>
          {t.once ? null : (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() =>
                change(
                  endFrom(gym, t.id, t.original),
                  `${t.cls} on ${weekday} ends from ${dateLine(t.original)}`,
                )
              }
            >
              End every {weekday} from {dateLine(t.original)}
            </DropdownMenuItem>
          )}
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
            <Button className="h-9" onClick={() => setOpen({ sheet: "add", day: today })}>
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
              onOpen={(cls) => setOpen({ sheet: "class", cls, date: TODAY })}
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
      {open?.sheet === "add" ? (
        <AddSheet
          gym={gym}
          day={open.day}
          {...(open.at ? { at: open.at } : {})}
          from={week}
          onAdd={add}
          onClose={close}
        />
      ) : null}
      {open?.sheet === "class" ? (
        <ClassSheet
          gym={gym}
          cls={open.cls}
          date={open.date}
          onSave={(after) => change(after, "Saved")}
          onClose={close}
        />
      ) : null}
      {open?.sheet === "change" ? (
        <ChangeSheet
          gym={gym}
          time={open.time}
          date={open.date}
          onSave={(after, words, on) => {
            change(after, words);
            setDate(on);
          }}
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
