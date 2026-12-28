// One exercise in a workout: its sets summed up while closed, a row for each once opened.

import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import {
  ChevronDownIcon,
  Columns3Icon,
  DumbbellIcon,
  EllipsisIcon,
  GripVerticalIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { mainOf } from "./alternatives.ts";
import { ForAnyoneContext, RoundContext, WeightUnitContext } from "./context.ts";
import {
  type ExerciseType,
  FIELDS,
  fieldProblem,
  fieldsOf,
  groupText,
  levelsText,
  MAX_SETS,
  type ProgramExercise,
  type ProgramSet,
  readField,
  roundFieldsOf,
  roundsOf,
  roundText,
  type SetType,
  setGroups,
  setLabels,
  setText,
  TYPES,
  tempoExample,
  withRounds,
} from "./model.ts";
import { AddNote, ClinicianNotes, CoachNote, leaveToast, NoteIcon } from "./notes.tsx";
import { NumberField } from "./number-field.tsx";
import { Best, LastTime, useLastTime } from "./person.tsx";
import { TempoGuide } from "./tempo-guide.tsx";
import { ago, dateOf } from "./when.ts";

/** Tempo reads in the order this exercise is done. */
const tempoGuide =
  (moves: ProgramExercise["moves"], example: string) =>
  (typed: string, wrong: string | undefined) => (
    <TempoGuide moves={moves} example={example} typed={typed} wrong={wrong} />
  );

const SET_TYPES: { type: SetType; name: string; key: string }[] = [
  { type: "normal", name: "Normal set", key: "N" },
  { type: "warm-up", name: "Warm-up", key: "W" },
  { type: "drop", name: "Drop set", key: "D" },
];

/** The set type a key press asks for. */
const typeOfKey = (e: KeyboardEvent): SetType | undefined =>
  e.metaKey || e.ctrlKey || e.altKey
    ? undefined
    : SET_TYPES.find((t) => t.key === e.key.toUpperCase())?.type;

const BADGE: Record<SetType, string> = {
  normal: "bg-foreground text-background",
  "warm-up": "bg-kind-amber/25 text-foreground",
  drop: "bg-kind-violet/20 text-foreground",
};
const ROW: Record<SetType, string> = {
  normal: "",
  "warm-up": "bg-kind-amber/5",
  drop: "bg-kind-violet/5",
};

function SetBadge({ type, children }: { type: SetType; children: ReactNode }) {
  return (
    <span
      className={cn(
        "grid h-6 min-w-7 place-items-center rounded-md px-1.5 text-sm font-bold tabular-nums",
        BADGE[type],
      )}
    >
      {children}
    </span>
  );
}

export const CARD =
  "relative flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xs";

/** Where a card stands in a superset, whose cards touch: the first is round at the top only. */
export type Place = "first" | "later" | "last";
export const PLACE: Record<Place, string> = {
  first: "rounded-b-none",
  later: "rounded-none",
  last: "rounded-t-none",
};

/** An exercise's own picture, for now the same for all. Under the pointer it says the card drags. */
export function Picture() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-foreground text-primary">
      <DumbbellIcon className="size-5 pointer-fine:group-hover/card:hidden" aria-hidden />
      <GripVerticalIcon className="hidden size-5 pointer-fine:group-hover/card:block" aria-hidden />
    </span>
  );
}

/** A closed card to look at, for where a dragged one would go. */
export function StillCard(props: { exercise: ProgramExercise; place: Place }) {
  const { place } = props;
  const exercise = mainOf(props.exercise);
  return (
    <div className={cn(CARD, PLACE[place], "shadow-none")}>
      <div className="flex items-start gap-3">
        <Picture />
        <div className="min-w-0 flex-1">
          <p className="flex min-h-10 items-center text-lg leading-7 font-semibold">
            {exercise.name}
          </p>
          <SetSummary exercise={exercise} />
          <LastTime exercise={exercise} />
        </div>
      </div>
    </div>
  );
}

/** On a phone, a line below the name goes on under the dots and the arrow. */
export const UNDER_DOTS = "phone:-mr-18";

