// The builder's hand-drawn places (redrawn as the sheet, 2026-12-12): one session of the open week
// as a document edited where it stands. A block is a letter in the margin with a line down it
// (Block); an exercise is a flat row (ExerciseRow) whose sets are a grid of cells typed into
// (SetGrid, SheetCell); levels typed by
// the coach are a ladder of rows, each with its own sets (LevelLadder, LevelRow). An exercise is
// added in place from the bank (AddingRow, PickerResult), moved by its grip, and copied to other
// weeks from a panel under it (CopyPanel). In one person's program each exercise also shows where
// that person stands on it, as the host worked it out (ProgressCell, ProgressHistory). The document
// and the phone's session go in the view's places (BuilderView). They hold no rules and no reads:
// what they show comes from the pack's client (`setColumns`, `columnValue`, `copyRulesOf`,
// `standingWords`…) and every change is one of `layoutEdits`, handed to `change`, which saves the
// working copy through the host's `record.update`.

import { formatDay, plural } from "@composable-os/client";
import {
  type At,
  type BankNames,
  blockNote,
  type CheckData,
  type CopyRule,
  columnStart,
  columnsToAdd,
  columnValue,
  copyRulesOf,
  copyToWords,
  dayName,
  daysLine,
  exerciseName,
  faultsUnder,
  type Item,
  initialsOf,
  inRounds,
  kgOfPercent,
  type LadderLevel,
  type Layout,
  ladderExercises,
  ladderMode,
  layoutEdits,
  levelNames,
  MAX_CARD_LEVELS,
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
  type Standing,
  sameSets,
  sessionTab,
  setColumns,
  standingRows,
  standingTitle,
  standingWords,
  weeksByPhase,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import { AddRow } from "../programs-parts/add-row.tsx";
import { AddingRow } from "../programs-parts/adding-row.tsx";
import { Block } from "../programs-parts/block.tsx";
import { CopyPanel } from "../programs-parts/copy-panel.tsx";
import { CopyPreviewLine } from "../programs-parts/copy-preview-line.tsx";
import { ExerciseRow } from "../programs-parts/exercise-row.tsx";
import { HistoryRow } from "../programs-parts/history-row.tsx";
import { LevelBar } from "../programs-parts/level-bar.tsx";
import { LevelCount } from "../programs-parts/level-count.tsx";
import { LevelLadder } from "../programs-parts/level-ladder.tsx";
import { LevelRow } from "../programs-parts/level-row.tsx";
import { PhaseWeeks } from "../programs-parts/phase-weeks.tsx";
import { PickerResult } from "../programs-parts/picker-result.tsx";
import { ProgramSession } from "../programs-parts/program-session.tsx";
import { ProgressCell } from "../programs-parts/progress-cell.tsx";
import { ProgressHistory } from "../programs-parts/progress-history.tsx";
import { ProgressionRow } from "../programs-parts/progression-row.tsx";
import { RoundsMark } from "../programs-parts/rounds-mark.tsx";
import { SessionHeader } from "../programs-parts/session-header.tsx";
import { SessionTabs } from "../programs-parts/session-tabs.tsx";
import { SetGrid } from "../programs-parts/set-grid.tsx";
import { SetGridCell } from "../programs-parts/set-grid-cell.tsx";
import { SetGridHead } from "../programs-parts/set-grid-head.tsx";
import { SetGridRow } from "../programs-parts/set-grid-row.tsx";
import { HistoryChart } from "../programs-parts/sparkline.tsx";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Command, CommandGroup, CommandItem, CommandList } from "../ui-command/command.tsx";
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
import { Tabs, TabsList, TabsTrigger } from "../ui-tabs/tabs.tsx";
import { ToCheckItem } from "../ui-to-check/to-check.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { SheetCell } from "./sheet-cell.tsx";

/**
 * How wide an element is drawn, kept as it changes: a row is laid out by the room the document
 * has, not by the window (the document sits beside the contents, and the page beside a menu).
 * Nothing (0) until it is measured, when the row is drawn as on a wide page.
 */
function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry?.contentRect.width ?? 0)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width];
}

// What a row needs across, as the design draws it: the gutter beside a block, the label and name
// columns with their gaps, a grid's lead and each of its columns, the cell beside it in one
// person's program, and a ladder's level column and the room it keeps at its right.
const GUTTER = 56;
const NAME = 34 + 250 + 36;
const GRID_LEAD = 44;
const GRID_COLUMN = 72;
const PROGRESS = 222;
const LADDER = 34 + 150 + 130;
const LADDER_PERSON = 60 + 150 + PROGRESS;

/**
 * Words edited in place that may run to more than a line (a warm-up, a note, a focus): they wrap
 * inside their place. InlineEdit draws its words on one line, so a long line ran off a phone's
 * edge.
 */
const WRAPS = "max-w-full text-left whitespace-normal [&>span]:min-w-0 [&>span]:shrink";

