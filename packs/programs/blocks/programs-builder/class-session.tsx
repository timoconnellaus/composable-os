// The class program builder's session (stage 93 step 21, ADR 1300; gym.figcraft, Programs page,
// "Class builder": the-session, a-card-open-its-column-menu, a-card-s-menu, block-its-kinds,
// adding-in-place, nothing-matches-create, the-picker, the-warm-up-folded and -open,
// an-empty-session). One session's warm-up, blocks and cards: a card is its summary
// (`cardSummary`) and opens to its set table; a library progression is tinted, linked and folded
// at first, a program's own is outlined; "+ Add exercise" searches where the card will go, with
// the full picker a tap away; "+ Block" offers each kind. It holds no rules: every change is one
// of the pack client's pure functions over the session, handed up with the words that name it for
// undo, and the host's schema says what a layout may hold.

import {
  addBlock,
  addSet,
  areaLabel,
  type Block,
  type BlockFormat,
  type BlockKind,
  blockFacts,
  blockKinds,
  type CardAt,
  type Counted,
  cardSummary,
  changeByRound,
  changeWords,
  columnsToOffer,
  countAs,
  fillDown,
  type Item,
  isBodyArea,
  isTrainingType,
  type Layout,
  lastUsedSets,
  levelExercises,
  newPrescription,
  type Prescription,
  type ProgramsHooks,
  readAmount,
  relettered,
  restText,
  roundsOf,
  type Session,
  type SetTarget,
  setRest,
  typeLabel,
  type Warmup,
  type WarmupContent,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import {
  ActivityIcon,
  ArrowUpIcon,
  BarChart2Icon,
  ChevronDownIcon,
  EllipsisIcon,
  EyeIcon,
  FlagIcon,
  FlameIcon,
  InfinityIcon,
  LinkIcon,
  LockIcon,
  MinusIcon,
  PlayIcon,
  PlusIcon,
  RotateCwIcon,
  TimerIcon,
  TrendingUpIcon,
} from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Input } from "../ui-input/input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../ui-popover/popover.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "../ui-sheet/sheet.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui-tooltip/tooltip.tsx";
import { cn } from "../ui-utils/utils.ts";

// --- What the session reads ------------------------------------------------------------------------

/** An exercise of the bank as the builder shows it: its name and `Strength · Shoulders`. */
export interface ExerciseInfo {
  id: string;
  name: string;
  facts: string;
  type: string | null;
  measure: string | null;
}

/** A progression of the library: its name and each level's exercise. */
export interface ProgressionInfo {
  id: string;
  name: string;
  levels: string[];
}

/** A saved warm-up (`programs.warmup`). */
export interface SavedWarmup {
  id: string;
  name: string;
  content: WarmupContent;
}

/** Names the builder looks up. */
export interface Lookup {
  exercise: (id: string) => ExerciseInfo | undefined;
  progression: (id: string) => ProgressionInfo | undefined;
  /** An exercise's name (or a progression's, `progression:<id>`), as Publish and undo name it. */
  name: (id: string) => string;
}

/** The hooks the session calls. */
export type SessionHooks = Pick<ProgramsHooks, "useBank" | "useAddToBank">;

/** An exercise of the bank as `record.list` gives it. */
export function exerciseInfo(record: {
  id: string;
  values: Record<string, unknown>;
}): ExerciseInfo {
  const v = record.values;
  const type = typeof v.type === "string" ? v.type : null;
  const areas = Array.isArray(v.area) ? v.area.filter(isBodyArea) : [];
  return {
    id: record.id,
    name: String(v.name ?? ""),
    facts: [isTrainingType(type) ? typeLabel(type) : "", ...areas.map((a) => areaLabel(a))]
      .filter(Boolean)
      .join(" · "),
    type,
    measure: typeof v.measure === "string" ? v.measure : null,
  };
}

// --- Cards over a session --------------------------------------------------------------------------

/** A card's prescription: its first exercise's (a card done by everyone). */
export function prescriptionOf(item: Item): Prescription | null {
  if (item.kind === "all") return item.exercises[0] ?? null;
  return null;
}

/** A card's name: its exercise's, or its progression's. */
export function itemName(item: Item, lookup: Lookup): string {
  if (item.name) return item.name;
  if (item.kind === "progression") return lookup.progression(item.progression)?.name ?? "";
  const first =
    item.exercises?.[0] ?? (item.kind === "levels" ? item.levels.flatMap(levelExercises)[0] : null);
  return first ? (lookup.exercise(first.exercise)?.name ?? "") : item.label;
}

/** A session with one card replaced. */
function withItem(session: Session, at: CardAt, item: Item): Session {
  return {
    ...session,
    blocks: session.blocks.map((b, i) =>
      i === at.block ? { ...b, items: b.items.map((x, j) => (j === at.item ? item : x)) } : b,
    ),
  };
}

/** A session with a block's settings or name changed. */
function withBlock(session: Session, index: number, block: Block): Session {
  return { ...session, blocks: session.blocks.map((b, i) => (i === index ? block : b)) };
}

/** A card taken out; a block left empty goes, and the letters renumber. */
export function withoutItem(session: Session, at: CardAt): Session {
  return relettered({
    ...session,
    blocks: session.blocks
      .map((b, i) =>
        i === at.block ? { ...b, items: b.items.filter((_, j) => j !== at.item) } : b,
      )
      .filter((b) => b.items.length > 0),
  });
}

