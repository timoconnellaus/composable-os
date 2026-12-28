// The exercises in order. Those done together share one box with a coloured left edge; cards drag to move or join.
import { cn } from "@composable-os/ui/lib/utils";
import { type ReactNode, useRef } from "react";
import { useDrag } from "./drag.ts";
import { Carried, GapLine } from "./drag-parts.tsx";
import { type CardAction, ExerciseCard, StillCard } from "./exercise-card.tsx";
import { useGlide, useHoldFill } from "./glide.ts";
import { FIELDS, fieldProblem, type ProgramExercise, readField } from "./model.ts";
import { NumberField } from "./number-field.tsx";
import { ProgressionCard } from "./progression-card.tsx";
import { find, type Group, join, moveInto, moveOut, unevenText } from "./supersets.ts";

export function ExerciseList({
  groups,
  onGroups,
}: {
  groups: Group[];
  onGroups: (change: (groups: Group[]) => Group[]) => void;
}) {
  const list = useRef<HTMLElement>(null);
  const { drag, onPointerDown } = useDrag(list, groups, (next) => onGroups(() => next));
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  const dragged = drag && find(groups, drag.key);

  const setExercise = (next: ProgramExercise) =>
    onGroups((all) =>
      all.map((g) => ({
        ...g,
        exercises: g.exercises.map((x) => (x.key === next.key ? next : x)),
      })),
    );
  const actionsFor = (g: number, key: string): CardAction[] => {
    const group = groups[g];
    if (group && group.exercises.length > 1) {
      // The first comes out above the rest, any other below them.
      const before = group.exercises[0]?.key === key ? g : g + 1;
      return [
        {
          label: "Take out of superset",
          onSelect: () => onGroups((all) => moveOut(all, key, before)),
        },
      ];
    }
    const above = groups[g - 1]?.exercises.at(-1);
    const below = groups[g + 1]?.exercises[0];
    const single = !group?.exercises[0]?.levels;
    const nextTo = [above, below].filter((x) => single && !!x?.levels).filter((x) => !!x);
    return [
      ...nextTo.map((x) => ({
        label: `Add as a level of ${x.name}`,
        onSelect: () => onGroups((all) => moveInto(all, key, x.key, x.levels?.length ?? 0)),
      })),
      above && {
        label: `Superset with ${above.name}`,
        onSelect: () => onGroups((all) => join(all, key, above.key, "after")),
      },
      below && {
        label: `Superset with ${below.name}`,
        onSelect: () => onGroups((all) => join(all, key, below.key, "before")),
      },
    ].filter((a) => !!a);
  };

  const order = JSON.stringify([groups.map((g) => g.exercises.map((x) => x.key)), joining]);
  useGlide(list, order, drag?.key);

  // The rest it would have once joined, worked out the way letting go does.
  const joined =
    dragged && joining
      ? join(groups, dragged.key, joining, "after").find((g) =>
          g.exercises.some((x) => x.key === joining),
        )
      : undefined;

  // One flat list, so a card stays the same card (open or not) as it moves in and out of a superset.
  const rows: ReactNode[] = [];
  groups.forEach((group, g) => {
    const shown = group.exercises.flatMap((x) =>
      dragged && x.key === joining ? [{ x }, { x: dragged, ghost: true }] : [{ x, ghost: false }],
    );
    const tied = shown.length > 1;
    shown.forEach(({ x, ghost }, i) => {
      rows.push(
        <div
          key={ghost ? "joining" : x.key}
          data-row={ghost ? "joining" : x.key}
          data-exercise={ghost ? undefined : x.key}
          data-joining={ghost || undefined}
          onPointerDown={ghost ? undefined : (e) => onPointerDown(e, x.key)}
          className={cn(
            "relative transition-opacity duration-150",
            rows.length > 0 && (i === 0 ? "mt-6" : "-mt-px"),
            !ghost && x.key === drag?.key && "opacity-40",
          )}
        >
          {tied ? <Tie first={i === 0} faint={!ghost && drag?.held?.over === x.key} /> : null}
          {ghost ? null : (
            <HoldLine
              hold={drag?.held?.over === x.key ? drag.held.hold : undefined}
              corners={!tied ? "rounded-xl" : i === 0 ? "rounded-t-xl" : ""}
            />
          )}
          {ghost ? (
            <StillCard exercise={x} place="later" />
          ) : x.levels ? (
            <ProgressionCard
              progression={x}
              levels={x.levels}
              dragged={drag?.key}
              onLevelDown={onPointerDown}
              onTakeOut={(key) => onGroups((all) => moveOut(all, key, g + 1))}
              onChange={setExercise}
              actions={actionsFor(g, x.key)}
              place={tied ? (i === 0 ? "first" : "later") : undefined}
            />
          ) : (
            <ExerciseCard
              exercise={x}
              onChange={setExercise}
              actions={actionsFor(g, x.key)}
              place={tied ? (i === 0 ? "first" : "later") : undefined}
            />
          )}
        </div>,
      );
    });
    if (tied)
      rows.push(
        <div
          key={`rest ${group.id}`}
          data-row={`rest ${group.id}`}
          data-rest={group.id}
          className="relative -mt-px"
        >
          <Tie first={false} foot />
          <Rest
            rest={(shown.some((s) => s.ghost) ? joined : group)?.rest ?? ""}
            exercises={shown.map((s) => s.x)}
            onRest={(rest) =>
              onGroups((all) => all.map((g) => (g.id === group.id ? { ...g, rest } : g)))
            }
          />
        </div>,
      );
  });

  const gap = drag?.target?.kind === "gap" ? drag.target.gap : undefined;
  return (
    <section
      ref={list}
      aria-label="Exercises"
      className={cn("relative mx-auto max-w-2xl", drag && "pointer-events-none")}
    >
      {rows}
      {gap ? <GapLine list={list} y={gap.y} inside={gap.inside} /> : null}
      {drag && dragged ? (
        <Carried x={drag.x} y={drag.y}>
          {dragged.name}
        </Carried>
      ) : null}
    </section>
  );
}

