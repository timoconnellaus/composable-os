// The exercises in order. A line down the side ties those done together; cards drag to move or join.
import { cn } from "@composable-os/ui/lib/utils";
import { DumbbellIcon, Link2Icon } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useDrag } from "./drag.ts";
import { type CardAction, ExerciseCard, StillCard } from "./exercise-card.tsx";
import { useGlide, useHoldFill } from "./glide.ts";
import { FIELDS, fieldProblem, type ProgramExercise, readField } from "./model.ts";
import { NumberField } from "./number-field.tsx";
import { type Group, join, moveOut, unevenText } from "./supersets.ts";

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
  const dragged = groups.flatMap((g) => g.exercises).find((x) => x.name === drag?.name);

  const setExercise = (next: ProgramExercise) =>
    onGroups((all) =>
      all.map((g) => ({
        ...g,
        exercises: g.exercises.map((x) => (x.name === next.name ? next : x)),
      })),
    );
  const actionsFor = (g: number, name: string): CardAction[] => {
    const group = groups[g];
    if (group && group.exercises.length > 1) {
      // The first comes out above the rest, any other below them.
      const before = group.exercises[0]?.name === name ? g : g + 1;
      return [
        {
          label: "Take out of superset",
          onSelect: () => onGroups((all) => moveOut(all, name, before)),
        },
      ];
    }
    const above = groups[g - 1]?.exercises.at(-1)?.name;
    const below = groups[g + 1]?.exercises[0]?.name;
    return [
      above && {
        label: `Superset with ${above}`,
        onSelect: () => onGroups((all) => join(all, name, above, "after")),
      },
      below && {
        label: `Superset with ${below}`,
        onSelect: () => onGroups((all) => join(all, name, below, "before")),
      },
    ].filter((a) => !!a);
  };

  const order = JSON.stringify([groups.map((g) => g.exercises.map((x) => x.name)), joining]);
  useGlide(list, order, drag?.name);

  // The rest it would have once joined, worked out the way letting go does.
  const joined =
    dragged && joining
      ? join(groups, dragged.name, joining, "after").find((g) =>
          g.exercises.some((x) => x.name === joining),
        )
      : undefined;

  // One flat list, so a card stays the same card (open or not) as it moves in and out of a superset.
  const rows: ReactNode[] = [];
  groups.forEach((group, g) => {
    const shown = group.exercises.flatMap((x) =>
      dragged && x.name === joining ? [{ x }, { x: dragged, ghost: true }] : [{ x, ghost: false }],
    );
    const tied = shown.length > 1;
    shown.forEach(({ x, ghost }, i) => {
      rows.push(
        <div
          key={ghost ? "joining" : x.name}
          data-row={ghost ? "joining" : x.name}
          data-exercise={ghost ? undefined : x.name}
          data-joining={ghost || undefined}
          onPointerDown={ghost ? undefined : (e) => onPointerDown(e, x.name)}
          className={cn(
            "relative transition-opacity duration-150",
            rows.length > 0 && (i === 0 ? "mt-6" : "-mt-px"),
            !ghost && x.name === drag?.name && "opacity-40",
          )}
        >
          {tied ? <Tie first={i === 0} faint={!ghost && drag?.held?.over === x.name} /> : null}
          {i > 0 ? <Clip /> : null}
          {ghost ? null : (
            <HoldLine hold={drag?.held?.over === x.name ? drag.held.hold : undefined} />
          )}
          {ghost ? (
            <StillCard exercise={x} place="later" />
          ) : (
            <ExerciseCard
              exercise={x}
              onChange={setExercise}
              actions={actionsFor(g, x.name)}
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
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50"
          style={{ transform: `translate(${drag.x + 14}px, ${drag.y + 10}px)` }}
        >
          <div className="flex origin-top-left items-center gap-2 rounded-lg border border-border bg-card py-1.5 pr-3 pl-1.5 font-semibold text-card-foreground shadow-lg transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-95 starting:opacity-0 motion-reduce:starting:scale-100">
            <span className="grid size-7 place-items-center rounded-md bg-foreground text-primary">
              <DumbbellIcon className="size-4" />
            </span>
            {dragged.name}
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** One card's part of the line. */
function Tie({ first, foot, faint }: { first: boolean; foot?: boolean; faint?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -left-3 w-1 bg-kind-teal transition-opacity duration-150",
        faint && "opacity-25",
        "inset-y-0",
        first && "rounded-t-full",
        foot && "rounded-b-full",
      )}
    />
  );
}

/** Holds two cards together where they meet, under the pictures. */
function Clip() {
  return (
    <span
      aria-hidden
      data-clip=""
      className="pointer-events-none absolute top-0 left-9 z-10 grid size-6 -translate-1/2 place-items-center rounded-full bg-kind-teal text-white ring-2 ring-card transition-[opacity,scale] delay-150 duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:scale-75 starting:opacity-0 motion-reduce:starting:scale-100"
    >
      <Link2Icon className="size-3.5 rotate-90" />
    </span>
  );
}

/** Fills down the card's side while another is held over it. Full, the two join. */
function HoldLine({ hold }: { hold: number | undefined }) {
  const line = useRef<HTMLSpanElement>(null);
  useHoldFill(line, hold);
  return (
    <span
      ref={line}
      aria-hidden
      data-holding={hold === undefined ? undefined : ""}
      className="absolute inset-y-0 -left-3 w-1 origin-top [transform:scaleY(0)] rounded-full bg-kind-teal"
    />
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

/** Where it goes if it is let go now. */
function GapLine({
  list,
  y,
  inside,
}: {
  list: React.RefObject<HTMLElement | null>;
  y: number;
  inside: boolean;
}) {
  const [top, setTop] = useState<number>();
  useLayoutEffect(() => {
    if (list.current) setTop(y - list.current.getBoundingClientRect().top);
  }, [list, y]);
  return top === undefined ? null : (
    <span
      data-gap={inside ? "inside" : "outside"}
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 right-0 z-20 h-1 rounded-full bg-foreground transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] starting:opacity-0 motion-reduce:transition-opacity",
        inside ? "left-0" : "-left-3",
      )}
      style={{ transform: `translateY(${top - 2}px)` }}
    />
  );
}