/** A copy of a card, right after it. */
function withCopy(session: Session, at: CardAt): Session {
  return relettered({
    ...session,
    blocks: session.blocks.map((b, i) =>
      i === at.block
        ? {
            ...b,
            items: b.items.flatMap((x, j) =>
              j === at.item ? [x, JSON.parse(JSON.stringify(x)) as Item] : [x],
            ),
          }
        : b,
    ),
  });
}

/** Where a new card goes: into a block, or a new block of a kind below the others. */
export type AddTo = { block: number } | { block: "new"; kind?: BlockKind } | { replace: CardAt };

/** A card added where it was searched for, or put in place of the card it replaces. */
export function withCard(session: Session, to: AddTo, item: Item): Session {
  if ("replace" in to) return relettered(withItem(session, to.replace, item));
  if (to.block === "new") {
    const added = addBlock(session, to.kind);
    const last = added.blocks.length - 1;
    return relettered({
      ...added,
      blocks: added.blocks.map((b, i) => (i === last ? { ...b, items: [item] } : b)),
    });
  }
  return relettered({
    ...session,
    blocks: session.blocks.map((b, i) =>
      i === to.block ? { ...b, items: [...b.items, item] } : b,
    ),
  });
}

/** A card for an exercise: its last-used sets in this program, else a new prescription's. */
export function cardFor(layout: Layout, exercise: ExerciseInfo): Item {
  const sets =
    lastUsedSets(layout, exercise.id) ??
    newPrescription(exercise.id, { measure: exercise.measure, type: exercise.type }).sets;
  return { kind: "all", label: "", exercises: [{ exercise: exercise.id, sets }] };
}

/** A card for a library progression: every level, each with three sets of 8. */
export function progressionCard(progression: ProgressionInfo): Item {
  const levels = progression.levels.map((_, i) => ({
    level: i + 1,
    sets: newPrescription("", null).sets,
  }));
  return {
    kind: "progression",
    label: "",
    progression: progression.id,
    from: 1,
    to: Math.max(1, levels.length),
    levels,
  };
}

/** What a card's sets count, as its column's name says. */
function countedOf(set: SetTarget | undefined): Counted {
  if (!set) return "reps";
  if (set.kind === "distance") return "distance";
  if (set.kind === "time" || set.kind === "hold") return "time";
  if (set.kind === "max") return set.of === "time" ? "time" : "reps";
  return "reps";
}

const COUNTED: Counted[] = ["reps", "time", "distance"];
const countedWord = (c: Counted) => t(`gym.programs.builder.counted.${c}`);

// --- The session -----------------------------------------------------------------------------------

