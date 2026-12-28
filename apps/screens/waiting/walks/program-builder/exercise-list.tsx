// The exercises in order. Those done together share one box with a coloured left edge; cards drag to move or join.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { DumbbellIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { AnyExercise } from "./any-exercise.tsx";
import { BlockHeading } from "./block-heading.tsx";
import { BlockStrip } from "./block-strip.tsx";
import { roundOfBlock } from "./block-types.ts";
import {
  type Block,
  type ChangeWorkout,
  letterOf,
  moveBlock,
  numbersOf,
  type Workout,
  withBack,
  withBlock,
  withNew,
  withoutBlock,
  withType,
} from "./blocks.ts";
import { DragContext, type Round, RoundContext } from "./context.ts";
import { useDrag } from "./drag.ts";
import { Carried, GapLine } from "./drag-parts.tsx";
import { type CardAction, StillCard } from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import type { ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ProgressionCard } from "./progression-card.tsx";
import { filled, find, type Group, join, moveInto, moveOut, without } from "./supersets.ts";
import { HoldLine, Rest, Tie } from "./tie.tsx";

/** Where a group stands in its block, and whether the block goes round. */
interface Standing {
  first: boolean;
  last: boolean;
  round: Round | undefined;
}

export function ExerciseList({
  workout,
  onWorkout,
}: {
  workout: Workout;
  onWorkout: ChangeWorkout;
}) {
  const { blocks, groups } = workout;
  const onGroups = (change: (groups: Group[]) => Group[]) =>
    onWorkout((now) => ({ ...now, groups: change(now.groups) }));
  const list = useRef<HTMLElement>(null);
  const { drag, onPointerDown } = useDrag(list, workout, (next) => onWorkout(() => next));
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  const dragged = drag && find(groups, drag.key);
  const carried = drag && blocks.find((b) => b.id === drag.key);

  const setExercise = (next: ProgramExercise) =>
    onGroups((all) =>
      all.map((g) => ({
        ...g,
        exercises: g.exercises.map((x) => (x.key === next.key ? next : x)),
      })),
    );
  const undo = (label: string, back: (now: Workout) => Workout) =>
    toast(label, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onWorkout(back);
        },
      },
    });
  const remove = (group: Group, exercise: ProgramExercise) => {
    const at = groups.filter((g) => g.block === group.block).indexOf(group);
    onGroups((all) => filled(without(all, exercise.key)));
    undo("Exercise removed", (now) => withBack(now, { group, at, exercise }));
  };
  const setBlock = (id: string, change: Partial<Block>) =>
    onWorkout((now) => ({
      ...now,
      blocks: now.blocks.map((b) => (b.id === id ? { ...b, ...change } : b)),
    }));
  const blockActions = (block: Block, i: number): CardAction[] => [
    ...(i > 0
      ? [{ label: "Move up", onSelect: () => onWorkout((w) => moveBlock(w, block.id, i - 1)) }]
      : []),
    ...(i < blocks.length - 1
      ? [{ label: "Move down", onSelect: () => onWorkout((w) => moveBlock(w, block.id, i + 2)) }]
      : []),
    {
      label: "Remove block",
      onSelect: () => {
        const its = groups.filter((g) => g.block === block.id);
        onWorkout((now) => withoutBlock(now, block.id));
        undo("Block removed", (now) => withBlock(now, block, i, its));
      },
    },
  ];
  const actionsFor = (g: number, exercise: ProgramExercise): CardAction[] => {
    const group = groups[g];
    return group
      ? [
          ...(blocks.find((b) => b.id === group.block)?.type
            ? []
            : togetherActions(group, g, exercise.key)),
          { label: "Remove exercise", onSelect: () => remove(group, exercise) },
        ]
      : [];
  };
  const togetherActions = (group: Group, g: number, key: string): CardAction[] => {
    if (group.exercises.length > 1) {
      // The first comes out above the rest, any other below them.
      const before = group.exercises[0]?.key === key ? g : g + 1;
      return [
        {
          label: "Take out of superset",
          onSelect: () => onGroups((all) => moveOut(all, key, before, group.block)),
        },
      ];
    }
    const beside = (at: number) => (groups[at]?.block === group.block ? groups[at].exercises : []);
    const above = beside(g - 1).at(-1);
    const below = beside(g + 1)[0];
    const single = !group.exercises[0]?.levels;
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

  const order = JSON.stringify([
    blocks.map((b) => [b.id, b.type]),
    groups.map((g) => [g.block, g.exercises.map((x) => x.key)]),
    joining,
  ]);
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
  const numbers = numbersOf(workout);
  const addGroup = (group: Group, g: number, { first, last, round }: Standing) => {
    const shown = group.exercises.flatMap((x) =>
      dragged && x.key === joining ? [{ x }, { x: dragged, ghost: true }] : [{ x, ghost: false }],
    );
    const tied = shown.length > 1;
    shown.forEach(({ x, ghost }, i) => {
      const inBox = round ? (last ? "last" : "later") : undefined;
      const place = tied ? (i === 0 ? "first" : "later") : inBox;
      rows.push(
        <div
          key={ghost ? "joining" : x.key}
          data-row={ghost ? "joining" : x.key}
          data-exercise={ghost ? undefined : x.key}
          data-joining={ghost || undefined}
          onPointerDown={ghost ? undefined : (e) => onPointerDown(e, x.key)}
          className={cn(
            "relative transition-opacity duration-150",
            i > 0 || round ? "-mt-px" : first ? "mt-2" : "mt-6",
            !ghost && [x.key, group.block].includes(drag?.key ?? "") && "opacity-40",
          )}
        >
          {tied ? <Tie first={i === 0} faint={!ghost && drag?.held?.over === x.key} /> : null}
          {ghost ? null : (
            <HoldLine
              hold={drag?.held?.over === x.key ? drag.held.hold : undefined}
              corners={!tied ? "rounded-xl" : i === 0 ? "rounded-t-xl" : ""}
            />
          )}
          <RoundContext value={round}>
            {ghost ? (
              <StillCard exercise={x} place="later" />
            ) : x.levels ? (
              <ProgressionCard
                progression={x}
                levels={x.levels}
                onTakeOut={(key) => onGroups((all) => moveOut(all, key, g + 1, group.block))}
                onChange={setExercise}
                actions={actionsFor(g, x)}
                place={place}
                number={numbers.get(x.key)}
              />
            ) : (
              <AnyExercise
                exercise={x}
                onChange={setExercise}
                actions={actionsFor(g, x)}
                place={place}
                number={numbers.get(x.key)}
              />
            )}
          </RoundContext>
        </div>,
      );
    });
    if (tied)
      rows.push(
        <div
          key={`rest ${group.id}`}
          data-row={`rest ${group.id}`}
          data-rest={group.id}
          className={cn(
            "relative -mt-px transition-opacity duration-150",
            group.block === drag?.key && "opacity-40",
          )}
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
  };
  blocks.forEach((block, i) => {
    const faint = block.id === drag?.key && "opacity-40";
    rows.push(
      <div
        key={`block ${block.id}`}
        data-row={`block ${block.id}`}
        data-block={block.id}
        onPointerDown={(e) => onPointerDown(e, block.id)}
        className={cn("transition-opacity duration-150", i > 0 && "mt-10", faint)}
      >
        <BlockHeading
          block={block}
          letter={letterOf(i)}
          onChange={(change) => setBlock(block.id, change)}
          onType={(type) => onWorkout((now) => withType(now, block.id, type))}
          actions={blockActions(block, i)}
        />
      </div>,
    );
    const own = groups.filter((g) => g.block === block.id);
    if (block.type)
      rows.push(
        <div
          key={`clock ${block.id}`}
          data-row={`clock ${block.id}`}
          data-clock={block.id}
          className={cn("mt-2 transition-opacity duration-150", faint)}
        >
          <BlockStrip
            block={block}
            exercises={own.length}
            onChange={(change) => setBlock(block.id, change)}
          />
        </div>,
      );
    own.forEach((group, n) => {
      addGroup(group, groups.indexOf(group), {
        first: n === 0,
        last: n === own.length - 1,
        round: roundOfBlock(block, n, own.length),
      });
    });
    rows.push(
      <div
        key={`add ${block.id}`}
        data-row={`add ${block.id}`}
        data-block-end={block.id}
        className={cn("mt-2 transition-opacity duration-150", faint)}
      >
        <Button
          variant="ghost"
          size="sm"
          className="font-normal text-muted-foreground"
          onClick={() => onWorkout((now) => withNew(now, block.id))}
        >
          <PlusIcon aria-hidden />
          Add exercise
        </Button>
      </div>,
    );
  });

  const gap = drag?.target?.kind === "join" ? undefined : drag?.target?.gap;
  return (
    <section
      ref={list}
      aria-label="Exercises"
      className={cn("relative mx-auto max-w-2xl", drag && "pointer-events-none")}
    >
      <DragContext value={{ drag, dragged, onPointerDown }}>
        {rows}
        <div data-row="add block" className="mt-10">
          <Button
            variant="outline"
            onClick={() =>
              onWorkout((now) =>
                withBlock(now, { id: crypto.randomUUID(), name: "" }, now.blocks.length, []),
              )
            }
          >
            <PlusIcon aria-hidden />
            Add block
          </Button>
        </div>
      </DragContext>
      {gap ? <GapLine list={list} y={gap.y} inside={gap.inside} /> : null}
      {drag && dragged ? (
        <Carried x={drag.x} y={drag.y} picture={<DumbbellIcon className="size-4" />}>
          {dragged.name}
        </Carried>
      ) : null}
      {drag && carried ? (
        <Carried x={drag.x} y={drag.y} picture={letterOf(blocks.indexOf(carried))}>
          {carried.name || "Block"}
        </Carried>
      ) : null}
    </section>
  );
}