export interface CardAction {
  label: string;
  onSelect: () => void;
}

export function ExerciseCard({
  exercise,
  onChange,
  actions,
  place,
  open,
  onOpen,
  tabs,
  number,
}: {
  exercise: ProgramExercise;
  /** Its place in its block, like A1. A level's exercises have none. */
  number?: string | undefined;
  onChange: (next: ProgramExercise) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Its alternatives, along the top. The tab then says its name. */
  tabs?: ReactNode;
  /** The card's menu. */
  actions: CardAction[];
  /** Undefined on its own. */
  place: Place | undefined;
}) {
  const latest = useRef(exercise);
  latest.current = exercise;
  const onNote = (change: Partial<ProgramExercise>) => onChange({ ...latest.current, ...change });
  const inRound = useContext(RoundContext);
  return (
    <article aria-label={exercise.name} className={cn(CARD, place && PLACE[place], "group/card")}>
      {tabs}
      <header className="flex min-h-10 cursor-grab items-start gap-3 select-none phone:gap-2">
        <Picture />
        <div className="flex min-h-10 min-w-0 flex-1 flex-col">
          {/* As tall as the picture, open or closed, so nothing here moves. */}
          <div className="flex min-h-10 flex-wrap items-center gap-x-2">
            {tabs ? null : <BlockNumber number={number} />}
            <h2 className={tabs ? "sr-only" : "text-lg leading-7 font-semibold"}>
              {exercise.name}
            </h2>
            {/* On a phone they share a line, which goes on under the dots. */}
            <div
              className={cn(
                "contents phone:flex phone:items-center",
                tabs ? "phone:flex-wrap" : UNDER_DOTS,
                !tabs && "phone:shrink-0 phone:basis-[calc(100%+4.5rem)]",
              )}
            >
              <TypeMenu
                type={exercise.type}
                onType={(type) => onChange({ ...exercise, type })}
                className={tabs ? "-ml-3 phone:-ml-1 phone:has-[>svg]:px-1" : ""}
              />
              <span className={cn("flex gap-1", !tabs && "phone:gap-2")}>
                <NoteIcon kind="note" exercise={exercise} onChange={onNote} />
                <NoteIcon kind="coachNote" exercise={exercise} onChange={onNote} />
                <ClinicianNotes exercise={exercise} />
              </span>
            </div>
          </div>
          {open ? null : (
            <div className={UNDER_DOTS}>
              <div className="flex flex-wrap gap-x-3">
                <SetSummary exercise={exercise} />
                <When />
              </div>
              <LastTime exercise={exercise} />
            </div>
          )}
          {open && !(exercise.note && exercise.coachNote) ? (
            <div className="-ml-3 flex flex-wrap">
              <AddNote kind="note" exercise={exercise} onChange={onNote} />
              <AddNote kind="coachNote" exercise={exercise} onChange={onNote} />
            </div>
          ) : null}
        </div>
        <CardMenu actions={actions} />
        <OpenButton open={open} what={inRound ? "rounds" : "sets"} onOpen={onOpen} />
      </header>
      {open ? <CoachNote exercise={exercise} onChange={onNote} /> : null}
      {open ? <Best exercise={exercise} /> : null}
      {open ? <SetRows exercise={exercise} latest={latest} onChange={onChange} /> : null}
    </article>
  );
}

/** Like A1, beside the name. */
export function BlockNumber({ number }: { number: string | undefined }) {
  return number ? (
    <span data-number="" className="text-sm font-semibold text-muted-foreground tabular-nums">
      {number}
    </span>
  ) : null;
}

/** Its turn, in a block whose exercises take turns. */
export function When() {
  const when = useContext(RoundContext)?.when;
  return when ? <p className="text-base text-muted-foreground tabular-nums">{when}</p> : null;
}

