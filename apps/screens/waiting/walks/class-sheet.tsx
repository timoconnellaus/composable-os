// The class's one form (set-up-a-class.tsx): the same to add a class and to open one. Its name and
// look, its days and times, and its programming, with what members see beside it. Opened from the
// timetable it starts with that date: who takes it, who is booked, and cancelling it. A change of
// time asks how far it goes, as a recurring meeting does.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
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
import { ChevronDownIcon, ImagePlusIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { COLOURS, firstLook, hexOf, ICONS, iconOf, inkOn } from "./looks.ts";
import { type MemberClass, MemberClassPage, MemberWeek } from "./member-view.tsx";
import {
  addDays,
  asOneDate,
  type Block,
  type ClassDay,
  changeFrom,
  changeOne,
  classOf,
  clock,
  coachOne,
  DAYS,
  dateLine,
  daysOn,
  firstOn,
  type Gym,
  type GymClass,
  LONG,
  type Look,
  mondayOf,
  moveBlock,
  newId,
  type Occurrence,
  onDate,
  type Row,
  rowsOf,
  sameRows,
  syncDays,
  TODAY,
  timesIn,
  weekdayOf,
} from "./model.ts";
import { Programming } from "./programming.tsx";

const COACHES = ["Tess Walker", "Rosa Delgado", "Kai Mercer"];
const NOBODY = "nobody";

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

/** The week on a member's phone, opening on the day of the class being set up. */
function Preview({
  gym,
  date,
  cls,
  time,
}: {
  gym: Gym;
  date: string;
  /** The class being set up, and the one of its times that was opened. */
  cls: string;
  time?: string;
}) {
  const [view, setView] = useState<"week" | "class">("week");
  const [picked, setPicked] = useState<string>();
  const monday = mondayOf(date);
  const toMember = (t: Occurrence): MemberClass => {
    const held = classOf(gym, t.cls);
    const look: Look = held ?? { colour: "grey", icon: "weight" };
    const capacity = Number(t.capacity) || 0;
    const colour = hexOf(look);
    return {
      id: t.at,
      cls: t.cls,
      name: held?.name ?? "",
      title: held?.days.find((d) => d.key === t.key)?.title ?? "",
      starts: t.starts,
      time: clock(t.starts),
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
  };
  const days = DAYS.map((name, i) => {
    const on = addDays(monday, i);
    return {
      name,
      date: String(Number(on.slice(8))),
      classes: onDate(gym, on).map(toMember),
    };
  });
  const classes = days.flatMap((d) => d.classes);
  const open =
    classes.find((c) => c.id === picked) ??
    classes.find((c) => time && c.id.startsWith(`${time}|`)) ??
    days[weekdayOf(date)]?.classes.find((c) => c.cls === cls) ??
    classes.find((c) => c.cls === cls);
  const openDay = days.findIndex((d) => d.classes.some((c) => c.id === open?.id));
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
            setView(v as "week" | "class");
          }}
        >
          <ToggleGroupItem value="week">Timetable</ToggleGroupItem>
          <ToggleGroupItem value="class">Class</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="flex h-145 w-full max-w-80 flex-col overflow-hidden rounded-4xl border-8 border-foreground bg-foreground">
        {view === "class" && open ? (
          <MemberClassPage
            c={open}
            day={`${LONG[openDay]} ${dateLine(addDays(monday, openDay))}`}
            onBack={() => setView("week")}
          />
        ) : (
          <MemberWeek
            days={days}
            at={openDay < 0 ? weekdayOf(date) : openDay}
            focus={open?.starts ?? "06:00"}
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
  aside,
  children,
}: {
  title: string;
  line?: string;
  action: string;
  ready?: boolean;
  preview: ReactNode;
  onAction: () => void;
  onClose: () => void;
  /** Beside the action: what ends the class. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const [side, setSide] = useState<"form" | "members">("form");
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        // A press beside it doesn't lose what has been typed.
        onInteractOutside={(e) => e.preventDefault()}
        className="gap-0 max-md:w-full sm:max-w-none md:w-[94vw] md:max-w-330"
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
            // Drawn again when a phone turns to it, so it opens at the class's time.
            key={side}
            className={cn(
              "min-w-0 flex-1 overflow-y-auto px-4 py-1 md:max-w-84 md:shrink-0",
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
          {aside}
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

/** Colour, icon and picture. */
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

/** The start times, each on the weekdays ticked. */
function RowFields({ rows, onRows }: { rows: Row[]; onRows: (rows: Row[]) => void }) {
  const set = (i: number, change: Partial<Row>) =>
    onRows(rows.map((r, k) => (k === i ? { ...r, ...change } : r)));
  return (
    <Field className="grid gap-1.5">
      <FieldLabel>Days and times</FieldLabel>
      <div className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <div key={row.id} className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="multiple"
              variant="outline"
              aria-label={`Days ${i + 1}`}
              className="max-md:w-full"
              value={row.days.map(String)}
              onValueChange={(v) => set(i, { days: v.map(Number) })}
            >
              {DAYS.map((d, n) => (
                <ToggleGroupItem
                  key={d}
                  value={String(n)}
                  className="px-2.5 max-md:min-w-0 max-md:flex-1 max-md:px-0"
                >
                  {d}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Input
              type="time"
              className="h-9 w-32 shrink-0 px-2 max-md:w-36"
              aria-label={`Starts ${i + 1}`}
              value={row.starts}
              onChange={(e) => set(i, { starts: e.target.value })}
            />
            <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
              <Input
                type="number"
                min={5}
                step={5}
                className="h-9 w-16 text-foreground"
                aria-label={`Minutes ${i + 1}`}
                value={row.length}
                onChange={(e) => set(i, { length: e.target.value })}
              />
              min
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 text-muted-foreground"
              aria-label={`Remove ${clock(row.starts)}`}
              disabled={rows.length === 1}
              onClick={() => onRows(rows.filter((r) => r !== row))}
            >
              <XIcon />
            </Button>
          </div>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={() => {
            const last = rows.at(-1);
            const used = rows.flatMap((r) => r.days);
            const free = [0, 1, 2, 3, 4, 5, 6]
              .map((n) => ((last?.days.at(-1) ?? 0) + 1 + n) % 7)
              .find((d) => !used.includes(d));
            onRows([
              ...rows,
              {
                id: newId(),
                days: [free ?? 0],
                starts: last?.starts ?? "06:00",
                length: last?.length ?? "60",
                ids: {},
              },
            ]);
          }}
        >
          <PlusIcon />
          Add a day
        </Button>
      </div>
    </Field>
  );
}

/** How far a change of time goes: that date, that weekday from a date, or every day it is on. */
type Scope = "one" | "day" | "all";

function ScopeDialog({
  name,
  occ,
  scopes,
  onSave,
  onClose,
}: {
  name: string;
  occ: Occurrence | null;
  scopes: { scope: Scope; label: string }[];
  onSave: (scope: Scope, from: string) => void;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<Scope>(scopes[0]?.scope ?? "all");
  const [from, setFrom] = useState(occ?.original ?? TODAY);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change {name}</DialogTitle>
          <DialogDescription className={occ?.booked ? "" : "sr-only"}>
            {occ?.booked
              ? `${occ.booked} booked on ${dateLine(occ.original)} will be told`
              : "How far the change goes"}
          </DialogDescription>
        </DialogHeader>
        {scopes.length > 1 ? (
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Change"
            className="w-full"
            value={scope}
            onValueChange={(v) => v && setScope(v as Scope)}
          >
            {scopes.map((o) => (
              <ToggleGroupItem key={o.scope} value={o.scope} className="min-w-0 flex-1 px-1">
                {o.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        {scope === "one" ? null : (
          <Text id="scope-from" label="From" type="date" value={from} onValue={setFrom} />
        )}
        <DialogFooter>
          <Button className="h-9" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="h-9"
            disabled={scope !== "one" && !from}
            onClick={() => onSave(scope, from)}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface Opened {
  /** None for a new class. */
  cls?: string;
  /** The class pressed on the timetable. */
  occ?: Occurrence;
  /** The date it is on, or the day and time a new class starts with. */
  date: string;
  starts?: string;
  /** Opened to write its programming. */
  programming?: boolean;
}

export function ClassSheet({
  gym,
  opened,
  onSave,
  onBooked,
  onClose,
}: {
  gym: Gym;
  opened: Opened;
  onSave: (after: Gym, words: string, date: string) => void;
  onBooked: () => void;
  onClose: () => void;
}) {
  const held = opened.cls ? classOf(gym, opened.cls) : undefined;
  const occ = opened.occ ?? null;
  const single = held ? gym.times.find((t) => t.cls === held.id && t.once) : undefined;
  const [id] = useState(() => held?.id ?? newId());
  const [name, setName] = useState(held?.name ?? "");
  const [look, setLook] = useState<Look>(() => held ?? firstLook(gym.classes));
  const [once, setOnce] = useState(Boolean(single));
  const [date, setDate] = useState(single?.from ?? opened.date);
  const [before] = useState<Row[]>(() =>
    held && !single ? rowsOf(timesIn(gym, held.id, opened.date)) : [],
  );
  const [rows, setRows] = useState<Row[]>(() =>
    before.length
      ? before
      : [
          {
            id: newId(),
            days: [weekdayOf(single?.from ?? opened.date)],
            starts: single?.starts ?? opened.starts ?? "06:00",
            length: single?.length ?? "60",
            ids: {},
          },
        ],
  );
  const [days, setDays] = useState<ClassDay[]>(() =>
    held ? held.days : syncDays([], [weekdayOf(opened.date)]),
  );
  const [blocks, setBlocks] = useState<Block[]>(held?.blocks ?? []);
  const first = occ ?? (held ? timesIn(gym, held.id, opened.date)[0] : undefined) ?? single;
  const [area, setArea] = useState(first?.area ?? gym.times[0]?.area ?? "The floor");
  const [capacity, setCapacity] = useState(first?.capacity ?? "14");
  const [coach, setCoach] = useState(occ?.coach ?? "");
  const [asking, setAsking] = useState<"change" | "end" | null>(null);

  useEffect(() => {
    if (!opened.programming) return;
    // After the sheet has put the cursor in its first field.
    const later = setTimeout(
      () => document.getElementById("programming")?.scrollIntoView({ block: "start" }),
      50,
    );
    return () => clearTimeout(later);
  }, [opened.programming]);

  const changeRows = (next: Row[]) => {
    setRows(next);
    setDays(
      syncDays(
        days,
        next.flatMap((r) => r.days),
      ),
    );
  };
  const changeDate = (to: string) => {
    setDate(to);
    if (!to) return;
    if (once) setDays(syncDays(days, [weekdayOf(to)]));
    // A new class's first block starts with it.
    if (!held && blocks.length) setBlocks(moveBlock(blocks, 0, to));
  };

  const title = name.trim();
  const taken = gym.classes.some((c) => c.id !== id && c.name === title);
  const place = { area, capacity };
  const row = rows[0];
  const cls: GymClass = {
    id,
    name: title || "Class name",
    colour: look.colour,
    icon: look.icon,
    ...(look.picture ? { picture: look.picture } : {}),
    days: daysOn(days).map(({ key, day, title }) => ({ key, day, title })),
    blocks,
  };
  const withClass = (to: GymClass): Gym => ({
    ...gym,
    classes: held ? gym.classes.map((c) => (c.id === id ? to : c)) : [...gym.classes, to],
  });
  const withCoach = (to: Gym) =>
    occ && coach !== occ.coach ? coachOne(to, occ.id, occ.original, coach) : to;

  const moved =
    Boolean(held) &&
    !single &&
    (!sameRows(before, rows) ||
      area !== (first?.area ?? area) ||
      capacity !== (first?.capacity ?? capacity));
  const oneDate = occ && moved ? asOneDate(before, rows, place, occ) : null;
  /** The row that changes, when that is all that does. */
  const touched =
    oneDate && occ ? rows.find((r) => Object.values(r.ids).includes(occ.id)) : undefined;
  const usualDay = occ ? weekdayOf(occ.original) : 0;
  // A time shared by several days can be changed on the one pressed, from a date.
  const alone =
    touched && touched.days.length > 1 && touched.days.includes(usualDay) && area === first?.area
      ? before.flatMap((r) =>
          r.id !== touched.id
            ? [r]
            : [
                { ...r, days: r.days.filter((d) => d !== usualDay) },
                { ...touched, id: `${touched.id}-day`, days: [usualDay] },
              ],
        )
      : null;
  const scopes: { scope: Scope; label: string }[] = [
    ...(oneDate && occ ? [{ scope: "one" as const, label: `Only ${dateLine(occ.original)}` }] : []),
    ...(alone ? [{ scope: "day" as const, label: `Every ${LONG[usualDay]}` }] : []),
    {
      scope: "all",
      label: alone
        ? (touched?.days ?? []).length > 3
          ? `All ${touched?.days.length} days`
          : [...(touched?.days ?? [])]
              .sort()
              .map((d) => DAYS[d])
              .join(", ")
        : touched
          ? `Every ${LONG[usualDay]}`
          : "Every week",
    },
  ];

  /** Saved with its times changed from a date; or a new class. */
  const from = (on: string, as: Row[] = rows): Gym => {
    const to = withCoach(withClass(cls));
    if (!held || single) {
      const times = once
        ? [{ day: weekdayOf(date || TODAY), starts: row?.starts ?? "", length: row?.length ?? "" }]
        : rows.flatMap((r) => r.days.map((day) => ({ day, starts: r.starts, length: r.length })));
      return {
        ...to,
        times: [
          ...to.times.filter((t) => t.cls !== id),
          ...times.map((t, i) => ({
            booked: 0,
            coach: "",
            ...single,
            ...(occ && single ? { coach } : {}),
            ...t,
            ...place,
            id: single?.id ?? `${id}-${i}`,
            cls: id,
            key: cls.days.find((d) => d.day === t.day)?.key ?? "",
            from: date || TODAY,
            once,
          })),
        ],
      };
    }
    return moved ? changeFrom(to, id, as, days, place, on) : to;
  };
  /** Saved with that one date changed: its days stay where they were. */
  const onlyThen = (): Gym => {
    if (!occ || !oneDate || !held) return gym;
    const stay = cls.days.map((d) => ({
      ...d,
      day: held.days.find((h) => h.key === d.key)?.day ?? d.day,
    }));
    return changeOne(withCoach(withClass({ ...cls, days: stay })), occ.id, occ.original, oneDate);
  };
  const ended = (on: string): Gym => ({
    ...gym,
    times: gym.times.flatMap((t) =>
      t.cls !== id || (t.until && t.until <= on) ? [t] : t.from >= on ? [] : [{ ...t, until: on }],
    ),
  });

  const ready =
    Boolean(title) &&
    !taken &&
    Boolean(date) &&
    rows.every((r) => r.starts && Number(r.length) > 0 && (once || r.days.length)) &&
    Number(capacity) > 0;
  const save = () => {
    if (moved) setAsking("change");
    else
      onSave(from(TODAY), held ? `${title} saved` : `${title} added`, held ? opened.date : shown);
  };
  const shown = held
    ? single
      ? date
      : opened.date
    : once
      ? date || TODAY
      : ([...rows.flatMap((r) => r.days)].map((d) => firstOn(date || TODAY, d)).sort()[0] ?? TODAY);
  const usual = occ ? gym.times.find((t) => t.id === occ.id) : undefined;

  return (
    <SetUpSheet
      title={held ? held.name : "Add a class"}
      action={held ? "Save" : "Add class"}
      ready={ready}
      onAction={save}
      onClose={onClose}
      aside={
        held ? (
          <Button
            className="ml-auto h-9 text-destructive"
            variant="ghost"
            onClick={() => setAsking("end")}
          >
            End class
          </Button>
        ) : null
      }
      preview={
        <Preview
          gym={from(occ?.original ?? mondayOf(opened.date))}
          date={shown}
          cls={id}
          {...(occ ? { time: occ.id } : {})}
        />
      }
    >
      {occ ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
          <div className="mr-auto flex flex-col text-sm">
            <span className="font-semibold">
              {LONG[weekdayOf(opened.date)]} {dateLine(opened.date)}, {clock(occ.starts)}
            </span>
            {occ.moved && usual ? (
              <span className="text-muted-foreground">
                Usually {LONG[usual.day]} {clock(usual.starts)}
              </span>
            ) : null}
          </div>
          <Select value={coach || NOBODY} onValueChange={(v) => setCoach(v === NOBODY ? "" : v)}>
            <SelectTrigger
              aria-label={`Coach on ${dateLine(opened.date)}`}
              className={cn("h-9 w-40", !coach && "font-medium text-destructive")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COACHES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
              <SelectItem value={NOBODY}>No coach</SelectItem>
            </SelectContent>
          </Select>
          <Button className="h-9" variant="outline" onClick={onBooked}>
            {occ.booked} of {occ.capacity} booked
          </Button>
          {occ.moved ? (
            <Button
              className="h-9"
              variant="outline"
              onClick={() =>
                onSave(
                  changeOne(gym, occ.id, occ.original, undefined),
                  `${held?.name} is back at its usual time`,
                  occ.original,
                )
              }
            >
              Put back
            </Button>
          ) : null}
          <Button
            className="h-9 text-destructive"
            variant="outline"
            onClick={() =>
              onSave(
                changeOne(gym, occ.id, occ.original, null),
                `${held?.name} on ${dateLine(opened.date)} cancelled`,
                opened.date,
              )
            }
          >
            Cancel {dateLine(opened.date)}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Text id="name" label="Name" value={name} onValue={setName} />
        </div>
        <Field className="grid w-auto gap-1.5">
          <FieldLabel htmlFor="look">Colour and icon</FieldLabel>
          <Popover>
            <PopoverTrigger asChild>
              <Button id="look" className="h-9 px-2" variant="outline" aria-label="Colour and icon">
                <ClassIcon look={look} />
                <ChevronDownIcon />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex w-88 max-w-[92vw] flex-col gap-4">
              <LookFields look={look} onLook={setLook} />
            </PopoverContent>
          </Popover>
        </Field>
      </div>
      {taken ? (
        <span className="text-sm text-destructive">There's already a class called {title}</span>
      ) : null}
      {held ? null : (
        <Field className="grid gap-1.5">
          <FieldLabel>Repeats</FieldLabel>
          <ToggleGroup
            type="single"
            variant="outline"
            value={once ? "once" : "week"}
            onValueChange={(v) => {
              if (!v) return;
              setOnce(v === "once");
              setDays(
                syncDays(
                  days,
                  v === "once" ? [weekdayOf(date || TODAY)] : rows.flatMap((r) => r.days),
                ),
              );
            }}
          >
            <ToggleGroupItem value="week">Every week</ToggleGroupItem>
            <ToggleGroupItem value="once">One-off</ToggleGroupItem>
          </ToggleGroup>
        </Field>
      )}
      {once ? (
        <div className="grid grid-cols-3 gap-3 max-md:grid-cols-2">
          <Text id="date" label="Date" type="date" value={date} onValue={changeDate} />
          <Text
            id="starts"
            label="Starts"
            type="time"
            value={row?.starts ?? ""}
            onValue={(starts) => setRows(rows.map((r, i) => (i ? r : { ...r, starts })))}
          />
          <Text
            id="length"
            label="Minutes"
            type="number"
            value={row?.length ?? ""}
            onValue={(length) => setRows(rows.map((r, i) => (i ? r : { ...r, length })))}
          />
        </div>
      ) : (
        <RowFields rows={rows} onRows={changeRows} />
      )}
      <div className="grid grid-cols-3 gap-3 max-md:grid-cols-2">
        {held || once ? null : (
          <Text id="from" label="From" type="date" value={date} onValue={changeDate} />
        )}
        <AreaPick value={area} onValue={setArea} />
        <Text
          id="capacity"
          label="Class capacity"
          type="number"
          value={capacity}
          onValue={setCapacity}
        />
      </div>
      <Programming
        days={days}
        blocks={blocks}
        programs={gym.copies}
        from={held ? TODAY : date || TODAY}
        onDays={setDays}
        onBlocks={setBlocks}
      />
      <div className="pb-2" />
      {asking === "change" ? (
        <ScopeDialog
          name={title}
          occ={occ}
          scopes={scopes}
          onSave={(scope, on) =>
            scope === "one"
              ? onSave(
                  onlyThen(),
                  `${title} is at ${clock(oneDate?.starts ?? "")} on ${dateLine(oneDate?.date ?? shown)} only`,
                  oneDate?.date ?? shown,
                )
              : onSave(
                  from(on, scope === "day" && alone ? alone : rows),
                  `${title} changed from ${dateLine(on)}`,
                  on,
                )
          }
          onClose={() => setAsking(null)}
        />
      ) : null}
      {asking === "end" ? (
        <EndDialog
          name={held?.name ?? ""}
          from={opened.date}
          onEnd={(on) => onSave(ended(on), `${held?.name} ends from ${dateLine(on)}`, opened.date)}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </SetUpSheet>
  );
}

function EndDialog({
  name,
  from,
  onEnd,
  onClose,
}: {
  name: string;
  from: string;
  onEnd: (date: string) => void;
  onClose: () => void;
}) {
  const [on, setOn] = useState(from);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>End {name}</DialogTitle>
          <DialogDescription>Every time it is on, from this date</DialogDescription>
        </DialogHeader>
        <Text id="end-from" label="From" type="date" value={on} onValue={setOn} />
        <DialogFooter>
          <Button className="h-9" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button className="h-9" variant="destructive" disabled={!on} onClick={() => onEnd(on)}>
            End class
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
