// One exercise in a workout: one line while its sets are the same, a row for each set once opened.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, Columns3Icon, DumbbellIcon, PlusIcon, XIcon } from "lucide-react";
import { Fragment, type ReactNode, useRef, useState } from "react";
import {
  allSame,
  type ExerciseType,
  FIELDS,
  type Field,
  fieldsOf,
  MAX_SETS,
  type ProgramExercise,
  type ProgramSet,
  readField,
  type SetType,
  setLabels,
  TYPES,
  withCount,
} from "./model.ts";
import { NumberField } from "./number-field.tsx";

const SET_TYPES: { type: SetType; name: string }[] = [
  { type: "normal", name: "Normal set" },
  { type: "warm-up", name: "Warm-up" },
  { type: "drop", name: "Drop set" },
];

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
  const [opened, setOpened] = useState(false);
  const same = allSame(exercise);
  const open = opened || !same;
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
        {same ? (
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={open}
            aria-label={open ? "Close the sets" : "Open the sets"}
            onClick={() => setOpened(!open)}
          >
            <ChevronDownIcon
              aria-hidden
              className={cn("transition-transform", open && "rotate-180")}
            />
          </Button>
        ) : null}
      </header>
      {open ? (
        <SetRows exercise={exercise} onChange={onChange} />
      ) : (
        <OneLine exercise={exercise} onChange={onChange} onOpen={() => setOpened(true)} />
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
  kg: ["at", "kg"],
  percent: ["at", "% of 1RM"],
  rpe: ["RPE", ""],
  tempo: ["tempo", ""],
  rest: ["rest", ""],
};
const SPOKEN: Field[] = ["reps", "time", "kg", "percent", "rpe", "tempo", "rest"];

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
        hint={`Type 1 to ${MAX_SETS} sets`}
        read={(typed) => {
          const n = Number(typed);
          return Number.isInteger(n) && n >= 1 && n <= MAX_SETS ? String(n) : null;
        }}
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
            hint={FIELDS[f].hint}
            read={(typed) => readField(f, typed)}
            onChange={(v) => onChange({ ...exercise, sets: sets.map((s) => ({ ...s, [f]: v })) })}
            className={chip}
          />
          {AROUND[f][1] ? <span>{AROUND[f][1]}</span> : null}
        </Fragment>
      ))}
    </div>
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
  const table = useRef<HTMLTableElement>(null);
  const [justAdded, setJustAdded] = useState<number>();
  const setSets = (next: ProgramSet[]) => onChange({ ...exercise, sets: next });
  const addAfter = (i: number) => {
    const set = sets[i];
    if (!set) return;
    const id = Math.max(...sets.map((s) => s.id)) + 1;
    setJustAdded(id);
    setSets(sets.toSpliced(i + 1, 0, { ...set, id }));
  };
  const cell = "border-l border-border";
  return (
    <div className="relative mb-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table ref={table} aria-label={`Sets of ${exercise.name}`} className="w-full table-fixed">
          <thead className="bg-muted text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="w-14 font-medium">
                Set
              </th>
              {shown.map((f) => (
                <th key={f} scope="col" className={cn(cell, "font-medium")}>
                  {FIELDS[f].head}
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
                className={cn(
                  "group/set relative border-t border-border",
                  set.id === justAdded &&
                    "animate-in duration-200 fade-in-0 slide-in-from-top-4 motion-reduce:animate-none",
                  ROW[set.type],
                )}
              >
                <th scope="row" className="font-normal">
                  <SetMenu
                    label={labels[i] ?? ""}
                    set={set}
                    onType={(t) =>
                      setSets(sets.map((s) => (s.id === set.id ? { ...s, type: t } : s)))
                    }
                  />
                </th>
                {shown.map((f) => (
                  <td key={f} className={cn(cell, "p-0")}>
                    <NumberField
                      label={`${FIELDS[f].name}, set ${labels[i]}`}
                      value={set[f] ?? ""}
                      hint={FIELDS[f].hint}
                      read={(typed) => readField(f, typed)}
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
                  <div className="flex justify-end opacity-100 [@media(hover:hover)]:not-has-[:focus-visible]:not-group-hover/set:opacity-0">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove set ${labels[i]}`}
                      title="Remove set"
                      className="text-muted-foreground"
                      disabled={sets.length === 1}
                      onClick={() => {
                        setSets(sets.filter((s) => s.id !== set.id));
                        toast("Set removed", {
                          action: { label: "Undo", onClick: () => onChange(exercise) },
                        });
                      }}
                    >
                      <XIcon aria-hidden />
                    </Button>
                  </div>
                  {/* A copy goes in where the line is. The last set's plus is under the table. */}
                  {i < sets.length - 1 && sets.length < MAX_SETS ? (
                    <div className="pointer-events-none absolute inset-x-0 -bottom-2.5 z-10 grid h-5 place-items-center [@media(hover:hover)]:not-has-[:focus-visible]:not-group-hover/set:opacity-0">
                      <span className="absolute inset-x-0 h-0.5 bg-primary/70" aria-hidden />
                      <button
                        type="button"
                        aria-label={`Duplicate set ${labels[i]}`}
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
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 w-full rounded-none px-0"
          aria-label={`Set ${label}`}
        >
          <SetBadge type={set.type}>{label}</SetBadge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuRadioGroup value={set.type} onValueChange={(v) => onType(v as SetType)}>
          {SET_TYPES.map((t) => (
            <DropdownMenuRadioItem key={t.type} value={t.type}>
              {t.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
