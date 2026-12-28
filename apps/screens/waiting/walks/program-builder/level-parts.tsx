// A level that is more than one exercise, drawn with the cards the rest of the program has: a
// superset, or one exercise with alternatives.
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { type PointerEvent, type ReactNode, useContext, useRef } from "react";
import { mainOf, ownExercise, withAlternative } from "./alternatives.ts";
import { AnyExercise } from "./any-exercise.tsx";
import { DragContext, RoundContext } from "./context.ts";
import { type CardAction, type Place, StillCard } from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import type { Parts, ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { superset, withParts } from "./supersets.ts";
import { HoldLine, Rest, Tie } from "./tie.tsx";

type ChangeLevel = (change: (level: ProgramExercise) => ProgramExercise) => void;

/** With one more in its superset, starting with the sets of the last. */
function withOneMore(level: ProgramExercise): ProgramExercise {
  const before = level.parts?.as === "superset" ? level.parts : undefined;
  const all = before?.exercises ?? [ownExercise(level, crypto.randomUUID())];
  const { type, moves, added, sets } = mainOf(all.at(-1) ?? level);
  const next = { key: crypto.randomUUID(), name: "", type, moves, added, sets };
  // A superset has one rest, after each round.
  const { rest, exercises } = superset([...all, next], before?.rest);
  return { ...level, parts: { as: "superset", rest, exercises } };
}

/** With one more to choose from. The level keeps its own name. */
const withChoice = (level: ProgramExercise): ProgramExercise => ({
  ...withAlternative(level),
  name: level.name,
});

/** The level's own menu: what it can become, or take one more of. */
export const partActions = (level: ProgramExercise, onLevel: ChangeLevel): CardAction[] =>
  level.name
    ? [
        { label: "Add to superset", onSelect: () => onLevel(withOneMore) },
        ...(level.parts ? [] : [{ label: "Add alternative", onSelect: () => onLevel(withChoice) }]),
      ]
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
  if (dragged && joining === level.key) {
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

  if (!level.parts) return null;
  if (level.parts.as === "alternatives")
    return (
      <AnyExercise
        exercise={level}
        place={undefined}
        actions={[]}
        onChange={(next) => onLevel(({ key, name }) => ({ ...next, key, name }))}
      />
    );

  const { rest, exercises } = level.parts;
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
  return (
    <Together
      exercises={exercises}
      rest={rest}
      joining={joining}
      onRest={(rest) => setParts((now) => ({ ...now, rest }))}
      card={(x, place) => (
        <AnyExercise
          exercise={x}
          place={place}
          onChange={(next) =>
            setParts((now) => ({
              ...now,
              exercises: now.exercises.map((was) => (was.key === next.key ? next : was)),
            }))
          }
          actions={[
            ...(x.name ? [{ label: "Take out of superset", onSelect: () => onTakeOut(x) }] : []),
            { label: "Remove exercise", onSelect: () => remove(x.key) },
          ]}
        />
      )}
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
  const inRound = useContext(RoundContext);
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
        const last = inRound && i === shown.length - 1;
        const place = i === 0 ? "first" : last ? "last" : "later";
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
            <Tie first={i === 0} foot={last} faint={held !== undefined} />
            <HoldLine hold={held} corners={cn(i === 0 && "rounded-t-xl", last && "rounded-b-xl")} />
            {ghost ? <StillCard exercise={x} place={place} /> : card(x, place)}
          </div>
        );
      })}
      {inRound ? null : (
        <div data-row="rest" className="relative -mt-px">
          <Tie first={false} foot />
          <Rest rest={rest} exercises={shown.map((s) => s.x)} onRest={onRest} />
        </div>
      )}
    </div>
  );
}
