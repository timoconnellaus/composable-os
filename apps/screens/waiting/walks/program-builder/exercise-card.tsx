// One exercise in a workout: one line while its sets are the same, a row for each set once opened.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, Columns3Icon, DumbbellIcon, PlusIcon, XIcon } from "lucide-react";
import {
  createContext,
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  allSame,
  COUNT_HINT,
  countProblem,
  type ExerciseType,
  FIELDS,
  type Field,
  fieldProblem,
  fieldsOf,
  groupText,
  MAX_SETS,
  type ProgramExercise,
  type ProgramSet,
  readCount,
  readField,
  type SetType,
  setGroups,
  setLabels,
  TYPES,
  tempoExample,
  type WeightUnit,
  withCount,
} from "./model.ts";
import { NumberField } from "./number-field.tsx";
import { TempoGuide } from "./tempo-guide.tsx";

/** Tempo reads in the order this exercise is done. */
const tempoGuide =
  (moves: ProgramExercise["moves"]) => (typed: string, wrong: string | undefined) => (
    <TempoGuide moves={moves} typed={typed} wrong={wrong} />
  );

/** The gym's own unit, the same on every card. */
export const WeightUnitContext = createContext<WeightUnit>("kg");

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

export function ExerciseCard({
  exercise,
  onChange,
}: {
  exercise: ProgramExercise;
  onChange: (next: ProgramExercise) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <article
      aria-label={exercise.name}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xs"
    >
      <header className="flex min-h-10 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-foreground text-primary">
          <DumbbellIcon className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <h2 className="text-lg leading-7 font-semibold">{exercise.name}</h2>
          <TypeMenu type={exercise.type} onType={(type) => onChange({ ...exercise, type })} />
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-expanded={open}
          aria-label={open ? "Close the sets" : "Open the sets"}
          onClick={() => setOpen(!open)}
        >
          <ChevronDownIcon
            aria-hidden
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>
      </header>
      {open ? (
        <SetRows exercise={exercise} onChange={onChange} />
      ) : allSame(exercise) ? (
        <OneLine exercise={exercise} onChange={onChange} onOpen={() => setOpen(true)} />
      ) : (
        <SetSummary exercise={exercise} onOpen={() => setOpen(true)} />
      )}
    </article>
  );
}