export function CardMenu({
  actions,
  label = "More",
  className,
}: {
  actions: CardAction[];
  label?: string;
  className?: string;
}) {
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          className={cn("relative z-10 -mr-3 text-muted-foreground phone:-mr-1", className)}
        >
          <EllipsisIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(e) => {
          // A box to add from takes the keys, so they go there and not back to the menu.
          const box = document.querySelector<HTMLElement>("[data-add-box]");
          if (!box) return;
          e.preventDefault();
          box.focus();
        }}
      >
        {actions.map((a) => (
          <DropdownMenuItem key={a.label} onSelect={a.onSelect}>
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The arrow. Closed, a press anywhere on what it opens is a press on it. */
export function OpenButton({
  open,
  what,
  onOpen,
}: {
  open: boolean;
  what: string;
  onOpen: (open: boolean) => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      data-opens-card=""
      aria-expanded={open}
      aria-label={`${open ? "Close" : "Open"} the ${what}`}
      className={cn("phone:-mr-2", !open && "after:absolute after:inset-0 after:rounded-[inherit]")}
      onClick={() => onOpen(!open)}
    >
      <ChevronDownIcon aria-hidden className={cn("transition-transform", open && "rotate-180")} />
    </Button>
  );
}

export function TypeMenu({
  type,
  onType,
  className,
}: {
  type: ExerciseType;
  className?: string;
  onType: (type: ExerciseType) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn("relative z-10 font-normal text-muted-foreground phone:-ml-2.5", className)}
        >
          {TYPES[type].name}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={type} onValueChange={(v) => onType(v as ExerciseType)}>
          {(Object.keys(TYPES) as ExerciseType[]).map((key) => (
            <DropdownMenuRadioItem key={key} value={key}>
              {TYPES[key].name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The sets on a closed card, those in a row that match written once. */
export function SetSummary({ exercise }: { exercise: ProgramExercise }) {
  const unit = useContext(WeightUnitContext);
  const inRound = useContext(RoundContext);
  if (exercise.levels) return <p className="text-base">{levelsText(exercise.levels)}</p>;
  if (inRound) {
    const text = roundText(exercise, unit, inRound);
    return text ? <p className="text-base tabular-nums">{text}</p> : null;
  }
  const groups = setGroups(exercise);
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base tabular-nums">
      {groups.length > 1 ? (
        <span className="text-muted-foreground">{exercise.sets.length} sets</span>
      ) : null}
      {groups.map((group, i) => {
        const { type, id } = group.set;
        return (
          <Fragment key={id}>
            {i > 0 || groups.length > 1 ? (
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              {type === "normal" ? null : (
                <SetBadge type={type}>{type === "warm-up" ? "W" : "D"}</SetBadge>
              )}
              {groupText(exercise, group, unit)}
            </span>
          </Fragment>
        );
      })}
    </p>
  );
}

interface RowsProps {
  exercise: ProgramExercise;
  /** The exercise as it is by the time an Undo is pressed, the card closed or not. */
  latest: RefObject<ProgramExercise>;
  onChange: (next: ProgramExercise) => void;
}

/** A row for each set. In a block with a block type, one for each round, or one for all of them. */
export function SetRows(props: RowsProps) {
  const round = useContext(RoundContext);
  const { exercise, onChange } = props;
  if (!round) return <Rows {...props} />;
  const rounds = roundsOf(exercise, round.count);
  return (
    <Rows
      {...props}
      rounds={round.count ? "each" : "alike"}
      reps={round.reps}
      exercise={{
        ...exercise,
        sets: rounds.map((asks, i) => ({ ...asks, id: i + 1, type: "normal" })),
      }}
      onChange={({ sets, ...next }) =>
        onChange(
          withRounds(
            { ...next, sets: exercise.sets },
            sets.map(({ id: _, type: __, ...asks }) => asks),
          ),
        )
      }
    />
  );
}

function Rows({
  exercise,
  latest,
  onChange,
  rounds,
  reps,
}: RowsProps & {
  /** As many as the block says, so none is added or taken away here. Uncounted, all are alike. */
  rounds?: "each" | "alike";
  /** Set for the whole block, so only read here. */
  reps?: string | undefined;
}) {
  const { sets, type, added } = exercise;
  const forAnyone = useContext(ForAnyoneContext);
  const shown = (rounds ? roundFieldsOf(exercise) : fieldsOf(exercise)).filter(
    (f) => !forAnyone || f !== "weight",
  );
  const what = rounds ? "round" : "set";
  const labels = setLabels(sets);
  const last = useLastTime(exercise);
  // It was done set by set, so it doesn't go beside a row for every round.
  const history = rounds === "alike" ? undefined : last;
  /** What they did last time in the same place among the sets of its type. */
  const lastText = (i: number) => {
    const type = sets[i]?.type;
    const nth = sets.slice(0, i).filter((s) => s.type === type).length;
    const last = history?.sets.filter((s) => (s.type ?? "normal") === type)[nth];
    return history && last ? setText(last, history.type, unit) : "–";
  };
  const unit = useContext(WeightUnitContext);
  const table = useRef<HTMLTableElement>(null);
  const [justAdded, setJustAdded] = useState<number>();
  // Once a number is pressed or a key is used, what the mouse shows on a row is put away until the
  // mouse moves again: by more than the wobble of a press.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    let moved = 0;
    const putAway = () => {
      moved = 0;
      setTyping(true);
    };
    const onPress = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-cell]")) putAway();
    };
    const onMove = (e: MouseEvent) => {
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (moved > 6) setTyping(false);
    };
    addEventListener("keydown", putAway, true);
    addEventListener("mousedown", onPress, true);
    addEventListener("mousemove", onMove);
    return () => {
      removeEventListener("keydown", putAway, true);
      removeEventListener("mousedown", onPress, true);
      removeEventListener("mousemove", onMove);
    };
  }, []);
  // The keys act on what stands now, after a number that was being typed is kept.
  const now = useRef(exercise);
  const goTo = useRef<{ row: number; column: number }>(undefined);
  useLayoutEffect(() => {
    now.current = exercise;
    if (goTo.current) focusCell(goTo.current.row, goTo.current.column);
    goTo.current = undefined;
  });
  const focusCell = (row: number, column: number) => {
    const rows = table.current?.tBodies[0]?.rows;
    const cells = rows?.[row]?.querySelectorAll<HTMLElement>("[data-cell]");
    cells?.[Math.min(column, cells.length - 1)]?.focus();
  };
  const setSets = (next: ProgramSet[]) => onChange({ ...now.current, sets: next });
  const setType = (i: number, t: SetType) =>
    !rounds && setSets(now.current.sets.map((s, at) => (at === i ? { ...s, type: t } : s)));
  const addAfter = (i: number) => {
    const all = now.current.sets;
    const set = all[i];
    if (rounds || !set || all.length >= MAX_SETS) return false;
    const id = Math.max(...all.map((s) => s.id)) + 1;
    setJustAdded(id);
    setSets(all.toSpliced(i + 1, 0, { ...set, id }));
    return true;
  };
  const remove = (i: number) => {
    const before = now.current;
    if (rounds || before.sets.length === 1) return false;
    setSets(before.sets.toSpliced(i, 1));
    const gone = before.sets.slice(i, i + 1);
    // Put back where it was, leaving alone what has changed since.
    const undo = () => {
      leaveToast();
      goTo.current = { row: i, column: 1 };
      const { sets } = latest.current;
      onChange({ ...latest.current, sets: sets.toSpliced(i, 0, ...gone) });
    };
    toast("Set removed", { action: { label: "Undo", onClick: undo } });
    return true;
  };

  /** The keys of a set's row. A number being typed keeps its own, but for duplicating the set. */
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, i: number) => {
    const at = e.target as HTMLElement;
    // A press in the set's open menu reaches here too, from outside the row.
    if (!e.currentTarget.contains(at)) return;
    const cells = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-cell]")];
    const column = cells.indexOf(at);
    const command = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
    const done = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (command && e.key.toLowerCase() === "d") {
      done();
      if (at.dataset.editing) flushSync(() => at.blur());
      if (at.getAttribute("aria-invalid")) at.focus();
      else if (addAfter(i)) goTo.current = { row: i + 1, column: Math.max(column, 1) };
      else at.focus();
      return;
    }
    if (at.dataset.editing || e.metaKey || e.ctrlKey || e.altKey) return;
    // A round has no type and stays, so these keys are for its number.
    if (rounds && !e.key.startsWith("Arrow")) return;
    const asked = typeOfKey(e);
    if (asked) {
      done();
      setType(i, asked);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      done();
      if (remove(i))
        goTo.current = { row: Math.min(i, sets.length - 2), column: Math.max(column, 1) };
    } else if (column >= 0 && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      done();
      focusCell(i + (e.key === "ArrowUp" ? -1 : 1), column);
    } else if (column >= 0 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      done();
      cells[column + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
    }
  };
  const cell = "border-l border-border";
  return (
    <div data-typing={typing || undefined} className={cn("group/sets relative", !rounds && "mb-2")}>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table
          ref={table}
          aria-label={`${rounds ? "Rounds" : "Sets"} of ${exercise.name}`}
          className="w-full table-fixed"
          // Never too narrow for a number: past that, the table scrolls sideways.
          style={{ minWidth: `${(history ? 10 : 5) + shown.length * 3}rem` }}
        >
          <thead className="bg-muted text-sm text-muted-foreground">
            <tr>
              <th scope="col" className={cn("font-medium", rounds ? "w-16" : "w-14 phone:w-10")}>
                {rounds ? "Round" : "Set"}
              </th>
              {history ? (
                <th
                  scope="col"
                  title={dateOf(history.on)}
                  className={cn(cell, "w-32 font-medium text-kind-violet phone:w-20 phone:text-xs")}
                >
                  <span className="sr-only">Last time, </span>
                  {ago(history.on)}
                </th>
              ) : null}
              {shown.map((f) => (
                <th key={f} scope="col" className={cn(cell, "font-medium")}>
                  {f === "weight" ? unit : FIELDS[f].head}
                </th>
              ))}
              <th
                className={cn(cell, "w-12 pr-1.5 text-right font-medium phone:w-10 phone:pr-0.5")}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Fields" className="my-0.5">
                      <Columns3Icon aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {TYPES[type].extra
                      .filter((f) => (!rounds || f !== "rest") && (!forAnyone || f !== "weight"))
                      .map((f) => (
                        <DropdownMenuCheckboxItem
                          key={f}
                          checked={added.includes(f)}
                          // It stays open, to turn on several.
                          onSelect={(e) => e.preventDefault()}
                          onCheckedChange={(on) =>
                            onChange({
                              ...exercise,
                              added: on ? [...added, f] : added.filter((x) => x !== f),
                            })
                          }
                        >
                          {FIELDS[f].name}
                        </DropdownMenuCheckboxItem>
                      ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </th>
            </tr>
          </thead>
          <tbody>
            {sets.map((set, i) => (
              <tr
                key={set.id}
                onKeyDownCapture={(e) => onRowKey(e, i)}
                className={cn(
                  "group/set relative border-t border-border",
                  set.id === justAdded &&
                    "animate-in duration-200 fade-in-0 slide-in-from-top-4 motion-reduce:animate-none",
                  ROW[set.type],
                  "focus-within:bg-accent",
                )}
              >
                <th scope="row" className="font-normal">
                  {rounds ? (
                    <span className="grid h-10 place-items-center">
                      {rounds === "each" ? <SetBadge type="normal">{labels[i]}</SetBadge> : "Each"}
                    </span>
                  ) : (
                    <SetMenu label={labels[i] ?? ""} set={set} onType={(t) => setType(i, t)} />
                  )}
                </th>
                {history ? (
                  <td
                    className={cn(
                      cell,
                      "px-1 text-center text-sm text-kind-violet tabular-nums phone:text-xs",
                    )}
                  >
                    {lastText(i)}
                  </td>
                ) : null}
                {shown.map((f) => (
                  <td key={f} className={cn(cell, "p-0")}>
                    {f === "reps" && reps ? (
                      <span className="grid h-10 place-items-center text-muted-foreground tabular-nums">
                        {reps}
                      </span>
                    ) : (
                      <NumberField
                        label={`${FIELDS[f].name}, ${rounds === "alike" ? "each round" : `${what} ${labels[i]}`}`}
                        typed={f}
                        value={set[f] ?? ""}
                        example={f === "tempo" ? tempoExample(exercise.moves) : FIELDS[f].example}
                        offered={sets[i - 1]?.[f]}
                        hint={FIELDS[f].hint}
                        guide={
                          f === "tempo"
                            ? tempoGuide(
                                exercise.moves,
                                sets[i - 1]?.tempo || tempoExample(exercise.moves),
                              )
                            : undefined
                        }
                        problem={(typed) => fieldProblem(f, typed, unit)}
                        read={(typed) => readField(f, typed, unit)}
                        onChange={(v) =>
                          setSets(sets.map((s) => (s.id === set.id ? { ...s, [f]: v } : s)))
                        }
                        onStep={(by) =>
                          table.current
                            ?.querySelectorAll<HTMLInputElement>(`input[data-field="${f}"]`)
                            [i + by]?.focus()
                        }
                        field={f}
                        className="h-10 rounded-none px-1 phone:h-11 focus-visible:ring-2 focus-visible:ring-inset"
                      />
                    )}
                  </td>
                ))}
                <td className="p-0 pr-1.5 phone:pr-0.5">
                  {rounds ? null : (
                    <>
                      {/* A mouse sees it on its row; with no mouse to hover with, it always shows. */}
                      <div className="flex justify-end opacity-100 [@media(hover:hover)]:group-data-typing/sets:invisible [@media(hover:hover)]:not-group-hover/set:opacity-0">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove set ${labels[i]}`}
                          aria-keyshortcuts="Delete"
                          // Tab goes from number to number; a key does this.
                          tabIndex={-1}
                          title="Remove set"
                          className="text-muted-foreground"
                          disabled={sets.length === 1}
                          onClick={() => remove(i)}
                        >
                          <XIcon aria-hidden />
                        </Button>
                      </div>
                      {/* A copy goes in where the line is. The last set's plus is under the table. */}
                      {i < sets.length - 1 && sets.length < MAX_SETS ? (
                        <div className="pointer-events-none absolute inset-x-0 -bottom-2.5 z-10 grid h-5 place-items-center [@media(hover:hover)]:group-data-typing/sets:invisible [@media(hover:none)]:group-has-[input:focus]/sets:invisible [@media(hover:hover)]:not-group-hover/set:opacity-0">
                          <span className="absolute inset-x-0 h-0.5 bg-primary/70" aria-hidden />
                          <button
                            type="button"
                            aria-label={`Duplicate set ${labels[i]}`}
                            aria-keyshortcuts="Meta+D Control+D"
                            tabIndex={-1}
                            className="pointer-events-auto relative grid size-5 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            onClick={() => addAfter(i)}
                          >
                            <PlusIcon className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rounds && sets.length < MAX_SETS ? (
        // Always there: a set at the end is what's added most.
        <button
          type="button"
          aria-label="Add set"
          className="absolute -bottom-3 left-1/2 z-10 grid size-6 -translate-x-1/2 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground outline-none after:absolute after:-inset-x-3 after:top-0 after:-bottom-3 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => addAfter(sets.length - 1)}
        >
          <PlusIcon className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function SetMenu({
  label,
  set,
  onType,
}: {
  label: string;
  set: ProgramSet;
  onType: (type: SetType) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 w-full rounded-none px-0 focus-visible:ring-2 focus-visible:ring-inset"
          aria-label={`Set ${label}`}
          aria-keyshortcuts="W D N"
          data-cell=""
          tabIndex={-1}
        >
          <SetBadge type={set.type}>{label}</SetBadge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-48"
        onKeyDownCapture={(e) => {
          const asked = typeOfKey(e);
          if (!asked) return;
          e.preventDefault();
          e.stopPropagation();
          onType(asked);
          setOpen(false);
        }}
      >
        <DropdownMenuRadioGroup value={set.type} onValueChange={(v) => onType(v as SetType)}>
          {SET_TYPES.map((t) => (
            <DropdownMenuRadioItem key={t.type} value={t.type}>
              {t.name}
              <DropdownMenuShortcut>{t.key}</DropdownMenuShortcut>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
