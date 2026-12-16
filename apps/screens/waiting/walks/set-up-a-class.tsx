// The job "set up a class with its times and programs" as one click-through, for the owner to try
// before the screens are built (stage 99 steps 6 to 8 wait for it; the plan is .kim/plans/
// 2026-12-16-designing-from-the-users-objects-*.md). A program belongs to a weekly time, not to the
// class: each time follows its own, and a program never names a day. Everything is held in memory.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { OutlineGroup } from "@composable-os/ui/components/outline";
import { PageBack, PageHeader } from "@composable-os/ui/components/page-layout";
import { VisitChip } from "@composable-os/ui/components/schedule";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { ChevronLeftIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const FIRST_WEEK = "2026-12-21";
const NONE = "none";
const NEW = "new";

interface Program {
  id: string;
  name: string;
  weeks: number;
  /** The sessions' names, in order; one when the program has one session a week. */
  sessions: string[];
  draft?: boolean;
}

/** A program on a weekly time: which, its session, and the date its week 1 starts. */
interface Run {
  program: string;
  session: number;
  from: string;
}

interface WeeklyTime {
  id: string;
  cls: string;
  day: number;
  starts: string;
  length: string;
  area: string;
  capacity: string;
  from: string;
  booked: number;
  coach: string;
  now: Run | null;
  next: Run | null;
  /** A one-off runs on its date only. */
  once?: boolean;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
const mondayOf = (iso: string) => addDays(iso, -weekdayOf(iso));
const dateLine = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const clock = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const listed = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const PROGRAMS: Program[] = [
  { id: "p1", name: "Planche and front lever", weeks: 8, sessions: [""] },
  { id: "p2", name: "Handstand push-ups and chin-ups", weeks: 8, sessions: [""] },
  { id: "p3", name: "Dips and pull-ups", weeks: 8, sessions: [""] },
  { id: "p4", name: "Handstands, term 1", weeks: 8, sessions: ["Balance", "Press"] },
  { id: "p5", name: "Hips and shoulders", weeks: 6, sessions: [""] },
];

const held = (
  id: string,
  cls: string,
  day: number,
  starts: string,
  booked: number,
  coach: string,
  now: Run | null,
): WeeklyTime => ({
  id,
  cls,
  day,
  starts,
  length: "60",
  area: "The floor",
  capacity: "14",
  from: "2026-11-02",
  booked,
  coach,
  now,
  next: null,
});
const run = (program: string, session = 0, from = "2026-12-07"): Run => ({
  program,
  session,
  from,
});

const TIMES: WeeklyTime[] = [
  held("t1", "Handstands", 0, "17:30", 14, "Kai Mercer", run("p4", 0)),
  held("t2", "Mobility", 1, "09:30", 5, "Rosa Delgado", run("p5")),
  held("t3", "Handstands", 3, "17:30", 12, "Kai Mercer", run("p4", 1)),
  held("t4", "Mobility", 3, "09:30", 6, "Rosa Delgado", run("p5")),
  held("t5", "Open gym", 5, "09:00", 8, "Tess Walker", null),
];

type Line = "bookings" | "coaches" | "programs";

/** What a program pick holds while a sheet is open. */
interface Pick {
  value: string;
  name: string;
  session: number;
}
const noPick: Pick = { value: "", name: "", session: 0 };

function ProgramPick({
  id,
  label,
  pick,
  programs,
  none = "No program yet",
  withSession = true,
  onPick,
}: {
  id: string;
  label: string;
  pick: Pick;
  programs: Program[];
  none?: string;
  withSession?: boolean;
  onPick: (pick: Pick) => void;
}) {
  const program = programs.find((p) => p.id === pick.value);
  return (
    <Field className="grid min-w-0 gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={pick.value} onValueChange={(value) => onPick({ value, name: "", session: 0 })}>
        <SelectTrigger id={id} className="h-9 w-full min-w-0">
          <SelectValue placeholder="Choose a program" />
        </SelectTrigger>
        <SelectContent>
          {programs.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={NEW}>New program</SelectItem>
          <SelectItem value={NONE}>{none}</SelectItem>
        </SelectContent>
      </Select>
      {pick.value === NEW ? (
        <Input
          className="h-9"
          aria-label={`${label}: name of the new program`}
          placeholder="Program name"
          value={pick.name}
          onChange={(e) => onPick({ ...pick, name: e.target.value })}
        />
      ) : null}
      {withSession && program && program.sessions.length > 1 ? (
        <SessionPick
          id={`${id}-session`}
          label="Session"
          program={program}
          session={pick.session}
          onSession={(session) => onPick({ ...pick, session })}
        />
      ) : null}
    </Field>
  );
}

const sessionName = (p: Program, i: number) =>
  p.sessions[i] ? `${i + 1} · ${p.sessions[i]}` : String(i + 1);

function SessionPick({
  id,
  label,
  program,
  session,
  onSession,
}: {
  id: string;
  label: string;
  program: Program;
  session: number;
  onSession: (session: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="w-24 shrink-0 text-sm text-muted-foreground">
        {label}
      </label>
      <Select value={String(session)} onValueChange={(v) => onSession(Number(v))}>
        <SelectTrigger id={id} className="h-9 min-w-0 flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {program.sessions
            .map((_, i) => ({ value: String(i), name: sessionName(program, i) }))
            .map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const picked = (p: Pick) =>
  p.value === NONE || (p.value === NEW ? Boolean(p.name.trim()) : Boolean(p.value));

function Text({
  id,
  label,
  value,
  type = "text",
  onValue,
}: {
  id: string;
  label: string;
  value: string;
  type?: string;
  onValue: (value: string) => void;
}) {
  return (
    <Field className="grid min-w-0 gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        {...(type === "number" ? { min: 1 } : {})}
        className="h-9 min-w-0"
        value={value}
        onChange={(e) => onValue(e.target.value)}
      />
    </Field>
  );
}

function AreaPick({ value, onValue }: { value: string; onValue: (value: string) => void }) {
  return (
    <Field className="grid gap-1.5">
      <FieldLabel htmlFor="area">Area</FieldLabel>
      <Select value={value} onValueChange={onValue}>
        <SelectTrigger id="area" className="h-9 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {["The floor", "Rig end", "Studio"].map((a) => (
            <SelectItem key={a} value={a}>
              {a}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

interface Added {
  cls: string;
  days: number[];
  once: boolean;
  starts: string;
  length: string;
  area: string;
  capacity: string;
  from: string;
  picks: Pick[];
}

function AddSheet({
  classes,
  programs,
  day,
  cls,
  from,
  onAdd,
  onClose,
}: {
  classes: string[];
  programs: Program[];
  day: number;
  cls: string;
  from: string;
  onAdd: (added: Added) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState(cls);
  const [name, setName] = useState("");
  const [once, setOnce] = useState(false);
  const [days, setDays] = useState<number[]>([day]);
  const [starts, setStarts] = useState("06:00");
  const [length, setLength] = useState("60");
  const [area, setArea] = useState("The floor");
  const [capacity, setCapacity] = useState("14");
  const [date, setDate] = useState(from);
  const [each, setEach] = useState(false);
  const [one, setOne] = useState<Pick>(noPick);
  const [sessions, setSessions] = useState<Record<number, number>>({});
  const [perDay, setPerDay] = useState<Record<number, Pick>>({});

  const title = choice === NEW ? name.trim() : choice;
  const on = once ? [weekdayOf(date)] : days;
  const split = each && on.length > 1;
  const shared = programs.find((p) => p.id === one.value);
  const sharedSession = (d: number, i: number) =>
    sessions[d] ?? (shared ? i % shared.sessions.length : 0);
  const ready =
    Boolean(title) &&
    on.length > 0 &&
    Boolean(starts && date) &&
    Number(length) > 0 &&
    Number(capacity) > 0 &&
    (split ? on.every((d) => picked(perDay[d] ?? noPick)) : picked(one));

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" showCloseButton className="max-md:w-full max-md:max-w-none">
        <SheetHeader>
          <SheetTitle>Add a class</SheetTitle>
          <SheetDescription className="sr-only">Its times and its program</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <div className="flex flex-col gap-4 self-stretch">
            <Field className="grid gap-1.5">
              <FieldLabel htmlFor="class">Class</FieldLabel>
              <Select value={choice} onValueChange={setChoice}>
                <SelectTrigger id="class" className="h-9 w-full">
                  <SelectValue placeholder="Choose a class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value={NEW}>New class</SelectItem>
                </SelectContent>
              </Select>
              {choice === NEW ? (
                <Input
                  className="h-9"
                  aria-label="Name of the new class"
                  placeholder="Class name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              ) : null}
            </Field>
            <Field className="grid gap-1.5">
              <FieldLabel>Repeats</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                value={once ? "once" : "week"}
                onValueChange={(v) => v && setOnce(v === "once")}
              >
                <ToggleGroupItem value="week">Every week</ToggleGroupItem>
                <ToggleGroupItem value="once">One-off</ToggleGroupItem>
              </ToggleGroup>
            </Field>
            {once ? null : (
              <Field className="grid gap-1.5">
                <FieldLabel>Days</FieldLabel>
                <ToggleGroup
                  type="multiple"
                  variant="outline"
                  spacing={1}
                  className="w-full"
                  value={days.map(String)}
                  onValueChange={(v) => setDays(v.map(Number).sort())}
                >
                  {DAYS.map((d, i) => (
                    <ToggleGroupItem key={d} value={String(i)} className="min-w-0 flex-1 px-0">
                      {d}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Text id="starts" label="Starts" type="time" value={starts} onValue={setStarts} />
              <Text id="length" label="Minutes" type="number" value={length} onValue={setLength} />
            </div>
            <div className="flex flex-col gap-3">
              {on.length > 1 ? (
                <Field className="grid gap-1.5">
                  <FieldLabel>Program</FieldLabel>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    className="w-full"
                    value={each ? "each" : "same"}
                    onValueChange={(v) => v && setEach(v === "each")}
                  >
                    <ToggleGroupItem value="same" className="min-w-0 flex-1 px-1">
                      Same every day
                    </ToggleGroupItem>
                    <ToggleGroupItem value="each" className="min-w-0 flex-1 px-1">
                      Different each day
                    </ToggleGroupItem>
                  </ToggleGroup>
                </Field>
              ) : null}
              {split ? (
                on.map((d) => (
                  <ProgramPick
                    key={d}
                    id={`program-${d}`}
                    label={LONG[d] ?? ""}
                    pick={perDay[d] ?? noPick}
                    programs={programs}
                    onPick={(p) => setPerDay((all) => ({ ...all, [d]: p }))}
                  />
                ))
              ) : (
                <>
                  <ProgramPick
                    id="program"
                    label={on.length > 1 ? "Every day" : "Program"}
                    pick={one}
                    programs={programs}
                    withSession={false}
                    onPick={(p) => {
                      setOne(p);
                      setSessions({});
                    }}
                  />
                  {shared && shared.sessions.length > 1
                    ? on.map((d, i) => (
                        <SessionPick
                          key={d}
                          id={`session-${d}`}
                          label={LONG[d] ?? ""}
                          program={shared}
                          session={sharedSession(d, i)}
                          onSession={(s) => setSessions((all) => ({ ...all, [d]: s }))}
                        />
                      ))
                    : null}
                </>
              )}
            </div>
            <AreaPick value={area} onValue={setArea} />
            <div className="grid grid-cols-2 gap-3">
              <Text
                id="capacity"
                label="Class capacity"
                type="number"
                value={capacity}
                onValue={setCapacity}
              />
              <Text
                id="from"
                label={once ? "Date" : "From"}
                type="date"
                value={date}
                onValue={setDate}
              />
            </div>
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            className="h-9 w-auto self-stretch"
            disabled={!ready}
            onClick={() =>
              onAdd({
                cls: title,
                days: on,
                once,
                starts,
                length,
                area,
                capacity,
                from: date,
                picks: on.map((d, i) =>
                  split ? (perDay[d] ?? noPick) : { ...one, session: sharedSession(d, i) },
                ),
              })
            }
          >
            Add class
          </Button>
          <Button className="h-9 w-auto self-stretch" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function TimeSheet({
  time,
  programs,
  onSave,
  onClose,
}: {
  time: WeeklyTime;
  programs: Program[];
  onSave: (time: WeeklyTime, now: Pick, next: Pick, nextFrom: string) => void;
  onClose: () => void;
}) {
  const pickOf = (r: Run | null): Pick =>
    r ? { value: r.program, name: "", session: r.session } : { ...noPick, value: NONE };
  const [t, setT] = useState(time);
  const [now, setNow] = useState(pickOf(time.now));
  const [next, setNext] = useState(pickOf(time.next));
  const current = programs.find((p) => p.id === now.value);
  const after = addDays(mondayOf(time.now?.from ?? FIRST_WEEK), 7 * (current?.weeks ?? 8));
  const [nextFrom, setNextFrom] = useState(time.next?.from ?? after);
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" showCloseButton className="max-md:w-full max-md:max-w-none">
        <SheetHeader>
          <SheetTitle>
            {time.cls}, {LONG[time.day]} {clock(time.starts)}
          </SheetTitle>
          <SheetDescription>{time.once ? dateLine(time.from) : "Every week"}</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <div className="flex flex-col gap-4 self-stretch">
            <ProgramPick id="now" label="Program" pick={now} programs={programs} onPick={setNow} />
            {time.once || now.value === NONE ? null : (
              <>
                <ProgramPick
                  id="next"
                  label="Next program"
                  pick={next}
                  programs={programs}
                  none="Nothing yet"
                  onPick={setNext}
                />
                {next.value && next.value !== NONE ? (
                  <Text
                    id="next-from"
                    label="Next program starts"
                    type="date"
                    value={nextFrom}
                    onValue={setNextFrom}
                  />
                ) : null}
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Text
                id="starts"
                label="Starts"
                type="time"
                value={t.starts}
                onValue={(starts) => setT({ ...t, starts })}
              />
              <Text
                id="length"
                label="Minutes"
                type="number"
                value={t.length}
                onValue={(length) => setT({ ...t, length })}
              />
            </div>
            <AreaPick value={t.area} onValue={(area) => setT({ ...t, area })} />
            <Text
              id="capacity"
              label="Class capacity"
              type="number"
              value={t.capacity}
              onValue={(capacity) => setT({ ...t, capacity })}
            />
          </div>
        </SheetBody>
        <SheetFooter>
          <Button
            className="h-9 w-auto self-stretch"
            disabled={!picked(now) || !picked(next) || !t.starts}
            onClick={() => onSave(t, now, next, nextFrom)}
          >
            Save
          </Button>
          <Button className="h-9 w-auto self-stretch" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

export function SetUpAClass() {
  const [times, setTimes] = useState(TIMES);
  const [programs, setPrograms] = useState(PROGRAMS);
  const [classes, setClasses] = useState(["Handstands", "Mobility", "Open gym"]);
  const [line, setLine] = useState<Line>("bookings");
  const [week, setWeek] = useState(FIRST_WEEK);
  const [phoneDay, setPhoneDay] = useState(0);
  const [page, setPage] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ day: number; cls: string } | null>(null);
  const [changing, setChanging] = useState<WeeklyTime | null>(null);

  const nameOf = (id: string) => programs.find((p) => p.id === id)?.name ?? "";
  const runLine = (r: Run) => {
    const p = programs.find((x) => x.id === r.program);
    return p && p.sessions.length > 1 ? `${p.name}, ${sessionName(p, r.session)}` : (p?.name ?? "");
  };
  /** The run a time follows on a date: the next one once it has started. */
  const runOn = (t: WeeklyTime, date: string) => (t.next && t.next.from <= date ? t.next : t.now);

  /** Turns picks into runs, making the programs started by name (the same name once). */
  const take = (picks: { pick: Pick; from: string }[]) => {
    const made: Program[] = [];
    const runs = picks.map(({ pick, from }): Run | null => {
      if (pick.value === NONE || !pick.value) return null;
      if (pick.value !== NEW) return { program: pick.value, session: pick.session, from };
      const name = pick.name.trim();
      let p = made.find((m) => m.name === name);
      if (!p) {
        p = { id: crypto.randomUUID(), name, weeks: 8, sessions: [""], draft: true };
        made.push(p);
      }
      return { program: p.id, session: 0, from };
    });
    if (made.length) setPrograms((all) => [...all, ...made]);
    return runs;
  };

  const add = (a: Added) => {
    const before = { times, programs, classes };
    const runs = take(a.picks.map((pick) => ({ pick, from: a.from })));
    setTimes((all) => [
      ...all,
      ...a.days.map((day, i) => ({
        id: crypto.randomUUID(),
        cls: a.cls,
        day,
        starts: a.starts,
        length: a.length,
        area: a.area,
        capacity: a.capacity,
        from: a.from,
        booked: 0,
        coach: "",
        now: runs[i] ?? null,
        next: null,
        once: a.once,
      })),
    ]);
    if (!classes.includes(a.cls)) setClasses((all) => [...all, a.cls]);
    setAdding(null);
    if (mondayOf(a.from) !== week) setWeek(mondayOf(a.from));
    setPhoneDay(a.days[0] ?? 0);
    toast.success(
      `${a.cls} added, ${a.once ? dateLine(a.from) : listed(a.days.map((d) => DAYS[d] ?? ""))} at ${clock(a.starts)}`,
      {
        action: {
          label: "Undo",
          onClick: () => {
            setTimes(before.times);
            setPrograms(before.programs);
            setClasses(before.classes);
            setPage(null);
          },
        },
      },
    );
  };

  const save = (t: WeeklyTime, now: Pick, next: Pick, nextFrom: string) => {
    const same = t.now?.program === now.value;
    const [a, b] = take([
      { pick: now, from: same && t.now ? t.now.from : ([week, t.from].sort()[1] ?? week) },
      { pick: now.value === NONE ? noPick : next, from: nextFrom },
    ]);
    setTimes((all) =>
      all.map((x) => (x.id === t.id ? { ...t, now: a ?? null, next: b ?? null } : x)),
    );
    setChanging(null);
    toast.success("Saved");
  };

  const end = (t: WeeklyTime) => {
    const before = times;
    setTimes((all) => all.filter((x) => x.id !== t.id));
    toast.success(`${t.cls} on ${LONG[t.day]} ended`, {
      action: { label: "Undo", onClick: () => setTimes(before) },
    });
  };

  const onDay = (day: number) => {
    const date = addDays(week, day);
    return times
      .filter((t) => t.day === day && (t.once ? t.from === date : t.from <= date))
      .sort((a, b) => a.starts.localeCompare(b.starts));
  };

  const chip = (t: WeeklyTime) => {
    const r = runOn(t, addDays(week, t.day));
    const missing = line === "coaches" ? !t.coach : line === "programs" ? !r : false;
    const under =
      line === "coaches"
        ? t.coach || "No coach"
        : line === "programs"
          ? r
            ? runLine(r)
            : "No program"
          : `${t.booked} of ${t.capacity}`;
    const own = line === "programs" && r;
    return (
      <DropdownMenu key={t.id}>
        <DropdownMenuTrigger asChild>
          <button type="button" className="w-full min-w-0 cursor-pointer text-left">
            <VisitChip
              state={missing ? "attention" : "default"}
              hasWhat
              time={clock(t.starts)}
              what={own ? `${t.cls} · ${under}` : t.cls}
              where={missing || own ? "" : under}
              {...(missing ? { note: under } : {})}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuItem onSelect={() => outside("Who is booked")}>Open class</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => outside("Changing one date")}>
            Change this class
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setChanging(t)}>
            {r ? "Change every week" : "Add a program"}
          </DropdownMenuItem>
          {r ? (
            <DropdownMenuItem onSelect={() => outside("The program builder")}>
              Open {nameOf(r.program)}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setPage(t.cls)}>Open {t.cls}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => end(t)}>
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
      onClick={() => setAdding({ day, cls: "" })}
    >
      <PlusIcon />
      Add class
    </Button>
  );

  const sheets = (
    <>
      {adding ? (
        <AddSheet
          classes={classes}
          programs={programs}
          day={adding.day}
          cls={adding.cls}
          from={week}
          onAdd={add}
          onClose={() => setAdding(null)}
        />
      ) : null}
      {changing ? (
        <TimeSheet
          time={changing}
          programs={programs}
          onSave={save}
          onClose={() => setChanging(null)}
        />
      ) : null}
    </>
  );

  if (page) {
    const own = times
      .filter((t) => t.cls === page)
      .sort((a, b) => a.day - b.day || a.starts.localeCompare(b.starts));
    return (
      <div className="flex flex-col">
        <PageHeader
          back={
            <PageBack
              href="#"
              onClick={(e: { preventDefault: () => void }) => {
                e.preventDefault();
                setPage(null);
              }}
            >
              <ChevronLeftIcon />
              Timetable
            </PageBack>
          }
          title={page}
        />
        <div className="flex flex-col gap-1 px-6 pt-4 pb-10 max-md:px-4">
          <OutlineGroup
            label="Times and programs"
            rows={own.map((t) => {
              const p = programs.find((x) => x.id === t.now?.program);
              return (
                <button
                  key={t.id}
                  type="button"
                  className="grid w-full cursor-pointer grid-cols-[9rem_minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b px-3 py-3 text-left text-sm hover:bg-muted/50 max-md:grid-cols-1"
                  onClick={() => setChanging(t)}
                >
                  <span className="font-medium">
                    {t.once ? dateLine(t.from) : DAYS[t.day]} {clock(t.starts)}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    {t.now ? (
                      <span>
                        {runLine(t.now)}
                        <span className="text-muted-foreground">
                          {p?.draft ? " · Draft" : ` · ${p?.weeks} weeks`} from{" "}
                          {dateLine(t.now.from)}
                        </span>
                      </span>
                    ) : (
                      <span className="font-medium text-destructive">No program</span>
                    )}
                    {t.next ? (
                      <span className="text-muted-foreground">
                        Next: {runLine(t.next)} from {dateLine(t.next.from)}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground">
                    {t.length} min · {t.area} · {t.capacity}
                  </span>
                </button>
              );
            })}
          />
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-muted-foreground"
            onClick={() => setAdding({ day: 0, cls: page })}
          >
            <PlusIcon />
            Add a time
          </Button>
        </div>
        {sheets}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={`Week of Monday ${dateLine(week)}`}
        count={false}
        actions={
          <>
            <Button className="h-9" variant="outline" onClick={() => setWeek(addDays(week, -7))}>
              Previous week
            </Button>
            <Button className="h-9" variant="outline" onClick={() => setWeek(addDays(week, 7))}>
              Next week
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
              {onDay(i).map(chip)}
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
          {onDay(phoneDay).map(chip)}
          {addOn(phoneDay)}
        </div>
      </div>
      {sheets}
    </div>
  );
}
