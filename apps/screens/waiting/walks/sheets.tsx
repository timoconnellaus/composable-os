// The sheets of the click-through (set-up-a-class.tsx): add a class, schedule a
// program, change a weekly time, and how a class looks. Each shows what members would see if it
// were saved now.
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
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
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ImagePlusIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { COLOURS, firstLook, hexOf, ICONS, iconOf, inkOn } from "./looks.ts";
import { type MemberClass, MemberClassPage, MemberDay } from "./member-view.tsx";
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
  type GymClass,
  LONG,
  type Look,
  mondayOf,
  NEW,
  NONE,
  nextRun,
  noPick,
  onDate,
  type Pick,
  type Program,
  programOf,
  putProgram,
  runOn,
  saveTime,
  sessionFor,
  sessionName,
  usualPick,
  type WeeklyTime,
  weekdayOf,
  weekLine,
} from "./model.ts";

export function ClassIcon({ look, className }: { look: Look; className?: string }) {
  const Glyph = iconOf(look);
  const hex = hexOf(look);
  return (
    <span
      className={cn("grid size-6 shrink-0 place-items-center rounded-sm", className)}
      style={{ backgroundColor: hex }}
    >
      <Glyph className="size-4" style={{ color: inkOn(hex) }} />
    </span>
  );
}

/** A day of the timetable on a member's phone, opening on the class being set up. */
function Preview({ gym, date, focus }: { gym: Gym; date: string; focus?: string }) {
  const [view, setView] = useState<"day" | "class">("day");
  const [picked, setPicked] = useState<string>();
  const day = `${LONG[weekdayOf(date)]} ${dateLine(date)}`;
  const classes = onDate(gym, date).map((t): MemberClass => {
    const look: Look = gym.classes.find((c) => c.name === t.cls) ?? {
      colour: "grey",
      icon: "weight",
    };
    const capacity = Number(t.capacity) || 0;
    const colour = hexOf(look);
    return {
      id: t.id,
      name: t.cls,
      time: clock(t.starts),
      program: programOf(gym, runOn(gym, t, date)?.program)?.name ?? "",
      length: t.length,
      coach: t.coach,
      area: t.area,
      left: Math.max(0, capacity - t.booked),
      capacity,
      colour,
      ink: inkOn(colour),
      icon: iconOf(look),
      ...(look.picture ? { picture: look.picture } : {}),
    };
  });
  const open =
    classes.find((c) => c.id === picked) ?? classes.find((c) => c.id === focus) ?? classes[0];
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full max-w-80 items-center justify-between gap-2">
        <span className="text-sm font-medium max-md:hidden">What members see</span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={view}
          onValueChange={(v) => {
            if (!v) return;
            setPicked(undefined);
            setView(v as "day" | "class");
          }}
        >
          <ToggleGroupItem value="day">Day</ToggleGroupItem>
          <ToggleGroupItem value="class">Class</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="flex h-145 w-full max-w-80 flex-col overflow-hidden rounded-4xl border-8 border-foreground bg-foreground">
        {view === "class" && open ? (
          <MemberClassPage c={open} day={day} onBack={() => setView("day")} />
        ) : (
          <MemberDay
            day={day}
            classes={classes}
            onOpen={(id) => {
              setPicked(id);
              setView("class");
            }}
          />
        )}
      </div>
    </div>
  );
}

