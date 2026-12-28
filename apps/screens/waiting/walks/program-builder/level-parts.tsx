// A level that is more than one exercise. Those done together are stacked with the superset's
// coloured edge; those to choose from sit side by side, as tabs.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { PlusIcon } from "lucide-react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { type CardAction, CardMenu, SetRows, SetSummary, TypeMenu } from "./exercise-card.tsx";
import type { Parts, ProgramExercise } from "./model.ts";
import { NameInput } from "./name-input.tsx";
import { AddNote, ClinicianNotes, CoachNote, leaveToast, NoteIcon } from "./notes.tsx";
import { Best } from "./person.tsx";
import { FIRST_REST } from "./supersets.ts";
import { Rest, Tie } from "./tie.tsx";

type Change = (change: Partial<ProgramExercise>) => void;

/** With one more, starting with the sets of the last. Its first is what the level was until now. */
function added(level: ProgramExercise, as: Parts["as"]): Parts {
  const { name, key, type, moves, added, sets, note, coachNote, clinicianNotes } = level;
  const first: ProgramExercise = {
    ...{ name, key, type, moves, added, sets },
    ...(note ? { note } : {}),
    ...(coachNote ? { coachNote } : {}),
    ...(clinicianNotes ? { clinicianNotes } : {}),
  };
  const { rest, exercises } = level.parts ?? { rest: FIRST_REST, exercises: [first] };
  const last = exercises.at(-1) ?? first;
  const next: ProgramExercise = {
    key: crypto.randomUUID(),
    name: "",
    type: last.type,
    moves: last.moves,
    added: last.added,
    sets: last.sets,
  };
  // A superset has one rest, after each round.
  const all = [...exercises, next].map((x) =>
    as === "superset" ? { ...x, added: x.added.filter((f) => f !== "rest") } : x,
  );
  return { as, rest, exercises: all };
}

/** The level's own menu: what it can become, or take one more of. */
export const partActions = (level: ProgramExercise, onChange: Change): CardAction[] =>
  level.name
    ? (["superset", "alternatives"] as const)
        .filter((as) => !level.parts || level.parts.as === as)
        .map((as) => ({
          label: as === "superset" ? "Add to superset" : "Add alternative",
          onSelect: () => onChange({ parts: added(level, as) }),
        }))
    : [];

/** On a closed card or level. */
export function PartsSummary({ parts }: { parts: Parts }) {
  const together = parts.as === "superset";
  return (
    <ul
      className={
        together
          ? "my-0.5 flex basis-full flex-col border-l-4 border-kind-teal pl-3"
          : "flex basis-full flex-wrap gap-1.5 py-0.5"
      }
    >
      {parts.exercises.map((x) => (
        <li
          key={x.key}
          className={`flex flex-wrap items-center gap-x-2 ${together ? "" : "rounded-md bg-muted px-2.5 py-1"}`}
        >
          <span className="text-muted-foreground">{x.name || "New exercise"}</span>
          <SetSummary exercise={x} />
        </li>
      ))}
    </ul>
  );
}

