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
import { VisitChip } from "@composable-os/ui/components/schedule";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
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
  sessionName,
  type WeeklyTime,
} from "./model.ts";
import { AddSheet, LookSheet, ProgramSheet, TimeSheet } from "./sheets.tsx";

type Line = "bookings" | "coaches" | "programs";
type Open =
  | { sheet: "add"; day: number; program?: Pick }
  | { sheet: "program" }
  | { sheet: "time" | "look"; time: WeeklyTime; date: string };

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [line, setLine] = useState<Line>("bookings");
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

  const chip = (t: WeeklyTime, date: string) => {
    const r = runOn(gym, t, date);
    const program = programOf(gym, r?.program);
    const look = gym.classes.find((c) => c.name === t.cls);
    const missing =
      line === "coaches" ? !t.coach : line === "programs" ? needsProgram(gym, t, date) : false;
    const what =
      line === "programs" && program
        ? `${t.cls} · ${program.name}${r && program.sessions.length > 1 ? `, session ${sessionName(program, r.session)}` : ""}`
        : t.cls;
    const where =
      line === "bookings" ? `${t.booked} of ${t.capacity}` : line === "coaches" ? t.coach : "";
    return (
      <DropdownMenu key={t.id}>
        <DropdownMenuTrigger asChild>
          <button type="button" className="w-full min-w-0 cursor-pointer text-left">
            <VisitChip
              state={missing ? "attention" : "default"}
              className="border-l-4"
              style={{ borderLeftColor: look ? hexOf(look) : undefined }}
              hasWhat
              time={clock(t.starts)}
              what={what}
              where={where}
              {...(missing ? { note: line === "coaches" ? "No coach" : "No program" } : {})}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuItem onSelect={() => outside("Who is booked")}>Open class</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => outside("Changing one date")}>
            Change this class
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpen({ sheet: "time", time: t, date })}>
            {missing && line === "programs" ? "Add a program" : "Change every week"}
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

  const addOn = (day: number) => (
    <Button
      variant="ghost"
      size="sm"
      className="self-start px-2 text-muted-foreground"
      onClick={() => setOpen({ sheet: "add", day })}
    >
      <PlusIcon />
      Add class
    </Button>
  );
  const day = (i: number) => onDate(gym, addDays(week, i)).map((t) => chip(t, addDays(week, i)));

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
            <Button className="h-9" onClick={() => setOpen({ sheet: "program" })}>
              Schedule a program
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4 px-6 pt-4 pb-8 max-md:px-4">
        <ToggleGroup
          type="single"
          variant="outline"
          value={line}
          onValueChange={(v) => v && setLine(v as Line)}
        >
          <ToggleGroupItem value="bookings">Bookings</ToggleGroupItem>
          <ToggleGroupItem value="coaches">Coaches</ToggleGroupItem>
          <ToggleGroupItem value="programs">Programs</ToggleGroupItem>
        </ToggleGroup>
        <div className="grid grid-cols-7 gap-2 max-md:hidden">
          {DAYS.map((d, i) => (
            <div key={d} className="flex min-w-0 flex-col gap-2">
              <span className="border-b pb-2 text-sm font-medium">
                {d} {Number(addDays(week, i).slice(8))}
              </span>
              {day(i)}
              {addOn(i)}
            </div>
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
          {day(phoneDay)}
          {addOn(phoneDay)}
        </div>
      </div>
      {open?.sheet === "add" ? (
        <AddSheet
          gym={gym}
          day={open.day}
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
            setLine("programs");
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
