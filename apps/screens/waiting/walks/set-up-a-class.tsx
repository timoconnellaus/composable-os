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
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { hexOf } from "./looks.ts";
import {
  type Added,
  addDays,
  addTimes,
  clock,
  DAYS,
  dateLine,
  FIRST_WEEK,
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
} from "./model.ts";
import { AddSheet, LookSheet, ProgramSheet, TimeSheet } from "./sheets.tsx";

type Open =
  | { sheet: "add"; day: number; at?: string; program?: Pick }
  | { sheet: "program" }
  | { sheet: "time" | "look"; time: WeeklyTime; date: string };

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [week, setWeek] = useState(FIRST_WEEK);
  const [phoneDay, setPhoneDay] = useState(0);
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
    setWeek(mondayOf(a.from));
    setPhoneDay(a.days[0] ?? 0);
  };

  /** A class on the timetable: its program, class, coach and bookings, and what it is missing. */
  const block = (t: WeeklyTime, date: string) => {
    const r = runOn(gym, t, date);
    const program = programOf(gym, r?.program);
    const look = gym.classes.find((c) => c.name === t.cls);
    const missing = needsProgram(gym, t, date);
    const session =
      r && program && program.sessions.length > 1
        ? ` · ${program.sessions[r.session] || `Session ${r.session + 1}`}`
        : "";
    return (
      <DropdownMenu key={t.id}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex w-full min-w-0 cursor-pointer flex-col rounded-sm border border-l-4 bg-card px-2 py-1.5 text-left text-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
            style={{ borderLeftColor: look ? hexOf(look) : undefined }}
          >
            <span className="line-clamp-2 text-sm leading-tight font-medium">
              {program?.name ?? t.cls}
            </span>
            {program ? (
              <span className="text-muted-foreground">
                {t.cls}
                {session}
              </span>
            ) : missing ? (
              <span className="font-medium text-destructive">No program</span>
            ) : null}
            <span
              className={cn(
                "mt-1",
                t.coach ? "text-muted-foreground" : "font-medium text-destructive",
              )}
            >
              {t.coach || "No coach"}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {t.booked} of {t.capacity} booked
            </span>
          </button>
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
    const date = addDays(week, i);
    return { name, i, date, times: onDate(gym, date) };
  });
  const starts = [...new Set(days.flatMap((d) => d.times.map((t) => t.starts)))].sort();
  const addAt = (day: number, at: string) => (
    <Button
      variant="ghost"
      className="h-full min-h-11 w-full text-transparent hover:text-muted-foreground focus-visible:text-muted-foreground"
      aria-label={`Add a class on ${LONG[day]} at ${clock(at)}`}
      onClick={() => setOpen({ sheet: "add", day, at })}
    >
      <PlusIcon />
    </Button>
  );
  const phone = days[phoneDay];

  return (
    <div className="flex flex-col">
      <PageHeader
        title={`Week of Monday ${dateLine(week)}`}
        count={false}
        actions={
          <>
            <Button
              className="size-9"
              size="icon"
              variant="outline"
              aria-label="Previous week"
              onClick={() => setWeek(addDays(week, -7))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              className="size-9"
              size="icon"
              variant="outline"
              aria-label="Next week"
              onClick={() => setWeek(addDays(week, 7))}
            >
              <ChevronRightIcon />
            </Button>
            <Button className="h-9" variant="outline" onClick={() => setOpen({ sheet: "program" })}>
              Schedule a program
            </Button>
            <Button className="h-9" onClick={() => setOpen({ sheet: "add", day: phoneDay })}>
              Add class
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4 px-6 pt-4 pb-8 max-md:px-4">
        <div className="grid grid-cols-[4rem_repeat(7,minmax(0,1fr))] max-md:hidden">
          <span className="border-b" />
          {days.map((d) => (
            <span key={d.name} className="border-b px-1 pb-2 text-sm font-medium">
              {d.name} {Number(d.date.slice(8))}
            </span>
          ))}
          {starts.map((at) => (
            <Fragment key={at}>
              <span className="border-b py-2 text-xs text-muted-foreground tabular-nums">
                {clock(at)}
              </span>
              {days.map((d) => {
                const here = d.times.filter((t) => t.starts === at);
                return (
                  <div key={d.name} className="flex min-w-0 flex-col gap-1 border-b border-l p-1">
                    {here.length ? here.map((t) => block(t, d.date)) : addAt(d.i, at)}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
        <div className="flex flex-col gap-3 md:hidden">
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={1}
            className="w-full"
            value={String(phoneDay)}
            onValueChange={(v) => v && setPhoneDay(Number(v))}
          >
            {DAYS.map((d, i) => (
              <ToggleGroupItem key={d} value={String(i)} className="min-w-0 flex-1 px-0">
                {d}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {phone?.times.length ? (
            phone.times.map((t) => (
              <div key={t.id} className="grid grid-cols-[4rem_minmax(0,1fr)]">
                <span className="pt-1.5 text-xs text-muted-foreground tabular-nums">
                  {clock(t.starts)}
                </span>
                {block(t, phone.date)}
              </div>
            ))
          ) : (
            <span className="py-4 text-sm text-muted-foreground">
              No classes on {LONG[phoneDay]}
            </span>
          )}
        </div>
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
            setWeek(mondayOf(date));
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
