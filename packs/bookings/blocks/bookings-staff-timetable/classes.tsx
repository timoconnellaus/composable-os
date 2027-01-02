// Classes, set up in their streams (stage 102, ADR 1350; the owner, 2026-12-17 and 18): every
// stream with the classes in it and the times each is on. A class is added inside its stream, so
// the stream is never asked for afterwards; a gym with no stream adds a class on its own. A stream,
// a class and a new class each open in the panel beside the page, which narrows to make room (a
// sheet on a phone). One row per time with its days as buttons: a class at 6 am and 6 pm is two
// rows. A class is for everyone until ages are added to it (stage 144; agreed mock-up:
// .kim/mockups/gym/ages/gym.html, "Class types"). Every field says whether it is required or optional.
import type { BookingsHooks, Clash, StreamsView } from "@composable-os/pack-bookings/client";
import {
  ADULT_UNDER,
  adultUnderWords,
  agesLine,
  clockLine,
  daysLine,
  onlineWords,
  STREAM_COLOURS,
  STREAM_ICONS,
  streamHex,
  streamInk,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import {
  ActivityIcon,
  BicepsFlexedIcon,
  BikeIcon,
  CheckIcon,
  DumbbellIcon,
  FlameIcon,
  Flower2Icon,
  FootprintsIcon,
  HeartPulseIcon,
  LayersIcon,
  LeafIcon,
  type LucideIcon,
  MoonIcon,
  MountainIcon,
  MusicIcon,
  PersonStandingIcon,
  PlusIcon,
  TargetIcon,
  TimerIcon,
  TrophyIcon,
  UsersIcon,
  WavesIcon,
  WeightIcon,
  ZapIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { TwoAtOnce } from "../bookings-parts/staff-lines.tsx";
import { AgesPick, type PickedAges } from "../ui-ages-pick/ages-pick.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { DockPanel } from "../ui-side-dock/side-dock.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import {
  WEEK_DAYS,
  type WeeklyTime,
  WeeklyTimes,
  weeklyTimesProblem,
} from "../ui-weekly-times/weekly-times.tsx";
import { LabelsField, OnlineFields, WebsiteField } from "./class-details.tsx";
import { OneOffForm } from "./one-off.tsx";

export type SetupHooks = Pick<
  BookingsHooks,
  | "useStreams"
  | "useAddClass"
  | "useAddStream"
  | "useRemoveStream"
  | "useChangeClass"
  | "useChangeTimes"
  | "useAddOneOff"
  | "useAddLabel"
  | "useCoaches"
>;

type Stream = StreamsView["streams"][number];
type StreamClass = Stream["classes"][number];

const ICONS: Record<string, LucideIcon> = {
  weight: WeightIcon,
  dumbbell: DumbbellIcon,
  arm: BicepsFlexedIcon,
  person: PersonStandingIcon,
  flame: FlameIcon,
  timer: TimerIcon,
  heart: HeartPulseIcon,
  bike: BikeIcon,
  feet: FootprintsIcon,
  waves: WavesIcon,
  flower: Flower2Icon,
  leaf: LeafIcon,
  moon: MoonIcon,
  mountain: MountainIcon,
  target: TargetIcon,
  trophy: TrophyIcon,
  zap: ZapIcon,
  music: MusicIcon,
  users: UsersIcon,
  activity: ActivityIcon,
};

/** A stream's mark: its icon on its colour. */
export function StreamMark({
  colour,
  icon,
  className,
}: {
  colour: string | null;
  icon: string | null;
  className?: string;
}) {
  const Icon = ICONS[icon ?? ""] ?? LayersIcon;
  return (
    <span
      aria-hidden="true"
      data-slot="stream-mark"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-md [&>svg]:size-3.5",
        className,
      )}
      style={{ backgroundColor: streamHex(colour), color: streamInk(colour) }}
    >
      <Icon />
    </span>
  );
}

/** "Mon and Wed 6:00 am, Mon 6:00 pm": when a class is on, a time after another. */
export const timesLine = (klass: StreamClass): string =>
  klass.times
    .map((time) => [daysLine(time.weekdays), clockLine(time.time)].filter(Boolean).join(" "))
    .join(", ");

/** When a class is on, then what is different about it: "Mon 6:00 am · Here or online · Beginner". */
const classWords = (klass: StreamClass, labels: StreamsView["labels"]): string =>
  [
    timesLine(klass) || "No times",
    agesLine(klass.ages),
    klass.adultUnder ? t("gym.adult.rule.adultUnder", { age: klass.adultUnder }) : "",
    klass.online === "in_person" ? "" : onlineWords(klass.online),
    ...klass.labels.map((id) => labels.find((label) => label.id === id)?.name ?? ""),
    klass.offWebsite ? t("gym.setup.offWebsite") : "",
  ]
    .filter(Boolean)
    .join(" · ");

/** What the host said when it refused, as a person reads it. */
const said = (error: unknown, otherwise: string): string =>
  error instanceof Error && error.message ? error.message : otherwise;