function TypeMenu({ type, onType }: { type: ExerciseType; onType: (type: ExerciseType) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="font-normal text-muted-foreground phone:-ml-3">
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

/** Words around each number in the line: "3 sets of 8 at 60 kg, RPE 8, rest 2:00". */
const AROUND: Record<Field, [before: string, after: string]> = {
  reps: ["of", ""],
  time: ["of", ""],
  weight: ["at", ""],
  percent: ["at", "% of 1RM"],
  rpe: ["RPE", ""],
  tempo: ["tempo", ""],
  rest: ["rest", ""],
};
const SPOKEN: Field[] = ["reps", "time", "weight", "percent", "rpe", "tempo", "rest"];

function OneLine({
  exercise,
  onChange,
  onOpen,
}: {
  exercise: ProgramExercise;
  onChange: (next: ProgramExercise) => void;
  onOpen: () => void;
}) {
  const { sets } = exercise;
  const unit = useContext(WeightUnitContext);
  const after = (f: Field) => (f === "weight" ? unit : AROUND[f][1]);
  const shown = fieldsOf(exercise);
  const chip = "h-9 w-auto min-w-11 field-sizing-content bg-muted px-2 text-lg md:text-lg";
  return (
    // The keyboard opens the sets with the arrow in the header; this is the same for a press.
    // biome-ignore lint/a11y/noStaticElementInteractions: the header's button does the same
    // biome-ignore lint/a11y/useKeyWithClickEvents: the header's button does the same
    <div
      className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-lg"
      onClick={(e) => {
        if (!(e.target instanceof HTMLInputElement)) onOpen();
      }}
    >
      <NumberField
        label="Sets"
        value={String(sets.length)}
        hint={COUNT_HINT}
        problem={countProblem}
        read={readCount}
        onChange={(n) => onChange({ ...exercise, sets: withCount(sets, Number(n)) })}
        className={chip}
      />
      <span>{sets.length === 1 ? "set" : "sets"}</span>
      {SPOKEN.filter((f) => shown.includes(f)).map((f) => (
        <Fragment key={f}>
          <span>{AROUND[f][0]}</span>
          <NumberField
            label={`${FIELDS[f].name}, every set`}
            value={sets[0]?.[f] ?? ""}
            example={f === "tempo" ? tempoExample(exercise.moves) : FIELDS[f].example}
            hint={FIELDS[f].hint}
            guide={f === "tempo" ? tempoGuide(exercise.moves) : undefined}
            problem={(typed) => fieldProblem(f, typed, unit)}
            read={(typed) => readField(f, typed, unit)}
            onChange={(v) => onChange({ ...exercise, sets: sets.map((s) => ({ ...s, [f]: v })) })}
            className={chip}
          />
          {after(f) ? <span>{after(f)}</span> : null}
        </Fragment>
      ))}
    </div>
  );
}

/** Sets that differ, closed: those in a row that match are written once. A press opens them. */
function SetSummary({ exercise, onOpen }: { exercise: ProgramExercise; onOpen: () => void }) {
  const unit = useContext(WeightUnitContext);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex cursor-pointer flex-wrap gap-2 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {setGroups(exercise).map((group) => {
        const { type, id } = group.set;
        return (
          <span
            key={id}
            className={cn(
              "flex min-h-9 items-center gap-2 rounded-md border border-border px-2.5 text-base tabular-nums",
              ROW[type],
            )}
          >
            {type === "normal" ? null : (
              <SetBadge type={type}>{type === "warm-up" ? "W" : "D"}</SetBadge>
            )}
            {groupText(exercise, group, unit)}
          </span>
        );
      })}
    </button>
  );
}

function SetRows({
  exercise,
  onChange,
}: {
  exercise: ProgramExercise;
  onChange: (next: ProgramExercise) => void;
}) {
  const { sets, type, added } = exercise;
  const shown = fieldsOf(exercise);
  const labels = setLabels(sets);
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
    setSets(now.current.sets.map((s, at) => (at === i ? { ...s, type: t } : s)));
  const addAfter = (i: number) => {
    const all = now.current.sets;
    const set = all[i];
    if (!set || all.length >= MAX_SETS) return false;
    const id = Math.max(...all.map((s) => s.id)) + 1;
    setJustAdded(id);
    setSets(all.toSpliced(i + 1, 0, { ...set, id }));
    return true;
  };
  const remove = (i: number) => {
    const before = now.current;
    if (before.sets.length === 1) return false;
    setSets(before.sets.toSpliced(i, 1));
    toast("Set removed", { action: { label: "Undo", onClick: () => onChange(before) } });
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
    <div data-typing={typing || undefined} className="group/sets relative mb-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table ref={table} aria-label={`Sets of ${exercise.name}`} className="w-full table-fixed">
          <thead className="bg-muted text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="w-14 font-medium">
                Set
              </th>
              {shown.map((f) => (
                <th key={f} scope="col" className={cn(cell, "font-medium")}>
                  {f === "weight" ? unit : FIELDS[f].head}
                </th>
              ))}
              <th className={cn(cell, "w-12 pr-1.5 text-right font-medium")}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label="Fields" className="my-0.5">
                      <Columns3Icon aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {TYPES[type].extra.map((f) => (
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
                  <SetMenu label={labels[i] ?? ""} set={set} onType={(t) => setType(i, t)} />
                </th>
                {shown.map((f) => (
                  <td key={f} className={cn(cell, "p-0")}>
                    <NumberField
                      label={`${FIELDS[f].name}, set ${labels[i]}`}
                      value={set[f] ?? ""}
                      example={f === "tempo" ? tempoExample(exercise.moves) : FIELDS[f].example}
                      hint={FIELDS[f].hint}
                      guide={f === "tempo" ? tempoGuide(exercise.moves) : undefined}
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
                      className="h-10 rounded-none px-1 focus-visible:ring-2 focus-visible:ring-inset"
                    />
                  </td>
                ))}
                <td className="p-0 pr-1.5">
                  {/* A mouse sees it on its row; with no mouse to hover with, it always shows. */}
                  <div className="flex justify-end opacity-100 group-data-typing/sets:invisible [@media(hover:hover)]:not-group-hover/set:opacity-0">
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
                    <div className="pointer-events-none absolute inset-x-0 -bottom-2.5 z-10 grid h-5 place-items-center group-data-typing/sets:invisible [@media(hover:hover)]:not-group-hover/set:opacity-0">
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
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sets.length < MAX_SETS ? (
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
