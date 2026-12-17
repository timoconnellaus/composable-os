// The sheets of the click-through, one each for a stream, a class and one date of a class. What is
// changed in a sheet shows behind it at once and is kept however it is closed, with Undo. And the
// one small card, for a class that was dragged.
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
  daysOn,
  endOf,
  type Gym,
  type GymClass,
  type Line,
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

/** A sheet beside the plan or the calendar, which stay in use: a press on them closes it. */
function Side({
  title,
  line,
  focus,
  onClose,
  footer,
  children,
}: {
  title: ReactNode;
  line: ReactNode;
  /** The id of the field to start in. */
  focus?: string;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Sheet open modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        size="wide"
        className="w-full gap-0 max-md:border-l-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const field = focus ? document.getElementById(focus) : null;
          (field ?? (e.currentTarget as HTMLElement | null))?.focus();
        }}
      >
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg">{title}</SheetTitle>
          <SheetDescription asChild>
            <div>{line}</div>
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="gap-6 py-4">{children}</SheetBody>
        <SheetFooter className="flex-row border-t">{footer}</SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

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
  const setRows = (rows: Row[]) =>
    set({
      rows,
      days: syncDays(
        draft.days,
        rows.map((r) => r.day),
      ),
    });
  const setRow = (i: number, change: Partial<Row>) =>
    setRows(draft.rows.map((r, k) => (k === i ? { ...r, ...change } : r)));
  const name = draft.name.trim();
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
      blocks: addBlock(
        // One with no end stops where the new one starts.
        draft.blocks,
        last && !last.weeks ? { ...block, from: addDays(draft.from, 7) } : block,
      ),
    });
  };
  return (
    <Side
      title={name || "New class"}
      line={whenOf(draft.rows.filter((r) => r.starts))}
      focus={focus ? `weeks-${focus}` : draft.isNew ? "class-name" : ""}
      onClose={onClose}
      footer={
        <Button disabled={!name} onClick={onClose}>
          {draft.isNew ? "Add class" : "Done"}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="class-name">Name</FieldLabel>
          <Input
            id="class-name"
            className={small}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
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
        {taken ? (
          <span className="col-span-2 text-sm text-destructive">
            There's already a class called {name}
          </span>
        ) : null}
      </div>
      <section className="flex flex-col gap-2">
        <Heading>Days and times</Heading>
        {draft.rows.map((r, i) => (
          <div key={r.id} className="flex items-center gap-2">
            <Select
              value={String(r.day)}
              onValueChange={(v) => {
                const day = Number(v);
                if (!draft.once) return setRow(i, { day });
                const on = addDays(draft.from, (day - weekdayOf(draft.from) + 7) % 7);
                onDraft({
                  ...draft,
                  from: on,
                  rows: [{ ...r, day }],
                  days: syncDays(draft.days, [day]),
                });
              }}
            >
              <SelectTrigger className="h-9 min-w-0 flex-1" aria-label={`Day ${i + 1}`}>
                <SelectValue>{(innerWidth < 768 ? DAYS : LONG)[r.day]}</SelectValue>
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
              className={cn(small, "w-30 shrink-0 px-2")}
              aria-label={`Time ${i + 1}`}
              value={r.starts}
              onChange={(e) => setRow(i, { starts: e.target.value })}
            />
            <Input
              type="number"
              min={5}
              step={5}
              className={cn(small, "w-16 shrink-0 px-2")}
              aria-label={`Minutes ${i + 1}`}
              value={r.length}
              onChange={(e) => setRow(i, { length: e.target.value })}
            />
            <span className="text-sm text-muted-foreground">min</span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 text-muted-foreground"
              aria-label={`Take off ${LONG[r.day]} ${clock(r.starts)}`}
              disabled={draft.rows.length === 1}
              onClick={() => setRows(draft.rows.filter((x) => x !== r))}
            >
              <XIcon />
            </Button>
          </div>
        ))}
        {draft.once ? null : (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => {
              const prev = draft.rows.at(-1);
              const used = draft.rows.map((r) => r.day);
              const day =
                [1, 2, 3, 4, 5, 6]
                  .map((n) => ((prev?.day ?? 0) + n) % 7)
                  .find((d) => !used.includes(d)) ?? 0;
              setRows([
                ...draft.rows,
                { id: newId(), day, starts: prev?.starts ?? "06:00", length: prev?.length ?? "60" },
              ]);
            }}
          >
            <PlusIcon />
            Add a day
          </Button>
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
                  const [first] = draft.rows;
                  if (!v || !first) return;
                  if (v === "week") return set({ once: false });
                  const on = addDays(draft.from, (first.day - weekdayOf(draft.from) + 7) % 7);
                  set({
                    once: true,
                    from: on,
                    rows: [first],
                    days: syncDays(draft.days, [first.day]),
                  });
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
            <Field className="grid gap-1.5">
              <FieldLabel htmlFor="from">{draft.once ? "Date" : "From"}</FieldLabel>
              <Input
                id="from"
                type="date"
                className={cn(small, "px-2")}
                value={draft.from}
                onChange={(e) => {
                  const from = e.target.value;
                  if (!from) return;
                  const day = weekdayOf(from);
                  set({
                    from,
                    ...(draft.once
                      ? {
                          rows: draft.rows.map((r) => ({ ...r, day })),
                          days: syncDays(draft.days, [day]),
                        }
                      : {}),
                  });
                }}
              />
            </Field>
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
                    aria-label={`Starts ${i + 1}`}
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
    </Side>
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
    <Side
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
    </Side>
  );
}

const Lines = ({ lines }: { lines: Line[] }) => (
  <ul className="flex flex-col gap-1 text-sm">
    {lines.map((l) => (
      <li key={l.name} className="flex justify-between gap-3">
        <span className="min-w-0 truncate">{l.name}</span>
        <span className="shrink-0 text-muted-foreground">{l.sets}</span>
      </li>
    ))}
  </ul>
);

/** One date of a class: its coach, who is booked, its training, and moving or cancelling it. */
export function DateSheet({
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
  const lines = running ? linesAt(trainingOf(running.block, occ.key), running.week) : [];
  return (
    <Side
      title={
        <span className="flex items-center gap-2">
          <ClassIcon look={lookOf(gym, cls)} />
          {cls.name}
        </span>
      }
      line={[stream?.name, `${LONG[weekdayOf(on)]} ${dateLine(on)}, ${clock(occ.starts)}`, occ.area]
        .filter(Boolean)
        .join(" · ")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Done</Button>
          <Button variant="outline" onClick={onClass}>
            Open class
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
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
        <Field className="grid gap-1.5">
          <FieldLabel>Booked</FieldLabel>
          <Button className="h-9" variant="outline" onClick={onBooked}>
            {occ.booked} of {occ.capacity}
          </Button>
        </Field>
      </div>
      <section className="flex flex-col gap-2">
        <Heading>
          {running
            ? `${running.block.name || "Training"}, week ${running.week}${running.block.weeks ? ` of ${running.block.weeks}` : ""}`
            : "Training"}
        </Heading>
        {lines.length ? <Lines lines={lines} /> : null}
        <Button size="sm" variant="outline" className="self-start" onClick={onWrite}>
          {lines.length ? "Change the training" : "Write the training"}
        </Button>
      </section>
      <section className="flex flex-col gap-2">
        <Heading>{dateLine(on)}</Heading>
        <div className="flex flex-wrap gap-2">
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
      </section>
    </Side>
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
        className="flex max-h-(--radix-popover-content-available-height) w-92 max-w-[94vw] flex-col gap-3 overflow-y-auto"
        onInteractOutside={(e) => stays && e.preventDefault()}
      >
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
      <div className="flex flex-col">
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
