// The class program builder's session (stage 93 step 21, ADR 1300; the mock-ups under "Class
// builder": the-session, a-card-open-its-column-menu, a-card-s-menu, block-its-kinds,
// adding-in-place, nothing-matches-create, the-picker, the-warm-up-folded and -open,
// an-empty-session). One session's warm-up, blocks and cards: a card shows its whole set table,
// never a summary to open (the owner, 2026-12-16); a library progression is tinted, linked and
// shows its levels, a program's own is outlined; "+ Add exercise" searches where the card will go,
// with the full picker a tap away; "+ Block" offers each kind. It holds no rules: every change is
// one of the pack client's pure functions over the session, handed up with the words that name it
// for undo, and the host's schema says what a layout may hold.

import {
  addBlock,
  addSet,
  areaLabel,
  BLOCK_STARTS,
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
  copyOfProgression,
  countAs,
  exercisesIn,
  fillDown,
  formatLimits,
  freeLevel,
  type Item,
  isBodyArea,
  isTrainingType,
  KEPT_AS_LEFT,
  type LadderLevel,
  type Layout,
  type LevelWritten,
  ladderExercises,
  ladderMode,
  ladderOf,
  ladderWith,
  lastUsedSets,
  levelExercises,
  levelNames,
  levelRx,
  levelSets,
  libraryState,
  MAX_BLOCK_ITEMS,
  MAX_CARD_LEVELS,
  MAX_SETS,
  MAX_WARMUP_EXERCISES,
  newPrescription,
  type Prescription,
  type ProgramsHooks,
  pickerKey,
  readSetText,
  relettered,
  replacement,
  restText,
  roundsOf,
  rxAfter,
  type Session,
  type SetTarget,
  savedToLibrary,
  type TableColumn,
  typeLabel,
  type Warmup,
  type WarmupContent,
  withItemRest,
  withLevelExercise,
  withLevelRx,
  withLevelSets,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import {
  ActivityIcon,
  ArrowUpIcon,
  BarChart2Icon,
  BookmarkIcon,
  ChevronDownIcon,
  DumbbellIcon,
  EllipsisIcon,
  EyeIcon,
  FlagIcon,
  FlameIcon,
  InfinityIcon,
  LibraryIcon,
  LinkIcon,
  LockIcon,
  MinusIcon,
  PlayIcon,
  PlusIcon,
  QuoteIcon,
  RotateCwIcon,
  TimerIcon,
  TrendingUpIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import {
  createContext,
  Fragment,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Kbd } from "../ui-kbd/kbd.tsx";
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
import { paletteWords } from "./add-palette.tsx";
import type { Dragged, DropTarget } from "./class-reorder.tsx";
import { PaletteBox, type PaletteResult } from "./palette-box.tsx";

// --- What the session reads ------------------------------------------------------------------------

/** An exercise of the bank as the builder shows it: its name and `Strength · Shoulders`. */
export interface ExerciseInfo {
  id: string;
  name: string;
  facts: string;
  type: string | null;
  measure: string | null;
}

/** A progression of the library: its name and its levels, level 1 first. */
export interface ProgressionInfo {
  id: string;
  name: string;
  levels: LadderLevel[];
}

/** What the session writes beyond the program: the library's progressions and saved warm-ups. */
export interface LibraryActions {
  /** A progression made or changed in the library (`x.programs.progressionWrite`): its id. */
  writeProgression: (input: {
    id?: string;
    name: string;
    levels: LevelWritten[];
  }) => Promise<string>;
  /** A warm-up saved to reuse: its id. */
  saveWarmup: (name: string, content: WarmupContent) => Promise<string>;
}

/** What a card deep in the session reads and calls, given once by the session. */
interface Services {
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  lookup: Lookup;
  library: LibraryActions;
  /** A new card's item for an exercise: its last-used sets, here or in the gym's programs. */
  cardOf: (exercise: ExerciseInfo) => Item;
  /** Sets carry kilograms: a person's program. A class's never do (ADR 1300). */
  loads: boolean;
  /** What a person did at an exercise, beside what is planned (a client's program). */
  did?: DidBeside | undefined;
}
type DidBeside = (
  exercise: string,
  planned: Prescription | null,
) => { words: string; off: boolean } | null;
const ServicesContext = createContext<Services | null>(null);
function useServices(): Services {
  const found = useContext(ServicesContext);
  if (!found) throw new Error("A session's card is drawn inside SessionBody");
  return found;
}

/**
 * Where the builder opens and what it has open when it does: what each mock-up of the class builder
 * draws. The app gives none, so the builder opens at week 1, session 1, with nothing open; every
 * field only sets where a part starts.
 */
export interface ClassBuilderShown {
  place?: { week: number; session: number };
  mode?: "session" | "reorder" | "whole";
  /** The undo stack's last change and redo's next, by the words they are named by. */
  undo?: string;
  redo?: string;
  /** The bar a change raises, with its Undo (A session deleted). */
  toast?: string;
  /** Undo's tooltip shown (the pointer over it). */
  undoTip?: boolean;
  /** The ⋯ menu (versions) open. */
  versions?: boolean;
  publishing?: boolean;
  /** A phase run's menu open (an index of `layout.phases`), or the phase picker for weeks. */
  phaseMenu?: number;
  picking?: { from: number; to: number; phase?: string };
  /** The phase the picker has open in its editor. */
  phaseEditing?: string;
  /** A session pill's menu open, or a pill being named (its index). */
  pillMenu?: number;
  naming?: number;
  /** A drag held: what is dragged, where the pointer is, and what springs open under it. */
  drag?: {
    dragged: Dragged;
    point: { x: number; y: number };
    springing?: DropTarget;
  };
  /** The card (`block-item`) whose ⋯ menu or counted column's menu is open. */
  cardMenu?: string;
  columnMenu?: string;
  /** "+ Add exercise" searching where the card goes, with what is typed. */
  adding?: AddTo;
  query?: string;
  /** The full picker open. */
  picker?: AddTo;
  /** "+ Block" open, with this kind's tooltip shown. */
  kinds?: boolean;
  /** The Add box open, with this typed in it (stage 100). */
  palette?: string;
  kindTip?: BlockKind;
  warmupOpen?: boolean;
  /** The whole program open at one session across the weeks (its number, from 1). */
  across?: number;
}
const ShownContext = createContext<ClassBuilderShown>({});
/** What the builder opens with: `ClassBuilderShown`, given around it. */
export const ClassBuilderShownProvider = ShownContext.Provider;
export function useShown(): ClassBuilderShown {
  return useContext(ShownContext);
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

/** A session with one card made several, in its place. */
function withItems(session: Session, at: CardAt, items: readonly Item[]): Session {
  return relettered({
    ...session,
    blocks: session.blocks.map((b, i) =>
      i === at.block
        ? { ...b, items: b.items.flatMap((x, j) => (j === at.item ? items : [x])) }
        : b,
    ),
  });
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

/** A card added where it was searched for, or put in place of the card it replaces, with its sets. */
export function withCard(session: Session, to: AddTo, item: Item): Session {
  if ("replace" in to) {
    const old = session.blocks[to.replace.block]?.items[to.replace.item];
    return relettered(withItem(session, to.replace, old ? replacement(old, item) : item));
  }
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

/**
 * A card for an exercise: its last-used sets in this program, else in the gym's other programs
 * (`others`, the most recently changed first), else a new prescription's.
 */
export function cardFor(
  layout: Layout,
  exercise: ExerciseInfo,
  others: readonly Layout[] = [],
): Item {
  const sets =
    lastUsedSets(layout, exercise.id, others) ??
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
  others,
  library,
  onSession,
  onLongPress,
  empty,
  gaps,
  blockTools,
  single = false,
  loads = false,
  did,
}: {
  session: Session;
  layout: Layout;
  phone: boolean;
  lookup: Lookup;
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  warmups: readonly SavedWarmup[];
  /** The gym's other programs' layouts, the most recently changed first (a new card's sets). */
  others: readonly Layout[];
  library: LibraryActions;
  /** A change of the session, with the words undo names it by. */
  onSession: (next: Session, label: string) => void;
  /** A long press on a card (a phone): the reorder view. */
  onLongPress: () => void;
  /** What an empty session offers beside "+ Block" (Copy a session, or a new program's). */
  empty: ReactNode;
  /**
   * The places to add, before, between and after the blocks (stage 100): each opens its owner's
   * Add box, which takes the place of "+ Block". Without them the session ends in "+ Block".
   */
  gaps?: SessionGaps | undefined;
  /** What a block's row offers beside its name: Undo on one just added, Save to library, Remove. */
  blockTools?: BlockTools | undefined;
  /** It is one block (the library's): once there is one, no other is offered. */
  single?: boolean;
  /** Sets carry kilograms (a client's and an online program's, stage 101). */
  loads?: boolean | undefined;
  /** What a person did at an exercise (a client's program, stage 101). */
  did?: DidBeside | undefined;
}) {
  const start = useShown();
  const [coachNotes, setCoachNotes] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState<AddTo | null>(start.adding ?? null);
  const [picker, setPicker] = useState<AddTo | null>(start.picker ?? null);
  const [kinds, setKinds] = useState(start.kinds ?? false);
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
      onPick={(e) => pick(to, cardFor(layout, e, others), e.name)}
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
  const services: Services = {
    programs,
    progressions,
    lookup,
    library,
    cardOf: (e) => cardFor(layout, e, others),
    loads,
    did,
  };

  return (
    <ServicesContext value={services}>
      <div className="flex flex-col gap-4 self-stretch" data-testid="class-session">
        {session.warmup ? (
          <WarmupCard
            warmup={session.warmup}
            warmups={warmups}
            onChange={(warmup, label) => onSession({ ...session, warmup }, label)}
            onRemove={() => {
              const { warmup: _gone, ...rest } = session;
              onSession(rest, t("gym.programs.builder.warmupRemoved"));
            }}
          />
        ) : null}
        {gaps ? <GapRow gaps={gaps} at={0} session={session} /> : null}
        {session.blocks.map((block, b) => {
          const rounds = roundsOf(block);
          const together = block.items.length > 1;
          return (
            <Fragment
              // biome-ignore lint/suspicious/noArrayIndexKey: a block is its place, its letter
              key={b}
            >
              <section
                data-block={b}
                className="flex scroll-mt-88 flex-col gap-3 self-stretch rounded-lg data-lit:ring-2 data-lit:ring-primary data-lit:ring-offset-8 data-lit:ring-offset-background"
                data-cos="part:programs.block"
                data-letter={block.label}
                data-lit={blockTools?.lit?.includes(b) || undefined}
              >
                <BlockHeader
                  block={block}
                  onChange={(next, label) => onSession(withBlock(session, b, next), label)}
                  tools={blockTools}
                  index={b}
                  name={
                    block.name ||
                    (block.items[0] ? itemName(block.items[0], lookup) : "") ||
                    t("gym.programs.palette.blockLetter", { letter: block.label })
                  }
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
                        at={key}
                        item={item}
                        rounds={rounds}
                        coachNote={coachNotes.has(key)}
                        onCoachNote={() => setCoachNotes((was) => new Set(was).add(key))}
                        longPress={longPress}
                        onChange={(next, label) => onSession(withItem(session, at, next), label)}
                        room={MAX_BLOCK_ITEMS - block.items.length}
                        onSaved={(items, label) => onSession(withItems(session, at, items), label)}
                        onRemove={() =>
                          onSession(
                            withoutItem(session, at),
                            changeWords.removed(itemName(item, lookup)),
                          )
                        }
                        onDuplicate={
                          block.items.length < MAX_BLOCK_ITEMS &&
                          (() =>
                            onSession(
                              withCopy(session, at),
                              changeWords.added(itemName(item, lookup)),
                            ))
                        }
                        onReplace={() => searchFor({ replace: at })}
                        replacing={isAdding({ replace: at }) ? search({ replace: at }) : null}
                        onAddLevel={(exercise) => {
                          if (item.kind !== "levels") return;
                          const card = cardFor(layout, exercise, others);
                          const first = card.kind === "all" ? card.exercises[0] : undefined;
                          if (!first) return;
                          onSession(
                            withItem(session, at, {
                              ...item,
                              levels: [
                                ...item.levels,
                                {
                                  mode: "one" as const,
                                  level: freeLevel(item.levels),
                                  exercise: first,
                                },
                              ].sort((a, b) => a.level - b.level),
                            }),
                            changeWords.added(exercise.name),
                          );
                        }}
                      />
                    );
                  })}
                </div>
                {block.items.length >= MAX_BLOCK_ITEMS ? null : isAdding({ block: b }) ? (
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
              {gaps ? <GapRow gaps={gaps} at={b + 1} session={session} /> : null}
            </Fragment>
          );
        })}
        {adding && "block" in adding && adding.block === "new" ? (
          search(adding)
        ) : gaps ? (
          session.blocks.length === 0 ? (
            <div className="flex flex-wrap items-center gap-2 self-stretch">{empty}</div>
          ) : null
        ) : single && session.blocks.length > 0 ? null : (
          <div className="flex flex-wrap items-center gap-2 self-stretch">
            {blockMenu}
            {session.blocks.length === 0 ? empty : null}
          </div>
        )}
        {picker !== null ? (
          <ExercisePicker
            programs={programs}
            progressions={progressions}
            cardOf={services.cardOf}
            recent={exercisesIn(layout)
              .map((id) => lookup.exercise(id))
              .filter((e): e is ExerciseInfo => Boolean(e))}
            onAdd={(item, name, more) => {
              // The block the last one joined can be gone (an undo while the box stays open) or full: the
              // next one starts a block of its own.
              const gone =
                "block" in picker &&
                typeof picker.block === "number" &&
                (session.blocks[picker.block]?.items.length ?? MAX_BLOCK_ITEMS) >= MAX_BLOCK_ITEMS;
              const to: AddTo = gone ? { block: "new" } : picker;
              const next = withCard(session, to, item);
              onSession(next, changeWords.added(name));
              if (!more) setPicker(null);
              // The next one joins the block this one went into.
              else if ("replace" in to) setPicker({ block: to.replace.block });
              else if (to.block === "new") setPicker({ block: next.blocks.length - 1 });
            }}
            onClose={() => setPicker(null)}
          />
        ) : null}
      </div>
    </ServicesContext>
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
      clear();
      // A press on a field or on what opens a menu (⋯, the clock) is that control's.
      if ((e.target as HTMLElement).closest("input, [aria-haspopup]")) return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(onLong, 500);
      // Let go anywhere (a menu opened over the card takes the release): no long press.
      window.addEventListener("pointerup", clear, { once: true });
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

/** The places to add in a session, and which of them the next add goes to. */
export interface SessionGaps {
  /** Where the next add goes: before the block at this place. Null: nowhere yet. */
  at: number | null;
  /** Whether the Add box is open. */
  adding: boolean;
  /** The keys that open the Add box, shown on the place the next add goes to. */
  keys: string;
  onOpen: (at: number) => void;
}

/** What a block's row offers beside its name. */
export interface BlockTools {
  /** The blocks just added, shown lit for a moment. */
  lit?: readonly number[];
  /** Takes out what one add put in, when this block is the first of it. */
  undo?: (block: number) => (() => void) | null;
  /** Saves the block to the library. */
  onSave?: (block: number) => void;
  /**
   * What a block that came from the library says beside its name: "Library", or once it is
   * written over "Changed for Nina". Left out, no block says where it came from.
   */
  libraryWords?: (state: "library" | "changed") => string;
  onRemove?: (block: number) => void;
}

/** One place to add: a line across the session with Add in its middle. */
function GapRow({ gaps, at, session }: { gaps: SessionGaps; at: number; session: Session }) {
  const here = gaps.at === at;
  const before = session.blocks[at - 1]?.label;
  return (
    <div
      data-gap={at}
      data-here={here || undefined}
      className={cn(
        "flex scroll-mt-88 items-center gap-3 self-stretch before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border",
        here && "before:h-0.5 before:bg-foreground after:h-0.5 after:bg-foreground",
      )}
    >
      <Button
        variant="outline"
        size="sm"
        className={cn("max-md:h-11", here && "border-foreground")}
        aria-label={
          session.blocks.length === 0
            ? t("gym.programs.palette.add")
            : at === 0
              ? t("gym.programs.palette.addBefore", { letter: session.blocks[0]?.label ?? "A" })
              : t("gym.programs.palette.addAfter", { letter: before ?? "" })
        }
        onClick={() => gaps.onOpen(at)}
      >
        <PlusIcon aria-hidden />
        {t("gym.programs.palette.add")}
        {here && !gaps.adding ? <Kbd className="max-md:hidden">{gaps.keys}</Kbd> : null}
      </Button>
    </div>
  );
}

function BlockHeader({
  block,
  onChange,
  tools,
  index = 0,
  name = "",
}: {
  block: Block;
  onChange: (next: Block, label: string) => void;
  tools?: BlockTools | undefined;
  /** The block's place in its session. */
  index?: number;
  /** What the block is called where its buttons name it. */
  name?: string;
}) {
  const [naming, setNaming] = useState(false);
  const facts = blockFacts(block);
  const format = block.format;
  const origin = libraryState(block);
  const undo = tools?.undo?.(index) ?? null;
  const empty = block.items.length === 0;
  return (
    // One line at any width: the name and the block's facts give way (each opens in full on a
    // press), the letter and the tools never do.
    <div className="flex items-center gap-x-3 self-stretch max-md:gap-x-2">
      <span className="shrink-0 text-lg leading-6 font-bold text-foreground">{block.label}</span>
      {naming ? (
        <Input
          autoFocus
          className="h-8 w-60 min-w-0 shrink phone:h-11"
          maxLength={60}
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
          className="min-w-0 truncate text-base leading-6 font-semibold text-foreground phone:-my-2.5 phone:min-w-11 phone:py-2.5"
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
      {origin && tools?.libraryWords ? (
        <Badge
          variant="outline"
          className="shrink-0 gap-1 font-normal text-muted-foreground max-md:hidden"
          data-cos="part:programs.block.library"
          data-state={origin}
        >
          <LibraryIcon aria-hidden className="size-3" />
          {tools.libraryWords(origin)}
        </Badge>
      ) : null}
      {format ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto min-w-0 shrink text-muted-foreground max-md:h-11 max-md:px-1"
            >
              <span className="truncate">{facts}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-64 flex-col gap-2">
            {FORMAT_FIELDS[format.kind].map((key) => (
              <FormatField
                key={key}
                field={key}
                limits={formatLimits(format.kind, key)}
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
        <span className="ml-auto min-w-0 truncate text-sm text-muted-foreground">{facts}</span>
      ) : null}
      {tools ? (
        <div className={cn("flex shrink-0 items-center gap-1", !format && !facts && "ml-auto")}>
          {undo ? (
            <Button
              data-undo
              variant="outline"
              size="sm"
              className="max-md:size-11"
              aria-label={t("gym.programs.palette.undoAdding", { name })}
              onClick={undo}
            >
              <Undo2Icon aria-hidden />
              <span className="max-md:sr-only">{t("gym.programs.builder.undo")}</span>
            </Button>
          ) : tools.onSave ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground max-md:hidden"
              aria-label={t("gym.programs.library.saveNamed", { name })}
              disabled={empty}
              onClick={() => tools.onSave?.(index)}
            >
              <BookmarkIcon aria-hidden />
              {t("gym.programs.library.save")}
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground max-md:size-11"
                aria-label={t("gym.programs.palette.moreFor", { name })}
              >
                <EllipsisIcon aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" data-cos="part:programs.block.menu">
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>{t("gym.programs.palette.kind")}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent data-cos="part:programs.block.kinds">
                  {blockKinds().map((k) => {
                    const Icon = KIND_ICONS[k.kind];
                    return (
                      <DropdownMenuItem
                        key={k.kind}
                        onSelect={() => {
                          const next = {
                            ...block,
                            format: JSON.parse(JSON.stringify(BLOCK_STARTS[k.kind])) as BlockFormat,
                          };
                          onChange(
                            next,
                            changeWords.value(block.label, facts || "", blockFacts(next)),
                          );
                        }}
                      >
                        <Icon aria-hidden />
                        {k.name}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {tools.onSave ? (
                <DropdownMenuItem
                  className="md:hidden"
                  disabled={empty}
                  onSelect={() => tools.onSave?.(index)}
                >
                  {t("gym.programs.library.save")}
                </DropdownMenuItem>
              ) : null}
              {tools.onRemove ? (
                <DropdownMenuItem variant="destructive" onSelect={() => tools.onRemove?.(index)}>
                  {t("gym.programs.palette.remove")}
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </div>
  );
}

/** One number of a block's settings: its label, and the number typed in, or why it cannot be. */
function FormatField({
  field,
  value,
  limits: { min, max, optional },
  onChange,
}: {
  field: string;
  value: number | undefined;
  limits: ReturnType<typeof formatLimits>;
  onChange: (value: number | undefined) => void;
}) {
  const label = t(`gym.programs.builder.format.${field}`);
  const [text, setText] = useState(String(value ?? ""));
  const whyId = useId();
  const typed = text.trim();
  const n = typed ? Number(typed) : undefined;
  const taken = n === undefined ? optional : Number.isInteger(n) && n >= min && n <= max;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Input
          className="h-8 w-20 text-right tabular-nums phone:h-11"
          inputMode="numeric"
          aria-label={label}
          aria-invalid={taken ? undefined : true}
          aria-describedby={taken ? undefined : whyId}
          value={text}
          // Said as it is typed: a press outside closes these settings.
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => taken && n !== value && onChange(n)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && taken) e.currentTarget.blur();
          }}
        />
      </div>
      {taken ? null : (
        <FieldError id={whyId} className="text-xs">
          {t("gym.programs.builder.use.format", { min, max })}
        </FieldError>
      )}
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
  const tip = useShown().kindTip;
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
              <Tooltip key={k.kind} defaultOpen={tip === k.kind}>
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
  defaultOpen,
  item,
  rounds,
  onChange,
  onCoachNote,
  onRemove,
  onDuplicate,
  onReplace,
  onSaveToLibrary,
  name,
}: {
  defaultOpen?: boolean;
  item: Item;
  rounds: number | null;
  onChange: (next: Item, label: string) => void;
  onCoachNote: () => void;
  onRemove: () => void;
  /** False: its block is full. */
  onDuplicate: false | (() => void);
  onReplace: () => void;
  onSaveToLibrary: () => void;
  name: string;
}) {
  const p = prescriptionOf(item);
  const update = (next: Prescription, label: string) =>
    item.kind === "all" &&
    onChange({ ...item, exercises: [next, ...item.exercises.slice(1)] }, label);
  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0 max-md:size-11"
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
                // One set a round, and a card holds no more sets than this.
                disabled={!p.byRound && rounds > MAX_SETS}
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
        {item.kind === "levels" ? (
          <>
            <DropdownMenuItem disabled={item.levels.length < 2} onSelect={onSaveToLibrary}>
              {t("gym.programs.builder.saveToLibrary")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={onReplace}>
          {t("gym.programs.builder.replaceExercise")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!onDuplicate} onSelect={() => onDuplicate && onDuplicate()}>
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

/** The rest under a card's name, as its clock: tapped, a stepper of 15 seconds. */
function RestClock({
  rest,
  onRest,
}: {
  rest: number | undefined;
  onRest: (seconds: number | null) => void;
}) {
  const now = rest ?? 0;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className="relative -ml-2 gap-2 font-normal text-muted-foreground phone:after:absolute phone:after:inset-x-0 phone:after:-inset-y-2.5"
          aria-label={
            rest
              ? t("gym.programs.builder.restOf", { rest: restText(rest) })
              : t("gym.programs.rest")
          }
          data-testid="rest-clock"
        >
          <TimerIcon className="size-3.5" aria-hidden />
          {rest ? restText(rest) : t("gym.programs.rest")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-auto items-center gap-1 p-1">
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-md:size-11"
          aria-label={t("gym.programs.builder.lessRest")}
          disabled={now <= 0}
          onClick={() => onRest(now - 15 > 0 ? now - 15 : null)}
        >
          <MinusIcon aria-hidden />
        </Button>
        <span className="w-12 text-center text-sm tabular-nums" data-testid="rest">
          {restText(now)}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="max-md:size-11"
          aria-label={t("gym.programs.builder.moreRest")}
          onClick={() => onRest(now + 15)}
        >
          <PlusIcon aria-hidden />
        </Button>
      </PopoverContent>
    </Popover>
  );
}

/** The rest a card's clock shows: its first set's, or its first level's. */
function restOfItem(item: Item, lookup: Lookup): number | undefined {
  if (item.kind === "all") return item.exercises[0]?.sets[0]?.rest;
  const first = item.levels[0];
  if (!first) return undefined;
  const rung =
    item.kind === "progression"
      ? lookup.progression(item.progression)?.levels[first.level - 1]
      : undefined;
  return levelSets(item, first.level, rung && ladderExercises(rung)[0])[0]?.rest;
}

function CardView({
  at,
  item,
  rounds,
  coachNote,
  onCoachNote,
  longPress,
  onChange,
  room,
  onSaved,
  onRemove,
  onDuplicate,
  onReplace,
  replacing,
  onAddLevel,
}: {
  /** Its place in the session (`block-item`). */
  at?: string;
  item: Item;
  rounds: number | null;
  coachNote: boolean;
  onCoachNote: () => void;
  longPress: ReturnType<typeof useLongPress>;
  onChange: (next: Item, label: string) => void;
  /** How many more cards its block holds. */
  room: number;
  /** Its progression saved to the library: the cards that take its place. */
  onSaved: (items: Item[], label: string) => void;
  onRemove: () => void;
  /** False: its block is full. */
  onDuplicate: false | (() => void);
  onReplace: () => void;
  replacing: ReactNode;
  onAddLevel: (exercise: ExerciseInfo) => void;
}) {
  const { lookup, programs, progressions, library: libraryActions, did } = useServices();
  const start = useShown();
  const [addingLevel, setAddingLevel] = useState(false);
  const [saving, setSaving] = useState(false);
  const name = itemName(item, lookup);
  const library = item.kind === "progression";
  const own = item.kind === "levels";
  const p = prescriptionOf(item);
  const summary = p ? cardSummary(p, rounds !== null) : null;
  const rest = restOfItem(item, lookup);
  const beside = p && did ? did(p.exercise, p) : null;
  if (replacing) return <>{replacing}</>;
  return (
    <div
      className={cn(
        "group flex flex-col gap-3 self-stretch rounded-xl p-4 phone:p-3",
        library ? "bg-kind-indigo/10" : "bg-muted",
      )}
      data-testid="class-card"
      data-label={item.label}
      {...longPress}
    >
      <div className="flex items-start gap-3 self-stretch">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background text-sm font-semibold text-foreground">
          {item.label}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <span className="flex items-center gap-1.5 text-base leading-6 font-semibold text-foreground">
            {name}
            {library ? (
              <LinkIcon
                className="size-3.5"
                aria-label={t("gym.programs.builder.fromTheLibrary")}
              />
            ) : null}
          </span>
          <RestClock
            rest={rest}
            onRest={(seconds) =>
              onChange(
                withItemRest(item, seconds),
                t("gym.programs.builder.restChanged", { name, rest: restText(seconds ?? 0) }),
              )
            }
          />
          {library || own ? <LevelBars count={item.levels.length} solid={library} wide /> : null}
          {beside ? (
            <span
              className={cn(
                "text-sm tabular-nums",
                beside.off ? "font-medium text-foreground" : "text-muted-foreground",
              )}
              data-cos="part:programs.card.did"
            >
              {beside.words}
            </span>
          ) : null}
        </div>
        <CardMenu
          defaultOpen={at !== undefined && start.cardMenu === at}
          item={item}
          rounds={rounds}
          name={name}
          onChange={onChange}
          onCoachNote={onCoachNote}
          onRemove={onRemove}
          onDuplicate={onDuplicate}
          onReplace={onReplace}
          onSaveToLibrary={() => setSaving(true)}
        />
      </div>
      {p && item.kind === "all" ? (
        <OpenCard
          columnMenu={at !== undefined && start.columnMenu === at}
          p={p}
          name={name}
          rounds={rounds}
          coachNote={coachNote}
          onChange={(next, label) =>
            onChange({ ...item, exercises: [next, ...item.exercises.slice(1)] }, label)
          }
        />
      ) : p && summary ? (
        <span className="text-2xl leading-8 font-semibold tabular-nums text-foreground">
          {summary.text}
        </span>
      ) : null}
      {library || own ? (
        <LevelTable item={item} name={name} inRounds={rounds !== null} onChange={onChange} />
      ) : null}
      {item.kind === "levels" && item.levels.length < MAX_CARD_LEVELS ? (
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
            className="self-start text-muted-foreground max-md:h-11"
            onClick={() => setAddingLevel(true)}
          >
            <PlusIcon aria-hidden />
            {t("gym.programs.builder.level")}
          </Button>
        )
      ) : null}
      {own ? (
        <NameDialog
          open={saving}
          onOpenChange={setSaving}
          title={t("gym.programs.builder.saveToLibrary")}
          initial={name}
          taken={(typed) =>
            progressions.some((x) => x.name.trim().toLowerCase() === typed.trim().toLowerCase())
              ? t("gym.programs.builder.progressionNameTaken", { name: typed.trim() })
              : null
          }
          onSave={async (typed) => {
            // Said before the library is written: what everyone does beside the levels needs a card.
            if (savedToLibrary(item, "").length > 1 + room)
              throw new Error(t("gym.programs.builder.most.exercises", { max: MAX_BLOCK_ITEMS }));
            const id = await libraryActions.writeProgression({
              name: typed.trim(),
              levels: ladderOf(item),
            });
            onSaved(
              savedToLibrary(item, id),
              t("gym.programs.builder.savedToLibrary", { name: typed.trim() }),
            );
          }}
        />
      ) : null}
    </div>
  );
}

/** A name asked for before something is saved for reuse: a progression, a warm-up. */
function NameDialog({
  open,
  onOpenChange,
  title,
  initial,
  taken,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initial: string;
  /** Why the name cannot be used, or null. */
  taken?: (name: string) => string | null;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (open) {
      setName(initial);
      setProblem(null);
    }
  }, [open, initial]);
  const save = async () => {
    const typed = name.trim();
    const why = taken?.(typed) ?? null;
    if (why) {
      setProblem(why);
      return;
    }
    setPending(true);
    try {
      await onSave(typed);
      onOpenChange(false);
    } catch (error) {
      setProblem((error as { message?: string }).message ?? t("gym.programs.builder.notSaved"));
    } finally {
      setPending(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="name-dialog">
        <Form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Field
            need="required"
            missing={t("gym.programs.nameNeeded")}
            data-invalid={problem ? true : undefined}
          >
            <FieldLabel htmlFor="save-name">{t("gym.programs.name")}</FieldLabel>
            <Input
              id="save-name"
              autoFocus
              value={name}
              aria-invalid={problem ? true : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setProblem(null);
              }}
            />
            {problem ? <FieldError>{problem}</FieldError> : null}
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {t("gym.programs.save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A progression's levels: its number, its exercise and its sets. The program sets each level's
 * sets (tap them: the set table); a level's exercise is changed in place. On a library
 * progression that is the library's, so the coach chooses: change it in the library (every
 * program that uses it), or make a copy for this program (decision 51).
 */
function LevelTable({
  item,
  name,
  inRounds,
  onChange,
}: {
  item: Item;
  name: string;
  /** In a rounds block: a level's sets read as the one amount a round. */
  inRounds: boolean;
  onChange: (next: Item, label: string) => void;
}) {
  const { lookup, library, programs, progressions } = useServices();
  const [openLevel, setOpenLevel] = useState<number | null>(null);
  const [changing, setChanging] = useState<number | null>(null);
  const [choice, setChoice] = useState<{ level: number; exercise: ExerciseInfo } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  if (item.kind === "all") return null;
  const libraryOne = item.kind === "progression" ? lookup.progression(item.progression) : null;
  const ladder = libraryOne?.levels ?? [];
  const rows = item.levels.map((l) => {
    const of = "mode" in l ? null : ladder[l.level - 1];
    const ids = "mode" in l ? levelExercises(l).map((x) => x.exercise) : of && ladderExercises(of);
    const mode = "mode" in l ? l.mode : of && ladderMode(of);
    return {
      level: l.level,
      exercise: ids?.[0] ?? "",
      name: levelNames(
        (ids ?? []).map((id) => lookup.exercise(id)?.name ?? ""),
        mode,
      ),
      sets: levelSets(item, l.level, ids?.[0]),
      rx: levelRx(item, l.level, ids?.[0]),
    };
  });
  const pick = (level: number, exercise: ExerciseInfo) => {
    setChanging(null);
    if (item.kind === "levels") {
      onChange(
        withLevelExercise(item, level, exercise.id),
        t("gym.programs.builder.levelChanged", { name, n: level }),
      );
      return;
    }
    setFailed(null);
    setChoice({ level, exercise });
  };
  const inLibrary = async () => {
    if (!choice || !libraryOne) return;
    setPending(true);
    setFailed(null);
    try {
      await library.writeProgression({
        id: libraryOne.id,
        name: libraryOne.name,
        levels: ladderWith(libraryOne.levels, choice.level, choice.exercise.id),
      });
      setChoice(null);
    } catch (error) {
      setFailed((error as { message?: string }).message ?? t("gym.programs.builder.notSaved"));
    } finally {
      setPending(false);
    }
  };
  const copy = () => {
    if (!choice || item.kind !== "progression") return;
    onChange(
      withLevelExercise(copyOfProgression(item, ladder), choice.level, choice.exercise.id),
      t("gym.programs.builder.copiedForProgram", { name }),
    );
    setChoice(null);
  };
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
          <Fragment key={r.level}>
            <TableRow data-testid="level">
              <TableCell>
                <span className="grid size-7 place-items-center rounded-md border border-foreground text-sm font-medium">
                  {r.level}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal">
                <Pressable
                  className="text-left text-base hover:underline phone:-my-2.5 phone:py-2.5"
                  press={{
                    onClick: () => setChanging(changing === r.level ? null : r.level),
                    "aria-label": t("gym.programs.builder.changeLevelExercise", {
                      n: r.level,
                      name: r.name,
                    }),
                  }}
                >
                  {r.name}
                </Pressable>
              </TableCell>
              <TableCell>
                <Pressable
                  className="text-left text-base tabular-nums hover:underline phone:-my-2.5 phone:min-w-11 phone:py-2.5"
                  press={{
                    onClick: () => setOpenLevel(openLevel === r.level ? null : r.level),
                    "aria-expanded": openLevel === r.level,
                    "aria-label": t("gym.programs.builder.levelSets", { n: r.level }),
                  }}
                >
                  {
                    cardSummary(
                      { exercise: "", sets: r.sets, ...(r.rx ? { rx: r.rx } : {}) },
                      inRounds,
                    ).text
                  }
                </Pressable>
              </TableCell>
            </TableRow>
            {changing === r.level ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={3}>
                  <ExerciseSearch
                    programs={programs}
                    progressions={progressions}
                    onPick={(e) => pick(r.level, e)}
                    onClose={() => setChanging(null)}
                  />
                </TableCell>
              </TableRow>
            ) : null}
            {choice?.level === r.level ? (
              <TableRow className="hover:bg-transparent" data-testid="library-choice">
                <TableCell colSpan={3}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-base font-medium text-foreground">
                      {choice.exercise.name}
                    </span>
                    <Button disabled={pending} onClick={() => void inLibrary()}>
                      {t("gym.programs.builder.changeInLibrary")}
                    </Button>
                    <Button variant="outline" disabled={pending} onClick={copy}>
                      {t("gym.programs.builder.copyForProgram")}
                    </Button>
                    <Button variant="ghost" onClick={() => setChoice(null)}>
                      {t("gym.programs.cancel")}
                    </Button>
                  </div>
                  {failed ? <FieldError className="mt-2">{failed}</FieldError> : null}
                </TableCell>
              </TableRow>
            ) : null}
            {openLevel === r.level ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={3}>
                  <NoteLine
                    icon={<QuoteIcon className="size-4" aria-hidden />}
                    label={t("gym.programs.builder.rx")}
                    value={r.rx}
                    maxLength={160}
                    onCommit={(text) =>
                      onChange(
                        withLevelRx(item, r.level, text, r.exercise),
                        t("gym.programs.builder.levelRxChanged", { name, n: r.level }),
                      )
                    }
                  />
                  <SetTable
                    sets={r.sets}
                    byRound={false}
                    onSets={(next) =>
                      onChange(
                        withLevelSets(item, r.level, next, r.exercise),
                        t("gym.programs.builder.levelSetsChanged", { name, n: r.level }),
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            ) : null}
          </Fragment>
        ))}
      </TableBody>
    </Table>
  );
}

// --- An open card ----------------------------------------------------------------------------------

/** A column's name in the set table: Weight (kg), % of best, RPE, Tempo. */
const columnWord = (k: Extra) => t(`gym.programs.column.${k}`);

/** A set's columns beside what is counted; a class program has no weight column (ADR 1300). */
type Extra = TableColumn;
const EXTRAS = ["load", "percent", "rpe", "tempo"] as const;

function OpenCard({
  columnMenu,
  p,
  name,
  rounds,
  coachNote,
  onChange,
}: {
  /** Its counted column's menu open. */
  columnMenu?: boolean;
  p: Prescription;
  name: string;
  rounds: number | null;
  coachNote: boolean;
  onChange: (next: Prescription, label: string) => void;
}) {
  const setNote = (key: "note" | "coachNote" | "rx", text: string) => {
    const { [key]: _was, ...rest } = p;
    // An empty target saved as empty stays (no target shown); see rxAfter.
    const words = key === "rx" ? rxAfter(p.rx, text) : text.trim() || undefined;
    const next: Prescription =
      words === undefined
        ? rest
        : key === "coachNote"
          ? { ...rest, coachNote: { text: words } }
          : { ...rest, [key]: words };
    onChange(next, t(`gym.programs.builder.${key}Changed`, { name }));
  };
  return (
    <div className="flex flex-col gap-3 self-stretch" data-testid="open-card">
      <NoteLine
        icon={<EyeIcon className="size-4" aria-hidden />}
        label={t("gym.programs.builder.note")}
        value={p.note ?? ""}
        onCommit={(text) => setNote("note", text)}
        maxLength={300}
      />
      {/* The target in the coach's own words, shown on the gym's TV in place of the sets. */}
      <NoteLine
        icon={<QuoteIcon className="size-4" aria-hidden />}
        label={t("gym.programs.builder.rx")}
        value={p.rx ?? ""}
        onCommit={(text) => setNote("rx", text)}
        maxLength={160}
      />
      {coachNote || p.coachNote ? (
        <NoteLine
          icon={<LockIcon className="size-4" aria-hidden />}
          label={t("gym.programs.builder.coachNote")}
          value={p.coachNote?.text ?? ""}
          onCommit={(text) => setNote("coachNote", text)}
          maxLength={600}
          autoFocus={coachNote && !p.coachNote}
        />
      ) : null}
      <SetTable
        // Another exercise's sets: what was typed over the last one's goes with it.
        key={p.exercise}
        columnMenu={columnMenu}
        sets={p.sets}
        byRound={Boolean(p.byRound)}
        onSets={(next) =>
          onChange(
            { ...p, sets: next },
            changeWords.card(name, p, { ...p, sets: next }, rounds !== null),
          )
        }
      />
    </div>
  );
}

/**
 * A set table (a card's, a level's): the counted column picked by its name (reps, time or
 * distance), "+" for weight, % of best, RPE or tempo, each typed value filled down, and "+ Set".
 * A class program carries no load (ADR 1300), so its table offers no weight column.
 */
function SetTable({
  columnMenu,
  sets: list,
  byRound,
  onSets,
}: {
  columnMenu?: boolean;
  sets: SetTarget[];
  byRound: boolean;
  onSets: (next: SetTarget[]) => void;
}) {
  const { loads } = useServices();
  const [added, setAdded] = useState<Extra[]>([]);
  const counted = countedOf(list[0]);
  const has = (k: Extra) =>
    list.some((s) => (s as unknown as Record<string, unknown>)[k] !== undefined);
  const extras = EXTRAS.filter((k) => has(k) || added.includes(k));
  /** What was typed in a set's cell, taken; or why it cannot be. */
  const take = (column: Counted | Extra, set: number, text: string) => {
    const typed = readSetText(column, text, list[set]);
    if ("why" in typed) return typed.why;
    onSets(fillDown(list, set, typed.change));
    return null;
  };
  const offer = columnsToOffer(list, extras, loads);
  // What is counted and two more columns (a person's reps, weight and tempo) are closer on a
  // phone, so the row stays inside the page; a fourth scrolls sideways, as any table does.
  const tight = extras.length >= 2;
  const tightCell = tight ? "phone:px-1" : undefined;
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  return (
    <div className="flex flex-col gap-1 self-stretch">
      <Table data-testid="set-table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">{t("gym.programs.builder.set")}</TableHead>
            <TableHead className={tightCell}>
              <DropdownMenu defaultOpen={columnMenu}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="xs"
                    className="max-md:h-11"
                    aria-label={t("gym.programs.builder.whatIsCounted")}
                  >
                    {countedWord(counted)}
                    <ChevronDownIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuRadioGroup
                    value={counted}
                    onValueChange={(value) => onSets(list.map((s) => countAs(s, value as Counted)))}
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
              <TableHead key={k} className={cn(tight && "phone:px-1 phone:whitespace-normal")}>
                {columnWord(k)}
              </TableHead>
            ))}
            <TableHead className="w-10 text-right">
              {offer.length ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="max-md:size-11"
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
          {list.map((set, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a set is its place
            <TableRow key={i} data-testid="set-row">
              <TableCell className="text-muted-foreground tabular-nums">
                {byRound ? `R${i + 1}` : i + 1}
              </TableCell>
              <TableCell className={tightCell}>
                <TypedCell
                  tight={tight}
                  foot={foot}
                  label={t("gym.programs.builder.setAmount", {
                    n: i + 1,
                    counted: countedWord(counted),
                  })}
                  value={amountText(set)}
                  onCommit={(text) => take(counted, i, text)}
                />
              </TableCell>
              {extras.map((k) => (
                <TableCell key={k} className={tightCell}>
                  <TypedCell
                    tight={tight}
                    foot={foot}
                    label={t("gym.programs.builder.setColumn", {
                      n: i + 1,
                      column: columnWord(k),
                    })}
                    value={String((set as unknown as Record<string, unknown>)[k] ?? "")}
                    onCommit={(text) => take(k, i, text)}
                  />
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {/* Its height is its own, whatever is said in it: a press on what is below still lands. */}
      <div className="flex h-8 items-center gap-2 max-md:h-11" data-cos="part:programs.setFoot">
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 text-muted-foreground max-md:h-11"
          disabled={list.length >= MAX_SETS}
          onClick={() => onSets(addSet(list))}
        >
          <PlusIcon aria-hidden />
          {t("gym.programs.builder.set")}
        </Button>
        {/* Why a number was refused, the last one's alone when there are more. */}
        <div className="min-w-0 flex-1 [&>*:not(:last-child)]:sr-only" ref={setFoot} />
      </div>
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

/** A cell typed in: read when it is left. What cannot be read stays as typed, with why below. */
function TypedCell({
  label,
  value,
  onCommit,
  tight,
  foot,
}: {
  label: string;
  value: string;
  /** Takes what was typed, or answers why it cannot. */
  onCommit: (text: string) => string | null;
  /** Narrower on a phone: its table has more columns than fit there at full width. */
  tight?: boolean;
  /** Where its table says why a number was refused. */
  foot: HTMLElement | null;
}) {
  const [text, setText] = useState(value);
  const [why, setWhy] = useState<string | null>(null);
  const whyId = useId();
  const refused = useRef(false);
  const reset = () => {
    setText(value);
    setWhy(null);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: only another value puts it back
  useEffect(reset, [value]);
  const commit = () => {
    const said = text === value ? null : onCommit(text);
    refused.current = said !== null;
    setWhy(said);
    // Read as what is there already (`8 reps` for 8): shown as that.
    if (!said) setText(value);
  };
  return (
    <>
      <Input
        className={cn(
          "h-9 w-24 bg-background font-semibold tabular-nums phone:h-11",
          tight && "phone:w-16 phone:px-2",
        )}
        // One refused is not in the program: Cmd Z there is the field's, not the last change's.
        {...(why ? {} : KEPT_AS_LEFT)}
        aria-label={label}
        aria-invalid={why ? true : undefined}
        aria-describedby={why ? whyId : undefined}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        // A press into it selects the number, as Tab does; left to the browser it would put the
        // caret between two digits. Pressed again, the caret goes where it is pressed.
        onMouseDown={(e) => {
          if (e.button !== 0 || document.activeElement === e.currentTarget) return;
          e.preventDefault();
          e.currentTarget.focus();
        }}
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
            // Refused: the cursor stays, for another.
            if (refused.current) e.currentTarget.focus();
          }
          if (e.key === "Escape") reset();
        }}
      />
      {why && foot
        ? createPortal(
            <FieldError id={whyId} className="line-clamp-2 text-xs leading-4 whitespace-normal">
              {t("gym.programs.builder.use.at", { field: label, why })}
            </FieldError>,
            foot,
          )
        : null}
    </>
  );
}

/** A note of a card: one members see (an eye), one for coaches (a lock). */
function NoteLine({
  icon,
  label,
  value,
  onCommit,
  autoFocus,
  maxLength,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onCommit: (text: string) => void;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  // As the field holds it, which has one line: only looked at, a note keeps its own lines.
  const shown = value.replace(/[\r\n]+/g, " ");
  return (
    <div className="flex items-center gap-2 self-stretch text-muted-foreground">
      {icon}
      <Input
        key={value}
        autoFocus={autoFocus}
        {...KEPT_AS_LEFT}
        maxLength={maxLength}
        className="h-9 flex-1 border-transparent bg-transparent shadow-none phone:h-11"
        placeholder={label}
        aria-label={label}
        defaultValue={shown}
        onBlur={(e) => {
          const text = e.target.value.trim();
          if (text !== shown.trim()) onCommit(text);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </div>
  );
}

// --- The warm-up -----------------------------------------------------------------------------------

/**
 * The session's warm-up (the-warm-up-folded and -open): a saved one by reference, shown as it is
 * saved; or one written here, its words and exercises changed in place, and saved to reuse with
 * "Save as a warm-up".
 */
function WarmupCard({
  warmup,
  warmups,
  onChange,
  onRemove,
}: {
  warmup: Warmup;
  warmups: readonly SavedWarmup[];
  onChange: (next: Warmup, label: string) => void;
  onRemove: () => void;
}) {
  const { lookup, library, programs, progressions, cardOf } = useServices();
  const saved = warmup.saved ? warmups.find((w) => w.id === warmup.saved) : undefined;
  const written = !warmup.saved;
  const content: WarmupContent = saved?.content ?? warmup;
  const exercises = content.exercises ?? [];
  const start = useShown();
  const [open, setOpen] = useState(
    start.warmupOpen ?? (written && exercises.length === 0 && !content.text),
  );
  const [adding, setAdding] = useState(false);
  const [openSets, setOpenSets] = useState<number | null>(null);
  const [naming, setNaming] = useState(false);
  const changed = (next: Warmup) => onChange(next, t("gym.programs.warmupChanged"));
  const withExercises = (next: Prescription[]) => {
    const { exercises: _was, ...rest } = warmup;
    changed(next.length ? { ...rest, exercises: next } : rest);
  };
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
          className="max-md:size-11"
          aria-label={t("gym.programs.builder.removeWarmup")}
          onClick={onRemove}
        >
          <MinusIcon aria-hidden />
        </Button>
      </div>
      {open && !written ? (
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
      {open && written ? (
        <div className="flex flex-col gap-2 pl-13 phone:pl-0" data-testid="warmup-written">
          <NoteLine
            icon={<EyeIcon className="size-4" aria-hidden />}
            label={t("gym.programs.builder.note")}
            value={warmup.text ?? ""}
            maxLength={1200}
            onCommit={(text) => {
              const { text: _was, ...rest } = warmup;
              changed(text.trim() ? { ...rest, text: text.trim() } : rest);
            }}
          />
          {exercises.map((x, i) => {
            const name = lookup.exercise(x.exercise)?.name ?? "";
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: an exercise is its place
              <div key={i} className="flex flex-col gap-1 self-stretch">
                <div className="flex items-center gap-2">
                  <span className="text-base text-foreground">{name}</span>
                  <Pressable
                    className="flex items-center text-base text-muted-foreground tabular-nums hover:underline max-md:min-h-11 max-md:min-w-11"
                    press={{
                      onClick: () => setOpenSets(openSets === i ? null : i),
                      "aria-expanded": openSets === i,
                      "aria-label": t("gym.programs.builder.setsOf", { name }),
                    }}
                  >
                    {cardSummary(x).text}
                  </Pressable>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto max-md:size-11"
                    aria-label={t("gym.programs.builder.removeNamed", { name })}
                    onClick={() => withExercises(exercises.filter((_, j) => j !== i))}
                  >
                    <XIcon aria-hidden />
                  </Button>
                </div>
                {openSets === i ? (
                  <SetTable
                    sets={x.sets}
                    byRound={false}
                    onSets={(sets) =>
                      withExercises(exercises.map((y, j) => (j === i ? { ...y, sets } : y)))
                    }
                  />
                ) : null}
              </div>
            );
          })}
          {adding ? (
            <ExerciseSearch
              programs={programs}
              progressions={progressions}
              onPick={(e) => {
                const card = cardOf(e);
                const first = card.kind === "all" ? card.exercises[0] : undefined;
                if (first) withExercises([...exercises, first]);
                setAdding(false);
              }}
              onClose={() => setAdding(false)}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                className="text-muted-foreground"
                disabled={exercises.length >= MAX_WARMUP_EXERCISES}
                onClick={() => setAdding(true)}
              >
                <PlusIcon aria-hidden />
                {t("gym.programs.builder.addExercise")}
              </Button>
              <Button
                variant="ghost"
                disabled={!exercises.length && !warmup.text}
                onClick={() => setNaming(true)}
              >
                {t("gym.programs.builder.saveAsWarmup")}
              </Button>
            </div>
          )}
          <NameDialog
            open={naming}
            onOpenChange={setNaming}
            title={t("gym.programs.builder.saveAsWarmup")}
            initial=""
            taken={(typed) =>
              warmups.some((w) => w.name.trim().toLowerCase() === typed.trim().toLowerCase())
                ? t("gym.programs.builder.warmupNameTaken", { name: typed.trim() })
                : null
            }
            onSave={async (typed) => {
              const id = await library.saveWarmup(typed, {
                ...(warmup.text ? { text: warmup.text } : {}),
                ...(warmup.exercises?.length ? { exercises: warmup.exercises } : {}),
              });
              onChange({ saved: id }, t("gym.programs.builder.warmupSavedAs", { name: typed }));
            }}
          />
        </div>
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
  const start = useShown();
  const [query, setQuery] = useState(start.query ?? "");
  const add = programs.useAddToBank();
  const q = query.trim().toLowerCase();
  const bank = programs.useBank(query);
  const found = (bank.data?.items ?? []).map(exerciseInfo);
  // The one of that very name first, wherever the bank has it.
  const named = found.find((e) => e.name.trim().toLowerCase() === q);
  const exercises = (named ? [named, ...found.filter((e) => e !== named)] : found).slice(0, 8);
  // Nothing matches: the closest by a word of what was typed ("Ring muscle-up" finds Ring dip).
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  const none = Boolean(q) && exercises.length === 0 && words.length > 1;
  const byFirst = useFound(programs, none ? (words[0] ?? query) : query);
  const byLast = useFound(programs, none ? (words[words.length - 1] ?? query) : query);
  const near = none
    ? [...byFirst, ...byLast]
        .filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i)
        .slice(0, 3)
    : [];
  const ladders =
    onPickProgression && q
      ? progressions.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 4)
      : [];
  const pick = useRef<typeof onPick | null>(onPick);
  pick.current = onPick;
  useEffect(
    () => () => {
      pick.current = null;
    },
    [],
  );
  const create = async () => {
    const made = await add.mutateAsync(query);
    // Into the program as it is by now. Closed since, it is in the bank and nothing is added.
    pick.current?.({ id: made.id, name: made.name, facts: "", type: null, measure: null });
  };
  // Enter pressed before the bank has answered adds the best of what it finds once it has. It
  // makes nothing: whether the exercise is new was not on the screen yet.
  const [early, setEarly] = useState(false);
  const first = exercises[0];
  useEffect(() => {
    if (!early || !(bank.data || bank.error)) return;
    setEarly(false);
    if (bank.data && first) pick.current?.(first);
  }, [early, bank.data, bank.error, first]);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div className="flex flex-col gap-2 self-stretch" data-testid="exercise-search" ref={box}>
      <Input
        autoFocus
        className="h-11"
        aria-label={t("gym.programs.builder.searchExercises")}
        placeholder={t("gym.programs.builder.searchExercises")}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setEarly(false);
        }}
        // Left with nothing typed (a tap elsewhere), the search goes, as Esc does.
        onBlur={(e) => {
          const to = e.relatedTarget as Node | null;
          if (!query.trim() && !(to && box.current?.contains(to))) onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Enter") {
            if (first) onPick(first);
            else if (q && !bank.data) setEarly(true);
            else if (q && !add.isPending) void create();
          }
        }}
      />
      {q || onPicker ? (
        <div
          className="flex flex-col gap-1 self-stretch rounded-lg border border-border bg-background p-2 shadow-sm"
          role="listbox"
          aria-label={t("gym.programs.builder.found")}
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
          {q && !named ? (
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
          {near.map((e, i) => (
            <ResultRow
              key={e.id}
              name={e.name}
              facts={i === 0 ? t("gym.programs.builder.closestMatch") : e.facts}
              onPick={() => onPick(e)}
            />
          ))}
          {onPicker ? (
            <Pressable
              className="self-start px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline"
              press={{ onClick: onPicker }}
            >
              {t("gym.programs.builder.browseAll")}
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

/** What a row of the picker adds. */
interface Choice extends PaletteResult {
  add: Item | null;
}

/** How long the typing has paused before what is typed is searched for. */
const SEARCH_PAUSE_MS = 200;

/**
 * Every exercise and progression to add, in the box blocks and sessions are added from (stage
 * 100): what this program already uses first, then progressions, then the rest of the bank. The
 * last row makes a new exercise with the name typed.
 */
function ExercisePicker({
  programs,
  progressions,
  cardOf,
  recent,
  onAdd,
  onClose,
}: {
  programs: SessionHooks;
  progressions: readonly ProgressionInfo[];
  cardOf: (exercise: ExerciseInfo) => Item;
  /** The exercises this program uses, listed first. */
  recent: readonly ExerciseInfo[];
  /** `more` keeps the box open for another. */
  onAdd: (item: Item, name: string, more: boolean) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [filter, setFilter] = useState("all");
  const typed = query.trim();
  const q = asked.toLowerCase();
  useEffect(() => {
    if (typed === asked) return undefined;
    const timer = setTimeout(() => setAsked(typed), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed, asked]);
  const make = programs.useAddToBank();
  const found = programs.useBank(asked);
  // What was found last stays while the next is asked for, so the list does not blink.
  const last = useRef<ExerciseInfo[]>([]);
  if (found.data) last.current = found.data.items.map(exerciseInfo);
  else if (found.error) last.current = [];
  const exercises = last.current;
  const pending = asked !== typed || (!found.data && !found.error);
  const used = recent.filter((e) => e.name.toLowerCase().includes(q));
  const ladders = progressions.filter((p) => p.name.toLowerCase().includes(q));
  const types = [...new Set(exercises.map((e) => e.type).filter(isTrainingType))];
  const rowOf = (e: ExerciseInfo): Choice => ({
    id: pickerKey({ kind: "exercise", id: e.id }),
    name: e.name,
    about: e.facts,
    icon: DumbbellIcon,
    kind: t("gym.programs.palette.exercise"),
    add: cardOf(e),
  });
  // An exercise this program uses is listed once, in its first place.
  const listed = [...used, ...exercises.filter((e) => !used.some((u) => u.id === e.id))].filter(
    (e) => filter === "all" || e.type === filter,
  );
  const usedShown = listed.filter((e) => used.includes(e));
  const rows: Choice[] = [
    ...(filter === "progressions" ? [] : usedShown.map(rowOf)),
    ...(filter === "all" || filter === "progressions"
      ? ladders.map((p) => ({
          id: pickerKey({ kind: "progression", id: p.id }),
          name: p.name,
          about: "",
          icon: LinkIcon,
          kind: t("gym.programs.progression"),
          add: progressionCard(p),
        }))
      : []),
    ...(filter === "progressions" ? [] : listed.slice(usedShown.length).map(rowOf)),
  ];
  // The one of the very name typed is the first, so it is what Enter adds: an exercise before a
  // progression.
  const isTyped = (name: string) => name.trim().toLowerCase() === typed.toLowerCase();
  const isNamed = (row: Choice) => typed !== "" && isTyped(row.name);
  const exercise = rows.findIndex((row) => isNamed(row) && row.add?.kind !== "progression");
  const named = exercise >= 0 ? exercise : rows.findIndex(isNamed);
  if (named > 0) rows.unshift(...rows.splice(named, 1));
  const exact = [...recent, ...exercises].some((e) => isTyped(e.name));
  const blank: Choice | null =
    typed && !exact
      ? {
          id: "+",
          name: typed,
          about: "",
          icon: PlusIcon,
          kind: t("gym.programs.builder.newExercise"),
          add: null,
        }
      : null;
  const add = async (row: Choice, more: boolean) => {
    if (row.add) onAdd(row.add, row.name, more);
    else {
      if (make.isPending) return;
      const made = await make.mutateAsync(row.name);
      // The box was closed while the exercise was being made: it is in the bank, and nothing is
      // added over what has been written since.
      if (!open.current) return;
      const info = { id: made.id, name: made.name, facts: "", type: null, measure: null };
      act.current.onAdd(cardOf(info), made.name, more);
    }
    if (more) setQuery("");
  };
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  // Enter pressed before the results for what is typed were in: it adds the best of them when
  // they are, never a row left from the search before.
  const [early, setEarly] = useState<{ more: boolean } | null>(null);
  const act = useRef({ rows, add, onAdd, onClose });
  act.current = { rows, add, onAdd, onClose };
  useEffect(() => {
    if (pending || !early) return;
    setEarly(null);
    // It makes none: that it is new was not shown yet.
    const first = act.current.rows[0];
    if (first) void act.current.add(first, early.more);
  }, [pending, early]);
  // A press anywhere but the box closes it, and so does opening the Add box (⌘K).
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.("[data-palette]")) act.current.onClose();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") act.current.onClose();
    };
    document.addEventListener("click", away, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", away, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <PaletteBox<Choice>
      label={t("gym.programs.builder.searchExercises")}
      placeholder={t("gym.programs.builder.searchExercises")}
      words={paletteWords()}
      query={query}
      onQuery={(next) => {
        setEarly(null);
        setQuery(next);
      }}
      results={rows}
      typed={blank}
      another
      pending={pending}
      onEarlyEnter={(more) => setEarly({ more })}
      onAdd={(row, more) => void add(row, more)}
      onClose={onClose}
    >
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={1}
        className="flex-wrap px-3 py-2"
        value={filter}
        onValueChange={(v) => v && setFilter(v)}
        // The keys are the filter's here, not the list's: Enter on one chooses it and adds nothing.
        onKeyDown={(e) => {
          if (e.key !== "Escape") e.stopPropagation();
        }}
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
    </PaletteBox>
  );
}