/** A sheet with its form beside the members' phone; on a phone, one or the other. */
function SetUpSheet({
  title,
  line,
  action,
  ready = true,
  preview,
  onAction,
  onClose,
  children,
}: {
  title: string;
  line?: string;
  action: string;
  ready?: boolean;
  preview: ReactNode;
  onAction: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [side, setSide] = useState<"form" | "members">("form");
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="gap-0 max-md:w-full sm:max-w-none md:w-210 md:max-w-[92vw]"
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className={line ? "" : "sr-only"}>{line ?? title}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-3 md:hidden">
          <ToggleGroup
            type="single"
            variant="outline"
            className="w-full"
            value={side}
            onValueChange={(v) => v && setSide(v as "form" | "members")}
          >
            <ToggleGroupItem value="form" className="flex-1">
              Set up
            </ToggleGroupItem>
            <ToggleGroupItem value="members" className="flex-1">
              What members see
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="flex min-h-0 flex-1">
          <SheetBody
            className={cn("min-w-0 py-1 md:border-r", side === "members" && "max-md:hidden")}
          >
            {children}
          </SheetBody>
          <div
            className={cn(
              "min-w-0 flex-1 overflow-y-auto px-4 py-1 md:max-w-94 md:shrink-0",
              side === "form" && "max-md:hidden",
            )}
          >
            {preview}
          </div>
        </div>
        <SheetFooter className="flex-row border-t">
          <Button className="h-9" disabled={!ready} onClick={onAction}>
            {action}
          </Button>
          <Button className="h-9" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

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
    <Field className="grid min-w-0 gap-1.5">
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

function ProgramPick({
  id,
  label,
  pick,
  programs,
  none = "No program",
  allowNone = true,
  onPick,
}: {
  id: string;
  label: string;
  pick: Pick;
  programs: Program[];
  none?: string;
  allowNone?: boolean;
  onPick: (pick: Pick) => void;
}) {
  return (
    <Field className="grid min-w-0 gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={pick.value} onValueChange={(value) => onPick({ value, name: "", session: 0 })}>
        <SelectTrigger id={id} className="h-9 w-full min-w-0">
          <SelectValue placeholder="Choose a program" />
        </SelectTrigger>
        <SelectContent>
          {allowNone ? (
            <>
              <SelectItem value={NONE}>{none}</SelectItem>
              <SelectSeparator />
            </>
          ) : null}
          {programs.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={NEW}>New program</SelectItem>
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
    </Field>
  );
}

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
            .map((_, i) => ({ value: String(i), name: `Session ${sessionName(program, i)}` }))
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

const named = (p: Pick) => p.value !== NEW || Boolean(p.name.trim());

/** Colour, icon and picture: set once, worn by every time the class is on. */
function LookFields({ look, onLook }: { look: Look; onLook: (look: Look) => void }) {
  const choice =
    "grid size-9 cursor-pointer place-items-center rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <>
      <Field className="grid gap-1.5">
        <FieldLabel>Colour</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(COLOURS).map(([key, c]) => (
            <button
              key={key}
              type="button"
              aria-label={c.name}
              aria-pressed={look.colour === key}
              title={c.name}
              className={cn(
                choice,
                "border-transparent",
                look.colour === key && "border-foreground",
              )}
              onClick={() => onLook({ ...look, colour: key })}
            >
              <span className="size-6 rounded-full" style={{ backgroundColor: c.hex }} />
            </button>
          ))}
        </div>
      </Field>
      <Field className="grid gap-1.5">
        <FieldLabel>Icon</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(ICONS).map(([key, { name, icon: Glyph }]) => (
            <button
              key={key}
              type="button"
              aria-label={name}
              aria-pressed={look.icon === key}
              title={name}
              className={cn(
                choice,
                look.icon === key ? "border-foreground" : "text-muted-foreground",
              )}
              onClick={() => onLook({ ...look, icon: key })}
            >
              <Glyph className="size-5" />
            </button>
          ))}
        </div>
      </Field>
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="picture">Picture</FieldLabel>
        <div className="flex items-center gap-2">
          {look.picture ? (
            <img src={look.picture} alt="" className="h-9 w-16 rounded-sm object-cover" />
          ) : null}
          <Button className="relative h-9" variant="outline" asChild>
            <label>
              <ImagePlusIcon />
              {look.picture ? "Change picture" : "Add a picture"}
              <input
                id="picture"
                type="file"
                accept="image/*"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => onLook({ ...look, picture: String(reader.result) });
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </Button>
          {look.picture ? (
            <Button
              className="h-9"
              variant="ghost"
              onClick={() => onLook({ colour: look.colour, icon: look.icon })}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </Field>
    </>
  );
}

export function AddSheet({
  gym,
  day,
  from,
  program,
  onAdd,
  onClose,
}: {
  gym: Gym;
  day: number;
  from: string;
  /** The program it was opened to put on. */
  program?: Pick;
  onAdd: (added: Added) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const [look, setLook] = useState(() => firstLook(gym.classes));
  const [once, setOnce] = useState(false);
  const [days, setDays] = useState<number[]>([day]);
  const [starts, setStarts] = useState("06:00");
  const [length, setLength] = useState("60");
  const [area, setArea] = useState("The floor");
  const [capacity, setCapacity] = useState("14");
  const [date, setDate] = useState(from);
  const [each, setEach] = useState<boolean>();
  const [one, setOne] = useState<Pick | undefined>(program);
  const [perDay, setPerDay] = useState<Record<number, Pick>>({});
  const [sessions, setSessions] = useState<Record<number, number>>({});

  const title = choice === NEW ? name.trim() : choice;
  const on = once ? [weekdayOf(date)] : days;
  const usual = on.map((d) => usualPick(gym, choice, d, date));
  const differs = new Set(usual.map((u) => u.value)).size > 1;
  const split = on.length > 1 && (each ?? (!one && differs));
  const shared = one ?? usual.find((u) => u.value !== NONE) ?? noPick;
  const picks = on.map((d, i) => {
    const pick = split ? (perDay[d] ?? usual[i] ?? noPick) : shared;
    const p = programOf(gym, pick.value);
    return {
      ...pick,
      session: p && p.sessions.length > 1 ? (sessions[d] ?? sessionFor(gym, p, d, i)) : 0,
    };
  });
  const existing = gym.classes.find((c) => c.name === title);
  const cls: GymClass = existing ?? { ...look, name: title || "Class name" };
  const added: Added = { cls, days: on, once, starts, length, area, capacity, from: date, picks };
  const would = addTimes(gym, added);
  const ready =
    Boolean(title) &&
    on.length > 0 &&
    Boolean(starts && date) &&
    Number(length) > 0 &&
    Number(capacity) > 0 &&
    picks.every(named);

  return (
    <SetUpSheet
      title="Add a class"
      action="Add class"
      ready={ready}
      onAction={() => onAdd(added)}
      onClose={onClose}
      preview={
        <Preview
          gym={would.gym}
          date={once ? date : firstOn(date || FIRST_WEEK, on[0] ?? day)}
          {...(would.ids[0] ? { focus: would.ids[0] } : {})}
        />
      }
    >
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="class">Class</FieldLabel>
        <Select
          value={choice}
          onValueChange={(v) => {
            setChoice(v);
            const last = gym.times.findLast((t) => t.cls === v);
            if (!last) return;
            setLength(last.length);
            setArea(last.area);
            setCapacity(last.capacity);
          }}
        >
          <SelectTrigger id="class" className="h-9 w-full">
            <SelectValue placeholder="Choose a class" />
          </SelectTrigger>
          <SelectContent>
            {gym.classes.map((c) => (
              <SelectItem key={c.name} value={c.name}>
                <ClassIcon look={c} className="size-5 [&_svg]:size-3.5" />
                {c.name}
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
      {choice === NEW && !existing ? <LookFields look={look} onLook={setLook} /> : null}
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
              value={split ? "each" : "same"}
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
          on.map((d, i) => (
            <ProgramPick
              key={d}
              id={`program-${d}`}
              label={LONG[d] ?? ""}
              pick={perDay[d] ?? usual[i] ?? noPick}
              programs={gym.programs}
              onPick={(p) => setPerDay((all) => ({ ...all, [d]: p }))}
            />
          ))
        ) : (
          <ProgramPick
            id="program"
            label={on.length > 1 ? "Every day" : "Program"}
            pick={shared}
            programs={gym.programs}
            onPick={(p) => {
              setOne(p);
              setSessions({});
            }}
          />
        )}
        {on.map((d, i) => {
          const p = programOf(gym, picks[i]?.value);
          return p && p.sessions.length > 1 ? (
            <SessionPick
              key={d}
              id={`session-${d}`}
              label={LONG[d] ?? ""}
              program={p}
              session={picks[i]?.session ?? 0}
              onSession={(s) => setSessions((all) => ({ ...all, [d]: s }))}
            />
          ) : null;
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 pb-4">
        <AreaPick value={area} onValue={setArea} />
        <Text
          id="capacity"
          label="Class capacity"
          type="number"
          value={capacity}
          onValue={setCapacity}
        />
        <Text id="from" label={once ? "Date" : "From"} type="date" value={date} onValue={setDate} />
      </div>
    </SetUpSheet>
  );
}

export function ProgramSheet({
  gym,
  from,
  onPut,
  onNewTime,
  onClose,
}: {
  gym: Gym;
  from: string;
  onPut: (after: Gym, name: string, count: number, date: string) => void;
  onNewTime: (pick: Pick) => void;
  onClose: () => void;
}) {
  const [pick, setPick] = useState<Pick>({ ...noPick, value: "" });
  const [date, setDate] = useState(from);
  const [ids, setIds] = useState<string[]>([]);
  const [chosen, setChosen] = useState<Record<number, number>>({});
  const weekly = gym.times.filter((t) => !t.once);
  const days = [...new Set(weekly.filter((t) => ids.includes(t.id)).map((t) => t.day))].sort();
  const p = programOf(gym, pick.value);
  const sessions = Object.fromEntries(
    days.map((d, i) => [d, p ? (chosen[d] ?? sessionFor(gym, p, d, i)) : 0]),
  );
  const after = putProgram(gym, pick, date, ids, sessions);
  const name = pick.value === NEW ? pick.name.trim() : (p?.name ?? "");
  const first = weekly.find((t) => ids.includes(t.id));
  return (
    <SetUpSheet
      title="Schedule a program"
      action={ids.length > 1 ? `Schedule on ${ids.length} classes` : "Schedule"}
      ready={Boolean(name && ids.length && date)}
      onAction={() => onPut(after, name, ids.length, date)}
      onClose={onClose}
      preview={
        <Preview
          gym={after}
          date={firstOn(date || from, first?.day ?? weekdayOf(date || from))}
          {...(first ? { focus: first.id } : {})}
        />
      }
    >
      <ProgramPick
        id="program"
        label="Program"
        pick={pick}
        programs={gym.programs}
        allowNone={false}
        onPick={(x) => {
          setPick(x);
          setChosen({});
        }}
      />
      <Text id="from" label="Starts" type="date" value={date} onValue={setDate} />
      <Field className="grid gap-1.5">
        <FieldLabel>Classes</FieldLabel>
        <div className="flex flex-col gap-3 rounded-md border p-3">
          {gym.classes
            .map((c) => ({ c, times: weekly.filter((t) => t.cls === c.name) }))
            .filter((g) => g.times.length)
            .map(({ c, times }) => {
              const all = times.every((t) => ids.includes(t.id));
              return (
                <div key={c.name} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <ClassIcon look={c} />
                    <span className="min-w-0 flex-1 text-sm font-medium">{c.name}</span>
                    {times.length > 1 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setIds((x) => [
                            ...x.filter((id) => !times.some((t) => t.id === id)),
                            ...(all ? [] : times.map((t) => t.id)),
                          ])
                        }
                      >
                        {all ? "None" : "All"}
                      </Button>
                    ) : null}
                  </div>
                  {[...times]
                    .sort((a, b) => a.day - b.day || a.starts.localeCompare(b.starts))
                    .map((t) => {
                      const on = ids.includes(t.id);
                      const now = programOf(
                        gym,
                        runOn(gym, t, firstOn(date || from, t.day))?.program,
                      );
                      const stops = on && now && now.id !== pick.value;
                      return (
                        <label
                          key={t.id}
                          htmlFor={`on-${t.id}`}
                          className="flex cursor-pointer items-start gap-2 py-1 pl-1 text-sm"
                        >
                          <Checkbox
                            id={`on-${t.id}`}
                            className="mt-0.5"
                            checked={on}
                            onCheckedChange={(v) =>
                              setIds((x) => (v ? [...x, t.id] : x.filter((id) => id !== t.id)))
                            }
                          />
                          <span className="w-24 shrink-0">
                            {DAYS[t.day]} {clock(t.starts)}
                          </span>
                          <span className="min-w-0 flex-1 text-muted-foreground">
                            {stops
                              ? `${now.name} stops ${dateLine(date)}`
                              : (now?.name ?? "No program")}
                          </span>
                        </label>
                      );
                    })}
                </div>
              );
            })}
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-muted-foreground"
            disabled={!name}
            onClick={() => onNewTime(pick)}
          >
            <PlusIcon />
            New class time
          </Button>
        </div>
      </Field>
      {p && p.sessions.length > 1 && days.length ? (
        <div className="flex flex-col gap-3 pb-4">
          {days.map((d) => (
            <SessionPick
              key={d}
              id={`session-${d}`}
              label={LONG[d] ?? ""}
              program={p}
              session={sessions[d] ?? 0}
              onSession={(s) => setChosen((all) => ({ ...all, [d]: s }))}
            />
          ))}
        </div>
      ) : null}
    </SetUpSheet>
  );
}

export function TimeSheet({
  gym,
  time,
  date,
  onSave,
  onClose,
}: {
  gym: Gym;
  time: WeeklyTime;
  /** The date it was opened from. */
  date: string;
  onSave: (after: Gym) => void;
  onClose: () => void;
}) {
  const held = runOn(gym, time, date);
  const later = nextRun(time, date);
  const pickOf = (id: string | null | undefined, session = 0): Pick => ({
    value: id ?? NONE,
    name: "",
    session,
  });
  const [t, setT] = useState(time);
  const [now, setNow] = useState(pickOf(held?.program, held?.session));
  const [next, setNext] = useState(pickOf(later?.program, later?.session));
  const running = programOf(gym, now.value);
  const starts = held && held.program === now.value ? held.from : mondayOf(date);
  const [chosenFrom, setChosenFrom] = useState(later?.from);
  const nextFrom = chosenFrom ?? addDays(mondayOf(starts), 7 * (running?.weeks ?? 8));
  const after = saveTime(gym, t, date, now, next, nextFrom);
  const upcoming = programOf(gym, next.value);
  return (
    <SetUpSheet
      title={`${time.cls}, ${LONG[time.day]} ${clock(time.starts)}`}
      line={time.once ? dateLine(time.from) : "Every week"}
      action="Save"
      ready={named(now) && named(next) && Boolean(t.starts)}
      onAction={() => onSave(after)}
      onClose={onClose}
      preview={<Preview gym={after} date={date} focus={time.id} />}
    >
      <div className="flex flex-col gap-1.5">
        <ProgramPick
          id="now"
          label="Program"
          pick={now}
          programs={gym.programs}
          onPick={(p) => {
            const picked = programOf(gym, p.value);
            setNow({ ...p, session: picked ? sessionFor(gym, picked, t.day, 0) : 0 });
          }}
        />
        {held && held.program === now.value ? (
          <span className="text-sm text-muted-foreground">{weekLine(gym, held, date)}</span>
        ) : null}
      </div>
      {running && running.sessions.length > 1 ? (
        <SessionPick
          id="now-session"
          label={LONG[t.day] ?? ""}
          program={running}
          session={now.session}
          onSession={(session) => setNow({ ...now, session })}
        />
      ) : null}
      {time.once || now.value === NONE ? null : (
        <>
          <ProgramPick
            id="next"
            label="Next program"
            none="Nothing yet"
            pick={next}
            programs={gym.programs}
            onPick={(p) => {
              const picked = programOf(gym, p.value);
              setNext({ ...p, session: picked ? sessionFor(gym, picked, t.day, 0) : 0 });
            }}
          />
          {upcoming && upcoming.sessions.length > 1 ? (
            <SessionPick
              id="next-session"
              label={LONG[t.day] ?? ""}
              program={upcoming}
              session={next.session}
              onSession={(session) => setNext({ ...next, session })}
            />
          ) : null}
          {next.value !== NONE ? (
            <Text
              id="next-from"
              label="Next program starts"
              type="date"
              value={nextFrom}
              onValue={setChosenFrom}
            />
          ) : null}
        </>
      )}
      <div className="grid grid-cols-2 gap-3 pb-4">
        <Text
          id="starts"
          label="Starts"
          type="time"
          value={t.starts}
          onValue={(v) => setT({ ...t, starts: v })}
        />
        <Text
          id="length"
          label="Minutes"
          type="number"
          value={t.length}
          onValue={(v) => setT({ ...t, length: v })}
        />
        <AreaPick value={t.area} onValue={(area) => setT({ ...t, area })} />
        <Text
          id="capacity"
          label="Class capacity"
          type="number"
          value={t.capacity}
          onValue={(capacity) => setT({ ...t, capacity })}
        />
      </div>
    </SetUpSheet>
  );
}

export function LookSheet({
  gym,
  time,
  date,
  onSave,
  onClose,
}: {
  gym: Gym;
  time: WeeklyTime;
  date: string;
  onSave: (after: Gym) => void;
  onClose: () => void;
}) {
  const held = gym.classes.find((c) => c.name === time.cls) ?? {
    name: time.cls,
    ...firstLook(gym.classes),
  };
  const [name, setName] = useState(held.name);
  const [look, setLook] = useState<Look>(held);
  const title = name.trim();
  const taken = gym.classes.some((c) => c.name === title && c.name !== held.name);
  const after: Gym = {
    ...gym,
    classes: gym.classes.map((c) =>
      c.name === held.name
        ? {
            name: title || held.name,
            colour: look.colour,
            icon: look.icon,
            ...(look.picture ? { picture: look.picture } : {}),
          }
        : c,
    ),
    times: gym.times.map((t) => (t.cls === held.name ? { ...t, cls: title || held.name } : t)),
  };
  const count = gym.times.filter((t) => t.cls === held.name).length;
  return (
    <SetUpSheet
      title={`Name and look of ${held.name}`}
      line={count > 1 ? `Changes all ${count} of its times` : undefined}
      action="Save"
      ready={Boolean(title) && !taken}
      onAction={() => onSave(after)}
      onClose={onClose}
      preview={<Preview gym={after} date={date} focus={time.id} />}
    >
      <div className="flex flex-col gap-1.5">
        <Text id="name" label="Name" value={name} onValue={setName} />
        {taken ? (
          <span className="text-sm text-destructive">There's already a class called {title}</span>
        ) : null}
      </div>
      <LookFields look={look} onLook={setLook} />
    </SetUpSheet>
  );
}
