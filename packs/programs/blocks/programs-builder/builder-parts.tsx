// The builder's hand-drawn places (stage 96 step 11, redrawn 2026-12-12): one session of the open
// week as a document edited where it stands. Every exercise is a card (ExerciseCard) holding one
// set table (SetHead, SetRow and the library's SetLine and SetCell), its notes and its actions;
// a block's exercises are added from the bank in place, moved by their grip, and copied to other
// weeks from a panel under the card (CopyPanel). Drawn from the parts as the design lays them out
// (design/apps/gym.figcraft, "Builder": the document and the phone's session are the view's
// places, BuilderView). They hold no rules and no reads: what they show comes from the pack's
// client (`setColumns`, `columnValue`, `copyRulesOf`…) and every change is one of `layoutEdits`,
// handed to `change`, which saves the working copy through the host's `record.update`.
import {
  type At,
  type BankNames,
  type CheckData,
  type CopyRule,
  columnStart,
  columnsToAdd,
  columnValue,
  copyRulesOf,
  copyToWords,
  dayName,
  exerciseName,
  faultsUnder,
  type Item,
  inRounds,
  type Layout,
  layoutEdits,
  newSet,
  notInBank,
  type Prescription,
  type ProgressionItem,
  pathOf,
  prescriptionsOf,
  previewLine,
  progressed,
  readCell,
  readColumn,
  type SetColumn,
  type SetTarget,
  sameSets,
  sessionChoice,
  sessionWhen,
  setColumns,
  weeksByPhase,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { CopyPanel } from "../programs-parts/copy-panel.tsx";
import { CopyPreviewLine } from "../programs-parts/copy-preview-line.tsx";
import { ExerciseCard } from "../programs-parts/exercise-card.tsx";
import { LevelSets } from "../programs-parts/level-sets.tsx";
import { PhaseWeeks } from "../programs-parts/phase-weeks.tsx";
import { ProgramSession } from "../programs-parts/program-session.tsx";
import { SessionTitle } from "../programs-parts/session-title.tsx";
import { SetHead } from "../programs-parts/set-head.tsx";
import { SetHeadCell } from "../programs-parts/set-head-cell.tsx";
import { SetRow } from "../programs-parts/set-row.tsx";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "../ui-command/command.tsx";
import {
  DropdownMenu,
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
import { FieldError } from "../ui-field/field.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { InlineEdit, InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { Input } from "../ui-input/input.tsx";
import { OutlineBody, OutlineGroup } from "../ui-outline/outline.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "../ui-popover/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SetCell, SetLine } from "../ui-set-line/set-line.tsx";
import { PanelNote, PanelStack } from "../ui-side-panel/side-panel.tsx";
import { ToCheckItem } from "../ui-to-check/to-check.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/** One exercise of the bank as a picker lists it. */
export interface BankEntry {
  id: string;
  name: string;
  measure?: string | null;
  /** Its training type, which suggests a new set's rest (stage 93 step 1). */
  type?: string | null;
}

/**
 * The bank searched as the coach types: a hook (it reads the host), called once a picker. A frames
 * fixture gives a plain function over its sample bank.
 */
export type UseBankSearch = (query: string) => BankEntry[];

/** Adds what was typed to the exercise bank (the host's `record.create`), for who may. */
export type AddToBank = (name: string) => Promise<BankEntry | null>;

type Change = (next: Layout) => void;

const sameAt = (a: At | null | undefined, b: At) =>
  Boolean(a) &&
  a?.week === b.week &&
  a?.session === b.session &&
  a?.block === b.block &&
  a?.item === b.item;

/** How each exercise of the bank is measured, as the picker says it beside its name. */
const MEASURE: Record<string, string> = {
  weight_reps: "gym.programs.reps",
  reps: "gym.programs.reps",
  time: "gym.programs.time",
  hold: "gym.programs.hold",
};

// --- Adding an exercise from the bank ---------------------------------------------------------------

/**
 * The design's "Adding an exercise": the card being added, its name typed where the name will
 * stand, and the bank's matches under it, as wide as the field. Enter takes the first; what the
 * bank does not have is added to it from here by who may.
 */
export function ExercisePicker({
  label,
  name,
  useBankSearch,
  onPick,
  onAddToBank,
  onClose,
}: {
  /** The label the new exercise will take (`B3`), or what is being swapped. */
  label: string;
  /** What the field is for, to a screen reader. */
  name: string;
  useBankSearch: UseBankSearch;
  onPick: (entry: BankEntry) => void;
  onAddToBank?: AddToBank | undefined;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const found = useBankSearch(query).slice(0, 8);
  const typed = query.trim();
  const exact = found.some((entry) => entry.name.toLowerCase() === typed.toLowerCase());
  const offerNew = Boolean(onAddToBank) && typed.length > 0 && !exact;
  const add = async () => {
    if (!onAddToBank || adding) return;
    setAdding(true);
    try {
      const made = await onAddToBank(typed);
      if (made) onPick(made);
    } finally {
      setAdding(false);
    }
  };
  return (
    <Command
      className="self-stretch h-auto overflow-visible bg-transparent"
      shouldFilter={false}
      data-testid="exercise-picker"
    >
      <Popover open>
        <PopoverAnchor asChild>
          <div className="flex gap-2 pl-2 pr-3 py-3 items-center self-stretch bg-card border border-border rounded-lg">
            <span className="w-4 shrink-0" />
            <span className="shrink-0 text-[13px] leading-4.5 font-medium text-muted-foreground">
              {label}
            </span>
            <Input
              className="h-9 min-w-0 flex-1"
              ref={(el) => el?.focus()}
              aria-label={name}
              placeholder={t("gym.programs.searchTheExerciseBank")}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") onClose();
              }}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="end"
          className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] p-0"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={onClose}
          onEscapeKeyDown={onClose}
        >
          <CommandList>
            {found.length ? (
              <CommandGroup heading={t("gym.programs.exerciseBank")}>
                {found.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    className="self-stretch"
                    value={entry.id}
                    onSelect={() => onPick(entry)}
                  >
                    <span className="min-w-0 flex-1">{entry.name}</span>
                    {entry.measure && MEASURE[entry.measure] ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t(MEASURE[entry.measure] ?? "")}
                      </span>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {found.length && offerNew ? <CommandSeparator /> : null}
            {offerNew ? (
              <CommandGroup heading={t("gym.programs.somethingElse")}>
                <CommandItem
                  className="self-stretch"
                  value="add-to-the-bank"
                  disabled={adding}
                  onSelect={() => void add()}
                >
                  {t("gym.programs.addNameToTheExerciseBank", { name: typed })}
                </CommandItem>
              </CommandGroup>
            ) : null}
            {!found.length && !offerNew ? (
              <p className="px-3 py-2 text-[13px] leading-4.5 text-muted-foreground">
                {t("gym.programs.noExerciseInTheBankMatches")}
              </p>
            ) : null}
          </CommandList>
        </PopoverContent>
      </Popover>
    </Command>
  );
}

// --- A menu opened by a part's own more button ------------------------------------------------------

/** A menu opened by a part's own more button: anchored at the part's top right. */
function AnchoredMenu({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" tabIndex={-1} className="absolute top-10 right-3 size-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

// --- Copying to other weeks -------------------------------------------------------------------------

/**
 * The design's copy panel (CopyPanel): the weeks a copy may go to, in their phases, each pressed in
 * or out; for an exercise, how it moves on each week and what each week then gets; where it goes.
 */
export function CopyToWeeks({
  layout,
  title,
  weeks,
  chosen: start,
  rules,
  preview,
  where,
  onCopy,
  onCancel,
}: {
  layout: Layout;
  title: string;
  /** The weeks offered. */
  weeks: readonly number[];
  /** The weeks pressed in to begin with. */
  chosen: readonly number[];
  rules?: ReturnType<typeof copyRulesOf>;
  preview?: (week: number, rule: CopyRule) => string;
  where: (weeks: readonly number[]) => string;
  onCopy: (weeks: number[], rule: CopyRule) => void;
  onCancel: () => void;
}) {
  const [chosen, setChosen] = useState<number[]>([...start]);
  const [ruleId, setRuleId] = useState(rules?.[0]?.id ?? "same");
  const rule: CopyRule = rules?.find((r) => r.id === ruleId)?.rule ?? { kind: "same" };
  const groups = weeksByPhase(layout, weeks);
  const sorted = [...chosen].sort((a, b) => a - b);
  return (
    <CopyPanel
      className="w-110 max-w-[calc(100vw-2rem)]"
      data-testid="copy-to-weeks"
      title={title}
      weeks={groups.map((group) => (
        <PhaseWeeks
          key={group.id}
          phase={group.phase || t("gym.programs.weeks")}
          weeks={
            <ToggleGroup
              type="multiple"
              variant="outline"
              spacing={1}
              value={group.weeks.filter((w) => chosen.includes(w.week)).map((w) => String(w.week))}
              onValueChange={(values) => {
                const inGroup = new Set(group.weeks.map((w) => w.week));
                setChosen([...chosen.filter((w) => !inGroup.has(w)), ...values.map(Number)]);
              }}
            >
              {group.weeks.map((w) => (
                <ToggleGroupItem
                  key={w.week}
                  className="h-8 min-w-8"
                  size="sm"
                  value={String(w.week)}
                  aria-label={t("gym.programs.weekN", { n: w.week + 1 })}
                >
                  {w.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          }
        />
      ))}
      hasRule={Boolean(rules && rules.length > 1)}
      rule={
        <>
          <span className="text-xs text-muted-foreground">{t("gym.programs.eachWeek")}</span>
          <Select value={ruleId} onValueChange={setRuleId}>
            <SelectTrigger
              className="h-8 self-stretch"
              size="sm"
              aria-label={t("gym.programs.eachWeek")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(rules ?? []).map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      }
      hasPreview={Boolean(preview) && sorted.length > 0}
      preview={sorted.map((w) => (
        <CopyPreviewLine
          key={w}
          className="self-stretch"
          week={t("gym.programs.weekN", { n: w + 1 })}
          sets={preview?.(w, rule) ?? ""}
        />
      ))}
      where={where(sorted)}
      gymProgramsCancelPress={{ onClick: onCancel }}
      confirm={copyToWords(sorted.length)}
      confirmPress={{ disabled: sorted.length === 0, onClick: () => onCopy(sorted, rule) }}
    />
  );
}

// --- An exercise's set table ------------------------------------------------------------------------

/** A cell whose words could not be read: kept as typed and marked, with why. */
interface Wrong {
  row: number;
  column: string;
  value: string;
  message: string;
}

/**
 * One exercise's sets as its table: the column names, then a row for all the sets when they are
 * the same (`3×`), or a numbered row each. In a block done in rounds a row has no count. Each cell
 * is typed where it stands; what cannot be read stays as typed, marked, and `onWrong` says why.
 */
function SetTable({
  layout,
  at,
  p,
  measure,
  change,
  rounds,
  each,
  asked,
  labelled = false,
  countCell = false,
  onWrong,
}: {
  layout: Layout;
  at: At;
  p: Prescription;
  measure?: string | null | undefined;
  change: Change;
  /** The block is done in rounds: one target, no count. */
  rounds: boolean;
  /** Every set on its own row, though they are the same. */
  each: boolean;
  /** Columns the coach added and has not filled in yet. */
  asked: readonly SetColumn[];
  /** Each cell names itself (a level's table, a cell of the weeks): no row of column names. */
  labelled?: boolean;
  /** The first cell is how many sets (a cell of the weeks). */
  countCell?: boolean;
  onWrong: (message: string | null) => void;
}) {
  const phone = useIsMobile();
  const [wrong, setWrongCell] = useState<Wrong | null>(null);
  const setWrong = (next: Wrong | null) => {
    setWrongCell(next);
    onWrong(next?.message ?? null);
  };
  // No sets yet (a draft the host found without them): one row to type the first into.
  const sets = p.sets.length ? p.sets : [newSet(measure)];
  const columns = setColumns(sets, asked, phone);
  const collapsed = rounds || (sameSets(p.sets) && !each);
  const rows = collapsed
    ? [
        {
          n: 0,
          marker: rounds || countCell ? "" : `${p.sets.length || 1}×`,
          set: sets[0] as SetTarget,
        },
      ]
    : sets.map((set, n) => ({ n, marker: String(n + 1), set }));
  const write = (n: number, values: Record<string, number | string | undefined>) => {
    if (!p.sets.length)
      return change(layoutEdits.setSets(layout, at, [{ ...sets[0], ...values } as SetTarget]));
    if (collapsed)
      return change(
        layoutEdits.setSets(
          layout,
          at,
          p.sets.map((set) => clean({ ...set, ...values })),
        ),
      );
    return change(layoutEdits.setSet(layout, { ...at, set: n }, values as Partial<SetTarget>));
  };
  return (
    <>
      {labelled ? null : (
        <SetHead
          className="self-stretch"
          hasSet={!rounds && !countCell}
          columns={columns.map((column) => (
            <SetHeadCell key={column.key} className="min-w-0 flex-1" label={column.label} />
          ))}
        />
      )}
      {rows.map((row) => (
        <SetRow
          key={row.n}
          className="self-stretch"
          data-testid="sets"
          hasMarker={Boolean(row.marker)}
          marker={row.marker}
          line={
            <SetLine
              className="self-stretch"
              cells={
                <>
                  {countCell && collapsed ? (
                    <SetCell
                      className="min-w-0 flex-1"
                      label={t("gym.programs.sets")}
                      value={String(p.sets.length || 1)}
                      whole
                      state={wrong?.column === "sets" ? "invalid" : "rest"}
                      onValueChange={(text) => {
                        const read = readCell("sets", text);
                        if (!read.ok || read.count === undefined)
                          return setWrong({
                            row: 0,
                            column: "sets",
                            value: text,
                            message: read.ok ? "" : read.message,
                          });
                        setWrong(null);
                        change(
                          layoutEdits.setSets(
                            layout,
                            at,
                            Array.from({ length: read.count }, () => ({ ...row.set })),
                          ),
                        );
                      }}
                    />
                  ) : null}
                  {columns.map((column) => {
                    const bad =
                      wrong && wrong.row === row.n && wrong.column === column.key ? wrong : null;
                    const value = p.sets.length ? columnValue(row.set, column.key) : "";
                    return (
                      <SetCell
                        key={column.key}
                        className="min-w-0 flex-1"
                        hasLabel={labelled}
                        label={column.label}
                        value={bad ? bad.value : value || "–"}
                        whole={column.key === "reps" || column.key === "holds"}
                        state={
                          bad || (!p.sets.length && column.key === columns[0]?.key)
                            ? "invalid"
                            : value
                              ? "rest"
                              : "none"
                        }
                        name={
                          collapsed
                            ? column.label
                            : t("gym.programs.cellOfSet", { cell: column.label, n: row.n + 1 })
                        }
                        onValueChange={(text) => {
                          const read = readColumn(column.key, text === "–" ? "" : text);
                          if (!read.ok)
                            return setWrong({
                              row: row.n,
                              column: column.key,
                              value: text,
                              message: read.message,
                            });
                          setWrong(null);
                          write(row.n, read.values);
                        }}
                      />
                    );
                  })}
                </>
              }
            />
          }
        />
      ))}
    </>
  );
}

/** A set without the values that were cleared. */
function clean(set: Record<string, unknown>): SetTarget {
  return Object.fromEntries(
    Object.entries(set).filter(([, value]) => value !== undefined && value !== ""),
  ) as unknown as SetTarget;
}

/** The sets of the prescription at `at`, as a cell of the weeks opens them: one line, named cells. */
export function PrescriptionSets({
  layout,
  at,
  change,
}: {
  layout: Layout;
  at: At;
  change: Change;
}) {
  const [wrong, setWrong] = useState<string | null>(null);
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  const item = block?.items[at.item ?? -1];
  if (!block || !item) return null;
  const found =
    prescriptionsOf(item).find((x) => (at.level === undefined ? true : x.at.level === at.level)) ??
    prescriptionsOf(item)[0];
  if (!found) return null;
  return (
    <div className="flex flex-col gap-1 self-stretch">
      <SetTable
        layout={layout}
        at={{ ...at, ...found.at }}
        p={found.p}
        change={change}
        rounds={inRounds(block)}
        each={false}
        asked={[]}
        labelled
        countCell={!inRounds(block)}
        onWrong={setWrong}
      />
      {wrong ? <FieldError data-testid="fault">{wrong}</FieldError> : null}
    </div>
  );
}

// --- An exercise's card -----------------------------------------------------------------------------

/** A card's action as the design draws it: a quiet link under the name, a full press on a phone. */
function CardAction({
  label,
  plus = false,
  onPress,
}: {
  label: string;
  plus?: boolean;
  onPress: () => void;
}) {
  const phone = useIsMobile();
  return phone ? (
    <Button className="h-11" variant="ghost" size="touch" onClick={onPress}>
      {plus ? <PlusIcon /> : null}
      {label}
    </Button>
  ) : (
    <Button
      className="text-[13px] leading-4.5 font-normal text-muted-foreground"
      variant="link"
      size="inline"
      onClick={onPress}
    >
      {label}
    </Button>
  );
}

/** What a card says when its exercise is not right yet, in words; nothing when it is. */
function cardFault(
  item: Item,
  names: BankNames | null,
  hostFaults: readonly string[],
  measureOf: (p: Prescription) => string | null | undefined,
): string | null {
  const all = prescriptionsOf(item).map((x) => x.p);
  if (all.some((p) => notInBank(p, names))) return t("gym.programs.notInTheExerciseBank");
  const empty = all.find((p) => !p.sets.length);
  if (empty) {
    const measure = measureOf(empty);
    return t(
      measure === "hold"
        ? "gym.programs.addTheHold"
        : measure === "time"
          ? "gym.programs.addTheTime"
          : "gym.programs.addTheReps",
    );
  }
  return hostFaults[0] ?? null;
}

/**
 * One item of a block as its card: its label and name, its sets in one table (a level its own
 * rows), its note with who it is for, and its actions as links under the name; the rest under
 * its more button. Moved by its grip (dragged, or Alt and an arrow key), copied to later weeks from
 * the panel under it.
 */
function ItemCard({
  layout,
  at,
  item,
  names,
  faults,
  change,
  useBankSearch,
  onAddToBank,
  dragging,
  onDrag,
}: {
  layout: Layout;
  at: At;
  item: Item;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: AddToBank | undefined;
  dragging: At | null;
  onDrag: (at: At | null) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [each, setEach] = useState(false);
  const [asked, setAsked] = useState<SetColumn[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [noting, setNoting] = useState(false);
  const [picking, setPicking] = useState<"swap" | "level" | null>(null);
  const [copying, setCopying] = useState(false);
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const block = session?.blocks[at.block ?? -1];
  if (!session || !block) return null;
  const rounds = inRounds(block);
  const all = prescriptionsOf(item);
  const one = item.kind === "all" && all.length === 1 ? all[0] : undefined;
  const measureOf = (p: Prescription) => names?.get(p.exercise)?.measure;
  const title = item.name || (all[0] ? exerciseName(all[0].p, names) : "");
  const note = item.notes?.[0];
  const fault = wrong ?? cardFault(item, names, faultsUnder(faults, pathOf(at)), measureOf);
  const later = layout.weeks
    .map((_, w) => w)
    .filter((w) => w > at.week && layout.weeks[w]?.sessions[at.session ?? -1]);
  const move = (by: -1 | 1) => change(moveBy(layout, at, by));
  const keys = (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    move(event.key === "ArrowUp" ? -1 : 1);
  };
  const shown = one ? setColumns(one.p.sets, asked).map((c) => c.key) : [];
  const levelLabel = (place: (typeof all)[number]["at"]) =>
    item.kind !== "levels"
      ? ""
      : place.everyone
        ? t("gym.programs.all")
        : `L${item.levels[place.level ?? 0]?.level ?? ""}`;

  if (picking === "swap" && one)
    return (
      <ExercisePicker
        label={item.label}
        name={t("gym.programs.swapNameFor", { name: title })}
        useBankSearch={useBankSearch}
        onAddToBank={onAddToBank}
        onPick={(entry) => {
          change(layoutEdits.swapExercise(layout, { ...at, ...one.at }, entry.id));
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    );

  return (
    <Popover open={copying} onOpenChange={setCopying}>
      <PopoverAnchor asChild>
        {/* The card is moved by dragging its grip onto another, or by Alt and an arrow key on it. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the grip inside is the control; this holds its drag and where it drops */}
        <div
          className="relative self-stretch"
          data-testid="item"
          data-label={item.label}
          draggable={armed}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            onDrag(at);
          }}
          onDragEnd={() => {
            setArmed(false);
            onDrag(null);
          }}
          onDragOver={(event) => {
            if (dragging) event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (dragging && !sameAt(dragging, at) && dragging.session === at.session)
              change(
                layoutEdits.placeItem(layout, dragging, {
                  block: at.block ?? 0,
                  item: at.item ?? 0,
                }),
              );
            onDrag(null);
          }}
        >
          <ExerciseCard
            className="self-stretch focus-within:border-ring"
            label={item.label}
            name={title}
            hasFault={Boolean(fault)}
            {...(fault ? { fault } : {})}
            gripPress={{
              role: "button",
              tabIndex: 0,
              "aria-label": t("gym.programs.moveName", { name: item.label }),
              className: "size-4 shrink-0 text-muted-foreground cursor-grab touch-none",
              onPointerDown: () => setArmed(true),
              onPointerUp: () => setArmed(false),
              onKeyDown: keys,
            }}
            gymProgramsMorePress={{
              "aria-label": t("gym.programs.moreFor", { name: item.label }),
              onClick: () => setMenu(true),
            }}
            sets={
              <>
                {one ? (
                  <SetTable
                    layout={layout}
                    at={{ ...at, ...one.at }}
                    p={one.p}
                    measure={measureOf(one.p)}
                    change={change}
                    rounds={rounds}
                    each={each}
                    asked={asked}
                    onWrong={setWrong}
                  />
                ) : (
                  all.map((x, n) => (
                    <LevelSets
                      // biome-ignore lint/suspicious/noArrayIndexKey: an exercise is its place in the item
                      key={n}
                      className="self-stretch"
                      data-testid="level"
                      level={levelLabel(x.at)}
                      name={exerciseName(x.p, names)}
                      sets={
                        <SetTable
                          layout={layout}
                          at={{ ...at, ...x.at }}
                          p={x.p}
                          measure={measureOf(x.p)}
                          change={change}
                          rounds={rounds}
                          each={false}
                          asked={[]}
                          labelled
                          onWrong={setWrong}
                        />
                      }
                    />
                  ))
                )}
                {picking === "level" ? (
                  <ExercisePicker
                    label={t("gym.programs.level")}
                    name={t("gym.programs.addALevelTo", { name: item.label })}
                    useBankSearch={useBankSearch}
                    onAddToBank={onAddToBank}
                    onPick={(entry) => {
                      change(layoutEdits.addLevel(layout, at, entry.id, entry));
                      setPicking(null);
                    }}
                    onClose={() => setPicking(null)}
                  />
                ) : null}
              </>
            }
            actions={
              <>
                {one && !rounds ? (
                  <CardAction
                    label={t("gym.programs.addSet")}
                    plus
                    onPress={() => change(layoutEdits.addSet(layout, { ...at, ...one.at }))}
                  />
                ) : null}
                {one && !rounds && one.p.sets.length > 1 ? (
                  sameSets(one.p.sets) && !each ? (
                    <CardAction label={t("gym.programs.eachSet")} onPress={() => setEach(true)} />
                  ) : (
                    <CardAction
                      label={t("gym.programs.sameForAllSets")}
                      onPress={() => {
                        const first = one.p.sets[0];
                        if (first)
                          change(
                            layoutEdits.setSets(
                              layout,
                              { ...at, ...one.at },
                              one.p.sets.map(() => ({ ...first })),
                            ),
                          );
                        setEach(false);
                      }}
                    />
                  )
                ) : null}
                {item.kind === "levels" && item.levels.length < 5 ? (
                  <CardAction
                    label={t("gym.programs.addLevel")}
                    plus
                    onPress={() => setPicking("level")}
                  />
                ) : null}
                {!note && !noting ? (
                  <CardAction
                    label={t("gym.programs.addNote")}
                    plus
                    onPress={() => setNoting(true)}
                  />
                ) : null}
                {item.kind === "all" ? (
                  <CardAction
                    label={t("gym.programs.addLevels")}
                    plus
                    onPress={() => change(layoutEdits.setItemKind(layout, at, "levels"))}
                  />
                ) : null}
              </>
            }
            hasNote={Boolean(note) || noting}
            noteForEdit={
              <Button
                className="text-[13px] leading-4.5 font-medium text-muted-foreground"
                variant="link"
                size="inline"
                aria-label={t("gym.programs.whoSeesTheNote")}
                disabled={!note}
                onClick={() =>
                  note &&
                  change(
                    layoutEdits.setNote(layout, at, 0, { text: note.text, members: !note.members }),
                  )
                }
              >
                {note?.members ? t("gym.programs.forMembers") : t("gym.programs.forCoaches")}
              </Button>
            }
            noteEdit={
              <InlineEdit
                key={note ? "note" : "new"}
                className="max-w-full text-muted-foreground"
                size="text"
                label={t("gym.programs.noteOn", { name: item.label })}
                state={note ? "rest" : "editing"}
                value={note?.text ?? ""}
                onValueChange={(text) => {
                  setNoting(false);
                  change(
                    note
                      ? layoutEdits.setNote(layout, at, 0, { ...note, text })
                      : layoutEdits.addNote(layout, at, text),
                  );
                }}
              />
            }
          />
          <AnchoredMenu open={menu} onOpenChange={setMenu}>
            {one ? (
              <DropdownMenuItem onSelect={() => setPicking("swap")}>
                {t("gym.programs.swapTheExercise")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => change(layoutEdits.duplicateItem(layout, at))}>
              {t("gym.programs.duplicate")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!later.length} onSelect={() => setCopying(true)}>
              {t("gym.programs.copyToLaterWeeks")}
            </DropdownMenuItem>
            {one
              ? columnsToAdd(one.p.sets, shown).map((column) => (
                  <DropdownMenuItem
                    key={column.key}
                    onSelect={() => {
                      setAsked([...asked, column.key]);
                      change(
                        layoutEdits.setSets(
                          layout,
                          { ...at, ...one.at },
                          one.p.sets.map(
                            (set) => ({ ...set, ...columnStart(column.key) }) as SetTarget,
                          ),
                        ),
                      );
                    }}
                  >
                    {column.label}
                  </DropdownMenuItem>
                ))
              : null}
            {one && !rounds && one.p.sets.length > 1 ? (
              <DropdownMenuItem
                onSelect={() =>
                  change(
                    layoutEdits.removeSet(layout, {
                      ...at,
                      ...one.at,
                      set: one.p.sets.length - 1,
                    }),
                  )
                }
              >
                {t("gym.programs.removeTheLastSet")}
              </DropdownMenuItem>
            ) : null}
            {item.kind === "levels"
              ? item.levels.map((level, l) =>
                  item.levels.length > 1 ? (
                    <DropdownMenuItem
                      key={level.level}
                      onSelect={() => change(layoutEdits.removeLevel(layout, { ...at, level: l }))}
                    >
                      {t("gym.programs.removeLevelN", { level: level.level })}
                    </DropdownMenuItem>
                  ) : null,
                )
              : null}
            {item.kind === "levels" ? (
              <DropdownMenuItem onSelect={() => change(layoutEdits.setItemKind(layout, at, "all"))}>
                {t("gym.programs.oneExerciseForEveryone")}
              </DropdownMenuItem>
            ) : null}
            {note ? (
              <DropdownMenuItem onSelect={() => change(layoutEdits.setNote(layout, at, 0, null))}>
                {t("gym.programs.removeTheNote")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => change(layoutEdits.takeItem(layout, at))}
            >
              {t("gym.programs.remove")}
            </DropdownMenuItem>
          </AnchoredMenu>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="end"
        className="w-auto p-0"
        // The menu it was opened from closes and hands the focus back: that is not leaving it.
        onFocusOutside={(event) => event.preventDefault()}
      >
        {copying ? (
          <CopyToWeeks
            layout={layout}
            title={t("gym.programs.copyNameToLaterWeeks", { name: `${item.label} · ${title}` })}
            weeks={later}
            chosen={later.slice(0, 1)}
            rules={copyRulesOf(item)}
            preview={(week, rule) =>
              previewLine(prescriptionsOf(progressed(item, rule, week - at.week))[0]?.p.sets ?? [])
            }
            where={(weeks) => {
              const there = weeks.some((w) =>
                layout.weeks[w]?.sessions[at.session ?? -1]?.blocks
                  .find((b) => b.label === block.label)
                  ?.items.some((i) => i.label === item.label),
              );
              return t(there ? "gym.programs.goesOnAsInPlace" : "gym.programs.goesOnAs", {
                day: dayName(session.day),
                label: item.label,
              });
            }}
            onCopy={(weeks, rule) => {
              change(layoutEdits.copyItemToWeeks(layout, at, weeks, rule));
              setCopying(false);
            }}
            onCancel={() => setCopying(false)}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** An item one place up or down: within its block, or over into the block before or after it. */
export function moveBy(layout: Layout, at: At, by: -1 | 1): Layout {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const b = at.block ?? 0;
  const i = at.item ?? 0;
  const block = session?.blocks[b];
  if (!session || !block) return layout;
  if (by < 0 && i > 0) return layoutEdits.placeItem(layout, at, { block: b, item: i - 1 });
  if (by > 0 && i < block.items.length - 1)
    return layoutEdits.placeItem(layout, at, { block: b, item: i + 1 });
  const to = b + by;
  const target = session.blocks[to];
  if (!target) return layout;
  return layoutEdits.placeItem(layout, at, { block: to, item: by < 0 ? target.items.length : 0 });
}

// --- A session --------------------------------------------------------------------------------------

/** The rounds a block may be done in, as its Select lists them. */
const ROUNDS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

/** One block of a session: its rounds when it is done in rounds, its cards, and where a new one goes. */
/**
 * An item naming a progression (stage 93 step 2): the levels it covers, from and to, and the sets
 * of each level that has its own (a level without does the nearest below's). Only what the item
 * needs to be made and changed; how it looks is the builder redesign's.
 */
function ProgressionCard({
  layout,
  at,
  item,
  names,
  progression,
  change,
  rounds,
}: {
  layout: Layout;
  at: At;
  item: ProgressionItem;
  names: BankNames | null;
  progression: ProgressionChoice | undefined;
  change: Change;
  rounds: boolean;
}) {
  const [wrong, setWrong] = useState<string | null>(null);
  const count = Math.max(progression?.levels.length ?? 0, item.to, 1);
  const numbers = Array.from({ length: count }, (_, i) => i + 1);
  const own = new Set(item.levels.map((l) => l.level));
  const nameAt = (level: number) => {
    const exercise = progression?.levels[level - 1];
    return exercise ? (names?.get(exercise)?.name ?? "") : "";
  };
  const range = (which: "from" | "to") => (
    <Select
      value={String(item[which])}
      onValueChange={(value) => {
        const n = Number(value);
        change(
          layoutEdits.setProgressionRange(
            layout,
            at,
            which === "from" ? n : item.from,
            which === "to" ? n : item.to,
          ),
        );
      }}
    >
      <SelectTrigger
        className="h-8 w-28"
        size="sm"
        aria-label={t(which === "from" ? "gym.programs.firstLevelOf" : "gym.programs.lastLevelOf", {
          name: item.label,
        })}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {numbers.map((n) => (
          <SelectItem key={n} value={String(n)}>
            {t("gym.programs.levelN", { n })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <div
      className="flex flex-col gap-2 self-stretch rounded-lg border p-3"
      data-testid="progression-item"
      data-label={item.label}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {item.label} {item.name ?? progression?.name ?? t("gym.programs.progression")}
        </span>
        {range("from")}
        {range("to")}
        <Button
          className="h-8 ml-auto"
          variant="ghost"
          size="sm"
          onClick={() => change(layoutEdits.removeItem(layout, at))}
        >
          {t("gym.programs.remove")}
        </Button>
      </div>
      {item.levels.map((entry, index) => (
        <LevelSets
          key={entry.level}
          className="self-stretch"
          data-testid="level"
          level={t("gym.programs.levelN", { n: entry.level })}
          name={nameAt(entry.level)}
          sets={
            <div className="flex flex-col gap-1 self-stretch">
              <SetTable
                layout={layout}
                at={{ ...at, level: index }}
                p={{ exercise: progression?.levels[entry.level - 1] ?? "", sets: entry.sets }}
                measure={names?.get(progression?.levels[entry.level - 1] ?? "")?.measure}
                change={change}
                rounds={rounds}
                each={false}
                asked={[]}
                labelled
                onWrong={setWrong}
              />
              {item.levels.length > 1 ? (
                <Button
                  className="h-8 self-start"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    change(layoutEdits.removeProgressionLevel(layout, { ...at, level: index }))
                  }
                >
                  {t("gym.programs.removeLevelN", { level: entry.level })}
                </Button>
              ) : null}
            </div>
          }
        />
      ))}
      {numbers.some((n) => !own.has(n)) ? (
        <Select
          value=""
          onValueChange={(value) =>
            change(layoutEdits.addProgressionLevel(layout, at, Number(value)))
          }
        >
          <SelectTrigger
            className="h-8 w-48"
            size="sm"
            aria-label={t("gym.programs.setsForALevelOf", { name: item.label })}
          >
            <SelectValue placeholder={t("gym.programs.addLevel")} />
          </SelectTrigger>
          <SelectContent>
            {numbers
              .filter((n) => !own.has(n))
              .map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t("gym.programs.levelN", { n })}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      ) : null}
      {wrong ? <FieldError data-testid="fault">{wrong}</FieldError> : null}
    </div>
  );
}

function BlockPart({
  layout,
  at,
  names,
  faults,
  change,
  useBankSearch,
  onAddToBank,
  dragging,
  onDrag,
  progressions,
}: {
  layout: Layout;
  at: At;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: AddToBank | undefined;
  dragging: At | null;
  onDrag: (at: At | null) => void;
  progressions: readonly ProgressionChoice[];
}) {
  const phone = useIsMobile();
  const [adding, setAdding] = useState(false);
  const [naming, setNaming] = useState(false);
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  if (!block) return null;
  const rounds = inRounds(block);
  // An exercise of a block done in rounds has one target a round: its other sets go.
  const setRounds = (n: number | null) => {
    let next = layoutEdits.setBlock(layout, at, { rounds: n });
    if (n && !rounds)
      block.items.forEach((item, i) => {
        for (const x of prescriptionsOf(item)) {
          const first = x.p.sets[0];
          if (first && x.p.sets.length > 1)
            next = layoutEdits.setSets(next, { ...at, item: i, ...x.at }, [first]);
        }
      });
    change(next);
  };
  return (
    <OutlineGroup
      className="self-stretch max-w-190"
      data-testid="block"
      data-label={block.label}
      label={block.label}
      hasNote={Boolean(block.roundsText)}
      note={block.roundsText}
      rows={
        <div className="flex flex-col gap-2 pt-3 self-stretch">
          {rounds && block.rounds ? (
            <Select
              value={String(block.rounds)}
              onValueChange={(value) => setRounds(value === "none" ? null : Number(value))}
            >
              <SelectTrigger
                className={phone ? "h-11 w-35" : "h-8 w-35"}
                size={phone ? "touch" : "sm"}
                aria-label={t("gym.programs.roundsOfBlock", { block: block.label })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROUNDS.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {t("gym.programs.nRounds", { n })}
                  </SelectItem>
                ))}
                <SelectItem value="none">{t("gym.programs.noRounds")}</SelectItem>
              </SelectContent>
            </Select>
          ) : null}
          {block.items.map((item, i) =>
            item.kind === "progression" ? (
              <ProgressionCard
                key={item.label}
                layout={layout}
                at={{ ...at, item: i }}
                item={item}
                names={names}
                progression={progressions.find((p) => p.id === item.progression)}
                change={change}
                rounds={rounds}
              />
            ) : (
              <ItemCard
                key={item.label}
                layout={layout}
                at={{ ...at, item: i }}
                item={item}
                names={names}
                faults={faults}
                change={change}
                useBankSearch={useBankSearch}
                onAddToBank={onAddToBank}
                dragging={dragging}
                onDrag={onDrag}
              />
            ),
          )}
          {naming ? (
            <Select
              defaultOpen
              onOpenChange={(open) => (open ? null : setNaming(false))}
              onValueChange={(id) => {
                const found = progressions.find((p) => p.id === id);
                if (found) {
                  change(layoutEdits.addProgressionItem(layout, at, found.id, found.levels.length));
                }
                setNaming(false);
              }}
            >
              <SelectTrigger
                className="h-8 w-60"
                size="sm"
                aria-label={t("gym.programs.addAProgressionTo", { block: block.label })}
              >
                <SelectValue placeholder={t("gym.programs.progression")} />
              </SelectTrigger>
              <SelectContent>
                {progressions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {adding ? (
            <ExercisePicker
              label={`${block.label}${block.items.length + 1}`}
              name={t("gym.programs.addAnItemToBlock", { block: block.label })}
              useBankSearch={useBankSearch}
              onAddToBank={onAddToBank}
              onPick={(entry) => {
                change(
                  rounds
                    ? oneSetEach(layoutEdits.addItem(layout, at, entry.id, entry), at)
                    : layoutEdits.addItem(layout, at, entry.id, entry),
                );
                setAdding(false);
              }}
              onClose={() => setAdding(false)}
            />
          ) : (
            <div className="flex gap-2 items-center self-stretch">
              <InsertPoint label={t("gym.programs.exercise")} onPress={() => setAdding(true)} />
              {progressions.length ? (
                <InsertPoint
                  label={t("gym.programs.progression")}
                  onPress={() => setNaming(true)}
                />
              ) : null}
              {rounds ? null : (
                <InsertPoint label={t("gym.programs.rounds")} onPress={() => setRounds(3)} />
              )}
            </div>
          )}
        </div>
      }
    />
  );
}

/** The last item of a block left with one set: an exercise added to a block done in rounds. */
function oneSetEach(layout: Layout, at: At): Layout {
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  const i = (block?.items.length ?? 0) - 1;
  const item = block?.items[i];
  const first = item ? prescriptionsOf(item)[0] : undefined;
  if (!first?.p.sets[0]) return layout;
  return layoutEdits.setSets(layout, { ...at, item: i, ...first.at }, [first.p.sets[0]]);
}

/** What a session's more button opens: copying it or its week to other weeks, its day, and removing it. */
function SessionMenu({
  layout,
  at,
  change,
  onCopy,
}: {
  layout: Layout;
  at: At;
  change: Change;
  onCopy: (what: "session" | "week") => void;
}) {
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const others = layout.weeks.length > 1;
  if (!session) return null;
  return (
    <>
      <DropdownMenuItem disabled={!others} onSelect={() => onCopy("session")}>
        {t("gym.programs.copyThisSessionToOtherWeeks")}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!others} onSelect={() => onCopy("week")}>
        {t("gym.programs.copyWeekToOtherWeeks", { n: at.week + 1 })}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>{t("gym.programs.day")}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={String(session.day)}
            onValueChange={(day) =>
              change(layoutEdits.setSession(layout, at, { day: Number(day) }))
            }
          >
            {[1, 2, 3, 4, 5, 6, 7].map((day) => (
              <DropdownMenuRadioItem key={day} value={String(day)}>
                {dayName(day)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuItem onSelect={() => change(layoutEdits.addSession(layout, at.week))}>
        {t("gym.programs.addASession")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        variant="destructive"
        onSelect={() => change(layoutEdits.removeSession(layout, at))}
      >
        {t("gym.programs.removeThisSession")}
      </DropdownMenuItem>
    </>
  );
}

/** "No sessions yet": a week with nothing in it, and the one action that fills it. */
function EmptyWeek({ layout, week, change }: { layout: Layout; week: number; change: Change }) {
  const phone = useIsMobile();
  return (
    <PanelStack
      className="w-100 max-w-full"
      content={
        <>
          <PanelNote className="self-stretch" text={t("gym.programs.noSessionsYet")} />
          <Button
            className={phone ? "h-11" : "h-8"}
            variant="outline"
            size={phone ? "touch" : "sm"}
            onClick={() => change(layoutEdits.addSession(layout, week))}
          >
            {t("gym.programs.addSession")}
          </Button>
        </>
      }
    />
  );
}

export interface ProgramDocumentProps {
  layout: Layout;
  /** The session shown, and where it is. */
  at: At;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: AddToBank | undefined;
  /** Another session is chosen (the phone's list of sessions). */
  onShow: (at: At) => void;
  /** The last change could not be saved for a reason the host gave no place for (or none). */
  notSaved: { message: string; onRetry: () => void } | null;
  /** The progressions an item may name, each with its levels' exercises in order. */
  progressions?: readonly ProgressionChoice[] | undefined;
}

/** A progression an item may name (stage 93 step 2). */
export interface ProgressionChoice {
  id: string;
  name: string;
  levels: readonly string[];
}

/**
 * The open session, edited where it stands: its name and focus, its warm-up, each block's cards,
 * and where a new block goes. On a phone its title is the list of the program's sessions.
 */
export function ProgramDocument({
  layout,
  at,
  names,
  faults,
  change,
  useBankSearch,
  onAddToBank,
  onShow,
  notSaved,
  progressions,
}: ProgramDocumentProps) {
  const phone = useIsMobile();
  const [dragging, setDragging] = useState<At | null>(null);
  const [menu, setMenu] = useState(false);
  const [copying, setCopying] = useState<"session" | "week" | null>(null);
  const [newBlock, setNewBlock] = useState(false);
  const [warming, setWarming] = useState(false);
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const refused = notSaved ? (
    <Alert className="self-stretch max-w-190" variant="destructive" data-testid="save-refused">
      <AlertTitle>{t("gym.programs.yourLastChangeIsNotSaved")}</AlertTitle>
      <AlertDescription>{notSaved.message}</AlertDescription>
      <AlertAction>
        <Button className="h-8" variant="outline" size="sm" onClick={notSaved.onRetry}>
          {t("gym.programs.tryAgain")}
        </Button>
      </AlertAction>
    </Alert>
  ) : null;
  const all = layout.weeks.flatMap((w, wi) =>
    w.sessions.map((_, si) => ({ week: wi, session: si })),
  );
  const chooser =
    phone && all.length ? (
      <Select
        value={session ? `${at.week}:${at.session ?? 0}` : ""}
        onValueChange={(value) => {
          const [w, s] = value.split(":").map(Number);
          onShow({ week: w ?? 0, session: s ?? 0 });
        }}
      >
        <SelectTrigger
          className="h-11 self-stretch"
          size="touch"
          aria-label={t("gym.programs.session")}
        >
          <SelectValue placeholder={t("gym.programs.chooseASession")} />
        </SelectTrigger>
        <SelectContent>
          {all.map((x) => (
            <SelectItem key={`${x.week}:${x.session}`} value={`${x.week}:${x.session}`}>
              {sessionChoice(layout, x.week, x.session)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null;
  if (!session)
    return (
      <>
        {refused}
        {chooser}
        <EmptyWeek layout={layout} week={at.week} change={change} />
      </>
    );
  const warmup = session.warmup?.text?.trim() ?? "";
  const others = layout.weeks.map((_, w) => w).filter((w) => w !== at.week);
  const dayWords = dayName(session.day);
  return (
    <>
      {refused}
      <div
        className="relative self-stretch"
        id={`session-${at.week}-${at.session}`}
        data-testid="session"
      >
        <ProgramSession
          className="self-stretch overflow-visible"
          title={
            <>
              {chooser}
              <Popover open={copying !== null} onOpenChange={(open) => !open && setCopying(null)}>
                <PopoverAnchor asChild>
                  <div className="relative self-stretch max-w-190">
                    <SessionTitle
                      className="self-stretch"
                      when={sessionWhen(layout, at.week, at.session ?? 0)}
                      title={session.name}
                      sessionNameEdit={
                        <InlineEdit
                          className="-ml-1.5"
                          label={t("gym.programs.sessionName")}
                          value={session.name}
                          onValueChange={(name) =>
                            change(layoutEdits.setSession(layout, at, { name }))
                          }
                        />
                      }
                      hasFocus
                      focus={session.focus}
                      focusEdit={
                        <InlineEdit
                          className="-ml-1.5 text-muted-foreground"
                          size="text"
                          label={t("gym.programs.focus")}
                          value={session.focus || t("gym.programs.addAFocus")}
                          onValueChange={(focus) =>
                            change(layoutEdits.setSession(layout, at, { focus }))
                          }
                        />
                      }
                      hasMore
                      gymProgramsBookClassPress={{
                        "aria-label": t("gym.programs.moreFor", { name: session.name }),
                        onClick: () => setMenu(true),
                      }}
                    />
                    <AnchoredMenu open={menu} onOpenChange={setMenu}>
                      <SessionMenu layout={layout} at={at} change={change} onCopy={setCopying} />
                    </AnchoredMenu>
                  </div>
                </PopoverAnchor>
                <PopoverContent
                  align="end"
                  className="w-auto p-0"
                  // The menu it was opened from closes and hands the focus back: that is not leaving it.
                  onFocusOutside={(event) => event.preventDefault()}
                >
                  {copying ? (
                    <CopyToWeeks
                      layout={layout}
                      title={
                        copying === "session"
                          ? t("gym.programs.copyNameToOtherWeeks", {
                              name: `${dayWords} · ${session.name}`,
                            })
                          : t("gym.programs.copyWeekToOtherWeeks", { n: at.week + 1 })
                      }
                      weeks={others}
                      chosen={others.filter((w) => w === at.week + 1)}
                      where={(weeks) =>
                        copying === "week"
                          ? t("gym.programs.takesThePlaceOfEverySession")
                          : weeks.some((w) =>
                                layout.weeks[w]?.sessions.some((s) => s.day === session.day),
                              )
                            ? t("gym.programs.goesOnDayInPlace", { day: dayWords })
                            : t("gym.programs.goesOnDay", { day: dayWords })
                      }
                      onCopy={(weeks) => {
                        change(
                          copying === "session"
                            ? layoutEdits.copySessionToWeeks(layout, at, weeks)
                            : layoutEdits.copyWeekToWeeks(layout, at.week, weeks),
                        );
                        setCopying(null);
                      }}
                      onCancel={() => setCopying(null)}
                    />
                  ) : null}
                </PopoverContent>
              </Popover>
            </>
          }
          warmUp={
            warmup || warming ? (
              <OutlineGroup
                className="self-stretch max-w-190"
                label={t("gym.programs.warmUp")}
                hasNote={false}
                rows={
                  <OutlineBody
                    className="self-stretch"
                    content={
                      <InlineEdit
                        key={warmup ? "warm-up" : "new"}
                        className="max-w-full"
                        size="text"
                        label={t("gym.programs.warmUp")}
                        state={warmup ? "rest" : "editing"}
                        value={warmup}
                        onValueChange={(text) => {
                          setWarming(false);
                          change(layoutEdits.setWarmup(layout, at, text));
                        }}
                      />
                    }
                  />
                }
              />
            ) : (
              <InsertPoint label={t("gym.programs.warmUp")} onPress={() => setWarming(true)} />
            )
          }
          blocks={
            <>
              {session.blocks.map((block, b) => (
                <BlockPart
                  key={block.label}
                  layout={layout}
                  at={{ ...at, block: b }}
                  names={names}
                  faults={faults}
                  change={change}
                  useBankSearch={useBankSearch}
                  onAddToBank={onAddToBank}
                  dragging={dragging}
                  onDrag={setDragging}
                  progressions={progressions ?? []}
                />
              ))}
              {newBlock ? (
                <div className="self-stretch max-w-190">
                  <ExercisePicker
                    label={nextBlockLabel(session.blocks.map((b) => b.label))}
                    name={t("gym.programs.theFirstExerciseOfANewBlock")}
                    useBankSearch={useBankSearch}
                    onAddToBank={onAddToBank}
                    onPick={(entry) => {
                      change(layoutEdits.addBlockWithItem(layout, at, entry.id, entry));
                      setNewBlock(false);
                    }}
                    onClose={() => setNewBlock(false)}
                  />
                </div>
              ) : null}
            </>
          }
          addBlock={!newBlock && session.blocks.length < 10}
          insertPointPress={{ onPress: () => setNewBlock(true) }}
        />
      </div>
    </>
  );
}

/** The label a new block's first exercise will take: the next free letter and 1. */
function nextBlockLabel(taken: readonly string[]): string {
  for (let c = 65; c < 91; c += 1) {
    const label = String.fromCharCode(c);
    if (!taken.includes(label)) return `${label}1`;
  }
  return "";
}

// --- To check ---------------------------------------------------------------------------------------

/** What the draft still needs, as the header's "to check" button lists it: each with where and its action. */
export function ToCheckList({
  checks,
  onCheck,
}: {
  checks: readonly CheckData[];
  onCheck: (check: CheckData) => void;
}) {
  return (
    <div className="flex flex-col self-stretch" data-testid="to-check">
      {checks.map((check) => (
        <ToCheckItem
          key={check.id}
          className="self-stretch"
          where={check.where}
          what={check.problem}
          hasAction={Boolean(check.action)}
          action={check.action}
          onAction={() => onCheck(check)}
        />
      ))}
    </div>
  );
}