/** The left edge of a box, its corners cut to the box's own. */
function Edge({ corners, children }: { corners: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 z-10 overflow-hidden", corners)}
    >
      {children}
    </span>
  );
}

/** One box's part of the coloured left edge that a superset's boxes share. */
function Tie({ first, foot, faint }: { first: boolean; foot?: boolean; faint?: boolean }) {
  return (
    <Edge corners={cn(first && "rounded-t-xl", foot && "rounded-b-xl")}>
      <span
        data-tie=""
        className={cn(
          "absolute inset-y-0 left-0 w-1 bg-kind-teal transition-opacity duration-150",
          faint && "opacity-25",
        )}
      />
    </Edge>
  );
}

/** Fills down the card's left edge while another is held over it. Full, the two join. */
function HoldLine({ hold, corners }: { hold: number | undefined; corners: string }) {
  const line = useRef<HTMLSpanElement>(null);
  useHoldFill(line, hold);
  return (
    <Edge corners={corners}>
      <span
        ref={line}
        data-holding={hold === undefined ? undefined : ""}
        className="absolute inset-y-0 left-0 w-1 origin-top [transform:scaleY(0)] bg-kind-teal"
      />
    </Edge>
  );
}

function Rest({
  rest,
  exercises,
  onRest,
}: {
  rest: string;
  exercises: ProgramExercise[];
  onRest: (rest: string) => void;
}) {
  const uneven = unevenText(exercises);
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 rounded-b-xl border border-border bg-muted px-4 py-1.5 text-sm text-muted-foreground shadow-xs">
      <span>Rest</span>
      <NumberField
        label={`Rest after each round of ${exercises.map((x) => x.name).join(" and ")}`}
        value={rest}
        example={FIELDS.rest.example}
        hint={FIELDS.rest.hint}
        problem={(typed) => fieldProblem("rest", typed, "kg")}
        read={(typed) => readField("rest", typed, "kg")}
        onChange={onRest}
        className="h-8 w-16 bg-card px-1 text-foreground md:text-sm"
      />
      <span>after each round</span>
      {uneven ? <span className="ml-auto">{uneven}</span> : null}
    </div>
  );
}
