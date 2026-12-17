// What opens in the click-through. A stream and a class open in a panel beside the plan or the
// calendar, which narrows and stays in use; what is changed shows there at once and is kept however
// the panel is closed, with Undo. One date of a class opens a small card beside it, for what is
// changed most: who takes it, moving it, cancelling it. A class that was dragged asks in a card too.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Popover, PopoverAnchor, PopoverContent } from "@composable-os/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { DockPanel, dockedPageOf } from "@composable-os/ui/components/side-dock";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { WeeklyTimes } from "@composable-os/ui/components/weekly-times";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import {
  addBlock,
  addDays,
  type Block,
  blockOn,
  type ClassDay,
  changeBlock,
  classOf,
  clock,
  DAYS,
  dateLine,
  daysOfRows,
  daysOn,
  endOf,
  firstOn,
  type Gym,
  type GymClass,
  heldOf,
  keyOfDay,
  LONG,
  type Look,
  linesAt,
  listed,
  lookOf,
  moveBlock,
  newId,
  nextFrom,
  type Occurrence,
  type Program,
  type Row,
  type Stream,
  streamOf,
  syncDays,
  timesIn,
  toWrite,
  trainingOf,
  weekdayOf,
  whenOf,
  workFrom,
} from "./model.ts";
import { ClassIcon, LookFields } from "./parts.tsx";

const COACHES = ["Tess Walker", "Rosa Delgado", "Kai Mercer"];
const NOBODY = "nobody";
const NONE = "none";
const NEW = "new";

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="text-sm font-semibold">{children}</h3>
);

/** A class while its sheet is open. */
export interface Draft {
  id: string;
  isNew: boolean;
  name: string;
  /** Its stream's id, empty for none. */
  stream: string;
  /** A stream made with it: its name. */
  newStream: string | null;
  rows: Row[];
  days: ClassDay[];
  /** The days as they were before the rows were changed, so a swapped day keeps its training. */
  base: ClassDay[];
  /** The week its rows are read from. */
  seen: string;
  once: boolean;
  from: string;
  area: string;
  capacity: string;
  blocks: Block[];
}

const small = "h-9 text-sm";