/** One exercise of the bank as a picker lists it. */
export interface BankEntry {
  id: string;
  name: string;
  measure?: string | null;
  /** The equipment it names, as a line: `Barbell`. */
  equipment?: string;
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
 * The design's "Adding in place": the row being added, its name typed where the name will stand,
 * and the bank's matches under it. Enter takes the first; what the bank does not have is added to
 * it from here by who may. Where a progression may go, the progressions are listed first, and an
 * exercise that is a level of one says so.
 */
export function ExercisePicker({
  label,
  name,
  useBankSearch,
  onPick,
  onAddToBank,
  onClose,
  progressions = [],
  onPickProgression,
  names,
  forClass = true,
}: {
  /** The label the new exercise will take (`B3`), or what is being swapped. */
  label: string;
  /** What the field is for, to a screen reader. */
  name: string;
  useBankSearch: UseBankSearch;
  onPick: (entry: BankEntry) => void;
  onAddToBank?: AddToBank | undefined;
  onClose: () => void;
  /** The progressions to list first; none where only an exercise may go (a swap, a level). */
  progressions?: readonly ProgressionChoice[] | undefined;
  onPickProgression?: ((progression: ProgressionChoice) => void) | undefined;
  /** The bank's names, to say a progression's levels. */
  names?: BankNames | null | undefined;
  /** A class's program: an exercise that is a level of a progression says to use that instead. */
  forClass?: boolean | undefined;
}) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const found = useBankSearch(query).slice(0, 8);
  const typed = query.trim();
  const exact = found.some((entry) => entry.name.toLowerCase() === typed.toLowerCase());
  const offerNew = Boolean(onAddToBank) && typed.length > 0 && !exact;
  // Progressions whose name, or a level's, holds what was typed: listed before the exercises.
  const levelName = (p: ProgressionChoice, n: number) => rungName(p, n, names);
  const ladders = onPickProgression
    ? progressions
        .filter((p) => {
          const q = typed.toLowerCase();
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            p.levels.some((_, n) => levelName(p, n).toLowerCase().includes(q))
          );
        })
        .slice(0, 4)
    : [];
  // The progression an exercise is a level of, and which level.
  const levelOf = (exercise: string) => {
    if (!onPickProgression) return null;
    for (const p of progressions) {
      const n = p.levels.findIndex((_, i) => rungExercises(p, i).includes(exercise));
      if (n >= 0) return { progression: p, level: n + 1 };
    }
    return null;
  };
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
          <AddingRow
            className="self-stretch"
            code={label}
            query={query}
            inputPress={{
              ref: (el: HTMLInputElement | null) => el?.focus(),
              "aria-label": name,
              placeholder: t("gym.programs.searchTheExerciseBank"),
              defaultValue: undefined,
              value: query,
              onChange: (event) => setQuery(event.target.value),
              onKeyDown: (event) => {
                if (event.key === "Escape") onClose();
              },
            }}
          />
        </PopoverAnchor>
        <PopoverContent
          align="start"
          alignOffset={46}
          className="w-135 max-w-[calc(100vw-2rem)] p-1"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={onClose}
          onEscapeKeyDown={onClose}
        >
          <CommandList>
            {ladders.length ? (
              <CommandGroup heading={t("gym.programs.progressions")}>
                {ladders.map((p) => (
                  <CommandItem
                    key={p.id}
                    className="self-stretch p-0"
                    value={`progression-${p.id}`}
                    data-testid="pick-progression"
                    onSelect={() => onPickProgression?.(p)}
                  >
                    <PickerResult
                      className="min-w-0 flex-1"
                      kind="progression"
                      name={p.name}
                      levels={p.levels.map((_, n) => levelName(p, n)).join(" › ")}
                      meta={plural(p.levels.length, "level")}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {found.length ? (
              <CommandGroup heading={t("gym.programs.exercises")}>
                {found.map((entry) => {
                  const rung = levelOf(entry.id);
                  return (
                    <CommandItem
                      key={entry.id}
                      className="self-stretch p-0"
                      value={entry.id}
                      onSelect={() => onPick(entry)}
                    >
                      <PickerResult
                        className="min-w-0 flex-1"
                        kind="exercise"
                        name={entry.name}
                        meta={
                          entry.measure && MEASURE[entry.measure]
                            ? t(MEASURE[entry.measure] ?? "")
                            : ""
                        }
                        hasDetail={Boolean(rung)}
                        {...(rung
                          ? {
                              detail: t("gym.programs.levelNOfName", {
                                n: rung.level,
                                name: rung.progression.name,
                              }),
                            }
                          : {})}
                        hasHint={Boolean(rung)}
                        {...(rung
                          ? {
                              hint: t(
                                forClass
                                  ? "gym.programs.useNameInsteadEachMember"
                                  : "gym.programs.useNameInstead",
                                { name: rung.progression.name },
                              ),
                            }
                          : {})}
                      />
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}
            {offerNew ? (
              <CommandItem
                className={cn("self-stretch p-0", found.length && "mt-1 border-t border-border")}
                value="add-to-the-bank"
                disabled={adding}
                onSelect={() => void add()}
              >
                <PickerResult
                  className="min-w-0 flex-1"
                  kind="add"
                  name={t("gym.programs.addNameToTheLibrary", { name: typed })}
                />
              </CommandItem>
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

// --- An exercise's sets -----------------------------------------------------------------------------

/** A cell whose words could not be read: kept as typed and marked, with why. */
interface Wrong {
  row: number;
  column: string;
  value: string;
  message: string;
}

/** A set without the values that were cleared. */
function clean(set: Record<string, unknown>): SetTarget {
  return Object.fromEntries(
    Object.entries(set).filter(([, value]) => value !== undefined && value !== ""),
  ) as unknown as SetTarget;
}

/** What a fault cell asks for when an exercise has no sets yet, by how it is measured. */
const askFor = (measure: string | null | undefined) =>
  t(
    measure === "hold"
      ? "gym.programs.addTheHold"
      : measure === "time"
        ? "gym.programs.addTheTime"
        : "gym.programs.addTheReps",
  );

/** What a set shows in a column of the grid: a percentage without its sign, which the column says. */
const cellValue = (set: SetTarget, column: SetColumn) =>
  column === "percent" ? columnValue(set, column).replace("%", "") : columnValue(set, column);

/** A grid column's width on a desk; on a phone the columns share the row. */
const COLUMN = "desk:w-18 desk:shrink-0 phone:min-w-0 phone:flex-1";
const LEAD = "desk:w-11 phone:w-9 shrink-0";

/**
 * One exercise's sets as the grid's rows: one row for all the sets when they are the same (`3×`),
 * or a numbered row each, a value that repeats the set above drawn faint. In a block done in
 * rounds a row has no count. Each cell is typed where it stands; what cannot be read stays as
 * typed, marked, and `onWrong` says why. In one person's program a percentage of their one-rep max
 * is followed by the kilograms it comes to, worked out by the host and only read.
 */
function SetRows({
  layout,
  at,
  p,
  measure,
  change,
  rounds,
  each,
  columns,
  standing,
  compact,
  inherited = false,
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
  columns: readonly { key: SetColumn; label: string }[];
  standing?: Standing | undefined;
  /** Drawn as on a phone: the columns share the row, each cell 44 high. */
  compact: boolean;
  /** The sets are the level below's, shown faint until one is typed over. */
  inherited?: boolean;
  onWrong: (message: string | null) => void;
}) {
  const size = compact ? "touch" : "default";
  const [wrong, setWrongCell] = useState<Wrong | null>(null);
  const setWrong = (next: Wrong | null) => {
    setWrongCell(next);
    onWrong(next?.message ?? null);
  };
  // No sets yet (a draft the host found without them): one row to type the first into.
  const sets = p.sets.length ? p.sets : [newSet(measure)];
  const collapsed = rounds || (sameSets(p.sets) && !each);
  const rows = collapsed
    ? [{ n: 0, marker: rounds ? "" : `${p.sets.length || 1}×`, set: sets[0] as SetTarget }]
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
  const kilos = Boolean(standing?.loads.length) && columns.some((c) => c.key === "percent");
  return (
    <>
      {rows.map((row) => {
        const above = collapsed ? undefined : sets[row.n - 1];
        return (
          <SetGridRow
            key={row.n}
            className="phone:self-stretch"
            size={size}
            data-testid="sets"
            cells={
              <>
                {rounds ? (
                  <SetGridHead className={LEAD} size={size} label="" />
                ) : (
                  <SetGridCell className={LEAD} kind="set" size={size} value={row.marker} />
                )}
                {columns.map((column, c) => {
                  const bad =
                    wrong && wrong.row === row.n && wrong.column === column.key ? wrong : null;
                  const value = p.sets.length ? cellValue(row.set, column.key) : "";
                  const missing = !p.sets.length && c === 0;
                  const cell = (
                    <SheetCell
                      key={column.key}
                      className={missing || bad ? "shrink-0" : COLUMN}
                      size={size}
                      value={bad ? bad.value : missing ? askFor(measure) : value}
                      fault={Boolean(bad) || missing}
                      faint={
                        inherited ||
                        Boolean(above && value && cellValue(above, column.key) === value)
                      }
                      whole={column.key === "reps" || column.key === "holds"}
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
                  if (column.key !== "percent" || !kilos) return cell;
                  return [
                    cell,
                    <SheetCell
                      key="kg"
                      className={COLUMN}
                      size={size}
                      faint
                      value={kgOfPercent(standing, row.set.percent)}
                      name={t("gym.programs.kg")}
                    />,
                  ];
                })}
              </>
            }
          />
        );
      })}
    </>
  );
}

/** The grid's row of column names, over an exercise's sets or a ladder of levels. */
function headCells(
  columns: readonly { key: SetColumn; label: string }[],
  options: { rounds: boolean; kilos: boolean; phone: boolean },
) {
  const size = options.phone ? "touch" : "default";
  return (
    <>
      <SetGridHead
        className={LEAD}
        size={size}
        label={options.rounds ? "" : t("gym.programs.set")}
      />
      {columns.flatMap((column) => [
        <SetGridHead key={column.key} className={COLUMN} size={size} label={column.label} />,
        ...(column.key === "percent" && options.kilos
          ? [<SetGridHead key="kg" className={COLUMN} size={size} label={t("gym.programs.kg")} />]
          : []),
      ])}
    </>
  );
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
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  const item = block?.items[at.item ?? -1];
  if (!block || !item) return null;
  const found =
    prescriptionsOf(item).find((x) => (at.level === undefined ? true : x.at.level === at.level)) ??
    prescriptionsOf(item)[0];
  if (!found) return null;
  const place = { ...at, ...found.at };
  const p = found.p;
  const rounds = inRounds(block);
  const sets = p.sets.length ? p.sets : [newSet()];
  const first = sets[0] as SetTarget;
  const columns = setColumns(sets, []);
  const bad = (column: string) => (wrong?.column === column ? wrong : null);
  return (
    <div className="flex flex-col gap-1 self-stretch">
      <SetLine
        className="self-stretch"
        data-testid="sets"
        cells={
          <>
            {rounds ? null : (
              <SetCell
                className="min-w-0 flex-1"
                label={t("gym.programs.sets")}
                value={String(p.sets.length || 1)}
                whole
                state={bad("sets") ? "invalid" : "rest"}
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
                      place,
                      Array.from({ length: read.count }, () => ({ ...first })),
                    ),
                  );
                }}
              />
            )}
            {columns.map((column) => {
              const value = p.sets.length ? columnValue(first, column.key) : "";
              const typed = bad(column.key);
              return (
                <SetCell
                  key={column.key}
                  className="min-w-0 flex-1"
                  label={column.label}
                  value={typed ? typed.value : value || "–"}
                  whole={column.key === "reps" || column.key === "holds"}
                  state={typed ? "invalid" : value ? "rest" : "none"}
                  onValueChange={(text) => {
                    const read = readColumn(column.key, text === "–" ? "" : text);
                    if (!read.ok)
                      return setWrong({
                        row: 0,
                        column: column.key,
                        value: text,
                        message: read.message,
                      });
                    setWrong(null);
                    change(
                      layoutEdits.setSets(
                        layout,
                        place,
                        sets.map((set) => clean({ ...set, ...read.values })),
                      ),
                    );
                  }}
                />
              );
            })}
          </>
        }
      />
      {wrong?.message ? <FieldError data-testid="fault">{wrong.message}</FieldError> : null}
    </div>
  );
}

// --- Where a person stands --------------------------------------------------------------------------

/**
 * The cell beside an exercise in one person's program: their trend, the latest figure with its
 * day and how far it has moved, and their history under it when it is pointed at or pressed.
 */
function StandingCell({ name, standing }: { name: string; standing: Standing }) {
  const [open, setOpen] = useState(false);
  const words = standingWords(standing);
  if (!words) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the cell inside is the control; pointing at it shows the same history */}
        <div
          className="phone:self-stretch"
          data-testid="standing"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
        >
          <ProgressCell
            className="desk:w-52.5 desk:shrink-0 phone:self-stretch"
            figure={words.figure}
            when={words.when}
            hasChange={Boolean(words.change)}
            {...(words.change ? { change: words.change } : {})}
            hasTail={Boolean(words.tail)}
            {...(words.tail ? { tail: words.tail } : {})}
            sparklinePoints={standing.trend}
            rootPress={{
              "aria-label": t("gym.programs.historyOf", { name }),
              "aria-expanded": open,
              onClick: () => setOpen(!open),
            }}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="end"
        className="w-75 p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <ProgressHistory
          data-testid="standing-history"
          title={standingTitle(name, standing)}
          period={t("gym.programs.last3Months")}
          chart={<HistoryChart points={standing.trend} />}
          rows={standingRows(standing).map((row) => (
            <HistoryRow
              key={row.id}
              className="self-stretch"
              date={row.date}
              what={row.what}
              value={row.value}
              hasBest={row.best}
            />
          ))}
        />
      </PopoverContent>
    </Popover>
  );
}

// --- An exercise's row ------------------------------------------------------------------------------

/** A row's action as the design draws it: a quiet link under the name, a full press on a phone. */
function RowLink({
  label,
  compact,
  onPress,
}: {
  label: string;
  /** The row is drawn as on a phone. */
  compact: boolean;
  onPress: () => void;
}) {
  return compact ? (
    <Button className="h-11 text-muted-foreground" variant="link" size="touch" onClick={onPress}>
      {label}
    </Button>
  ) : (
    <Button
      className="text-xs font-normal text-muted-foreground"
      variant="link"
      size="inline"
      onClick={onPress}
    >
      {label}
    </Button>
  );
}

/** What a row is marked for when its exercise is not right yet; nothing when it is. */
function rowFault(
  item: Item,
  names: BankNames | null,
  hostFaults: readonly string[],
): string | null {
  const all = prescriptionsOf(item).map((x) => x.p);
  if (all.some((p) => notInBank(p, names))) return t("gym.programs.notInTheExerciseBank");
  return hostFaults[0] ?? null;
}

/**
 * One item of a block as its row: its label and name, its sets as a grid (levels a ladder, each
 * with its own sets), its note with who it is for, and its links under the name when the row is
 * pointed at or holds the focus; the rest under its more button. Moved by its grip (dragged, or
 * Alt and an arrow key), copied to later weeks from the panel under it.
 */
function ItemRow({
  layout,
  at,
  item,
  names,
  faults,
  change,
  useBankSearch,
  onAddToBank,
  standing,
  room,
  dragging,
  onDrag,
}: {
  layout: Layout;
  at: At;
  item: Exclude<Item, ProgressionItem>;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: AddToBank | undefined;
  standing?: ReadonlyMap<string, Standing> | undefined;
  /** How wide the document is drawn; 0 until it is measured. */
  room: number;
  dragging: At | null;
  onDrag: (at: At | null) => void;
}) {
  const phone = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [each, setEach] = useState(false);
  const [asked, setAsked] = useState<SetColumn[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [noting, setNoting] = useState(false);
  const [picking, setPicking] = useState<"swap" | "level" | null>(null);
  const [copying, setCopying] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const session = layout.weeks[at.week]?.sessions[at.session ?? -1];
  const block = session?.blocks[at.block ?? -1];
  if (!session || !block) return null;
  const rounds = inRounds(block);
  const all = prescriptionsOf(item);
  const one = item.kind === "all" && all.length === 1 ? all[0] : undefined;
  const measureOf = (p: Prescription) => names?.get(p.exercise)?.measure;
  const title = item.name || (all[0] ? exerciseName(all[0].p, names) : "");
  const detail = one ? (names?.get(one.p.exercise)?.equipment ?? "") : "";
  const note = item.notes?.[0];
  const hostFault = rowFault(item, names, faultsUnder(faults, pathOf(at)));
  const fault = wrong ?? hostFault;
  const empty = all.some((x) => !x.p.sets.length);
  const stands = one ? standing?.get(one.p.exercise) : undefined;
  const later = layout.weeks
    .map((_, w) => w)
    .filter((w) => w > at.week && layout.weeks[w]?.sessions[at.session ?? -1]);
  const move = (by: -1 | 1) => change(moveBy(layout, at, by));
  const keys = (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    move(event.key === "ArrowUp" ? -1 : 1);
  };
  const columns = one ? setColumns(one.p.sets, asked, true) : [];
  const shown = columns.map((c) => c.key);
  // A ladder's columns are those any of its levels uses.
  const ladder = one
    ? []
    : setColumns(
        all.flatMap((x) => x.p.sets),
        [],
        true,
      );
  // The row is laid out by the room it has: on one line as the design's desk draws it, the
  // person's figures under the sets when they do not fit beside them, and as on a phone (the sets
  // under the name) when the sets do not fit beside the name.
  const kilos = Boolean(stands?.loads.length) && shown.includes("percent");
  const across = room ? room - GUTTER : Number.POSITIVE_INFINITY;
  const grid = GRID_LEAD + GRID_COLUMN * ((one ? columns.length : ladder.length) + (kilos ? 1 : 0));
  const needs = NAME + grid + (one ? 0 : LADDER);
  const compact = phone || across < needs;
  const beside = !compact && across >= needs + PROGRESS;
  const size = compact ? "touch" : "default";
  const levelNumber = (place: (typeof all)[number]["at"]) =>
    item.kind !== "levels" || place.everyone ? 0 : (item.levels[place.level ?? 0]?.level ?? 0);
  const open = menu || copying || noting;
  // A row that is not right yet is marked until it is worked on.
  const marked = Boolean(fault || empty) && !(pointed || focused || open);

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
        {/* The row is moved by dragging its grip onto another, or by Alt and an arrow key on it. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the grip inside is the control; this holds its drag and where it drops */}
        <div
          className="relative self-stretch"
          data-testid="item"
          data-label={item.label}
          draggable={armed}
          onMouseEnter={() => setPointed(true)}
          onMouseLeave={() => setPointed(false)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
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
          <ExerciseRow
            className="self-stretch"
            {...(compact && !phone ? { breakpoint: "phone" as const } : {})}
            state={marked ? "fault" : "focused"}
            code={item.label}
            name={title}
            hasDetail={Boolean(detail)}
            {...(detail ? { detail } : {})}
            gymProgramsMovePress={{
              "aria-label": t("gym.programs.moveName", { name: item.label }),
              className: "w-8 shrink-0 h-8 cursor-grab touch-none",
              onPointerDown: () => setArmed(true),
              onPointerUp: () => setArmed(false),
              onKeyDown: keys,
            }}
            gymProgramsRowMorePress={{
              "aria-label": t("gym.programs.moreFor", { name: item.label }),
              ...(compact ? {} : { className: "w-8 shrink-0 h-8" }),
              onClick: () => setMenu(true),
            }}
            sets={
              <>
                {one ? (
                  <SetGrid
                    className="phone:self-stretch"
                    size={size}
                    rows={
                      <>
                        <SetGridRow
                          className="phone:self-stretch"
                          size={size}
                          cells={headCells(columns, { rounds, kilos, phone: compact })}
                        />
                        <SetRows
                          layout={layout}
                          at={{ ...at, ...one.at }}
                          p={one.p}
                          measure={measureOf(one.p)}
                          change={change}
                          rounds={rounds}
                          each={each}
                          columns={columns}
                          standing={stands}
                          compact={compact}
                          onWrong={setWrong}
                        />
                      </>
                    }
                  />
                ) : (
                  <LevelLadder
                    className="self-stretch"
                    countLabel=""
                    columns={headCells(ladder, { rounds, kilos: false, phone: false })}
                    levels={all.map((x, n) => (
                      <LevelRow
                        // biome-ignore lint/suspicious/noArrayIndexKey: an exercise is its place in the item
                        key={n}
                        className="self-stretch"
                        data-testid="level"
                        mode="count"
                        state="covered"
                        level={
                          levelNumber(x.at) ? String(levelNumber(x.at)) : t("gym.programs.all")
                        }
                        name={exerciseName(x.p, names)}
                        mark={
                          <LevelBar
                            step={String(Math.min(6, Math.max(1, levelNumber(x.at)))) as "1"}
                            on
                          />
                        }
                        sets={
                          <SetGrid
                            className="phone:self-stretch"
                            size={size}
                            rows={
                              <>
                                {compact ? (
                                  <SetGridRow
                                    className="self-stretch"
                                    size="touch"
                                    cells={headCells(ladder, { rounds, kilos: false, phone: true })}
                                  />
                                ) : null}
                                <SetRows
                                  layout={layout}
                                  at={{ ...at, ...x.at }}
                                  p={x.p}
                                  measure={measureOf(x.p)}
                                  change={change}
                                  rounds={rounds}
                                  each={false}
                                  columns={ladder}
                                  compact={compact}
                                  onWrong={setWrong}
                                />
                              </>
                            }
                          />
                        }
                      />
                    ))}
                  />
                )}
                {stands?.latest && !beside && !compact ? (
                  <div className="pt-1 pl-2">
                    <StandingCell name={title} standing={stands} />
                  </div>
                ) : null}
                {wrong || hostFault ? (
                  <FieldError className="px-2 pt-1" data-testid="fault">
                    {wrong ?? hostFault}
                  </FieldError>
                ) : null}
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
            hasProgress={Boolean(stands?.latest) && (beside || compact)}
            progress={
              stands?.latest && (beside || compact) ? (
                <StandingCell name={title} standing={stands} />
              ) : null
            }
            links={
              <>
                {one && !rounds ? (
                  <RowLink
                    compact={compact}
                    label={t("gym.programs.addSet")}
                    onPress={() => change(layoutEdits.addSet(layout, { ...at, ...one.at }))}
                  />
                ) : null}
                {one && !rounds && one.p.sets.length > 1 ? (
                  sameSets(one.p.sets) && !each ? (
                    <RowLink
                      compact={compact}
                      label={t("gym.programs.eachSet")}
                      onPress={() => setEach(true)}
                    />
                  ) : (
                    <RowLink
                      compact={compact}
                      label={t("gym.programs.sameForAll")}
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
                {item.kind === "levels" && item.levels.length < MAX_CARD_LEVELS ? (
                  <RowLink
                    compact={compact}
                    label={t("gym.programs.addLevel")}
                    onPress={() => setPicking("level")}
                  />
                ) : null}
                {!note && !noting ? (
                  <RowLink
                    compact={compact}
                    label={t("gym.programs.addNote")}
                    onPress={() => setNoting(true)}
                  />
                ) : null}
              </>
            }
            hasNote={Boolean(note) || noting}
            noteForEdit={
              <Button
                className="relative text-xs font-medium text-foreground phone:after:absolute phone:after:inset-x-0 phone:after:-inset-y-3.5"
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
                className={cn(
                  WRAPS,
                  "text-muted-foreground [&_*]:text-xs",
                  // On a tablet the row's links are just above the note: it keeps off them.
                  "sm:pointer-coarse:after:-top-1.5",
                )}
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
            ) : (
              <DropdownMenuItem
                onSelect={() => change(layoutEdits.setItemKind(layout, at, "levels"))}
              >
                {t("gym.programs.addLevels")}
              </DropdownMenuItem>
            )}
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

// --- A progression's row ----------------------------------------------------------------------------

/** A progression an item may name: its levels' exercises in order, their names and standards. */
export interface ProgressionChoice {
  id: string;
  name: string;
  levels: readonly string[];
  /** Each level's own name, where the progression gives one. */
  labels?: readonly string[] | undefined;
  /** Each level's standard to move on, as the coach wrote it. */
  moveOn?: readonly string[] | undefined;
  /** Each level as stored, where one may have more exercises than its first (`levels`). */
  ladder?: readonly LadderLevel[] | undefined;
}

/** Every exercise of a progression's level (`index` from 0), its first first. */
export function rungExercises(p: ProgressionChoice | undefined, index: number): string[] {
  const level = p?.ladder?.[index];
  return level ? ladderExercises(level) : [p?.levels[index] ?? ""].filter(Boolean);
}

/** A level's own name, or its exercises': all of them (then), or one of them (or). */
function rungName(
  p: ProgressionChoice | undefined,
  index: number,
  names: BankNames | null | undefined,
): string {
  const level = p?.ladder?.[index];
  return (
    p?.labels?.[index] ||
    levelNames(
      rungExercises(p, index).flatMap((id) => names?.get(id)?.name ?? []),
      level && ladderMode(level),
    )
  );
}

/** Where a program's people are on a progression, as `x.programs.levelCounts` answers it. */
export interface LevelsOfPeople {
  counts: readonly { level: number; people: number }[];
  people: readonly {
    personId: string;
    name: string | null;
    level: number | null;
    since: string | null;
  }[];
}

/**
 * Where the open program's people are on one progression: a hook (it reads the host), called once
 * a progression row. Left out (a picture, a host without progressions), a row shows no one.
 */
export type UseLevelCounts = (progressionId: string) => LevelsOfPeople | null;

/** The rising bars that mark a progression: one for each level, those it covers drawn dark. */
function Meter({ total, from, to }: { total: number; from: number; to: number }) {
  return (
    <div className="flex gap-0.5 items-end w-fit" aria-hidden="true">
      {Array.from({ length: Math.min(total, 6) }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the ladder
        <LevelBar key={i} step={String(i + 1) as "1"} on={i + 1 >= from && i + 1 <= to} />
      ))}
    </div>
  );
}

/**
 * An item that names a progression, as its row: the meter and name, the levels it covers of how
 * many, and the ladder: each level's exercise with its own sets (a level with none of its own
 * shows the level below's, faint, and takes its own when one is typed), the standard to move on,
 * and beside it how many of the class are at that level, or the person's own level marked. A
 * level outside what the item covers reads "Add sets".
 */
function ProgressionItemRow({
  layout,
  at,
  item,
  names,
  progression,
  change,
  rounds,
  room,
  audience,
  useLevelCounts,
}: {
  layout: Layout;
  at: At;
  item: ProgressionItem;
  names: BankNames | null;
  progression: ProgressionChoice | undefined;
  change: Change;
  rounds: boolean;
  room: number;
  audience: ProgramDocumentProps["audience"];
  useLevelCounts: UseLevelCounts;
}) {
  const phone = useIsMobile();
  const [menu, setMenu] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const where = useLevelCounts(item.progression);
  const total = Math.max(progression?.levels.length ?? 0, item.to, 1);
  const numbers = Array.from({ length: total }, (_, i) => i + 1);
  const own = new Map(item.levels.map((entry, index) => [entry.level, index]));
  const exerciseAt = (level: number) => progression?.levels[level - 1] ?? "";
  const nameAt = (level: number) =>
    rungName(progression, level - 1, names) || t("gym.programs.levelN", { n: level });
  const person = audience?.kind === "person" ? audience : null;
  const here = person
    ? (where?.people.find((p) => p.personId === person.id) ?? where?.people[0])
    : undefined;
  const columns = setColumns(
    item.levels.flatMap((entry) => [
      ...entry.sets,
      ...(entry.exercises ?? []).flatMap((p) => p.sets),
    ]),
    [],
    true,
  );
  const across = room ? room - GUTTER : Number.POSITIVE_INFINITY;
  const grid = GRID_LEAD + GRID_COLUMN * columns.length;
  const compact = phone || across < NAME + grid + (person ? LADDER_PERSON : LADDER);
  const size = compact ? "touch" : "default";
  // Every pair of levels the item may cover, as the select lists them.
  const ranges = numbers.flatMap((from) =>
    numbers.filter((to) => to >= from).map((to) => [from, to]),
  );
  const rangeWords = (from: number, to: number) =>
    from === to ? String(from) : t("gym.programs.coversFromTo", { from, to });
  const title = item.name || progression?.name || t("gym.programs.progression");
  return (
    <div className="relative self-stretch" data-testid="item" data-label={item.label}>
      <ProgressionRow
        className="self-stretch"
        {...(compact && !phone ? { breakpoint: "phone" as const } : {})}
        state="focused"
        code={item.label}
        meter={<Meter total={total} from={item.from} to={item.to} />}
        name={title}
        detail={
          person
            ? t("gym.programs.progression")
            : t("gym.programs.progressionEachMemberAtTheirOwnLevel")
        }
        covers={
          <Select
            value={`${item.from}-${item.to}`}
            onValueChange={(value) => {
              const [from, to] = value.split("-").map(Number);
              if (from && to) change(layoutEdits.setProgressionRange(layout, at, from, to));
            }}
          >
            <SelectTrigger
              className={compact ? "h-11 w-26" : "h-8 w-23"}
              size={compact ? "touch" : "sm"}
              aria-label={t("gym.programs.levelsNameCovers", { name: item.label })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ranges.map(([from, to]) => (
                <SelectItem key={`${from}-${to}`} value={`${from}-${to}`}>
                  {rangeWords(from ?? 1, to ?? 1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
        total={t("gym.programs.ofN", { n: total })}
        gymProgramsMovePress={{ className: "hidden" }}
        gymProgramsRowMorePress={{
          "aria-label": t("gym.programs.moreFor", { name: item.label }),
          ...(compact ? {} : { className: "w-8 shrink-0 h-8" }),
          onClick: () => setMenu(true),
        }}
        links={
          item.levels.length > 1 ? (
            <RowLink
              compact={compact}
              label={t("gym.programs.sameSetsForEveryLevel")}
              onPress={() => {
                // Every level but the lowest gives up its own sets, and does the lowest's.
                let next = layout;
                for (let index = item.levels.length - 1; index > 0; index -= 1)
                  next = layoutEdits.removeProgressionLevel(next, { ...at, level: index });
                change(next);
              }}
            />
          ) : null
        }
        ladder={
          <>
            <LevelLadder
              className="self-stretch"
              hasCountLabel={!person}
              countLabel={t(
                audience?.kind === "online"
                  ? "gym.programs.membersAtThisLevel"
                  : "gym.programs.atThisLevel",
              )}
              columns={
                <>
                  {headCells(columns, { rounds, kilos: false, phone: false })}
                  {person ? <div className="w-55.5 shrink-0" /> : null}
                </>
              }
              levels={numbers.map((level) => {
                const mark = (on: boolean) => (
                  <LevelBar step={String(Math.min(6, level)) as "1"} on={on} />
                );
                if (level < item.from || level > item.to) {
                  const cover = () =>
                    change(
                      layoutEdits.addProgressionLevel(
                        layoutEdits.setProgressionRange(
                          layout,
                          at,
                          Math.min(item.from, level),
                          Math.max(item.to, level),
                        ),
                        at,
                        level,
                      ),
                    );
                  return (
                    <LevelRow
                      key={level}
                      className="self-stretch"
                      data-testid="level"
                      data-level={level}
                      mode={person ? "person" : "count"}
                      state="uncovered"
                      level={String(level)}
                      name={nameAt(level)}
                      mark={mark(false)}
                      addSetsPress={{ onPress: cover }}
                      gymProgramsAddSetsPress={{ onClick: cover }}
                    />
                  );
                }
                // A level with no sets of its own shows the level below's, and takes its own
                // when one of them is typed over.
                const index = own.get(level);
                const base =
                  index === undefined ? layoutEdits.addProgressionLevel(layout, at, level) : layout;
                const place = index ?? [...own.keys(), level].sort((a, b) => a - b).indexOf(level);
                const entry =
                  index === undefined
                    ? ([...item.levels].filter((x) => x.level < level).at(-1) ?? item.levels[0])
                    : item.levels[index];
                // The row is the level's first exercise: its own sets, when the level gives it any.
                const firstOwn = (entry?.exercises ?? []).findIndex(
                  (p) => p.exercise === exerciseAt(level),
                );
                const given = entry?.exercises?.[firstOwn] ?? entry;
                const people = where?.counts.find((c) => c.level === level)?.people ?? 0;
                const isHere = Boolean(here && here.level === level);
                // Of a level's exercises, the first they have a standing at.
                const stands = isHere
                  ? rungExercises(progression, level - 1)
                      .map((id) => person?.standing?.get(id))
                      .find(Boolean)
                  : undefined;
                const words = stands ? standingWords(stands) : null;
                const since = here?.since
                  ? t("gym.programs.hereSince", { day: formatDay(here.since, { year: false }) })
                  : "";
                return (
                  <LevelRow
                    key={level}
                    className="self-stretch"
                    data-testid="level"
                    data-level={level}
                    {...(isHere ? { "data-here": "true" } : {})}
                    mode={person ? "person" : "count"}
                    state={isHere ? "here" : "covered"}
                    level={String(level)}
                    name={nameAt(level)}
                    mark={mark(true)}
                    {...(isHere && person?.name ? { avatarChildren: initialsOf(person.name) } : {})}
                    {...(progression?.moveOn?.[level - 1]
                      ? {
                          moveOn: t("gym.programs.moveOnStandard", {
                            standard: progression.moveOn[level - 1] ?? "",
                          }),
                        }
                      : {})}
                    count={
                      people > 0 ? (
                        <LevelCount
                          dots={String(Math.min(9, people)) as "1"}
                          count={String(people)}
                        />
                      ) : null
                    }
                    progress={
                      isHere ? (
                        <ProgressCell
                          className="desk:w-52.5 desk:shrink-0 phone:self-stretch"
                          figure={words?.figure ?? since}
                          when={words ? words.when : ""}
                          hasChange={false}
                          hasTail={Boolean(words && since)}
                          {...(words && since ? { tail: since } : {})}
                          sparklinePoints={stands?.trend ?? []}
                        />
                      ) : null
                    }
                    sets={
                      <SetGrid
                        className="phone:self-stretch"
                        size={size}
                        rows={
                          <>
                            {compact ? (
                              <SetGridRow
                                className="self-stretch"
                                size="touch"
                                cells={headCells(columns, { rounds, kilos: false, phone: true })}
                              />
                            ) : null}
                            <SetRows
                              layout={base}
                              at={{
                                ...at,
                                level: place,
                                ...(firstOwn < 0 ? {} : { exercise: firstOwn }),
                              }}
                              p={{ exercise: exerciseAt(level), sets: given?.sets ?? [] }}
                              measure={names?.get(exerciseAt(level))?.measure}
                              change={change}
                              rounds={rounds}
                              each={false}
                              columns={columns}
                              compact={compact}
                              inherited={index === undefined}
                              onWrong={setWrong}
                            />
                          </>
                        }
                      />
                    }
                  />
                );
              })}
            />
            {wrong ? (
              <FieldError className="px-2 pt-1" data-testid="fault">
                {wrong}
              </FieldError>
            ) : null}
          </>
        }
      />
      <AnchoredMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuItem onSelect={() => change(layoutEdits.duplicateItem(layout, at))}>
          {t("gym.programs.duplicate")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => change(layoutEdits.takeItem(layout, at))}
        >
          {t("gym.programs.remove")}
        </DropdownMenuItem>
      </AnchoredMenu>
    </div>
  );
}

// --- A session --------------------------------------------------------------------------------------

/** The rounds a block may be done in, as its menu lists them. */
const ROUNDS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * One block of a session: its letter in the margin with the line down it, its name and what it
 * holds, its rows, and where a new one goes. Its rounds, and removing it, are under its more button.
 */
function BlockPart({
  layout,
  at,
  names,
  faults,
  change,
  useBankSearch,
  onAddToBank,
  standing,
  room,
  audience,
  progressions,
  useLevelCounts,
  dragging,
  onDrag,
}: {
  layout: Layout;
  at: At;
  names: BankNames | null;
  faults: ReadonlyMap<string, string>;
  change: Change;
  useBankSearch: UseBankSearch;
  onAddToBank?: AddToBank | undefined;
  standing?: ReadonlyMap<string, Standing> | undefined;
  room: number;
  audience: ProgramDocumentProps["audience"];
  progressions: readonly ProgressionChoice[];
  useLevelCounts: UseLevelCounts;
  dragging: At | null;
  onDrag: (at: At | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const block = layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1];
  if (!block) return null;
  const rounds = inRounds(block);
  // An exercise of a block done in rounds has one target a round: its other sets go.
  const setRounds = (n: number | null) => {
    let next = layoutEdits.setBlock(
      layout,
      at,
      n ? { rounds: n } : { rounds: null, roundsText: null },
    );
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
    <div className="relative self-stretch" data-testid="block" data-label={block.label}>
      <Block
        className="self-stretch"
        kind={rounds && block.rounds ? "rounds" : "sets"}
        letter={block.label}
        marker={
          <>
            <RoundsMark className="phone:hidden" layout="row" rounds={String(block.rounds ?? "")} />
            <RoundsMark
              className="desk:hidden"
              layout="stack"
              rounds={String(block.rounds ?? "")}
            />
          </>
        }
        name={block.name ?? ""}
        nameEdit={
          <InlineEdit
            className={cn(
              "-ml-1.5",
              !block.name && "[&_*]:font-normal [&_*]:text-muted-foreground",
            )}
            size="text"
            label={t("gym.programs.nameOfBlock", { block: block.label })}
            value={block.name || t("gym.programs.nameThisBlock")}
            onValueChange={(name) => change(layoutEdits.setBlock(layout, at, { name }))}
          />
        }
        note={blockNote(block)}
        gymProgramsBlockMorePress={{
          "aria-label": t("gym.programs.moreForBlock", { block: block.label }),
          onClick: () => setMenu(true),
        }}
        rows={
          <>
            {block.items.map((item, i) =>
              item.kind === "progression" ? (
                <ProgressionItemRow
                  key={item.label}
                  layout={layout}
                  at={{ ...at, item: i }}
                  item={item}
                  names={names}
                  progression={progressions.find((p) => p.id === item.progression)}
                  change={change}
                  rounds={rounds}
                  room={room}
                  audience={audience}
                  useLevelCounts={useLevelCounts}
                />
              ) : (
                <ItemRow
                  key={item.label}
                  layout={layout}
                  at={{ ...at, item: i }}
                  item={item}
                  names={names}
                  faults={faults}
                  change={change}
                  useBankSearch={useBankSearch}
                  onAddToBank={onAddToBank}
                  standing={standing}
                  room={room}
                  dragging={dragging}
                  onDrag={onDrag}
                />
              ),
            )}
            {adding ? (
              <ExercisePicker
                label={`${block.label}${block.items.length + 1}`}
                name={t("gym.programs.addAnItemToBlock", { block: block.label })}
                useBankSearch={useBankSearch}
                onAddToBank={onAddToBank}
                progressions={progressions}
                names={names}
                forClass={audience?.kind !== "person"}
                onPickProgression={(found) => {
                  change(
                    layoutEdits.addProgressionItem(
                      layout,
                      at,
                      found.id,
                      found.levels.length,
                      names?.get(found.levels[0] ?? ""),
                    ),
                  );
                  setAdding(false);
                }}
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
              <AddRow
                kind={rounds ? "rounds" : "sets"}
                exercisePress={{ onPress: () => setAdding(true) }}
                roundsPress={{ onPress: () => setRounds(3) }}
              />
            )}
          </>
        }
      />
      <AnchoredMenu open={menu} onOpenChange={setMenu}>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{t("gym.programs.rounds")}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              aria-label={t("gym.programs.roundsOfBlock", { block: block.label })}
              value={rounds && block.rounds ? String(block.rounds) : "none"}
              onValueChange={(value) => setRounds(value === "none" ? null : Number(value))}
            >
              <DropdownMenuRadioItem value="none">
                {t("gym.programs.noRounds")}
              </DropdownMenuRadioItem>
              {ROUNDS.map((n) => (
                <DropdownMenuRadioItem key={n} value={String(n)}>
                  {t("gym.programs.nRounds", { n })}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => change(layoutEdits.removeBlock(layout, at))}
        >
          {t("gym.programs.removeThisBlock")}
        </DropdownMenuItem>
      </AnchoredMenu>
    </div>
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
  /** Another session is chosen (its tab). */
  onShow: (at: At) => void;
  /** The last change could not be saved for a reason the host gave no place for (or none). */
  notSaved: { message: string; onRetry: () => void } | null;
  /**
   * Who the program is for: a class (its sessions are its days) or one person (its sessions are
   * numbered, and each exercise shows where that person stands on it).
   */
  audience?:
    | { kind: "class"; name?: string | undefined }
    /** An online program: each person follows it from the day they join, its sessions numbered. */
    | {
        kind: "online";
        /** How many people are on it, said beside how they start. */
        people?: number | undefined;
      }
    | {
        kind: "person";
        /** The person, to find their own level on a progression. */
        id?: string | undefined;
        name?: string | undefined;
        /** Their goal, as a chip beside who the program is for. */
        goal?: string | undefined;
        standing?: ReadonlyMap<string, Standing> | undefined;
      }
    | undefined;
  /** The progressions an item may name, each with its levels' exercises in order. */
  progressions?: readonly ProgressionChoice[] | undefined;
  /** Where the program's people are on a progression (a hook, called once a progression row). */
  useLevelCounts?: UseLevelCounts | undefined;
}

const noLevelCounts: UseLevelCounts = () => null;

/**
 * The open session, edited where it stands: its name, who it is for, the week's sessions as tabs,
 * its warm-up, each block's rows, and where a new block goes.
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
  audience,
  progressions = [],
  useLevelCounts = noLevelCounts,
}: ProgramDocumentProps) {
  const phone = useIsMobile();
  const [dragging, setDragging] = useState<At | null>(null);
  const [menu, setMenu] = useState(false);
  const [copying, setCopying] = useState<"session" | "week" | null>(null);
  const [newBlock, setNewBlock] = useState(false);
  const [warming, setWarming] = useState(false);
  const [focusing, setFocusing] = useState(false);
  const [measure, room] = useWidth();
  const week = layout.weeks[at.week];
  const session = week?.sessions[at.session ?? -1];
  const forClass = audience?.kind === "class" || !audience;
  const standing = audience?.kind === "person" ? audience.standing : undefined;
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
  if (!week || !session)
    return (
      <>
        {refused}
        <EmptyWeek layout={layout} week={at.week} change={change} />
      </>
    );
  const warmup = session.warmup?.text?.trim() ?? "";
  const focus = session.focus?.trim() ?? "";
  const others = layout.weeks.map((_, w) => w).filter((w) => w !== at.week);
  const dayWords = dayName(session.day);
  const perWeek = t("gym.programs.perWeek", {
    sessions: plural(week.sessions.length, "session"),
  });
  const meta = forClass
    ? [audience?.kind === "class" ? audience.name : "", daysLine(week.sessions)]
        .filter(Boolean)
        .join(" · ")
    : audience?.kind === "person" && audience.name
      ? `${t("gym.programs.forName", { name: audience.name })} · ${perWeek}`
      : audience?.kind === "online" && audience.people !== undefined
        ? t("gym.programs.peopleOnItEachStartsTheDayTheyJoin", {
            people: plural(audience.people, "person", "people"),
          })
        : perWeek;
  const person = audience?.kind === "person" && audience.name ? audience.name : null;
  const goal = audience?.kind === "person" ? audience.goal?.trim() : undefined;
  return (
    <>
      {refused}
      <div
        ref={measure}
        className="relative self-stretch"
        id={`session-${at.week}-${at.session}`}
        data-testid="session"
      >
        <ProgramSession
          className="self-stretch overflow-visible"
          title={
            <Popover open={copying !== null} onOpenChange={(open) => !open && setCopying(null)}>
              <PopoverAnchor asChild>
                <div className="relative self-stretch">
                  <Tabs
                    value={String(at.session ?? 0)}
                    onValueChange={(value) => onShow({ week: at.week, session: Number(value) })}
                  >
                    <SessionHeader
                      className="self-stretch"
                      kind={person ? "person" : "class"}
                      title={session.name ?? ""}
                      titleEdit={
                        <InlineEdit
                          className="-ml-1.5"
                          label={t("gym.programs.sessionName")}
                          value={session.name ?? ""}
                          onValueChange={(name) =>
                            change(layoutEdits.setSession(layout, at, { name }))
                          }
                        />
                      }
                      meta={meta}
                      hasGoal={Boolean(goal)}
                      {...(goal ? { goal: t("gym.programs.goalIs", { goal }) } : {})}
                      {...(person ? { avatarChildren: initialsOf(person) } : {})}
                      gymProgramsSessionMorePress={{
                        "aria-label": t("gym.programs.moreFor", { name: session.name }),
                        onClick: () => setMenu(true),
                      }}
                      tabs={
                        <SessionTabs
                          className="self-stretch"
                          tabs={
                            <TabsList
                              variant="line"
                              className="h-auto gap-4 p-0 phone:gap-1"
                              aria-label={t("gym.programs.sessionsOfWeekN", { n: at.week + 1 })}
                            >
                              {week.sessions.map((s, n) => (
                                <TabsTrigger
                                  // biome-ignore lint/suspicious/noArrayIndexKey: a session is its place in the week
                                  key={n}
                                  value={String(n)}
                                  size={phone ? "touch" : "default"}
                                  data-testid="session-tab"
                                >
                                  {sessionTab(s, n, forClass)}
                                </TabsTrigger>
                              ))}
                            </TabsList>
                          }
                          sessionPress={{
                            onPress: () => {
                              change(layoutEdits.addSession(layout, at.week));
                              onShow({ week: at.week, session: week.sessions.length });
                            },
                          }}
                          gymProgramsAddSessionPress={{
                            onClick: () => {
                              change(layoutEdits.addSession(layout, at.week));
                              onShow({ week: at.week, session: week.sessions.length });
                            },
                          }}
                        />
                      }
                    />
                  </Tabs>
                  {focus || focusing ? (
                    <InlineEdit
                      key={focus ? "focus" : "new"}
                      className={cn(
                        WRAPS,
                        "-ml-1.5 mt-2 text-muted-foreground phone:mt-0 phone:py-3 phone:after:hidden",
                      )}
                      size="text"
                      label={t("gym.programs.focus")}
                      state={focus ? "rest" : "editing"}
                      value={focus}
                      onValueChange={(text) => {
                        setFocusing(false);
                        change(layoutEdits.setSession(layout, at, { focus: text }));
                      }}
                    />
                  ) : null}
                  <AnchoredMenu open={menu} onOpenChange={setMenu}>
                    {focus ? null : (
                      <DropdownMenuItem onSelect={() => setFocusing(true)}>
                        {t("gym.programs.addAFocus")}
                      </DropdownMenuItem>
                    )}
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
                        className={WRAPS}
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
                  standing={standing}
                  room={room}
                  audience={audience}
                  progressions={progressions}
                  useLevelCounts={useLevelCounts}
                  dragging={dragging}
                  onDrag={setDragging}
                />
              ))}
              {newBlock ? (
                <div className="self-stretch desk:pl-14 phone:pl-8">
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