type Open =
  | { panel: "newStream" }
  | { panel: "stream"; id: string }
  | { panel: "newClass"; streamId: string | null }
  | { panel: "class"; id: string }
  | null;

/** What a field needs: a required one with the words said when it is missed (ADR 1317). */
type Needed =
  | { need: "required"; missing: string; empty?: boolean }
  | { need: "optional"; missing?: undefined; empty?: undefined };

/** A field under its label; the Field marks an optional one and checks a required one. */
function Labelled({
  id,
  label,
  children,
  error,
  ...needed
}: {
  id: string;
  label: string;
  children: ReactNode;
  error?: string | null;
} & Needed) {
  return (
    <Field className="grid gap-1.5" {...needed}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

/** A panel's fields as one form, sent by the button in the panel's footer (`form={id}`). */
function PanelForm({
  id,
  onSend,
  children,
}: {
  id: string;
  onSend: () => void;
  children: ReactNode;
}) {
  return (
    <Form
      id={id}
      className="contents"
      // The browser's own check is off: the weekly times' start is `required` for it, and it
      // would stop the form in its own words before a field could say what it needs. Every
      // value here is checked by the panel (the times, a whole number, the date).
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      {children}
    </Form>
  );
}

const NONE = "none";

/** A class's ages as its record keeps them. */
const agesValues = (ages: PickedAges) => ({
  agesFrom: ages?.from ?? null,
  agesTo: ages?.to ?? null,
  agesIn: ages?.in ?? null,
});

function StreamPanel({
  bookings,
  stream,
  taken,
  onDone,
  onClose,
}: {
  bookings: SetupHooks;
  /** The stream opened; none for a new one. */
  stream: Stream | null;
  /** The names other streams have. */
  taken: string[];
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const add = bookings.useAddStream();
  const change = bookings.useChangeClass();
  const remove = bookings.useRemoveStream();
  const [name, setName] = useState(stream?.name ?? "");
  const [colour, setColour] = useState(stream?.colour ?? "");
  const [icon, setIcon] = useState(stream?.icon ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const busy = add.isPending || change.isPending || remove.isPending;
  const clash = taken.some((other) => other.toLowerCase() === name.trim().toLowerCase());
  const values = { name: name.trim(), colour: colour || null, icon: icon || null };
  const run = async (work: Promise<unknown>, message: string) => {
    setProblem(null);
    try {
      await work;
      onDone(message);
    } catch (error) {
      setProblem(said(error, "That did not work. Try again."));
    }
  };
  const save = () =>
    // A name another stream has says so under Name.
    clash
      ? undefined
      : stream
        ? run(
            change.mutateAsync({ object: "bookings.stream", id: stream.id, values }),
            `${values.name} saved`,
          )
        : run(add.mutateAsync({ object: "bookings.stream", values }), `${values.name} added`);
  return (
    <DockPanel
      title={
        <span className="flex items-center gap-2">
          <StreamMark colour={colour || null} icon={icon || null} />
          {name.trim() || "New stream"}
        </span>
      }
      {...(stream ? { line: classCount(stream.classes.length) } : {})}
      size="wide"
      focus={`${id}-name`}
      onClose={onClose}
      footer={
        <>
          <Button type="submit" form={`${id}-form`} disabled={busy}>
            {stream ? "Save" : "Add stream"}
          </Button>
          {stream ? (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={busy}
              onClick={() =>
                void run(
                  remove.mutateAsync({ object: "bookings.stream", id: stream.id }),
                  `${stream.name ?? "Stream"} removed`,
                )
              }
            >
              Remove stream
            </Button>
          ) : null}
        </>
      }
    >
      <PanelForm id={`${id}-form`} onSend={() => void save()}>
        <Labelled
          id={`${id}-name`}
          label="Name"
          need="required"
          missing="Add a name"
          error={clash ? "Another stream has this name" : problem}
        >
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </Labelled>
        <Labelled id={`${id}-colour`} label="Colour" need="optional">
          <ToggleGroup
            id={`${id}-colour`}
            type="single"
            spacing={2}
            aria-label="Colour"
            className="flex-wrap"
            value={colour}
            onValueChange={(next: string) => setColour(next)}
          >
            {STREAM_COLOURS.map((c) => (
              <ToggleGroupItem
                key={c.value}
                value={c.value}
                aria-label={c.label}
                title={c.label}
                // The chosen one has a tick and a ring: never told by its colour alone.
                className="size-8 min-w-0 rounded-full p-0 ring-offset-2 ring-offset-background data-[state=on]:ring-2 data-[state=on]:ring-foreground max-md:size-11"
                style={{ backgroundColor: c.hex, color: streamInk(c.value) }}
              >
                {colour === c.value ? <CheckIcon aria-hidden className="size-4" /> : null}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Labelled>
        <Labelled id={`${id}-icon`} label="Icon" need="optional">
          <ToggleGroup
            id={`${id}-icon`}
            type="single"
            variant="outline"
            spacing={1}
            aria-label="Icon"
            className="flex-wrap"
            value={icon}
            onValueChange={(next: string) => setIcon(next)}
          >
            {STREAM_ICONS.map((i) => {
              const Icon = ICONS[i.value] ?? LayersIcon;
              return (
                <ToggleGroupItem
                  key={i.value}
                  value={i.value}
                  aria-label={i.label}
                  title={i.label}
                  className="size-9 min-w-0 p-0 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-background max-md:size-11"
                >
                  <Icon />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </Labelled>
      </PanelForm>
    </DockPanel>
  );
}

const classCount = (n: number) => `${n} ${n === 1 ? "class" : "classes"}`;

/** What the form's rows ask the host for; null while they cannot be kept. */
export function timesInput(rows: readonly WeeklyTime[]) {
  if (!rows.length || weeklyTimesProblem(rows)) return null;
  return rows.map((row) => ({
    weekdays: row.days as ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[],
    time: row.starts,
    length: Number(row.length),
  }));
}

/** An empty time pressed on the calendar: its date and start; `n` counts the presses. */
export interface Slot {
  n: number;
  date: string;
  starts: string;
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const weekdayOf = (date: string) =>
  WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7] as string;
/** A pressed time as the list of streams says it: "Monday, 6:00 am". */
const formatSlot = (slot: Slot) =>
  `${WEEK_DAYS.find((d) => d.value === weekdayOf(slot.date))?.label ?? ""}, ${clockLine(slot.starts)}`;

/** The rows with a pressed time among them: on the row that has its start, or a row of its own. */
export function withSlot(rows: readonly WeeklyTime[], slot: Slot, id: string): WeeklyTime[] {
  const day = weekdayOf(slot.date);
  const blank = rows.length === 1 && !rows[0]?.days.length && !rows[0]?.starts;
  if (blank) return [{ id: rows[0]?.id ?? id, days: [day], starts: slot.starts, length: "60" }];
  const same = rows.find((r) => r.starts === slot.starts);
  if (same) {
    return rows.map((r) =>
      r === same
        ? { ...r, days: WEEKDAYS.filter((d) => d === day || r.days.includes(d)) as string[] }
        : r,
    );
  }
  return [...rows, { id, days: [day], starts: slot.starts, length: rows.at(-1)?.length || "60" }];
}

function NewClassPanel({
  bookings,
  stream,
  rooms,
  classes,
  taken,
  today,
  slot,
  onDone,
  onClose,
}: {
  /** A time pressed on the calendar: the class takes it, and each one pressed after it. */
  slot?: Slot | undefined;
  bookings: SetupHooks;
  /** The stream it is added in; none for a gym with no streams. */
  stream: Stream | null;
  rooms: StreamsView["rooms"];
  /** Every class there is: one more of any can be added on a date. */
  classes: StreamClass[];
  /** The names classes that are on have. */
  taken: string[];
  today: string;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const add = bookings.useAddClass();
  const once = bookings.useAddOneOff();
  const id = useId();
  // Every week, or one date alone (stage 154).
  const [weekly, setWeekly] = useState(true);
  const [onceName, setOnceName] = useState("");
  const [name, setName] = useState("");
  const [rows, setRows] = useState<WeeklyTime[]>([
    { id: `${id}-row`, days: [], starts: "", length: "60" },
  ]);
  const [room, setRoom] = useState(NONE);
  const [capacity, setCapacity] = useState("");
  const [ages, setAges] = useState<PickedAges>(null);
  const [first, setFirst] = useState(slot && slot.date > today ? slot.date : today);
  const [problem, setProblem] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each press, by its count.
  useEffect(() => {
    if (slot) setRows((was) => withSlot(was, slot, `${id}-slot-${slot.n}`));
  }, [slot?.n]);
  const clash = taken.some((other) => other.toLowerCase() === name.trim().toLowerCase());
  const times = timesInput(rows);
  // The number typed, whole and not negative: the form's own check, not the class's capacity (the host's).
  const size = /^\d+$/.test(capacity.trim()) ? Number(capacity) : null;
  const save = async () => {
    // What is missing was said at its field; a name another class has says so under Name.
    if (clash || !name.trim() || !times || size === null || !first) return;
    setProblem(null);
    try {
      await add.mutateAsync({
        name: name.trim(),
        ...(stream ? { streamId: stream.id } : {}),
        times,
        ...(room === NONE ? {} : { roomId: room }),
        places: size,
        ...(ages ? { ages } : {}),
        firstDate: first,
      });
      onDone(`${name.trim()} added`);
    } catch (error) {
      setProblem(said(error, "The class was not added. Try again."));
    }
  };
  return (
    <DockPanel
      title={
        <span className="flex items-center gap-2">
          {stream ? <StreamMark colour={stream.colour} icon={stream.icon} /> : null}
          {(weekly ? name : onceName).trim() || "New class"}
        </span>
      }
      {...(stream?.name ? { line: stream.name } : {})}
      size="wide"
      focus={`${id}-name`}
      onClose={onClose}
      footer={
        <Button type="submit" form={`${id}-form`} disabled={add.isPending || once.isPending}>
          Add class
        </Button>
      }
    >
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label={t("gym.setup.repeats")}
        value={weekly ? "weekly" : "once"}
        onValueChange={(next: string) => {
          if (next) setWeekly(next === "weekly");
        }}
      >
        <ToggleGroupItem value="weekly" className="max-md:min-h-11">
          {t("gym.setup.everyWeek")}
        </ToggleGroupItem>
        <ToggleGroupItem value="once" className="max-md:min-h-11">
          {t("gym.setup.oneDay")}
        </ToggleGroupItem>
      </ToggleGroup>
      {weekly ? null : (
        <OneOffForm
          // A time pressed on the calendar while it is open is the class's new time.
          key={slot?.n ?? 0}
          id={`${id}-form`}
          bookings={bookings}
          add={once}
          streamId={stream?.id ?? null}
          classes={classes}
          rooms={rooms}
          today={today}
          slot={slot}
          onName={setOnceName}
          onDone={onDone}
        />
      )}
      {weekly ? (
        <PanelForm id={`${id}-form`} onSend={() => void save()}>
          <Labelled
            id={`${id}-name`}
            label="Name"
            need="required"
            missing="Add a name"
            error={clash ? "Another class has this name" : problem}
          >
            <Input
              id={`${id}-name`}
              value={name}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </Labelled>
          <Field
            className="grid gap-1.5"
            need="required"
            missing={weeklyTimesProblem(rows) ?? "Choose the days and times"}
            empty={times === null}
          >
            <FieldLabel>Days and times</FieldLabel>
            <WeeklyTimes value={rows} onChange={setRows} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Labelled id={`${id}-room`} label="Room" need="optional">
              <Select value={room} onValueChange={setRoom}>
                <SelectTrigger id={`${id}-room`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {rooms.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name ?? "No name"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Labelled>
            <Labelled
              id={`${id}-capacity`}
              label="Class capacity"
              need="required"
              missing="Enter the class capacity"
              empty={!capacity.trim()}
              error={capacity.trim() && size === null ? "Enter a whole number" : null}
            >
              <Input
                id={`${id}-capacity`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </Labelled>
          </div>
          <AgesPick value={ages} onChange={setAges} disabled={add.isPending} />
          <Labelled
            id={`${id}-first`}
            label="First date"
            need="required"
            missing="Choose the first date"
          >
            <Input
              id={`${id}-first`}
              type="date"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
            />
          </Labelled>
        </PanelForm>
      ) : null}
    </DockPanel>
  );
}

/** The Monday after `today` (a local date): when a change to every week starts unless told. */
export function nextMonday(today: string): string {
  const day = new Date(`${today}T00:00:00Z`);
  const ahead = (8 - day.getUTCDay()) % 7 || 7;
  return new Date(day.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a change does to the people booked, said before it is made. */
export function touchedLine(
  moved: { classes: number; bookings: number },
  cancelled: { classes: number; bookings: number },
): string {
  const lines: string[] = [];
  const classes = (n: number) => count(n, "class", "classes");
  if (moved.classes) {
    const verb = moved.bookings === 1 ? "moves" : "move";
    lines.push(
      `${count(moved.bookings, "booking", "bookings")} in ${classes(moved.classes)} ${verb}.`,
    );
  }
  if (cancelled.classes) {
    const verb = cancelled.bookings === 1 ? "is" : "are";
    lines.push(
      `${count(cancelled.bookings, "booking", "bookings")} in ${classes(cancelled.classes)} ${verb} cancelled.`,
    );
  }
  return [...lines, "Everyone booked is emailed."].join(" ");
}

type TimesAsk = {
  classes: number;
  moved: { classes: number; bookings: number };
  cancelled: { classes: number; bookings: number };
  /** The class ends: no time is left. */
  ends: boolean;
};

function ClassPanel({
  bookings,
  klass,
  streams,
  rooms,
  labels,
  taken,
  today,
  onDone,
  onClose,
}: {
  bookings: SetupHooks;
  klass: StreamClass;
  streams: Stream[];
  rooms: StreamsView["rooms"];
  /** Every label the gym has. */
  labels: StreamsView["labels"];
  /** The names other classes have. */
  taken: string[];
  today: string;
  /** Saved: what to say, and how it is put back where that leaves everything as it was. */
  onDone: (message: string, undo?: () => Promise<void>, twice?: readonly Clash[]) => void;
  onClose: () => void;
}) {
  const change = bookings.useChangeClass();
  const retime = bookings.useChangeTimes();
  const mine = streams.find((s) => s.classes.some((c) => c.id === klass.id)) ?? null;
  const [name, setName] = useState(klass.name ?? "");
  const [stream, setStream] = useState(mine?.id ?? NONE);
  const was = klass.times.map((time) => ({
    id: time.id,
    days: time.weekdays,
    starts: time.time ?? "",
    length: time.length == null ? "" : String(time.length),
  }));
  const [rows, setRows] = useState<WeeklyTime[]>(was);
  const first = klass.times[0];
  const [room, setRoom] = useState(first?.roomId ?? NONE);
  // The class capacity as the form holds it: the number as words, or nothing.
  const capacityWas = String(first?.places ?? "");
  const [capacity, setCapacity] = useState(capacityWas);
  const [ages, setAges] = useState<PickedAges>(klass.ages);
  const [adultUnder, setAdultUnder] = useState(klass.adultUnder);
  const [from, setFrom] = useState(() => nextMonday(today));
  const [problem, setProblem] = useState<string | null>(null);
  const [ask, setAsk] = useState<TimesAsk | null>(null);
  const id = useId();
  const clash = taken.some((other) => other.toLowerCase() === name.trim().toLowerCase());
  const chosen = streams.find((s) => s.id === stream) ?? null;
  const times = timesInput(rows);
  const size = /^\d+$/.test(capacity.trim()) ? Number(capacity) : null;
  // Whether its times, location or size differ from what it has.
  const retimed =
    JSON.stringify([rows, room, capacity]) !==
    JSON.stringify([was, first?.roomId ?? NONE, capacityWas]);
  // What members read of it, beside its name and stream (stage 154).
  const [tags, setTags] = useState(klass.labels);
  const [online, setOnline] = useState(klass.online);
  const [link, setLink] = useState(klass.onlineLink ?? "");
  const [onWebsite, setOnWebsite] = useState(!klass.offWebsite);
  const asWas = {
    name: klass.name,
    stream: mine?.id ?? null,
    labels: klass.labels,
    online: klass.online,
    onlineLink: klass.onlineLink,
    offWebsite: klass.offWebsite,
    ...agesValues(klass.ages),
    adultUnder: klass.adultUnder,
  };
  const wanted = {
    name: name.trim(),
    stream: stream === NONE ? null : stream,
    labels: tags,
    online,
    onlineLink: link.trim() || null,
    offWebsite: !onWebsite,
    ...agesValues(ages),
    adultUnder,
  };
  const renamed = JSON.stringify(wanted) !== JSON.stringify({ ...asWas, name: klass.name ?? "" });
  const busy = change.isPending || retime.isPending;
  // Not sent for a reason that is not a missing field: a taken name, a date that has passed, or
  // a capacity that is not a whole number. Each says so at its field.
  const wrong = clash || (retimed && (from < today || size === null));
  const existing = new Set(klass.times.map((time) => time.id));
  /** The times as wanted, or none to end the class; asked again with the count once confirmed. */
  const send = async (ends: boolean, confirm?: number) => {
    if (!ends && wrong) return;
    setProblem(null);
    let exact = !ends;
    // Who the new times put in two classes at once: every booking is kept, and staff are told.
    let twice: readonly Clash[] = [];
    try {
      if (!ends && renamed) {
        await change.mutateAsync({
          object: "bookings.classtype",
          id: klass.id,
          values: wanted,
        });
      }
      if (ends || retimed) {
        const out = await retime.mutateAsync({
          classTypeId: klass.id,
          from,
          times: ends
            ? []
            : (times ?? []).map((time, i) => {
                const row = rows[i];
                return row && existing.has(row.id) ? { id: row.id, ...time } : time;
              }),
          ...(ends
            ? {}
            : { roomId: room === NONE ? null : room, ...(size === null ? {} : { places: size }) }),
          ...(confirm ? { confirm } : {}),
        });
        if (out.result === "confirm") {
          setAsk({ classes: out.classes, moved: out.moved, cancelled: out.cancelled, ends });
          return;
        }
        // A time ended or added, or a class cancelled, is not put back as it was: no Undo then.
        twice = out.clashes;
        exact = !ends && !out.ended && !out.added.length && !out.cancelled.classes;
      }
      setAsk(null);
      const sizeWas = first?.places ?? null;
      const back = async () => {
        if (renamed) {
          await change.mutateAsync({
            object: "bookings.classtype",
            id: klass.id,
            values: asWas,
          });
        }
        if (!retimed) return;
        const input = {
          classTypeId: klass.id,
          from,
          times: klass.times.map((time) => ({
            id: time.id,
            weekdays: time.weekdays as ("mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun")[],
            time: time.time ?? "",
            length: time.length ?? 60,
          })),
          roomId: first?.roomId ?? null,
          // The class capacity it had, sent back as it was.
          ...(sizeWas === null ? {} : { places: sizeWas }),
        };
        // The people booked were asked about once already: it goes back with them.
        const out = await retime.mutateAsync(input);
        if (out.result === "confirm") await retime.mutateAsync({ ...input, confirm: out.classes });
      };
      onDone(
        ends ? `${name.trim()} ended` : `${name.trim()} saved`,
        exact ? back : undefined,
        twice,
      );
    } catch (error) {
      setAsk(null);
      setProblem(said(error, "The class was not saved. Try again."));
    }
  };
  return (
    <DockPanel
      title={
        <span className="flex items-center gap-2">
          {chosen ? <StreamMark colour={chosen.colour} icon={chosen.icon} /> : null}
          {name.trim() || klass.name || "Class"}
        </span>
      }
      {...(timesLine(klass) ? { line: timesLine(klass) } : {})}
      size="wide"
      onClose={onClose}
      footer={
        <>
          {klass.times.length ? (
            <Button
              variant="outline"
              disabled={busy || from < today}
              onClick={() => void send(true)}
            >
              End class
            </Button>
          ) : null}
          <Button type="submit" form={`${id}-form`} disabled={busy || !(renamed || retimed)}>
            Save
          </Button>
        </>
      }
    >
      <PanelForm id={`${id}-form`} onSend={() => void send(false)}>
        <Labelled
          id={`${id}-name`}
          label="Name"
          need="required"
          missing="Add a name"
          error={clash ? "Another class has this name" : problem}
        >
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={80}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </Labelled>
        <Labelled id={`${id}-stream`} label="Stream" need="optional">
          <Select value={stream} onValueChange={setStream}>
            <SelectTrigger id={`${id}-stream`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>None</SelectItem>
              {streams.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name ?? "No name"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Labelled>
        <LabelsField bookings={bookings} labels={labels} value={tags} onChange={setTags} />
        <OnlineFields
          mode={online}
          link={link}
          onMode={(next) => setOnline(next ?? "in_person")}
          onLink={setLink}
        />
        <WebsiteField shown={onWebsite} onChange={setOnWebsite} />
        <Field
          className="grid gap-1.5"
          need="required"
          missing={weeklyTimesProblem(rows) ?? "Choose the days and times"}
          empty={retimed && times === null}
        >
          <FieldLabel>Days and times</FieldLabel>
          <WeeklyTimes value={rows} onChange={setRows} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Labelled id={`${id}-room`} label="Room" need="optional">
            <Select value={room} onValueChange={setRoom}>
              <SelectTrigger id={`${id}-room`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None</SelectItem>
                {rooms.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name ?? "No name"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Labelled>
          <Labelled
            id={`${id}-capacity`}
            label="Class capacity"
            need="required"
            missing="Enter the class capacity"
            empty={retimed && !capacity.trim()}
            error={retimed && capacity.trim() && size === null ? "Enter a whole number" : null}
          >
            <Input
              id={`${id}-capacity`}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </Labelled>
        </div>
        <AgesPick value={ages} onChange={setAges} disabled={busy} />
        <AdultPick value={adultUnder} onChange={setAdultUnder} disabled={busy} />
        <Labelled
          id={`${id}-from`}
          label="Change from"
          need="required"
          missing="Choose a date"
          error={from && from < today ? "Choose today or later" : null}
        >
          <Input
            id={`${id}-from`}
            type="date"
            min={today}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Labelled>
      </PanelForm>
      {ask ? (
        <AlertDialog open onOpenChange={(open) => (open ? undefined : setAsk(null))}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {ask.ends ? `End ${name.trim()}?` : `Change ${name.trim()}?`}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {touchedLine(ask.moved, ask.cancelled)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep as it is</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={(e) => {
                  e.preventDefault();
                  void send(ask.ends, ask.classes);
                }}
              >
                {ask.ends ? "End class" : "Change class"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </DockPanel>
  );
}

/** The class's own age for an adult with a child (stage 167): nothing until it is added. */
function AdultPick({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  disabled: boolean;
}) {
  if (value === null) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="-ml-3 w-fit text-primary-ink max-md:h-11"
        disabled={disabled}
        onClick={() => onChange(8)}
      >
        <PlusIcon />
        {t("gym.adult.rule.add")}
      </Button>
    );
  }
  const USUAL = "usual";
  const offered = [...new Set([0, ...ADULT_UNDER, value])].sort((a, b) => a - b);
  return (
    <SettingSentence
      before={t("gym.adult.rule.under")}
      after={t("gym.adult.rule.underAfter")}
      value={adultUnderWords(value)}
      selectTriggerProps={{
        value: String(value),
        disabled,
        onValueChange: (next: string) => onChange(next === USUAL ? null : Number(next)),
      }}
      selectTriggerChildren={
        <>
          <SelectItem value={USUAL}>{adultUnderWords(null)}</SelectItem>
          {offered.map((age) => (
            <SelectItem key={age} value={String(age)}>
              {adultUnderWords(age)}
            </SelectItem>
          ))}
        </>
      }
    />
  );
}

function ClassRow({
  klass,
  labels,
  onOpen,
}: {
  klass: StreamClass;
  labels: StreamsView["labels"];
  onOpen: () => void;
}) {
  return (
    <li>
      <Button
        variant="ghost"
        className="h-auto w-full flex-col items-start gap-0 px-3 py-2 text-left whitespace-normal max-md:min-h-11"
        onClick={onOpen}
      >
        <span className="font-medium">{klass.name ?? "No name"}</span>
        <span className="text-sm font-normal text-muted-foreground">
          {classWords(klass, labels)}
        </span>
      </Button>
    </li>
  );
}

/**
 * The set-up hooks for one location (stage 168): what they read is on there, and what they save
 * is there alone. With no location, as they are.
 */
export function setupAt(bookings: SetupHooks, location: string | undefined): SetupHooks {
  if (!location) return bookings;
  /** A mutation whose input always names the location. */
  const there = <I extends { location?: string | undefined }, O>(m: {
    mutate: (input: I) => void;
    mutateAsync: (input: I) => Promise<O>;
  }) => ({
    mutate: (input: I) => m.mutate({ ...input, location }),
    mutateAsync: (input: I) => m.mutateAsync({ ...input, location }),
  });
  return {
    ...bookings,
    useStreams: () => bookings.useStreams(location),
    useAddClass: () => {
      const add = bookings.useAddClass();
      return { ...add, ...there(add) };
    },
    useChangeTimes: () => {
      const change = bookings.useChangeTimes();
      return { ...change, ...there(change) };
    },
  };
}

/** Classes in their streams, with the panel that is open beside them. Inside a SideDock. */
export function ClassesSetup({
  bookings,
  today,
  toolbar,
  onChanged,
}: {
  bookings: SetupHooks;
  /** Today in the reader's zone: a new class's first date. */
  today: string;
  /** What sits above the title: the switch back to the week. */
  toolbar?: ReactNode;
  /** A class, a stream or a class's stream changed: the week is read again. */
  onChanged?: () => void;
}) {
  const read = bookings.useStreams();
  const [open, setOpen] = useState<Open>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [twice, setTwice] = useState<readonly Clash[]>([]);
  // A class's change that can be put back as it was, for a few seconds after it.
  const [undo, setUndo] = useState<{ words: string; run: () => Promise<void> } | null>(null);
  useEffect(() => {
    if (!undo) return undefined;
    const over = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(over);
  }, [undo]);
  if (read.isPending) return <PageSkeleton shape="list" label="the classes" />;
  if (read.error || !read.data) return <FieldError>We could not load the classes.</FieldError>;
  const { streams, unstreamed, rooms, labels } = read.data;
  const classes = [...streams.flatMap((s) => s.classes), ...unstreamed];
  const done = (said: string, back?: () => Promise<void>, both: readonly Clash[] = []) => {
    setMessage(said);
    setTwice(both);
    setUndo(back ? { words: said, run: back } : null);
    setOpen(null);
    void read.refetch?.();
    onChanged?.();
  };
  const begin = (next: Open) => {
    setMessage(null);
    setTwice([]);
    setUndo(null);
    setOpen(next);
  };
  const putBack = async () => {
    if (!undo) return;
    const { run } = undo;
    setUndo(null);
    setTwice([]);
    try {
      await run();
      setMessage("Change undone");
    } catch {
      setMessage("The change was not undone");
    }
    void read.refetch?.();
    onChanged?.();
  };
  const namesBut = (list: { id: string; name: string | null }[], id?: string) =>
    list.filter((x) => x.id !== id).flatMap((x) => (x.name ? [x.name] : []));
  // A class with no time on is not on: its name can be taken up again.
  const on = classes.filter((c) => c.times.length > 0);
  const empty = streams.length === 0 && classes.length === 0;
  const opened = open?.panel === "class" ? classes.find((c) => c.id === open.id) : undefined;
  const openedStream = open?.panel === "stream" ? streams.find((s) => s.id === open.id) : undefined;
  return (
    <div className="flex flex-col self-stretch">
      <PageHeader
        className="self-stretch"
        title="Classes"
        count={false}
        back={toolbar}
        actions={
          empty ? null : (
            <>
              {streams.length === 0 ? (
                <Button
                  className="h-9"
                  onClick={() => begin({ panel: "newClass", streamId: null })}
                >
                  <PlusIcon />
                  Add class
                </Button>
              ) : null}
              <Button
                className="h-9"
                variant="outline"
                onClick={() => begin({ panel: "newStream" })}
              >
                <PlusIcon />
                Add stream
              </Button>
            </>
          )
        }
      />
      {message ? (
        <p role="status" className="px-4 pt-3 text-sm text-muted-foreground sm:px-6">
          {message}
        </p>
      ) : null}
      {empty ? (
        <div className="px-4 py-6 sm:px-6">
          <EmptyState
            title="No classes yet"
            action={
              <Button onClick={() => begin({ panel: "newClass", streamId: null })}>
                <PlusIcon />
                Add your first class
              </Button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6 px-4 py-4 sm:px-6">
          <TwoAtOnce clashes={twice} onClose={() => setTwice([])} />
          {streams.map((stream) => (
            <section key={stream.id} aria-label={stream.name ?? "Stream"}>
              <div className="flex items-center gap-1 border-b pb-1">
                <Button
                  variant="ghost"
                  className="h-auto min-w-0 flex-1 justify-start gap-2 px-2 py-1.5 text-base font-semibold max-md:min-h-11"
                  aria-label={`Open ${stream.name ?? "stream"}`}
                  onClick={() => begin({ panel: "stream", id: stream.id })}
                >
                  <StreamMark colour={stream.colour} icon={stream.icon} />
                  <span className="truncate">{stream.name ?? "No name"}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 text-muted-foreground max-md:min-h-11"
                  aria-label={`Add class in ${stream.name ?? "this stream"}`}
                  onClick={() => begin({ panel: "newClass", streamId: stream.id })}
                >
                  <PlusIcon />
                  Add class
                </Button>
              </div>
              {stream.classes.length ? (
                <ul className="flex flex-col pt-1 pl-6">
                  {stream.classes.map((klass) => (
                    <ClassRow
                      key={klass.id}
                      klass={klass}
                      labels={labels}
                      onOpen={() => begin({ panel: "class", id: klass.id })}
                    />
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
          {unstreamed.length ? (
            <section aria-label="Classes in no stream">
              <ul className={cn("flex flex-col", streams.length > 0 && "border-t pt-3 pl-6")}>
                {unstreamed.map((klass) => (
                  <ClassRow
                    key={klass.id}
                    klass={klass}
                    labels={labels}
                    onOpen={() => begin({ panel: "class", id: klass.id })}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
      {undo ? (
        <div
          data-slot="undo"
          className="fixed right-6 bottom-6 z-30 flex items-center gap-6 rounded-lg border border-border bg-background px-5 py-3 shadow-lg max-md:inset-x-4 max-md:right-4"
        >
          <span className="text-sm font-medium text-foreground">{undo.words}</span>
          <Button
            variant="link"
            className="h-auto p-0 max-md:min-h-11"
            onClick={() => void putBack()}
          >
            Undo
          </Button>
        </div>
      ) : null}
      {open?.panel === "newStream" ? (
        <StreamPanel
          key="new-stream"
          bookings={bookings}
          stream={null}
          taken={namesBut(streams)}
          onDone={done}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {openedStream ? (
        <StreamPanel
          key={openedStream.id}
          bookings={bookings}
          stream={openedStream}
          taken={namesBut(streams, openedStream.id)}
          onDone={done}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open?.panel === "newClass" ? (
        <NewClassPanel
          key={`new-class-${open.streamId ?? "none"}`}
          bookings={bookings}
          stream={streams.find((s) => s.id === open.streamId) ?? null}
          rooms={rooms}
          classes={classes}
          taken={namesBut(on)}
          today={today}
          onDone={done}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {opened ? (
        <ClassPanel
          key={opened.id}
          bookings={bookings}
          klass={opened}
          streams={streams}
          rooms={rooms}
          labels={labels}
          taken={namesBut(classes, opened.id)}
          today={today}
          onDone={done}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * A class added from an empty time on the calendar: the stream is asked for first where there is
 * more than one, then the new class opens with that time. A time pressed while it is open is added
 * to it. Inside a SideDock.
 */
export function AddAtSlot({
  bookings,
  today,
  slot,
  at,
  onDone,
  onClose,
}: {
  bookings: SetupHooks;
  today: string;
  slot: Slot;
  /** Where the pointer was: the streams are listed there. */
  at: { x: number; y: number };
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const read = bookings.useStreams();
  const [streamId, setStreamId] = useState<string | null>(null);
  // The list closes as a stream is chosen from it: that is not the person turning away.
  const chose = useRef(false);
  if (!read.data) return null;
  const { streams, unstreamed, rooms } = read.data;
  const only = streams.length < 2 ? (streams[0]?.id ?? null) : streamId;
  if (streams.length > 1 && !only) {
    return (
      <DropdownMenu open onOpenChange={(open) => (open || chose.current ? null : onClose())}>
        <DropdownMenuTrigger asChild>
          <span aria-hidden="true" style={{ position: "fixed", left: at.x, top: at.y }} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{`Add a class, ${formatSlot(slot)}`}</DropdownMenuLabel>
          {streams.map((s) => (
            <DropdownMenuItem
              key={s.id}
              onSelect={() => {
                chose.current = true;
                setStreamId(s.id);
              }}
            >
              <StreamMark colour={s.colour} icon={s.icon} />
              {s.name ?? "No name"}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  const classes = [...streams.flatMap((s) => s.classes), ...unstreamed];
  const on = classes.filter((c) => c.times.length > 0);
  return (
    <NewClassPanel
      key={`slot-class-${only ?? "none"}`}
      bookings={bookings}
      stream={streams.find((s) => s.id === only) ?? null}
      rooms={rooms}
      classes={classes}
      taken={on.flatMap((c) => (c.name ? [c.name] : []))}
      today={today}
      slot={slot}
      onDone={onDone}
      onClose={onClose}
    />
  );
}