export function ClassSheet({
  gym,
  draft,
  focus,
  onDraft,
  onWrite,
  onEnd,
  onClose,
}: {
  gym: Gym;
  draft: Draft;
  /** The weeks to start at. */
  focus?: string;
  onDraft: (draft: Draft) => void;
  onWrite: (block: string) => void;
  onEnd: () => void;
  onClose: () => void;
}) {
  const [more, setMore] = useState(false);
  const set = (change: Partial<Draft>) => onDraft({ ...draft, ...change });
  const setRows = (rows: Row[]) => set({ rows, days: syncDays(draft.base, daysOfRows(rows)) });
  /** Once, on a date: its one time, on that date's weekday. */
  const setOnce = (from: string) => {
    const [first] = draft.rows;
    const day = weekdayOf(from);
    if (first)
      set({
        once: true,
        from,
        rows: [{ ...first, days: [keyOfDay(day)] }],
        days: syncDays(draft.base, [day]),
      });
  };
  const [one] = draft.rows;
  const name = draft.name.trim();
  const stream = gym.streams.find((s) => s.id === draft.stream);
  const taken = gym.classes.some((c) => c.id !== draft.id && c.name === name);
  const days = daysOn(draft.days);
  const cls: GymClass = { id: draft.id, name, days, blocks: draft.blocks };
  const last = draft.blocks.at(-1);
  const add = (from: Partial<Block>) => {
    const block: Block = {
      id: newId(),
      name: "",
      from: nextFrom(draft.blocks, draft.from),
      weeks: 8,
      work: {},
      ...from,
    };
    set({
      // What is copied in belongs to the days the class is on now.
      base: days,
      days,
      blocks: addBlock(
        // One with no end stops where the new one starts.
        draft.blocks,
        last && !last.weeks ? { ...block, from: addDays(draft.from, 7) } : block,
      ),
    });
  };
  return (
    <DockPanel
      size="wide"
      title={
        draft.isNew && stream ? (
          <span className="flex items-center gap-2">
            <ClassIcon look={stream} />
            {name || "New class"}
          </span>
        ) : (
          name || "New class"
        )
      }
      line={[draft.isNew ? stream?.name : "", whenOf(heldOf(draft.rows))]
        .filter(Boolean)
        .join(" · ")}
      focus={focus ? `weeks-${focus}` : draft.isNew ? "class-name" : ""}
      onClose={onClose}
      footer={
        <Button disabled={!name} onClick={onClose}>
          {draft.isNew ? "Add class" : "Done"}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field className={cn("grid gap-1.5", draft.isNew && "col-span-2")}>
          <FieldLabel htmlFor="class-name">Name</FieldLabel>
          <Input
            id="class-name"
            className={small}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        {/* A new class is in the stream it was added from. One that is on can move to another. */}
        {draft.isNew ? null : (
          <Field className="grid gap-1.5">
            <FieldLabel htmlFor="stream">Stream</FieldLabel>
            <Select
              value={draft.newStream === null ? draft.stream || NONE : NEW}
              onValueChange={(v) =>
                set(
                  v === NEW
                    ? { stream: "", newStream: "" }
                    : { stream: v === NONE ? "" : v, newStream: null },
                )
              }
            >
              <SelectTrigger id="stream" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {gym.streams.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <ClassIcon look={s} className="size-5 [&_svg]:size-3.5" />
                    {s.name}
                  </SelectItem>
                ))}
                <SelectItem value={NONE}>No stream</SelectItem>
                <SelectItem value={NEW}>New stream</SelectItem>
              </SelectContent>
            </Select>
            {draft.newStream === null ? null : (
              <Input
                autoFocus
                className={small}
                aria-label="New stream's name"
                placeholder="Stream name"
                value={draft.newStream}
                onChange={(e) => set({ newStream: e.target.value })}
              />
            )}
          </Field>
        )}
        {taken ? (
          <span className="col-span-2 text-sm text-destructive">
            There's already a class called {name}
          </span>
        ) : null}
      </div>
      <section className="flex flex-col gap-2">
        <Heading>Days and times</Heading>
        {draft.once && one ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              className={cn(small, "min-w-0 flex-1 px-2")}
              aria-label="Date"
              value={draft.from}
              onChange={(e) => e.target.value && setOnce(e.target.value)}
            />
            <Input
              type="time"
              className={cn(small, "w-30 shrink-0 px-2")}
              aria-label="Starts"
              value={one.starts}
              onChange={(e) => setRows([{ ...one, starts: e.target.value }])}
            />
            <Input
              type="number"
              min={5}
              className={cn(small, "w-16 shrink-0 px-2")}
              aria-label="Minutes"
              value={one.length}
              onChange={(e) => setRows([{ ...one, length: e.target.value }])}
            />
            <span className="text-sm text-muted-foreground">min</span>
          </div>
        ) : (
          <WeeklyTimes value={draft.rows} allowNone={false} onChange={setRows} />
        )}
        <button
          type="button"
          aria-expanded={more}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-sm pt-1 text-left text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setMore(!more)}
        >
          {draft.once
            ? `Once, ${dateLine(draft.from)}`
            : draft.isNew
              ? `Every week from ${dateLine(draft.from)}`
              : `Changes to times start ${dateLine(draft.from)}`}
          , {draft.area}, {draft.capacity} places
          <ChevronDownIcon className={cn("size-4 shrink-0", more && "rotate-180")} />
        </button>
        {more ? (
          <div className="grid grid-cols-3 gap-3">
            {draft.isNew ? (
              <ToggleGroup
                type="single"
                variant="outline"
                className="col-span-3 w-full"
                aria-label="Repeats"
                value={draft.once ? "once" : "week"}
                onValueChange={(v) => {
                  if (!v) return;
                  if (v === "week") return set({ once: false });
                  setOnce(firstOn(draft.from, daysOfRows(draft.rows)[0] ?? 0));
                }}
              >
                <ToggleGroupItem value="week" className="flex-1">
                  Every week
                </ToggleGroupItem>
                <ToggleGroupItem value="once" className="flex-1">
                  Once
                </ToggleGroupItem>
              </ToggleGroup>
            ) : null}
            {draft.once ? null : (
              <Field className="grid gap-1.5">
                <FieldLabel htmlFor="from">From</FieldLabel>
                <Input
                  id="from"
                  type="date"
                  className={cn(small, "px-2")}
                  value={draft.from}
                  onChange={(e) => e.target.value && set({ from: e.target.value })}
                />
              </Field>
            )}
            <Field className="grid gap-1.5">
              <FieldLabel htmlFor="area">Area</FieldLabel>
              <Select value={draft.area} onValueChange={(area) => set({ area })}>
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
            <Field className="grid gap-1.5">
              <FieldLabel htmlFor="capacity">Places</FieldLabel>
              <Input
                id="capacity"
                type="number"
                min={1}
                className={small}
                value={draft.capacity}
                onChange={(e) => set({ capacity: e.target.value })}
              />
            </Field>
            {draft.isNew ? null : (
              <Button
                variant="outline"
                size="sm"
                className="col-span-3 text-destructive"
                onClick={onEnd}
              >
                End class from {dateLine(draft.from)}
              </Button>
            )}
          </div>
        ) : null}
      </section>
      {draft.once ? null : (
        <section className="flex flex-col gap-2">
          <Heading>Training</Heading>
          {draft.blocks.map((b, i) => {
            const end = endOf(draft.blocks, i);
            const left = toWrite(cls, b);
            return (
              <div
                key={b.id}
                className={cn(
                  "flex flex-col gap-2 rounded-md border p-3",
                  focus === b.id && "border-foreground",
                )}
              >
                <div className="flex items-center gap-2">
                  <Input
                    id={`weeks-${b.id}`}
                    className={cn(small, "min-w-0 flex-1 font-medium")}
                    aria-label={`What it trains ${i + 1}`}
                    placeholder="What it trains"
                    value={b.name}
                    onChange={(e) =>
                      set({ blocks: changeBlock(draft.blocks, i, { name: e.target.value }) })
                    }
                  />
                  <Input
                    type="number"
                    min={1}
                    className={cn(small, "w-19 shrink-0 px-2")}
                    aria-label={`Weeks ${i + 1}`}
                    placeholder="No end"
                    value={b.weeks ?? ""}
                    onChange={(e) =>
                      set({
                        blocks: changeBlock(draft.blocks, i, {
                          weeks: Number(e.target.value) > 0 ? Number(e.target.value) : null,
                        }),
                      })
                    }
                  />
                  <span className="text-sm text-muted-foreground">weeks</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 text-muted-foreground"
                    aria-label={`Remove ${b.name || "these weeks"}`}
                    onClick={() => set({ blocks: draft.blocks.filter((x) => x !== b) })}
                  >
                    <XIcon />
                  </Button>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Input
                    type="date"
                    className={cn(small, "w-36 shrink-0 px-2 text-foreground")}
                    aria-label={`Training starts ${i + 1}`}
                    value={b.from}
                    onChange={(e) =>
                      e.target.value && set({ blocks: moveBlock(draft.blocks, i, e.target.value) })
                    }
                  />
                  <span className="min-w-0 flex-1">
                    {end ? `to ${dateLine(addDays(end, -1))}` : "no end"}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-foreground"
                    disabled={!name}
                    onClick={() => onWrite(b.id)}
                  >
                    Write
                  </Button>
                </div>
                {left && left !== "Nothing written" ? (
                  <span className="text-sm text-muted-foreground">{left}</span>
                ) : null}
              </div>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="self-start">
                <PlusIcon />
                Add weeks
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => add({})}>Nothing written yet</DropdownMenuItem>
              {last ? (
                <DropdownMenuItem
                  onSelect={() => add({ name: last.name, weeks: last.weeks, work: last.work })}
                >
                  {last.name || "The last weeks"} again
                </DropdownMenuItem>
              ) : null}
              {gym.copies.map((p: Program) => (
                <DropdownMenuItem
                  key={p.id}
                  onSelect={() => add({ name: p.name, weeks: p.weeks, work: workFrom(p, days) })}
                >
                  {p.name}, {p.weeks} weeks
                  {p.days.length > days.length
                    ? `, without ${listed(p.days.slice(days.length))}`
                    : ""}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </section>
      )}
    </DockPanel>
  );
}

/** A stream: its name and look, and the classes in it. */
export function StreamSheet({
  gym,
  stream,
  isNew,
  week,
  onStream,
  onClass,
  onAddClass,
  onRemove,
  onClose,
}: {
  gym: Gym;
  stream: Stream;
  isNew: boolean;
  week: string;
  onStream: (stream: Stream) => void;
  onClass: (id: string) => void;
  onAddClass: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const classes = gym.classes.filter((c) => c.stream === stream.id);
  const name = stream.name.trim();
  return (
    <DockPanel
      size="wide"
      title={
        <span className="flex items-center gap-2">
          <ClassIcon look={stream} />
          {name || "New stream"}
        </span>
      }
      line={classes.length === 1 ? "1 class" : `${classes.length} classes`}
      focus={isNew ? "stream-name" : ""}
      onClose={onClose}
      footer={
        <>
          <Button disabled={!name} onClick={onClose}>
            {isNew ? "Add stream" : "Done"}
          </Button>
          {isNew ? null : (
            <Button variant="outline" className="text-destructive" onClick={onRemove}>
              Remove stream
            </Button>
          )}
        </>
      }
    >
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="stream-name">Name</FieldLabel>
        <Input
          id="stream-name"
          className={small}
          value={stream.name}
          onChange={(e) => onStream({ ...stream, name: e.target.value })}
        />
      </Field>
      <LookFields
        look={stream}
        onLook={(look: Look) => onStream({ ...look, id: stream.id, name: stream.name })}
      />
      <section className="flex flex-col gap-2">
        <Heading>Classes</Heading>
        {classes.length ? (
          <ul className="flex flex-col rounded-md border">
            {classes.map((c) => (
              <li key={c.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-col px-3 py-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => onClass(c.id)}
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="text-muted-foreground">
                    {whenOf(timesIn(gym, c.id, week)) || "Not on this week"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={!name}
          onClick={onAddClass}
        >
          <PlusIcon />
          Add class
        </Button>
      </section>
    </DockPanel>
  );
}

/**
 * One date of a class, beside it on the calendar: its coach, who is booked, its training, and
 * moving or cancelling that date. Everything about the class itself is in its panel.
 */
export function DateCard({
  gym,
  occ,
  on,
  onCoach,
  onBooked,
  onWrite,
  onMove,
  onBack,
  onCancel,
  onClass,
  onClose,
}: {
  gym: Gym;
  occ: Occurrence;
  on: string;
  onCoach: (coach: string) => void;
  onBooked: () => void;
  onWrite: () => void;
  onMove: () => void;
  onBack: () => void;
  onCancel: () => void;
  onClass: () => void;
  onClose: () => void;
}) {
  const cls = classOf(gym, occ.cls);
  if (!cls) return null;
  const stream = streamOf(gym, cls);
  const running = blockOn(cls.blocks, on);
  const written = running
    ? linesAt(trainingOf(running.block, occ.key), running.week).length > 0
    : false;
  return (
    <Card at={occ.at} side="right" label={`${cls.name}, ${dateLine(on)}`} onClose={onClose}>
      <div className="flex items-start gap-2 pr-8">
        <ClassIcon look={lookOf(gym, cls)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{cls.name}</span>
          <span className="text-sm text-muted-foreground">
            {DAYS[weekdayOf(on)]} {dateLine(on)}, {clock(occ.starts)}
          </span>
          <span className="text-sm text-muted-foreground">
            {[stream?.name, occ.area].filter(Boolean).join(" · ")}
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="coach">Coach</FieldLabel>
          <Select value={occ.coach || NOBODY} onValueChange={(v) => onCoach(v === NOBODY ? "" : v)}>
            <SelectTrigger
              id="coach"
              className={cn("h-9 w-full", !occ.coach && "font-medium text-destructive")}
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
        </Field>
        <Button className="h-9" variant="outline" onClick={onBooked}>
          {occ.booked} of {occ.capacity} booked
        </Button>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="min-w-0 flex-1">
          {running
            ? `${running.block.name || "Training"}, week ${running.week}${running.block.weeks ? ` of ${running.block.weeks}` : ""}`
            : "Nothing planned"}
        </span>
        <Button size="sm" variant="outline" onClick={onWrite}>
          {written ? "Training" : "Write the training"}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button size="sm" onClick={onClass}>
          Open class
        </Button>
        <Button size="sm" variant="outline" onClick={onMove}>
          Move
        </Button>
        {occ.moved ? (
          <Button size="sm" variant="outline" onClick={onBack}>
            Put back
          </Button>
        ) : null}
        <Button size="sm" variant="outline" className="text-destructive" onClick={onCancel}>
          Cancel {dateLine(on)}
        </Button>
      </div>
    </Card>
  );
}

/** A card beside what was pressed. It stays while the calendar behind it is pressed (`stays`). */
function Card({
  at,
  side = "bottom",
  stays = false,
  label,
  onClose,
  children,
}: {
  /** The thing pressed, by its data-at. */
  at: string;
  side?: "bottom" | "right";
  stays?: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Where the thing was when pressed: the card stays there while what it changes moves behind it.
  const was = useRef<DOMRect | null>(null);
  const where = useRef({
    getBoundingClientRect: () => {
      was.current ??=
        document.querySelector(`[data-at="${CSS.escape(at)}"]`)?.getBoundingClientRect() ?? null;
      return was.current ?? new DOMRect(innerWidth / 2, innerHeight / 3, 0, 0);
    },
  });
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={where} />
      <PopoverContent
        aria-label={label}
        side={innerWidth < 768 ? "bottom" : side}
        align="start"
        sideOffset={8}
        collisionPadding={12}
        collisionBoundary={
          innerWidth < 768
            ? null
            : dockedPageOf(document.querySelector(`[data-at="${CSS.escape(at)}"]`))
        }
        className="flex max-h-(--radix-popover-content-available-height) w-92 max-w-[94vw] flex-col gap-3 overflow-y-auto"
        onInteractOutside={(e) => stays && e.preventDefault()}
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-2 right-2 size-8 text-muted-foreground"
          aria-label="Close"
          onClick={onClose}
        >
          <XIcon />
        </Button>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** Where a date of a class is being moved to. */
export interface Move {
  occ: Occurrence;
  /** The date it is on now, and the one it goes to. */
  on: string;
  date: string;
  starts: string;
}

/** A class dragged or moved, and the one question: that date, or every week from it. */
export function MoveCard({
  name,
  move,
  onMove,
  onOne,
  onEvery,
  onClose,
}: {
  name: string;
  move: Move;
  onMove: (move: Move) => void;
  onOne: () => void;
  onEvery: () => void;
  onClose: () => void;
}) {
  const { occ, on, date, starts } = move;
  const same = date === on && starts === occ.starts;
  const weekday = LONG[weekdayOf(occ.original)];
  return (
    <Card at={occ.at} side="right" stays label={`Move ${name}`} onClose={onClose}>
      <div className="flex flex-col pr-8">
        <span className="font-semibold">
          {name}, {DAYS[weekdayOf(date)]} {clock(starts)}
        </span>
        <span className="text-sm text-muted-foreground">
          Was {LONG[weekdayOf(on)]} {dateLine(on)}, {clock(occ.starts)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input
          type="date"
          className={small}
          aria-label="Date"
          value={date}
          onChange={(e) => e.target.value && onMove({ ...move, date: e.target.value })}
        />
        <Input
          type="time"
          className={small}
          aria-label="Time"
          value={starts}
          onChange={(e) => e.target.value && onMove({ ...move, starts: e.target.value })}
        />
      </div>
      {occ.booked ? (
        <span className="text-sm">
          {occ.booked} {occ.booked === 1 ? "person is" : "people are"} booked and will be told
        </span>
      ) : null}
      <div className="flex flex-col gap-2">
        <Button size="sm" disabled={same} onClick={onOne}>
          Just {weekday} {dateLine(occ.original)}
        </Button>
        {occ.once ? null : (
          <Button size="sm" variant="outline" disabled={same} onClick={onEvery}>
            Every {weekday} from {dateLine(occ.original)}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onClose}>
          Leave it where it was
        </Button>
      </div>
    </Card>
  );
}