/** In an open level, every exercise with its sets. */
export function LevelParts({
  parts,
  latest,
  onChange,
}: {
  parts: Parts;
  /** The level as it is by the time an Undo is pressed. */
  latest: RefObject<ProgramExercise>;
  onChange: Change;
}) {
  const { as, exercises } = parts;
  const setExercise = (next: ProgramExercise) => {
    const now = latest.current.parts ?? parts;
    const all = now.exercises.map((x) => (x.key === next.key ? next : x));
    onChange({ parts: { ...now, exercises: all } });
  };
  const remove = (key: string) => {
    const before = latest.current;
    const left = exercises.filter((x) => x.key !== key);
    const [only] = left;
    if (!only) return;
    // The last one left is the level itself again.
    onChange(
      left.length > 1
        ? { parts: { ...parts, exercises: left } }
        : { ...only, key: before.key, name: before.name, parts: undefined },
    );
    toast("Exercise removed", {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onChange({ parts });
        },
      },
    });
  };
  const part = (x: ProgramExercise) => (
    <Part
      exercise={x}
      named={as === "alternatives"}
      onChange={setExercise}
      onRemove={() => remove(x.key)}
    />
  );
  if (as === "alternatives")
    return (
      <Alternatives
        exercises={exercises}
        part={part}
        onAdd={() => onChange({ parts: added(latest.current, as) })}
      />
    );
  return (
    <div>
      {exercises.map((x, i) => (
        <div
          key={x.key}
          className={`relative border border-border p-3 pl-4 ${i === 0 ? "rounded-t-xl" : "-mt-px"}`}
        >
          <Tie first={i === 0} />
          {part(x)}
        </div>
      ))}
      <div className="relative -mt-px">
        <Tie first={false} foot />
        <Rest
          rest={parts.rest}
          exercises={exercises}
          onRest={(rest) => onChange({ parts: { ...(latest.current.parts ?? parts), rest } })}
        />
      </div>
    </div>
  );
}

function Alternatives({
  exercises,
  part,
  onAdd,
}: {
  exercises: ProgramExercise[];
  part: (x: ProgramExercise) => ReactNode;
  onAdd: () => void;
}) {
  const [tab, setTab] = useState<string>();
  // One that was just added shows first, to be named.
  const shown =
    exercises.find((x) => !x.name) ?? exercises.find((x) => x.key === tab) ?? exercises[0];
  return (
    <Tabs value={shown?.key ?? ""} onValueChange={setTab} className="gap-3">
      <div className="flex items-center gap-1">
        <div className="min-w-0 overflow-x-auto">
          <TabsList aria-label="Alternatives">
            {exercises.map((x) => (
              <TabsTrigger key={x.key} value={x.key} className="px-3">
                {x.name || "New exercise"}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Add alternative"
          title="Add alternative"
          className="text-muted-foreground"
          onClick={onAdd}
        >
          <PlusIcon aria-hidden />
        </Button>
      </div>
      {exercises.map((x) => (
        <TabsContent key={x.key} value={x.key}>
          {part(x)}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function Part({
  exercise,
  named,
  onChange,
  onRemove,
}: {
  exercise: ProgramExercise;
  /** Its tab already says its name. */
  named: boolean;
  onChange: (next: ProgramExercise) => void;
  onRemove: () => void;
}) {
  const latest = useRef(exercise);
  latest.current = exercise;
  const onPart: Change = (change) => onChange({ ...latest.current, ...change });
  return (
    <section aria-label={exercise.name || "New exercise"} className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-x-2">
          {exercise.name ? (
            <h4 className={named ? "sr-only" : "font-semibold"}>{exercise.name}</h4>
          ) : (
            <NameInput
              label="Name of the exercise"
              example="Name this exercise"
              onName={(name) => onPart({ name })}
            />
          )}
          <TypeMenu
            className={named ? "-ml-2" : ""}
            type={exercise.type}
            onType={(type) => onPart({ type })}
          />
          <span className="flex gap-1">
            <NoteIcon kind="note" exercise={exercise} onChange={onPart} />
            <NoteIcon kind="coachNote" exercise={exercise} onChange={onPart} />
            <ClinicianNotes exercise={exercise} />
          </span>
        </div>
        <CardMenu
          actions={[
            { label: `Remove ${exercise.name || "this exercise"}`, onSelect: () => onRemove() },
          ]}
          className="mr-0"
        />
      </div>
      {exercise.note && exercise.coachNote ? null : (
        <div className="-mt-3 -ml-3 flex flex-wrap">
          <AddNote kind="note" exercise={exercise} onChange={onPart} />
          <AddNote kind="coachNote" exercise={exercise} onChange={onPart} />
        </div>
      )}
      <CoachNote exercise={exercise} onChange={onPart} />
      <Best exercise={exercise} />
      <SetRows exercise={exercise} latest={latest} onChange={onChange} />
    </section>
  );
}
