// The small cards of the click-through, each opening where it was pressed: a class and its days and
// times, one date of a class, and a stretch of weeks in the year.
import { Button } from "@composable-os/ui/components/button";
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
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, PlusIcon, XIcon } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import {
  addDays,
  type Block,
  blockOn,
  classOf,
  clock,
  DAYS,
  dateLine,
  daysOn,
  type Gym,
  type GymClass,
  type Line,
  LONG,
  type Look,
  linesAt,
  listed,
  mondayOf,
  type Occurrence,
  type Program,
  type Row,
  toWrite,
  trainingOf,
  weekdayOf,
} from "./model.ts";
import { ClassIcon, LookFields } from "./parts.tsx";

const COACHES = ["Tess Walker", "Rosa Delgado", "Kai Mercer"];
const NOBODY = "nobody";

/** A card beside what was pressed. It stays while the calendar behind it is pressed (`stays`). */
export function Card({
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

/** A class while it is added or changed; the calendar behind draws it as it stands. */
export interface Draft {
  id: string;
  isNew: boolean;
  name: string;
  look: Look;
  /** A day's own name, by weekday. */
  titles: Record<number, string>;
  rows: Row[];
  once: boolean;
  from: string;
  area: string;
  capacity: string;
}

const small = "h-8 text-sm";

export function ClassCard({
  gym,
  draft,
  at,
  onDraft,
  onDone,
  onPlan,
  onEnd,
  onClose,
}: {
  gym: Gym;
  draft: Draft;
  at: string;
  onDraft: (draft: Draft) => void;
  onDone: () => void;
  /** Adds it and goes on to what its weeks train. */
  onPlan: () => void;
  onEnd: () => void;
  onClose: () => void;
}) {
  const [more, setMore] = useState(false);
  const [naming, setNaming] = useState(Object.values(draft.titles).some(Boolean));
  const [looking, setLooking] = useState(false);
  const set = (change: Partial<Draft>) => onDraft({ ...draft, ...change });
  const setRow = (i: number, change: Partial<Row>) =>
    set({ rows: draft.rows.map((r, k) => (k === i ? { ...r, ...change } : r)) });
  const name = draft.name.trim();
  const taken = gym.classes.some((c) => c.id !== draft.id && c.name === name);
  const ready =
    Boolean(name && draft.from) &&
    !taken &&
    Number(draft.capacity) > 0 &&
    draft.rows.every((r) => r.starts && Number(r.length) > 0);
  const length = draft.rows[0]?.length ?? "60";
  return (
    <Card
      at={at}
      side="right"
      stays
      label={draft.isNew ? "New class" : draft.name}
      onClose={onClose}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Colour and icon"
          aria-expanded={looking}
          className="cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setLooking(!looking)}
        >
          <ClassIcon look={draft.look} className="size-9 [&_svg]:size-5" />
        </button>
        <Input
          autoFocus
          className="h-9 min-w-0 flex-1 font-medium"
          aria-label="Class name"
          placeholder="Class name"
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && ready && onDone()}
        />
      </div>
      {taken ? (
        <span className="text-sm text-destructive">There's already a class called {name}</span>
      ) : null}
      {looking ? <LookFields look={draft.look} onLook={(look) => set({ look })} /> : null}
      <div className="flex flex-col gap-2">
        {draft.rows.map((r, i) => {
          const first = draft.rows.findIndex((x) => x.day === r.day) === i;
          return (
            <div key={r.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Select
                  value={String(r.day)}
                  onValueChange={(v) => {
                    const day = Number(v);
                    const { [r.day]: title, ...rest } = draft.titles;
                    const alone = draft.rows.filter((x) => x.day === r.day).length === 1;
                    set({
                      rows: draft.rows.map((x) => (x === r ? { ...x, day } : x)),
                      titles:
                        title && alone && !draft.titles[day]
                          ? { ...rest, [day]: title }
                          : draft.titles,
                    });
                  }}
                >
                  <SelectTrigger size="sm" className="min-w-0 flex-1" aria-label={`Day ${i + 1}`}>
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
                  className={cn(small, "w-30 shrink-0 px-2")}
                  aria-label={`Time ${i + 1}`}
                  value={r.starts}
                  onChange={(e) => setRow(i, { starts: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground"
                  aria-label={`Take off ${LONG[r.day]} ${clock(r.starts)}`}
                  disabled={draft.rows.length === 1}
                  onClick={() => set({ rows: draft.rows.filter((x) => x !== r) })}
                >
                  <XIcon />
                </Button>
              </div>
              {naming && first ? (
                <Input
                  className={small}
                  aria-label={`Name of ${LONG[r.day]}`}
                  placeholder={`Name on ${LONG[r.day]}s`}
                  value={draft.titles[r.day] ?? ""}
                  onChange={(e) => set({ titles: { ...draft.titles, [r.day]: e.target.value } })}
                />
              ) : null}
            </div>
          );
        })}
        {draft.once ? null : (
          <div className="flex flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                const last = draft.rows.at(-1);
                const used = draft.rows.map((r) => r.day);
                const day =
                  [1, 2, 3, 4, 5, 6]
                    .map((n) => ((last?.day ?? 0) + n) % 7)
                    .find((d) => !used.includes(d)) ?? 0;
                set({
                  rows: [
                    ...draft.rows,
                    { id: crypto.randomUUID(), day, starts: last?.starts ?? "06:00", length },
                  ],
                });
              }}
            >
              <PlusIcon />
              Add a day
            </Button>
            {naming ? null : (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => setNaming(true)}
              >
                Name the days
              </Button>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-expanded={more}
        className="flex cursor-pointer items-center justify-between gap-2 rounded-sm text-left text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setMore(!more)}
      >
        {draft.once
          ? `Once, ${dateLine(draft.from)}`
          : draft.isNew
            ? `Every week from ${dateLine(draft.from)}`
            : `Changes from ${dateLine(draft.from)}`}
        , {length} min, {draft.capacity} places
        <ChevronDownIcon className={cn("size-4 shrink-0", more && "rotate-180")} />
      </button>
      {more ? (
        <div className="grid grid-cols-2 gap-3">
          {draft.isNew ? (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              className="col-span-2 w-full"
              aria-label="Repeats"
              value={draft.once ? "once" : "week"}
              onValueChange={(v) =>
                v &&
                set({
                  once: v === "once",
                  ...(v === "once" ? { rows: draft.rows.slice(0, 1) } : {}),
                })
              }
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
              className={small}
              value={draft.from}
              onChange={(e) => {
                const from = e.target.value;
                if (!from) return;
                const day = weekdayOf(from);
                set({
                  from,
                  ...(draft.once ? { rows: draft.rows.map((r) => ({ ...r, day })) } : {}),
                });
              }}
            />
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
          {draft.rows.map((r, i) => (
            <Field key={r.id} className="grid gap-1.5">
              <FieldLabel htmlFor={`length-${i}`}>{DAYS[r.day]} minutes</FieldLabel>
              <Input
                id={`length-${i}`}
                type="number"
                min={5}
                step={5}
                className={small}
                value={r.length}
                onChange={(e) => setRow(i, { length: e.target.value })}
              />
            </Field>
          ))}
          <Field className="grid gap-1.5">
            <FieldLabel htmlFor="area">Area</FieldLabel>
            <Select value={draft.area} onValueChange={(area) => set({ area })}>
              <SelectTrigger id="area" size="sm" className="w-full">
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
          {draft.isNew ? null : (
            <Button
              variant="outline"
              size="sm"
              className="col-span-2 text-destructive"
              onClick={onEnd}
            >
              End class from {dateLine(draft.from)}
            </Button>
          )}
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button size="sm" disabled={!ready} onClick={onDone}>
          Done
        </Button>
        {draft.isNew && !draft.once ? (
          <Button size="sm" variant="outline" disabled={!ready} onClick={onPlan}>
            Plan the training
          </Button>
        ) : null}
        <Button size="sm" variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}

const Lines = ({ lines }: { lines: Line[] }) => (
  <ul className="flex flex-col gap-0.5 text-sm">
    {lines.map((l) => (
      <li key={l.name} className="flex justify-between gap-3">
        <span className="min-w-0 truncate">{l.name}</span>
        <span className="shrink-0 text-muted-foreground">{l.sets}</span>
      </li>
    ))}
  </ul>
);

/** Where a date of a class is being moved to. */
export interface Move {
  occ: Occurrence;
  /** The date it is on now, and the one it goes to. */
  on: string;
  date: string;
  starts: string;
}

/** One date of a class: its coach, who is booked, its training, and moving or cancelling it. */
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
  const title = cls.days.find((d) => d.key === occ.key)?.title;
  const running = blockOn(cls.blocks, on);
  const lines = running ? linesAt(trainingOf(running.block, occ.key), running.week) : [];
  return (
    <Card at={occ.at} side="right" label={cls.name} onClose={onClose}>
      <div className="flex flex-col">
        <span className="font-semibold">{title || cls.name}</span>
        <span className="text-sm text-muted-foreground">
          {title ? `${cls.name}, ` : ""}
          {LONG[weekdayOf(on)]} {dateLine(on)}, {clock(occ.starts)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Select value={occ.coach || NOBODY} onValueChange={(v) => onCoach(v === NOBODY ? "" : v)}>
          <SelectTrigger
            size="sm"
            aria-label="Coach"
            className={cn("min-w-0 flex-1", !occ.coach && "font-medium text-destructive")}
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
        <Button size="sm" variant="outline" onClick={onBooked}>
          {occ.booked} of {occ.capacity} booked
        </Button>
      </div>
      {lines.length ? <Lines lines={lines} /> : null}
      <Button size="sm" variant="outline" onClick={onWrite}>
        {lines.length ? "Change the training" : "Write the training"}
      </Button>
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button size="sm" variant="outline" onClick={onMove}>
          Move
        </Button>
        {occ.moved ? (
          <Button size="sm" variant="outline" onClick={onBack}>
            Put back
          </Button>
        ) : null}
        <Button size="sm" variant="outline" onClick={onClass}>
          Days and times
        </Button>
        <Button size="sm" variant="outline" className="text-destructive" onClick={onCancel}>
          Cancel {dateLine(on)}
        </Button>
      </div>
    </Card>
  );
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

/** Where a new stretch's training comes from. */
export type Source = "empty" | "last" | string;

/** A stretch of weeks: what it is called and how long it goes. */
export function StretchCard({
  cls,
  block,
  isNew,
  pressed,
  last,
  programs,
  source,
  onSource,
  onBlock,
  onDone,
  onWrite,
  onSplit,
  onRemove,
  onClose,
}: {
  cls: GymClass;
  block: Block;
  isNew: boolean;
  /** The week pressed, where something new could start instead. */
  pressed: string;
  last?: Block;
  programs: Program[];
  source: Source;
  onSource: (source: Source) => void;
  onBlock: (change: Partial<Block>) => void;
  onDone: () => void;
  onWrite: () => void;
  onSplit: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const program = programs.find((p) => p.id === source);
  const left = isNew ? "" : toWrite(cls, block);
  const days = daysOn(cls.days);
  const pairs = program
    ? days.slice(0, program.days.length).map((d, i) => `${DAYS[d.day]} gets ${program.days[i]}`)
    : [];
  const over = program?.days.slice(days.length) ?? [];
  return (
    <Card at={`stretch-${block.id}`} stays={isNew} label="Weeks" onClose={onClose}>
      <span className="text-sm text-muted-foreground">
        {cls.name} from {dateLine(block.from)}
        {block.weeks ? ` to ${dateLine(addDays(block.from, 7 * block.weeks - 1))}` : ""}
      </span>
      <div className="flex gap-2">
        <Input
          autoFocus
          className="h-9 min-w-0 flex-1 font-medium"
          aria-label="What it trains"
          placeholder="What it trains"
          value={block.name}
          onChange={(e) => onBlock({ name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && onDone()}
        />
        <span className="flex shrink-0 items-center gap-1.5 text-sm">
          <Input
            type="number"
            min={1}
            className="h-9 w-18"
            aria-label="Weeks"
            placeholder="No end"
            value={block.weeks ?? ""}
            onChange={(e) =>
              onBlock({ weeks: Number(e.target.value) > 0 ? Number(e.target.value) : null })
            }
          />
          weeks
        </span>
      </div>
      {isNew ? (
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="starts">Starts the week of</FieldLabel>
          <Input
            id="starts"
            type="date"
            className={small}
            value={block.from}
            onChange={(e) => e.target.value && onBlock({ from: mondayOf(e.target.value) })}
          />
        </Field>
      ) : null}
      {left ? <span className="text-sm">{left}</span> : null}
      {isNew ? (
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="source">Start with</FieldLabel>
          <Select value={source} onValueChange={onSource}>
            <SelectTrigger id="source" size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="empty">Nothing written</SelectItem>
              {last ? (
                <SelectItem value="last">{last.name || "The last weeks"} again</SelectItem>
              ) : null}
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}, {p.weeks} weeks
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {pairs.length ? (
            <span className="text-sm text-muted-foreground">
              {listed(pairs)}
              {over.length ? `. ${listed(over)} isn't used.` : ""}
            </span>
          ) : null}
        </Field>
      ) : (
        <Button size="sm" variant="outline" onClick={onWrite}>
          Write the training
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onDone}>
          Done
        </Button>
        {isNew ? (
          <Button size="sm" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        ) : (
          <>
            {pressed > block.from ? (
              <Button size="sm" variant="outline" onClick={onSplit}>
                Something new from {dateLine(pressed)}
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" className="text-destructive" onClick={onRemove}>
              Remove
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
