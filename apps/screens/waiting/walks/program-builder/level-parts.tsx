// A level that is more than one exercise, drawn with the cards the rest of the program has. Those
// done together are a superset; those to choose from sit side by side, as tabs.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useContext, useRef, useState } from "react";
import { DragContext } from "./context.ts";
import { type CardAction, ExerciseCard, type Place, StillCard } from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import type { Parts, ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ownExercise, superset, withParts } from "./supersets.ts";
import { HoldLine, Rest, Tie } from "./tie.tsx";

type ChangeLevel = (change: (level: ProgramExercise) => ProgramExercise) => void;

/** With one more, starting with the sets of the last. */
function withOneMore(level: ProgramExercise, as: Parts["as"]): ProgramExercise {
  const all = level.parts?.exercises ?? [ownExercise(level, crypto.randomUUID())];
  const { type, moves, added, sets } = all.at(-1) ?? level;
  const next = { key: crypto.randomUUID(), name: "", type, moves, added, sets };
  // A superset has one rest, after each round.
  const { rest, exercises } = superset([...all, next], level.parts?.rest);
  return {
    ...level,
    parts:
      as === "superset" ? { as, rest, exercises } : { as, rest: "", exercises: [...all, next] },
  };
}

/** The level's own menu: what it can become, or take one more of. */
export const partActions = (level: ProgramExercise, onLevel: ChangeLevel): CardAction[] =>
  level.name
    ? (["superset", "alternatives"] as const)
        .filter((as) => !level.parts || level.parts.as === as)
        .map((as) => ({
          label: as === "superset" ? "Add to superset" : "Add alternative",
          onSelect: () => onLevel((l) => withOneMore(l, as)),
        }))
    : [];

export function LevelParts({
  level,
  onLevel,
  onTakeOut,
}: {
  level: ProgramExercise;
  onLevel: ChangeLevel;
  /** Of the level's superset. */
  onTakeOut: (exercise: ProgramExercise) => void;
}) {
  const { drag, dragged } = useContext(DragContext);
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  // Held over a level of one exercise, what the two would be.
  if (!level.parts) {
    if (!dragged || joining !== level.key) return null;
    const own = ownExercise(level, "own");
    return (
      <Together
        exercises={[own]}
        rest={superset([own, dragged]).rest}
        joining={own.key}
        onRest={() => undefined}
        card={(x, place) => <StillCard exercise={x} place={place} />}
      />
    );
  }

  const { as, rest, exercises } = level.parts;
  const setParts = (change: (parts: Parts) => Parts) =>
    onLevel((l) => (l.parts ? withParts(l, change(l.parts)) : l));
  const remove = (key: string) => {
    setParts((now) => ({ ...now, exercises: now.exercises.filter((x) => x.key !== key) }));
    toast("Exercise removed", {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onLevel(() => level);
        },
      },
    });
  };
  const card = (x: ProgramExercise, place?: Place) => (
    <ExerciseCard
      exercise={x}
      titled={as === "superset"}
      place={place}
      onChange={(next) =>
        setParts((now) => ({
          ...now,
          exercises: now.exercises.map((was) => (was.key === next.key ? next : was)),
        }))
      }
      actions={[
        ...(as === "superset" && x.name
          ? [{ label: "Take out of superset", onSelect: () => onTakeOut(x) }]
          : []),
        { label: "Remove exercise", onSelect: () => remove(x.key) },
      ]}
    />
  );
  return as === "superset" ? (
    <Together
      exercises={exercises}
      rest={rest}
      joining={joining}
      onRest={(rest) => setParts((now) => ({ ...now, rest }))}
      card={card}
    />
  ) : (
    <Alternatives
      exercises={exercises}
      card={card}
      onAdd={() => onLevel((l) => withOneMore(l, as))}
    />
  );
}

/** Starts a drag of the exercise, and not of the level or the progression it is in. */
function useDragOne() {
  const { onPointerDown } = useContext(DragContext);
  return (x: ProgramExercise) => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    if (x.name) onPointerDown(e, x.key);
  };
}

function Together({
  exercises,
  rest,
  joining,
  onRest,
  card,
}: {
  exercises: ProgramExercise[];
  rest: string;
  /** The one that what is dragged would come after. */
  joining: string | undefined;
  onRest: (rest: string) => void;
  card: (x: ProgramExercise, place: Place) => ReactNode;
}) {
  const { drag, dragged } = useContext(DragContext);
  const dragOne = useDragOne();
  const list = useRef<HTMLDivElement>(null);
  useGlide(list, JSON.stringify([exercises.map((x) => x.key), joining]), drag?.key);
  const shown = exercises.flatMap((x) =>
    dragged && x.key === joining
      ? [
          { x, ghost: false },
          { x: dragged, ghost: true },
        ]
      : [{ x, ghost: false }],
  );
  return (
    <div ref={list} className="relative">
      {shown.map(({ x, ghost }, i) => {
        const place = i === 0 ? "first" : "later";
        const held = !ghost && drag?.held?.over === x.key ? drag.held.hold : undefined;
        return (
          <div
            key={ghost ? "joining" : x.key}
            data-row={ghost ? "joining" : x.key}
            data-exercise={ghost ? undefined : x.key}
            data-joining={ghost || undefined}
            onPointerDown={ghost ? undefined : dragOne(x)}
            className={cn(
              "relative transition-opacity duration-150",
              i > 0 && "-mt-px",
              !ghost && x.key === drag?.key && "opacity-40",
            )}
          >
            <Tie first={i === 0} faint={held !== undefined} />
            <HoldLine hold={held} corners={i === 0 ? "rounded-t-xl" : ""} />
            {ghost ? <StillCard exercise={x} place={place} /> : card(x, place)}
          </div>
        );
      })}
      <div data-row="rest" className="relative -mt-px">
        <Tie first={false} foot />
        <Rest rest={rest} exercises={shown.map((s) => s.x)} onRest={onRest} />
      </div>
    </div>
  );
}

function Alternatives({
  exercises,
  card,
  onAdd,
}: {
  exercises: ProgramExercise[];
  card: (x: ProgramExercise) => ReactNode;
  onAdd: () => void;
}) {
  const { drag } = useContext(DragContext);
  const dragOne = useDragOne();
  const [tab, setTab] = useState<string>();
  // One that was just added shows first, to be named.
  const shown =
    exercises.find((x) => !x.name) ?? exercises.find((x) => x.key === tab) ?? exercises[0];
  return (
    <Tabs value={shown?.key ?? ""} onValueChange={setTab} className="relative">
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
        <TabsContent
          key={x.key}
          value={x.key}
          data-exercise={x.key}
          onPointerDown={dragOne(x)}
          className={cn("relative", x.key === drag?.key && "opacity-40")}
        >
          {card(x)}
        </TabsContent>
      ))}
    </Tabs>
  );
}
