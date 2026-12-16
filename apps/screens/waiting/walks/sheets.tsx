// The sheets of the click-through (set-up-a-class.tsx): add a class, change one date or every week
// from a date, a class with its plan of programs, and how a type looks. Each shows what members
// would see if it were saved now.
import { Button } from "@composable-os/ui/components/button";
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
import { ImagePlusIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { COLOURS, firstLook, hexOf, ICONS, iconOf, inkOn } from "./looks.ts";
import { type MemberClass, MemberClassPage, MemberWeek } from "./member-view.tsx";
import {
  type Added,
  addDays,
  addTimes,
  type ClassType,
  changeFrom,
  changeOne,
  classOf,
  clock,
  DAYS,
  dateLine,
  daysOf,
  FIRST_WEEK,
  firstOn,
  type Gym,
  type GymClass,
  LONG,
  type Look,
  lookOf,
  mondayOf,
  moveStart,
  NEW,
  NONE,
  type Occurrence,
  onDate,
  programOf,
  type Run,
  runOn,
  type Slot,
  TODAY,
  weekdayOf,
  withType,
} from "./model.ts";
import { PlanFields } from "./plan.tsx";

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
function Preview({ gym, date, focus }: { gym: Gym; date: string; focus?: string }) {
  const [view, setView] = useState<"week" | "class">("week");
  const [picked, setPicked] = useState<string>();
  const monday = mondayOf(date);
  const toMember = (t: Occurrence, on: string): MemberClass => {
    const look = lookOf(gym, t.cls);
    const capacity = Number(t.capacity) || 0;
    const colour = hexOf(look);
    return {
      id: t.key,
      name: t.cls,
      type: classOf(gym, t.cls)?.type ?? "",
      starts: t.starts,
      time: clock(t.starts),
      program: programOf(gym, runOn(gym, t.cls, on)?.run.program)?.name ?? "",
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
      classes: onDate(gym, on).map((t) => toMember(t, on)),
    };
  });
  const classes = days.flatMap((d) => d.classes);
  const open =
    classes.find((c) => c.id === picked) ??
    classes.find((c) => focus && c.id.startsWith(`${focus}|`)) ??
    classes[0];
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
            at={weekdayOf(date)}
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
            // Drawn again when a phone turns to it, so it opens at the class's time.
            key={side}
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

/** Colour, icon and picture: set once, worn by every class of the type. */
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

/** The type a class is, or a new one with its look. */
function TypePick({
  gym,
  value,
  type,
  onValue,
  onType,
}: {
  gym: Gym;
  value: string;
  type: ClassType;
  onValue: (value: string) => void;
  onType: (type: ClassType) => void;
}) {
  return (
    <>
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="type">Type</FieldLabel>
        <Select value={value} onValueChange={onValue}>
          <SelectTrigger id="type" className="h-9 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No type</SelectItem>
            {gym.types.map((t) => (
              <SelectItem key={t.name} value={t.name}>
                <ClassIcon look={t} className="size-5 [&_svg]:size-3.5" />
                {t.name}
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value={NEW}>New type</SelectItem>
          </SelectContent>
        </Select>
        {value === NEW ? (
          <Input
            className="h-9"
            aria-label="Name of the new type"
            placeholder="Type name"
            value={type.name}
            onChange={(e) => onType({ ...type, name: e.target.value })}
          />
        ) : null}
      </Field>
      {value === NEW ? (
        <LookFields look={type} onLook={(look) => onType({ name: type.name, ...look })} />
      ) : null}
    </>
  );
}

/** The days a class is on, each with its own time. */
function SlotFields({ slots, onSlots }: { slots: Slot[]; onSlots: (slots: Slot[]) => void }) {
  const set = (i: number, change: Partial<Slot>) =>
    onSlots(slots.map((s, k) => (k === i ? { ...s, ...change } : s)));
  return (
    <Field className="grid gap-1.5">
      <FieldLabel>Days and times</FieldLabel>
      <div className="flex flex-col gap-2">
        {slots
          .map((slot, i) => ({ slot, i, key: `slot-${i}` }))
          .map(({ slot, i, key }) => (
            <div key={key} className="flex items-center gap-2 max-md:flex-wrap">
              <Select value={String(slot.day)} onValueChange={(v) => set(i, { day: Number(v) })}>
                <SelectTrigger
                  className="h-9 min-w-0 flex-1 max-md:order-1 max-md:basis-3/4"
                  aria-label={`Day ${i + 1}`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LONG.map((d, n) => (
                    <SelectItem key={d} value={String(n)}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="time"
                className="h-9 w-32 shrink-0 px-2 max-md:order-3 max-md:w-36"
                aria-label={`${LONG[slot.day]} starts`}
                value={slot.starts}
                onChange={(e) => set(i, { starts: e.target.value })}
              />
              <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground max-md:order-4">
                <Input
                  type="number"
                  min={5}
                  step={5}
                  className="h-9 w-16 text-foreground"
                  aria-label={`${LONG[slot.day]} minutes`}
                  value={slot.length}
                  onChange={(e) => set(i, { length: e.target.value })}
                />
                min
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 text-muted-foreground max-md:order-2"
                aria-label={`Remove ${LONG[slot.day]} ${clock(slot.starts)}`}
                disabled={slots.length === 1}
                onClick={() => onSlots(slots.filter((_, k) => k !== i))}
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
            const last = slots.at(-1) ?? { day: 0, starts: "06:00", length: "60" };
            onSlots([...slots, { ...last, day: (last.day + 1) % 7 }]);
          }}
        >
          <PlusIcon />
          Add a day
        </Button>
      </div>
    </Field>
  );
}

export function AddSheet({
  gym,
  day,
  at = "06:00",
  from,
  onAdd,
  onClose,
}: {
  gym: Gym;
  day: number;
  /** The start time pressed on the timetable. */
  at?: string;
  from: string;
  onAdd: (added: Added) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const [typeChoice, setTypeChoice] = useState(NONE);
  const [type, setType] = useState<ClassType>(() => ({ name: "", ...firstLook(gym.types) }));
  const [once, setOnce] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([{ day, starts: at, length: "60" }]);
  const [area, setArea] = useState("The floor");
  const [capacity, setCapacity] = useState("14");
  const [date, setDate] = useState(firstOn(from, day));
  const [plan, setPlan] = useState<Run[]>([]);
  const [programs, setPrograms] = useState(gym.programs);

  const isNew = choice === NEW;
  const title = isNew ? name.trim() : choice;
  const taken = isNew && Boolean(classOf(gym, title));
  const typeName = typeChoice === NEW ? type.name.trim() : typeChoice === NONE ? "" : typeChoice;
  const held = isNew ? undefined : classOf(gym, choice);
  const cls: GymClass = held
    ? { ...held, plan }
    : {
        name: title || "Class name",
        type: typeChoice === NEW ? typeName || "New type" : typeName,
        plan,
      };
  const adding = once ? [weekdayOf(date || from)] : slots.map((s) => s.day);
  const days = [...new Set([...(held ? daysOf(gym, held.name) : []), ...adding])].sort();
  const first = slots[0] ?? { day, starts: at, length: "60" };
  const added: Added = {
    cls,
    ...(typeChoice === NEW ? { type: { ...type, name: typeName || "New type" } } : {}),
    programs,
    slots: once ? [{ ...first, day: weekdayOf(date) }] : slots,
    once,
    area,
    capacity,
    from: date,
  };
  const would = addTimes(gym, added);
  const ready =
    Boolean(title) &&
    !taken &&
    (typeChoice !== NEW || Boolean(typeName)) &&
    Boolean(date) &&
    added.slots.every((s) => s.starts && Number(s.length) > 0) &&
    Number(capacity) > 0;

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
          date={once ? date : firstOn(date || FIRST_WEEK, first.day)}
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
            // A class there already has its programs; a new one keeps what was picked for it.
            const there = classOf(gym, v);
            if (there) setPlan(there.plan);
            else if (held) setPlan([]);
            const last = gym.times.findLast((t) => t.cls === v);
            if (!last) return;
            setSlots((all) => all.map((s) => ({ ...s, length: last.length })));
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
                <ClassIcon look={lookOf(gym, c.name)} className="size-5 [&_svg]:size-3.5" />
                {c.name}
              </SelectItem>
            ))}
            <SelectSeparator />
            <SelectItem value={NEW}>New class</SelectItem>
          </SelectContent>
        </Select>
        {isNew ? (
          <Input
            className="h-9"
            aria-label="Name of the new class"
            placeholder="Class name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        ) : null}
        {taken ? (
          <span className="text-sm text-destructive">There's already a class called {title}</span>
        ) : null}
      </Field>
      {isNew ? (
        <TypePick
          gym={gym}
          value={typeChoice}
          type={type}
          onValue={setTypeChoice}
          onType={setType}
        />
      ) : null}
      <PlanFields
        plan={plan}
        programs={programs}
        days={days}
        from={held ? TODAY : date || from}
        onPlan={(next, all) => {
          setPlan(next);
          setPrograms(all);
        }}
      />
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
      {once ? (
        <div className="grid grid-cols-2 gap-3">
          <Text
            id="starts"
            label="Starts"
            type="time"
            value={first.starts}
            onValue={(starts) => setSlots([{ ...first, starts }])}
          />
          <Text
            id="length"
            label="Minutes"
            type="number"
            value={first.length}
            onValue={(length) => setSlots([{ ...first, length }])}
          />
        </div>
      ) : (
        <SlotFields slots={slots} onSlots={setSlots} />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Text
          id="from"
          label={once ? "Date" : "From"}
          type="date"
          value={date}
          onValue={(to) => {
            setDate(to);
            // A new class's first program starts with it.
            if (to && !held) setPlan(moveStart(plan, 0, to));
          }}
        />
        <Text
          id="capacity"
          label="Class capacity"
          type="number"
          value={capacity}
          onValue={setCapacity}
        />
        <AreaPick value={area} onValue={setArea} />
      </div>
      <div className="pb-2" />
    </SetUpSheet>
  );
}

/** One class moved, or every week from a date: the two a recurring meeting offers. */
export function ChangeSheet({
  gym,
  time,
  date,
  onSave,
  onClose,
}: {
  gym: Gym;
  time: Occurrence;
  date: string;
  onSave: (after: Gym, words: string, at: string) => void;
  onClose: () => void;
}) {
  const [every, setEvery] = useState(false);
  const [on, setOn] = useState(date);
  const [from, setFrom] = useState(time.original);
  const weekly = gym.times.find((t) => t.id === time.id) ?? time;
  const [slot, setSlot] = useState<Slot>({
    day: weekly.day,
    starts: time.starts,
    length: time.length,
  });
  const [area, setArea] = useState(time.area);
  const [capacity, setCapacity] = useState(time.capacity);
  const begins = from ? firstOn(from, weekly.day) : time.original;
  const newId = `${time.id}+${begins}`;
  const after = every
    ? changeFrom(gym, time.id, begins, { ...slot, area, capacity })
    : changeOne(gym, time.id, time.original, {
        date: on || date,
        starts: slot.starts,
        length: slot.length,
        area,
        capacity,
      });
  const shown = every ? firstOn(mondayOf(begins), slot.day) : on || date;
  const dayName = LONG[weekly.day];
  return (
    <SetUpSheet
      title={`Change ${time.cls}`}
      line={`${LONG[weekdayOf(date)]} ${dateLine(date)}, ${clock(time.starts)}`}
      action="Save"
      ready={Boolean(slot.starts && on && from) && Number(slot.length) > 0 && Number(capacity) > 0}
      onAction={() =>
        onSave(
          after,
          every
            ? `${time.cls} is ${LONG[slot.day]} ${clock(slot.starts)} from ${dateLine(shown)}`
            : `${time.cls} on ${dateLine(shown)} is at ${clock(slot.starts)}`,
          shown,
        )
      }
      onClose={onClose}
      preview={<Preview gym={after} date={shown} focus={every ? newId : time.id} />}
    >
      {time.once ? null : (
        <Field className="grid gap-1.5">
          <FieldLabel>Change</FieldLabel>
          <ToggleGroup
            type="single"
            variant="outline"
            className="w-full"
            value={every ? "every" : "one"}
            onValueChange={(v) => v && setEvery(v === "every")}
          >
            <ToggleGroupItem value="one" className="min-w-0 flex-1 px-1">
              Only {dateLine(date)}
            </ToggleGroupItem>
            <ToggleGroupItem value="every" className="min-w-0 flex-1 px-1">
              Every {dayName} from…
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        {every ? (
          <>
            <Text id="from" label="From" type="date" value={from} onValue={setFrom} />
            <Field className="grid min-w-0 gap-1.5">
              <FieldLabel htmlFor="day">Day</FieldLabel>
              <Select
                value={String(slot.day)}
                onValueChange={(v) => setSlot({ ...slot, day: Number(v) })}
              >
                <SelectTrigger id="day" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LONG.map((d, n) => (
                    <SelectItem key={d} value={String(n)}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        ) : (
          <div className="col-span-2">
            <Text id="date" label="Date" type="date" value={on} onValue={setOn} />
          </div>
        )}
        <Text
          id="starts"
          label="Starts"
          type="time"
          value={slot.starts}
          onValue={(starts) => setSlot({ ...slot, starts })}
        />
        <Text
          id="length"
          label="Minutes"
          type="number"
          value={slot.length}
          onValue={(length) => setSlot({ ...slot, length })}
        />
        <AreaPick value={area} onValue={setArea} />
        <Text
          id="capacity"
          label="Class capacity"
          type="number"
          value={capacity}
          onValue={setCapacity}
        />
      </div>
      {time.booked ? (
        <span className="pb-4 text-sm">
          {time.booked} {time.booked === 1 ? "person is" : "people are"} booked
          {every ? " each week" : ""} and will be told
        </span>
      ) : null}
    </SetUpSheet>
  );
}

/** A class: its name, its type and its programs, one after another. */
export function ClassSheet({
  gym,
  cls,
  date,
  onSave,
  onClose,
}: {
  gym: Gym;
  cls: string;
  date: string;
  onSave: (after: Gym) => void;
  onClose: () => void;
}) {
  const held = classOf(gym, cls) ?? { name: cls, type: "", plan: [] };
  const [name, setName] = useState(held.name);
  const [typeChoice, setTypeChoice] = useState(held.type || NONE);
  const [type, setType] = useState<ClassType>(() => ({ name: "", ...firstLook(gym.types) }));
  const [plan, setPlan] = useState(held.plan);
  const [programs, setPrograms] = useState(gym.programs);
  const title = name.trim();
  const taken = title !== held.name && Boolean(classOf(gym, title));
  const typeName = typeChoice === NEW ? type.name.trim() : typeChoice === NONE ? "" : typeChoice;
  const shownName = title || held.name;
  const after: Gym = {
    programs,
    types:
      typeChoice === NEW
        ? withType(gym.types, { ...type, name: typeName || "New type" })
        : gym.types,
    classes: gym.classes.map((c) =>
      c.name === held.name
        ? { name: shownName, type: typeChoice === NEW ? typeName || "New type" : typeName, plan }
        : c,
    ),
    times: gym.times.map((t) => (t.cls === held.name ? { ...t, cls: shownName } : t)),
  };
  const days = daysOf(gym, held.name);
  const weekly = gym.times
    .filter(
      (t) =>
        t.cls === held.name &&
        !t.once &&
        t.from <= addDays(mondayOf(date), 6) &&
        (!t.until || t.until > date),
    )
    .sort((a, b) => a.day - b.day || a.starts.localeCompare(b.starts));
  const shown = firstOn(date, days.find((d) => d >= weekdayOf(date)) ?? days[0] ?? weekdayOf(date));
  const focus = weekly.find((t) => t.day === weekdayOf(shown));
  return (
    <SetUpSheet
      title={held.name}
      line={
        weekly.length > 4
          ? `${weekly.length} times a week`
          : weekly.map((t) => `${DAYS[t.day]} ${clock(t.starts)}`).join(", ")
      }
      action="Save"
      ready={Boolean(title) && !taken && (typeChoice !== NEW || Boolean(typeName))}
      onAction={() => onSave(after)}
      onClose={onClose}
      preview={<Preview gym={after} date={shown} {...(focus ? { focus: focus.id } : {})} />}
    >
      <PlanFields
        plan={plan}
        programs={programs}
        days={days}
        from={TODAY}
        onPlan={(next, all) => {
          setPlan(next);
          setPrograms(all);
        }}
      />
      <div className="flex flex-col gap-1.5">
        <Text id="name" label="Name" value={name} onValue={setName} />
        {taken ? (
          <span className="text-sm text-destructive">There's already a class called {title}</span>
        ) : null}
      </div>
      <TypePick gym={gym} value={typeChoice} type={type} onValue={setTypeChoice} onType={setType} />
      <div className="pb-2" />
    </SetUpSheet>
  );
}

/** How a type looks, on every class of it. */
export function LookSheet({
  gym,
  time,
  date,
  onSave,
  onClose,
}: {
  gym: Gym;
  time: Occurrence;
  date: string;
  onSave: (after: Gym) => void;
  onClose: () => void;
}) {
  const name = classOf(gym, time.cls)?.type ?? "";
  const [look, setLook] = useState<Look>(lookOf(gym, time.cls));
  const after: Gym = {
    ...gym,
    types: gym.types.map((t) =>
      t.name === name
        ? {
            name,
            colour: look.colour,
            icon: look.icon,
            ...(look.picture ? { picture: look.picture } : {}),
          }
        : t,
    ),
  };
  return (
    <SetUpSheet
      title={`Look of ${name}`}
      line={gym.classes
        .filter((c) => c.type === name)
        .map((c) => c.name)
        .join(", ")}
      action="Save"
      onAction={() => onSave(after)}
      onClose={onClose}
      preview={<Preview gym={after} date={date} focus={time.id} />}
    >
      <LookFields look={look} onLook={setLook} />
    </SetUpSheet>
  );
}