export function SessionBody({
  session,
  layout,
  phone,
  lookup,
  programs,
  progressions,
  warmups,
  onSession,
  onLongPress,
  empty,
}: {
  session: Session;
  layout: Layout;
  phone: boolean;
  lookup: Lookup;
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  warmups: readonly SavedWarmup[];
  /** A change of the session, with the words undo names it by. */
  onSession: (next: Session, label: string) => void;
  /** A long press on a card (a phone): the reorder view. */
  onLongPress: () => void;
  /** What an empty session offers beside "+ Block" (Copy a session, or a new program's). */
  empty: ReactNode;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [coachNotes, setCoachNotes] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<AddTo | null>(null);
  const [picker, setPicker] = useState<AddTo | null>(null);
  const [kinds, setKinds] = useState(false);
  const toggle = (key: string) =>
    setOpen((was) => {
      const next = new Set(was);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const pick = (to: AddTo, item: Item, name: string) => {
    onSession(withCard(session, to, item), changeWords.added(name));
    setAdding(null);
  };
  const searchFor = (to: AddTo) => {
    setPicker(null);
    setAdding(to);
  };
  const isAdding = (to: AddTo) => JSON.stringify(adding) === JSON.stringify(to);
  const search = (to: AddTo) => (
    <ExerciseSearch
      programs={programs}
      progressions={progressions}
      onPick={(e) => pick(to, cardFor(layout, e), e.name)}
      onPickProgression={(p) => pick(to, progressionCard(p), p.name)}
      onPicker={() => {
        setAdding(null);
        setPicker(to);
      }}
      onClose={() => setAdding(null)}
    />
  );
  const blockMenu = (
    <BlockKinds
      phone={phone}
      open={kinds}
      onOpenChange={setKinds}
      onPick={(kind) => {
        setKinds(false);
        searchFor({ block: "new", kind });
      }}
    />
  );
  const longPress = useLongPress(onLongPress, phone);

  return (
    <div className="flex flex-col gap-4 self-stretch" data-testid="class-session">
      {session.warmup ? (
        <WarmupCard
          warmup={session.warmup}
          warmups={warmups}
          lookup={lookup}
          onRemove={() => {
            const { warmup: _gone, ...rest } = session;
            onSession(rest, t("gym.programs.builder.warmupRemoved"));
          }}
        />
      ) : null}
      {session.blocks.map((block, b) => {
        const rounds = roundsOf(block);
        const together = block.items.length > 1;
        return (
          <section
            // biome-ignore lint/suspicious/noArrayIndexKey: a block is its place, its letter
            key={b}
            className="flex flex-col gap-3 self-stretch"
            data-testid="class-block"
            data-letter={block.label}
          >
            <BlockHeader
              block={block}
              onChange={(next, label) => onSession(withBlock(session, b, next), label)}
            />
            <div
              className={cn(
                "flex flex-col gap-3 self-stretch",
                together && "border-l-4 border-primary pl-4 phone:pl-3",
              )}
              data-together={together || undefined}
            >
              {block.items.map((item, i) => {
                const key = `${b}-${i}`;
                const at = { block: b, item: i };
                return (
                  <CardView
                    key={key}
                    item={item}
                    rounds={rounds}
                    lookup={lookup}
                    open={open.has(key)}
                    onToggle={() => toggle(key)}
                    coachNote={coachNotes.has(key)}
                    onCoachNote={() => setCoachNotes((was) => new Set(was).add(key))}
                    longPress={longPress}
                    onChange={(next, label) => onSession(withItem(session, at, next), label)}
                    onRemove={() =>
                      onSession(
                        withoutItem(session, at),
                        changeWords.removed(itemName(item, lookup)),
                      )
                    }
                    onDuplicate={() =>
                      onSession(withCopy(session, at), changeWords.added(itemName(item, lookup)))
                    }
                    onReplace={() => searchFor({ replace: at })}
                    replacing={isAdding({ replace: at }) ? search({ replace: at }) : null}
                    onAddLevel={(exercise) => {
                      if (item.kind !== "levels") return;
                      const card = cardFor(layout, exercise);
                      const first = card.kind === "all" ? card.exercises[0] : undefined;
                      if (!first) return;
                      onSession(
                        withItem(session, at, {
                          ...item,
                          levels: [
                            ...item.levels,
                            {
                              mode: "one",
                              level: item.levels.length + 1,
                              exercise: first,
                            },
                          ],
                        }),
                        changeWords.added(exercise.name),
                      );
                    }}
                    programs={programs}
                    progressions={progressions}
                  />
                );
              })}
            </div>
            {isAdding({ block: b }) ? (
              search({ block: b })
            ) : (
              <Button
                variant="ghost"
                className="self-start text-muted-foreground"
                onClick={() => searchFor({ block: b })}
              >
                <PlusIcon aria-hidden />
                {t("gym.programs.builder.addExercise")}
              </Button>
            )}
          </section>
        );
      })}
      {adding && "block" in adding && adding.block === "new" ? (
        search(adding)
      ) : (
        <div className="flex flex-wrap items-center gap-2 self-stretch">
          {blockMenu}
          {session.blocks.length === 0 ? empty : null}
        </div>
      )}
      <ExercisePicker
        programs={programs}
        progressions={progressions}
        layout={layout}
        open={picker !== null}
        onOpenChange={(o) => !o && setPicker(null)}
        onAdd={(chosen) => {
          if (!picker) return;
          let next = session;
          let to: AddTo = picker;
          for (const c of chosen) {
            next = withCard(next, to, c.item);
            // After the first, the rest join the block the first went into.
            if ("block" in to && to.block === "new") to = { block: next.blocks.length - 1 };
            if ("replace" in to) to = { block: to.replace.block };
          }
          onSession(
            next,
            chosen.length === 1
              ? changeWords.added(chosen[0]?.name ?? "")
              : t("gym.programs.builder.nExercisesAdded", { n: chosen.length }),
          );
          setPicker(null);
        }}
      />
    </div>
  );
}

/** A press held for half a second on a phone (a card: the reorder view). */
function useLongPress(onLong: () => void, enabled: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  if (!enabled) return {};
  return {
    onPointerDown: (e: PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = setTimeout(onLong, 500);
    },
    onPointerMove: (e: PointerEvent) => {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
  };
}

// --- A block's header ------------------------------------------------------------------------------

/** The settings each kind's header can change, by the key of its format. */
const FORMAT_FIELDS: Record<BlockKind, string[]> = {
  rounds: ["rounds", "rest"],
  everyMinute: ["every", "minutes"],
  amrap: ["minutes"],
  intervals: ["rounds", "work", "rest"],
  forTime: ["cap"],
  practice: ["minutes"],
  ladder: ["from", "to", "step"],
  deathBy: ["from"],
};

function BlockHeader({
  block,
  onChange,
}: {
  block: Block;
  onChange: (next: Block, label: string) => void;
}) {
  const [naming, setNaming] = useState(false);
  const facts = blockFacts(block);
  const format = block.format;
  return (
    <div className="flex items-center gap-3 self-stretch">
      <span className="text-lg leading-6 font-bold text-foreground">{block.label}</span>
      {naming ? (
        <Input
          autoFocus
          className="h-8 w-60"
          aria-label={t("gym.programs.builder.blockName", { letter: block.label })}
          defaultValue={block.name ?? ""}
          onBlur={(e) => {
            setNaming(false);
            const name = e.target.value.trim();
            if (name === (block.name ?? "")) return;
            const { name: _old, ...rest } = block;
            onChange(
              name ? { ...rest, name } : rest,
              changeWords.renamed(block.name || block.label, name || block.label),
            );
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setNaming(false);
          }}
        />
      ) : (
        <Pressable
          className="text-base leading-6 font-semibold text-foreground"
          press={{
            onClick: () => setNaming(true),
            "aria-label": t("gym.programs.builder.blockName", { letter: block.label }),
          }}
        >
          {block.name || (
            <span className="font-normal text-muted-foreground">
              {t("gym.programs.builder.nameIt")}
            </span>
          )}
        </Pressable>
      )}
      {format ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground">
              {facts}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-64 flex-col gap-2">
            {FORMAT_FIELDS[format.kind].map((key) => (
              <FormatField
                key={key}
                field={key}
                value={(format as Record<string, unknown>)[key] as number | undefined}
                onChange={(value) => {
                  const next = { ...format, [key]: value } as Record<string, unknown>;
                  if (value === undefined) delete next[key];
                  const nextBlock = { ...block, format: next as BlockFormat };
                  onChange(nextBlock, changeWords.value(block.label, facts, blockFacts(nextBlock)));
                }}
              />
            ))}
          </PopoverContent>
        </Popover>
      ) : facts ? (
        <span className="ml-auto text-sm text-muted-foreground">{facts}</span>
      ) : null}
    </div>
  );
}

/** One number of a block's settings: its label, and the number typed in. */
function FormatField({
  field,
  value,
  onChange,
}: {
  field: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  const label = t(`gym.programs.builder.format.${field}`);
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Input
        className="h-8 w-20 text-right tabular-nums"
        inputMode="numeric"
        aria-label={label}
        defaultValue={value ?? ""}
        onBlur={(e) => {
          const text = e.target.value.trim();
          const n = Number(text);
          if (text === "") onChange(undefined);
          else if (Number.isFinite(n) && n > 0) onChange(Math.round(n));
        }}
      />
    </div>
  );
}

// --- "+ Block" -------------------------------------------------------------------------------------

const KIND_ICONS: Record<BlockKind, typeof RotateCwIcon> = {
  rounds: RotateCwIcon,
  everyMinute: TimerIcon,
  amrap: InfinityIcon,
  intervals: ActivityIcon,
  forTime: FlagIcon,
  practice: ArrowUpIcon,
  ladder: BarChart2Icon,
  deathBy: TrendingUpIcon,
};

/** "+ Block": each kind with its tooltip on a computer; on a phone a sheet, its words under each. */
function BlockKinds({
  phone,
  open,
  onOpenChange,
  onPick,
}: {
  phone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (kind: BlockKind) => void;
}) {
  const kinds = blockKinds();
  const trigger = (
    <Button
      variant="ghost"
      className="self-start text-muted-foreground"
      aria-expanded={open}
      onClick={() => onOpenChange(!open)}
    >
      <PlusIcon aria-hidden />
      {t("gym.programs.builder.block")}
    </Button>
  );
  if (phone)
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent side="bottom" data-testid="block-kinds">
            <SheetHeader>
              <SheetTitle>{t("gym.programs.builder.block")}</SheetTitle>
            </SheetHeader>
            <SheetBody className="flex flex-col gap-1 pb-4">
              {kinds.map((k) => {
                const Icon = KIND_ICONS[k.kind];
                return (
                  <Pressable
                    key={k.kind}
                    className="flex min-h-11 items-start gap-3 rounded-md px-2 py-2 hover:bg-muted"
                    press={{ onClick: () => onPick(k.kind) }}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="flex flex-col">
                      <span className="text-sm font-medium text-foreground">{k.name}</span>
                      <span className="text-sm text-muted-foreground">{k.about}</span>
                    </span>
                  </Pressable>
                );
              })}
            </SheetBody>
          </SheetContent>
        </Sheet>
      </>
    );
  return (
    <div className={cn("flex flex-col gap-2", open && "w-full")}>
      {trigger}
      {open ? (
        <div
          className="flex flex-wrap items-center gap-1 self-stretch rounded-lg border border-border p-2"
          data-testid="block-kinds"
        >
          {kinds.map((k) => {
            const Icon = KIND_ICONS[k.kind];
            return (
              <Tooltip key={k.kind}>
                <TooltipTrigger asChild>
                  <Button variant="ghost" onClick={() => onPick(k.kind)}>
                    <Icon aria-hidden />
                    {k.name}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{k.about}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// --- A card ----------------------------------------------------------------------------------------

/** Level bars under a progression's name: solid for the library's, outlined for the program's. */
function LevelBars({ count, solid, wide }: { count: number; solid: boolean; wide: boolean }) {
  return (
    <span className="flex items-center gap-1" aria-hidden data-testid="level-bars">
      {Array.from({ length: Math.max(1, count) }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its level
          key={i}
          className={cn(
            "h-1 rounded-full transition-all duration-200",
            wide ? "w-6" : "w-4 group-hover:w-6",
            solid ? "bg-foreground" : "border border-foreground",
          )}
        />
      ))}
    </span>
  );
}

/** The ⋯ of a card, at its top right. */
function CardMenu({
  item,
  rounds,
  onChange,
  onCoachNote,
  onRemove,
  onDuplicate,
  onReplace,
  name,
}: {
  item: Item;
  rounds: number | null;
  onChange: (next: Item, label: string) => void;
  onCoachNote: () => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onReplace: () => void;
  name: string;
}) {
  const p = prescriptionOf(item);
  const update = (next: Prescription, label: string) =>
    item.kind === "all" &&
    onChange({ ...item, exercises: [next, ...item.exercises.slice(1)] }, label);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={t("gym.programs.builder.moreFor", { label: item.label })}
        >
          <EllipsisIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {p ? (
          <>
            <DropdownMenuCheckboxItem
              checked={Boolean(p.eachSide)}
              onCheckedChange={(on) => {
                const { eachSide: _was, ...rest } = p;
                update(
                  on ? { ...rest, eachSide: true } : rest,
                  `${name} ${t("gym.programs.eachSide")}`,
                );
              }}
            >
              {t("gym.programs.builder.eachSide")}
            </DropdownMenuCheckboxItem>
            {rounds ? (
              <DropdownMenuCheckboxItem
                checked={Boolean(p.byRound)}
                onCheckedChange={(on) =>
                  update(
                    changeByRound(p, rounds, on === true),
                    t("gym.programs.builder.changedByRound", { name }),
                  )
                }
              >
                {t("gym.programs.builder.changeByRound")}
              </DropdownMenuCheckboxItem>
            ) : null}
            <DropdownMenuItem onSelect={onCoachNote}>
              {t("gym.programs.builder.coachNote")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                item.kind === "all" &&
                onChange(
                  {
                    kind: "levels",
                    label: item.label,
                    ...(item.name ? { name: item.name } : {}),
                    levels: [{ mode: "one", level: 1, exercise: p }],
                  },
                  t("gym.programs.builder.madeAProgression", { name }),
                )
              }
            >
              {t("gym.programs.builder.makeAProgression")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={onReplace}>
          {t("gym.programs.builder.replaceExercise")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate}>
          {t("gym.programs.builder.duplicate")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onRemove}>
          {t("gym.programs.builder.remove")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CardView({
  item,
  rounds,
  lookup,
  open,
  onToggle,
  coachNote,
  onCoachNote,
  longPress,
  onChange,
  onRemove,
  onDuplicate,
  onReplace,
  replacing,
  onAddLevel,
  programs,
  progressions,
}: {
  item: Item;
  rounds: number | null;
  lookup: Lookup;
  open: boolean;
  onToggle: () => void;
  coachNote: boolean;
  onCoachNote: () => void;
  longPress: ReturnType<typeof useLongPress>;
  onChange: (next: Item, label: string) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onReplace: () => void;
  replacing: ReactNode;
  onAddLevel: (exercise: ExerciseInfo) => void;
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
}) {
  const [addingLevel, setAddingLevel] = useState(false);
  const name = itemName(item, lookup);
  const library = item.kind === "progression";
  const own = item.kind === "levels";
  const p = prescriptionOf(item);
  const summary = p ? cardSummary(p, rounds !== null) : null;
  const firstSets = library ? item.levels[0]?.sets : own ? undefined : p?.sets;
  const rest = firstSets?.[0]?.rest;
  // A program's own progression shows its levels; a library one opens to them.
  const shown = own || open;
  if (replacing) return <>{replacing}</>;
  return (
    <div
      className={cn(
        "group flex flex-col gap-3 self-stretch rounded-xl p-4 phone:p-3",
        library ? "bg-kind-indigo/10" : "bg-muted",
      )}
      data-testid="class-card"
      data-label={item.label}
      data-open={shown || undefined}
      {...longPress}
    >
      <div className="flex items-start gap-3 self-stretch">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-sm font-semibold text-foreground">
          {item.label}
        </span>
        <Pressable
          className="flex min-w-0 flex-1 flex-col items-start gap-1"
          press={{
            onClick: onToggle,
            "aria-expanded": shown,
            "aria-label": t("gym.programs.builder.openCard", { label: item.label, name }),
          }}
        >
          <span className="flex items-center gap-1.5 text-base leading-6 font-semibold text-foreground">
            {name}
            {library ? (
              <LinkIcon
                className="size-3.5"
                aria-label={t("gym.programs.builder.fromTheLibrary")}
              />
            ) : null}
          </span>
          {rest !== undefined && !(open && p) ? (
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <TimerIcon className="size-3.5" aria-hidden />
              {restText(rest)}
            </span>
          ) : null}
          {library || own ? (
            <LevelBars
              count={library ? item.levels.length : item.levels.length}
              solid={library}
              wide={shown}
            />
          ) : null}
        </Pressable>
        <CardMenu
          item={item}
          rounds={rounds}
          name={name}
          onChange={onChange}
          onCoachNote={() => {
            onCoachNote();
            if (!open) onToggle();
          }}
          onRemove={onRemove}
          onDuplicate={onDuplicate}
          onReplace={onReplace}
        />
      </div>
      {p && open && item.kind === "all" ? (
        <OpenCard
          p={p}
          name={name}
          rounds={rounds}
          coachNote={coachNote}
          weighted={lookup.exercise(p.exercise)?.measure === "weight_reps"}
          onChange={(next, label) =>
            onChange({ ...item, exercises: [next, ...item.exercises.slice(1)] }, label)
          }
        />
      ) : p && summary ? (
        <span className="text-2xl leading-8 font-semibold tabular-nums text-foreground">
          {summary.text}
        </span>
      ) : null}
      {(library || own) && shown ? <LevelTable item={item} lookup={lookup} /> : null}
      {own && shown ? (
        addingLevel ? (
          <ExerciseSearch
            programs={programs}
            progressions={progressions}
            onPick={(e) => {
              onAddLevel(e);
              setAddingLevel(false);
            }}
            onClose={() => setAddingLevel(false)}
          />
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-muted-foreground"
            onClick={() => setAddingLevel(true)}
          >
            <PlusIcon aria-hidden />
            {t("gym.programs.builder.level")}
          </Button>
        )
      ) : null}
    </div>
  );
}

/** A progression's levels: its number, its exercise and its sets. */
function LevelTable({ item, lookup }: { item: Item; lookup: Lookup }) {
  const rows =
    item.kind === "progression"
      ? item.levels.map((l) => {
          const exercise = lookup.progression(item.progression)?.levels[l.level - 1];
          return {
            level: l.level,
            name: exercise ? (lookup.exercise(exercise)?.name ?? "") : "",
            sets: cardSummary({ exercise: "", sets: l.sets }).text,
          };
        })
      : item.kind === "levels"
        ? item.levels.map((l) => {
            const ps = levelExercises(l);
            return {
              level: l.level,
              name: ps
                .map((x) => lookup.exercise(x.exercise)?.name ?? "")
                .join(l.mode === "alternatives" ? " / " : " + "),
              sets: ps[0] ? cardSummary(ps[0]).text : "",
            };
          })
        : [];
  return (
    <Table data-testid="level-table">
      <TableHeader>
        <TableRow>
          <TableHead className="w-24">{t("gym.programs.builder.lvl")}</TableHead>
          <TableHead>{t("gym.programs.builder.exercise")}</TableHead>
          <TableHead className="w-40">{t("gym.programs.builder.sets")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.level} data-testid="level">
            <TableCell>
              <span className="grid size-7 place-items-center rounded-md border border-foreground text-sm font-medium">
                {r.level}
              </span>
            </TableCell>
            <TableCell className="text-base">{r.name}</TableCell>
            <TableCell className="text-base tabular-nums">{r.sets}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// --- An open card ----------------------------------------------------------------------------------

/** A column's name in the set table: Load, % of best, RPE, Tempo. */
const columnWord = (k: "load" | "percent" | "rpe" | "tempo") =>
  k === "load" ? t("gym.programs.load") : t(`gym.programs.column.${k}`);

type Extra = "load" | "percent" | "rpe" | "tempo";

function OpenCard({
  p,
  name,
  rounds,
  coachNote,
  weighted,
  onChange,
}: {
  p: Prescription;
  name: string;
  rounds: number | null;
  coachNote: boolean;
  /** Its exercise is lifted with a load: the load column is always there. */
  weighted: boolean;
  onChange: (next: Prescription, label: string) => void;
}) {
  const [added, setAdded] = useState<Extra[]>([]);
  const counted = countedOf(p.sets[0]);
  const has = (k: Extra) =>
    p.sets.some((s) => (s as unknown as Record<string, unknown>)[k] !== undefined);
  const extras = (["load", "percent", "rpe", "tempo"] as const).filter(
    (k) => has(k) || added.includes(k) || (k === "load" && weighted),
  );
  const offer = columnsToOffer(
    p.sets,
    extras.filter((k) => k !== "load"),
  );
  const sets = (next: SetTarget[]) =>
    onChange(
      { ...p, sets: next },
      changeWords.card(name, p, { ...p, sets: next }, rounds !== null),
    );
  const rest = p.sets[0]?.rest ?? 0;
  const setNote = (key: "note" | "coachNote", text: string) => {
    const { [key]: _was, ...rest } = p;
    const words = text.trim();
    const next: Prescription = words
      ? key === "note"
        ? { ...rest, note: words }
        : { ...rest, coachNote: { text: words } }
      : rest;
    onChange(next, t(`gym.programs.builder.${key}Changed`, { name }));
  };
  return (
    <div className="flex flex-col gap-3 self-stretch" data-testid="open-card">
      <div className="flex items-center gap-1 text-sm text-muted-foreground">
        <TimerIcon className="size-3.5" aria-hidden />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("gym.programs.builder.lessRest")}
          disabled={rest <= 0}
          onClick={() => sets(setRest(p.sets, rest - 15))}
        >
          <MinusIcon aria-hidden />
        </Button>
        <span className="w-10 text-center tabular-nums" data-testid="rest">
          {restText(rest)}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("gym.programs.builder.moreRest")}
          onClick={() => sets(setRest(p.sets, rest + 15))}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
      <NoteLine
        icon={<EyeIcon className="size-4" aria-hidden />}
        label={t("gym.programs.builder.note")}
        value={p.note ?? ""}
        onCommit={(text) => setNote("note", text)}
      />
      {coachNote || p.coachNote ? (
        <NoteLine
          icon={<LockIcon className="size-4" aria-hidden />}
          label={t("gym.programs.builder.coachNote")}
          value={p.coachNote?.text ?? ""}
          onCommit={(text) => setNote("coachNote", text)}
          autoFocus={coachNote && !p.coachNote}
        />
      ) : null}
      <Table data-testid="set-table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">{t("gym.programs.builder.set")}</TableHead>
            <TableHead>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    aria-label={t("gym.programs.builder.whatIsCounted")}
                  >
                    {countedWord(counted)}
                    <ChevronDownIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuRadioGroup
                    value={counted}
                    onValueChange={(value) => sets(p.sets.map((s) => countAs(s, value as Counted)))}
                  >
                    {COUNTED.map((c) => (
                      <DropdownMenuRadioItem key={c} value={c}>
                        {countedWord(c)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableHead>
            {extras.map((k) => (
              <TableHead key={k}>{columnWord(k)}</TableHead>
            ))}
            <TableHead className="w-10 text-right">
              {offer.length ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("gym.programs.builder.addAColumn")}
                    >
                      <PlusIcon aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {offer.map((o) => (
                      <DropdownMenuItem key={o.key} onSelect={() => setAdded([...added, o.key])}>
                        {o.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {p.sets.map((set, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a set is its place
            <TableRow key={i} data-testid="set-row">
              <TableCell className="text-muted-foreground tabular-nums">
                {p.byRound ? `R${i + 1}` : i + 1}
              </TableCell>
              <TableCell>
                <TypedCell
                  label={t("gym.programs.builder.setAmount", {
                    n: i + 1,
                    counted: countedWord(counted),
                  })}
                  value={amountText(set)}
                  onCommit={(text) => {
                    const change = readAmount(counted, text);
                    if (change) sets(fillDown(p.sets, i, change));
                    return Boolean(change);
                  }}
                />
              </TableCell>
              {extras.map((k) => (
                <TableCell key={k}>
                  <TypedCell
                    label={t("gym.programs.builder.setColumn", {
                      n: i + 1,
                      column: columnWord(k),
                    })}
                    value={String((set as unknown as Record<string, unknown>)[k] ?? "")}
                    onCommit={(text) => {
                      const words = text.trim();
                      if (k === "tempo") {
                        if (words && !/^[0-9X]{4}$/i.test(words)) return false;
                        sets(
                          fillDown(p.sets, i, {
                            tempo: words.toUpperCase() || undefined,
                          } as Partial<SetTarget>),
                        );
                        return true;
                      }
                      const n = Number(words);
                      if (words && (!Number.isFinite(n) || n <= 0)) return false;
                      sets(
                        fillDown(p.sets, i, { [k]: words ? n : undefined } as Partial<SetTarget>),
                      );
                      return true;
                    }}
                  />
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Button
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        onClick={() => sets(addSet(p.sets))}
      >
        <PlusIcon aria-hidden />
        {t("gym.programs.builder.set")}
      </Button>
    </div>
  );
}

/** What a set's counted column shows, as it is typed: `8`, `8–12`, `0:20`, `30`, `max`. */
function amountText(set: SetTarget): string {
  switch (set.kind) {
    case "reps":
      return set.repsMax ? `${set.reps}–${set.repsMax}` : String(set.reps);
    case "time":
    case "hold":
      return restText(set.seconds);
    case "distance":
      return String(set.metres);
    case "max":
      return t("gym.programs.max");
  }
}

/** A cell typed in: kept as typed until it leaves, then read, and put back when it cannot be. */
function TypedCell({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (text: string) => boolean;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    if (text === value) return;
    if (!onCommit(text)) setText(value);
  };
  return (
    <Input
      className="h-9 w-24 bg-background font-semibold tabular-nums"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setText(value);
      }}
    />
  );
}

/** A note of a card: one members see (an eye), one for coaches (a lock). */
function NoteLine({
  icon,
  label,
  value,
  onCommit,
  autoFocus,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onCommit: (text: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 self-stretch text-muted-foreground">
      {icon}
      <Input
        key={value}
        autoFocus={autoFocus}
        className="h-9 flex-1 border-transparent bg-transparent shadow-none"
        placeholder={label}
        aria-label={label}
        defaultValue={value}
        onBlur={(e) => e.target.value.trim() !== value && onCommit(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </div>
  );
}

// --- The warm-up -----------------------------------------------------------------------------------

function WarmupCard({
  warmup,
  warmups,
  lookup,
  onRemove,
}: {
  warmup: Warmup;
  warmups: readonly SavedWarmup[];
  lookup: Lookup;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const saved = warmup.saved ? warmups.find((w) => w.id === warmup.saved) : undefined;
  const content: WarmupContent = saved?.content ?? warmup;
  const exercises = content.exercises ?? [];
  return (
    <div
      className="flex flex-col gap-3 self-stretch rounded-xl bg-muted p-4 phone:p-3"
      data-testid="warmup"
      data-open={open || undefined}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
          <FlameIcon className="size-4" aria-hidden />
        </span>
        <Pressable
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5"
          press={{ onClick: () => setOpen(!open), "aria-expanded": open }}
        >
          <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
            {saved?.name ?? t("gym.programs.builder.warmup")}
            {saved ? (
              <LinkIcon className="size-3.5" aria-label={t("gym.programs.builder.savedWarmup")} />
            ) : null}
          </span>
          <span className="text-sm text-muted-foreground">
            {exercises.length === 1
              ? t("gym.programs.builder.oneExercise")
              : t("gym.programs.builder.nExercises", { n: exercises.length })}
          </span>
        </Pressable>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("gym.programs.builder.removeWarmup")}
          onClick={onRemove}
        >
          <MinusIcon aria-hidden />
        </Button>
      </div>
      {open ? (
        <ul className="flex flex-col gap-2 pl-13 phone:pl-0">
          {content.text ? <li className="text-sm text-muted-foreground">{content.text}</li> : null}
          {exercises.map((x, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an exercise is its place
            <li key={i} className="flex gap-2 text-base text-foreground">
              {lookup.exercise(x.exercise)?.name ?? ""}
              <span className="text-muted-foreground tabular-nums">{cardSummary(x).text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- Adding: the search where the card goes, and the picker ---------------------------------------

function useFound(programs: SessionHooks, query: string): ExerciseInfo[] {
  const found = programs.useBank(query);
  return (found.data?.items ?? []).map(exerciseInfo);
}

function ExerciseSearch({
  programs,
  progressions,
  onPick,
  onPickProgression,
  onPicker,
  onClose,
}: {
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  onPick: (exercise: ExerciseInfo) => void;
  onPickProgression?: (progression: ProgressionInfo) => void;
  onPicker?: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const add = programs.useAddToBank();
  const q = query.trim().toLowerCase();
  const exercises = useFound(programs, query).slice(0, 8);
  const ladders =
    onPickProgression && q
      ? progressions.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 4)
      : [];
  const exact = exercises.some((e) => e.name.toLowerCase() === q);
  const create = async () => {
    const made = await add.mutateAsync(query);
    onPick({ id: made.id, name: made.name, facts: "", type: null, measure: null });
  };
  return (
    <div className="flex flex-col gap-2 self-stretch" data-testid="exercise-search">
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          className="h-11 flex-1"
          aria-label={t("gym.programs.builder.searchExercises")}
          placeholder={t("gym.programs.builder.searchExercises")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "Enter") {
              const first = exercises[0];
              if (first) onPick(first);
              else if (q) void create();
            }
          }}
        />
        {onPicker ? (
          <Button variant="outline" onClick={onPicker}>
            {t("gym.programs.builder.browse")}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onClose}>
          {t("gym.programs.cancel")}
        </Button>
      </div>
      {q ? (
        <div
          className="flex flex-col gap-1 self-stretch rounded-lg border border-border bg-background p-2 shadow-sm"
          role="listbox"
          aria-label={t("gym.programs.builder.searchExercises")}
        >
          {ladders.map((p) => (
            <ResultRow
              key={p.id}
              name={p.name}
              facts=""
              bars={p.levels.length}
              onPick={() => onPickProgression?.(p)}
            />
          ))}
          {exercises.map((e) => (
            <ResultRow key={e.id} name={e.name} facts={e.facts} onPick={() => onPick(e)} />
          ))}
          {!exact ? (
            <Pressable
              className="flex min-h-11 items-center gap-3 rounded-md px-2 py-1 hover:bg-muted"
              press={{ onClick: () => void create(), role: "option", disabled: add.isPending }}
            >
              <span className="grid size-9 place-items-center rounded-full border border-border">
                <PlusIcon className="size-4" aria-hidden />
              </span>
              <span className="text-base font-semibold text-foreground">
                {t("gym.programs.builder.newExerciseNamed", { name: query.trim() })}
              </span>
            </Pressable>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ResultRow({
  name,
  facts,
  bars,
  onPick,
}: {
  name: string;
  facts: string;
  bars?: number;
  onPick: () => void;
}) {
  return (
    <Pressable
      className="group flex min-h-11 items-center gap-3 rounded-md px-2 py-1 hover:bg-muted"
      press={{ onClick: onPick, role: "option", "aria-label": name }}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border">
        <PlayIcon className="size-3.5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col items-start gap-0.5">
        <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
          {name}
          {bars !== undefined ? <LinkIcon className="size-3.5" aria-hidden /> : null}
        </span>
        {facts ? <span className="text-sm text-muted-foreground">{facts}</span> : null}
        {bars !== undefined ? <LevelBars count={bars} solid wide={false} /> : null}
      </span>
    </Pressable>
  );
}

type Chosen = { key: string; name: string; item: Item };

/** The full picker: search, filter by kind, tick several, add them all. */
function ExercisePicker({
  programs,
  progressions,
  layout,
  open,
  onOpenChange,
  onAdd,
}: {
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  layout: Layout;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (chosen: Chosen[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const add = programs.useAddToBank();
  const exercises = useFound(programs, query);
  const q = query.trim().toLowerCase();
  const types = [...new Set(exercises.map((e) => e.type).filter(isTrainingType))];
  const shown = exercises.filter((e) => filter === "all" || e.type === filter);
  const ladders =
    filter === "all" || filter === "progressions"
      ? progressions.filter((p) => !q || p.name.toLowerCase().includes(q))
      : [];
  const toggle = (c: Chosen) =>
    setChosen((was) =>
      was.some((x) => x.key === c.key) ? was.filter((x) => x.key !== c.key) : [...was, c],
    );
  const row = (c: Chosen, facts: string, bars?: number) => (
    <div key={c.key} className="flex min-h-14 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-border">
        <PlayIcon className="size-3.5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
          {c.name}
          {bars !== undefined ? <LinkIcon className="size-3.5" aria-hidden /> : null}
        </span>
        {facts ? <span className="text-sm text-muted-foreground">{facts}</span> : null}
        {bars !== undefined ? <LevelBars count={bars} solid wide={false} /> : null}
      </span>
      <Checkbox
        aria-label={c.name}
        checked={chosen.some((x) => x.key === c.key)}
        onCheckedChange={() => toggle(c)}
      />
    </div>
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setChosen([]);
          setQuery("");
        }
        onOpenChange(o);
      }}
    >
      <DialogContent
        className="flex max-h-[90vh] flex-col sm:max-w-xl"
        data-testid="exercise-picker"
      >
        <DialogHeader>
          <DialogTitle>{t("gym.programs.builder.addExercises")}</DialogTitle>
        </DialogHeader>
        <Input
          aria-label={t("gym.programs.builder.searchExercises")}
          placeholder={t("gym.programs.builder.searchExercises")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ToggleGroup
          type="single"
          variant="outline"
          className="flex-wrap"
          value={filter}
          onValueChange={(v) => v && setFilter(v)}
          aria-label={t("gym.programs.builder.show")}
        >
          <ToggleGroupItem value="all">{t("gym.programs.builder.all")}</ToggleGroupItem>
          <ToggleGroupItem value="progressions">
            {t("gym.programs.builder.progressions")}
          </ToggleGroupItem>
          {types.map((type) => (
            <ToggleGroupItem key={type} value={type}>
              {typeLabel(type)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {ladders.map((p) =>
            row({ key: `p:${p.id}`, name: p.name, item: progressionCard(p) }, "", p.levels.length),
          )}
          {filter !== "progressions"
            ? shown.map((e) => row({ key: e.id, name: e.name, item: cardFor(layout, e) }, e.facts))
            : null}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={!q || add.isPending}
            onClick={async () => {
              const made = await add.mutateAsync(query);
              const e = { id: made.id, name: made.name, facts: "", type: null, measure: null };
              toggle({ key: e.id, name: e.name, item: cardFor(layout, e) });
            }}
          >
            {t("gym.programs.builder.newExercise")}
          </Button>
          <Button
            disabled={!chosen.length}
            onClick={() => {
              onAdd(chosen);
              setChosen([]);
              setQuery("");
            }}
          >
            {t("gym.programs.builder.addN", { n: chosen.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
