// A week: its workouts down the page, each open or closed, and the exercises of the open ones. Those done together share one box with a coloured left edge; cards drag to move or join.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { DumbbellIcon, PlusIcon } from "lucide-react";
import {
  type CSSProperties,
  cloneElement,
  type ReactElement,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { AddBox } from "./add-box.tsx";
import { AnyExercise } from "./any-exercise.tsx";
import { BlockHeading } from "./block-heading.tsx";
import { BlockStrip } from "./block-strip.tsx";
import { roundOfBlock } from "./block-types.ts";
import {
  type Block,
  type ChangeWeek,
  copyOfWorkout,
  letterOf,
  moveBlock,
  moveWorkout,
  newBlock,
  newWorkout,
  numbersOf,
  onlyWorkout,
  type Week,
  type Workout,
  withBack,
  withBlock,
  withNew,
  withoutBlock,
  withoutWorkout,
  withType,
  withWorkout,
} from "./blocks.ts";
import { DragContext, type Round, RoundContext } from "./context.ts";
import { useDrag, withFresh } from "./drag.ts";
import { Carried, GapLine } from "./drag-parts.tsx";
import { type CardAction, StillCard } from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import { LibraryPanel } from "./library-panel.tsx";
import { type LibraryPlace, PlaceContext } from "./library-place.tsx";
import type { ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ProgressionCard } from "./progression-card.tsx";
import { filled, find, type Group, join, moveInto, moveOut, without } from "./supersets.ts";
import { HoldLine, Rest, Tie } from "./tie.tsx";
import { WorkoutHeading } from "./workout-heading.tsx";

/** Between one workout and the next. */
const WORKOUT_GAP = "mt-8";

/** Where a group stands in its block, and whether the block goes round. */
interface Standing {
  first: boolean;
  last: boolean;
  round: Round | undefined;
}

export function WeekList({
  week,
  onWeek,
  open,
  onOpen,
}: {
  week: Week;
  onWeek: ChangeWeek;
  /** The workouts that are open. */
  open: string[];
  onOpen: (change: (now: string[]) => string[]) => void;
}) {
  const { workouts, blocks, groups } = week;
  const openWorkout = (id: string, to: boolean) =>
    onOpen((now) => [...now.filter((o) => o !== id), ...(to ? [id] : [])]);
  const onGroups = (change: (groups: Group[]) => Group[]) =>
    onWeek((now) => ({ ...now, groups: change(now.groups) }));
  /** Where the box to add from is: at the end of a block, or under an exercise to go with it. */
  const [adding, setAdding] = useState<{ block: string; beside?: string }>();
  const adder = (label: string, { block, beside }: NonNullable<typeof adding>) => (
    <AddBox
      label={label}
      newType={blocks.find((b) => b.id === block)?.type ? "reps" : "weight-reps"}
      progressions
      onAdd={(x) => onWeek((now) => withNew(now, block, x, beside))}
      onClose={() => setAdding(undefined)}
    />
  );
  /** Open once somebody browses, with what they had typed. */
  const [library, setLibrary] = useState<string>();
  const [place, setPlace] = useState<{ current: LibraryPlace }>();
  const firstAdded = useRef<string>(undefined);
  const onPlace = useCallback((next: { current: LibraryPlace }) => {
    firstAdded.current = undefined;
    setPlace((was) => {
      // Only one place at a time.
      if (was && was !== next) queueMicrotask(() => was.current.onClose());
      return next;
    });
    return () => setPlace((now) => (now === next ? undefined : now));
  }, []);
  const closeLibrary = (toSets: boolean) => {
    const { onClose, onSets } = place?.current ?? {};
    flushSync(() => {
      setLibrary(undefined);
      onClose?.();
    });
    if (toSets && firstAdded.current) onSets?.(firstAdded.current);
  };
  const list = useRef<HTMLElement>(null);
  const { drag, onPointerDown } = useDrag(
    list,
    week,
    (next) => onWeek(() => next),
    (id) => openWorkout(id, true),
  );
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  const dragged = drag && (drag.fresh ?? find(groups, drag.key));
  const carried = drag && blocks.find((b) => b.id === drag.key);
  const carriedWorkout = workouts.findIndex((w) => w.id === drag?.key);

  const setExercise = (next: ProgramExercise) =>
    onGroups((all) =>
      all.map((g) => ({
        ...g,
        exercises: g.exercises.map((x) => (x.key === next.key ? next : x)),
      })),
    );
  const undo = (label: string, back: (now: Week) => Week) =>
    toast(label, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onWeek(back);
        },
      },
    });
  const remove = (group: Group, exercise: ProgramExercise) => {
    const at = groups.filter((g) => g.block === group.block).indexOf(group);
    onGroups((all) => filled(without(all, exercise.key)));
    undo("Exercise removed", (now) => withBack(now, { group, at, exercise }));
  };
  const setBlock = (id: string, change: Partial<Block>) =>
    onWeek((now) => ({
      ...now,
      blocks: now.blocks.map((b) => (b.id === id ? { ...b, ...change } : b)),
    }));
  const nameOf = (w: Workout) => w.name || `Workout ${workouts.indexOf(w) + 1}`;
  const blockActions = (block: Block): CardAction[] => {
    const at = blocks.indexOf(block);
    const beside = (i: number) => blocks[i]?.workout === block.workout;
    const move = (before: number, workout = block.workout) =>
      onWeek((now) => moveBlock(now, block.id, before, workout));
    return [
      ...(beside(at - 1) ? [{ label: "Move up", onSelect: () => move(at - 1) }] : []),
      ...(beside(at + 1) ? [{ label: "Move down", onSelect: () => move(at + 2) }] : []),
      ...workouts
        .filter((w) => w.id !== block.workout)
        .map((w) => ({
          label: `Move to ${nameOf(w)}`,
          onSelect: () => {
            move(blocks.length, w.id);
            undo(`Moved to ${nameOf(w)}`, (now) => moveBlock(now, block.id, at, block.workout));
          },
        })),
      {
        label: "Remove block",
        onSelect: () => {
          const its = groups.filter((g) => g.block === block.id);
          onWeek((now) => withoutBlock(now, block.id));
          undo("Block removed", (now) => withBlock(now, block, at, its));
        },
      },
    ];
  };
  const workoutActions = (workout: Workout, i: number): CardAction[] => [
    ...(i > 0
      ? [{ label: "Move up", onSelect: () => onWeek((w) => moveWorkout(w, workout.id, i - 1)) }]
      : []),
    ...(i < workouts.length - 1
      ? [{ label: "Move down", onSelect: () => onWeek((w) => moveWorkout(w, workout.id, i + 2)) }]
      : []),
    {
      label: "Duplicate workout",
      onSelect: () => {
        const copy = copyOfWorkout(week, workout.id);
        onWeek((now) => withWorkout(now, copy, i + 1));
        undo("Workout duplicated", (now) =>
          copy.workouts.reduce((w, { id }) => withoutWorkout(w, id), now),
        );
      },
    },
    {
      label: "Remove workout",
      onSelect: () => {
        onWeek((now) => withoutWorkout(now, workout.id));
        undo("Workout removed", (now) => withWorkout(now, onlyWorkout(week, workout.id), i));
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
    const addTo = {
      label: "Add to superset",
      onSelect: () => setAdding({ block: group.block, beside: key }),
    };
    if (group.exercises.length > 1) {
      // The first comes out above the rest, any other below them.
      const before = group.exercises[0]?.key === key ? g : g + 1;
      return [
        addTo,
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
      { ...addTo, label: "Superset with a new exercise" },
    ].filter((a) => !!a);
  };

  const order = JSON.stringify([
    workouts.map((w) => w.id),
    blocks.map((b) => [b.id, b.type]),
    groups.map((g) => [g.block, g.exercises.map((x) => x.key)]),
    joining,
  ]);
  useGlide(list, order, drag?.key);

  // The rest it would have once joined, worked out the way letting go does.
  const joined =
    dragged && joining
      ? join(withFresh(week, drag?.fresh).groups, dragged.key, joining, "after").find((g) =>
          g.exercises.some((x) => x.key === joining),
        )
      : undefined;

  // One flat list, so a card stays the same card (open or not) as it moves in and out of a superset.
  const rows: ReactElement<{ style?: CSSProperties }>[] = [];
  const panels: ReactNode[] = [];
  const numbers = numbersOf(week);
  const movesWith = (block: string) =>
    !!drag && [block, blocks.find((b) => b.id === block)?.workout].includes(drag.key);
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
            !ghost && (x.key === drag?.key || movesWith(group.block)) && "opacity-40",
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
            movesWith(group.block) && "opacity-40",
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
    if (adding?.beside && group.exercises.some((x) => x.key === adding.beside))
      rows.push(
        <div key="add beside" data-row="add beside" className="mt-2">
          {adder("Add to superset", adding)}
        </div>,
      );
  };
  const addBlock = (block: Block, i: number) => {
    const faint = movesWith(block.id) && "opacity-40";
    rows.push(
      <div
        key={`block ${block.id}`}
        data-row={`block ${block.id}`}
        data-block={block.id}
        onPointerDown={(e) => onPointerDown(e, block.id)}
        className={cn("transition-opacity duration-150", i > 0 ? "mt-10" : "mt-6", faint)}
      >
        <BlockHeading
          block={block}
          letter={letterOf(i)}
          onChange={(change) => setBlock(block.id, change)}
          onType={(type) => onWeek((now) => withType(now, block.id, type))}
          actions={blockActions(block)}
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
        {adding?.block === block.id && !adding.beside ? (
          adder("Add exercise", adding)
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="font-normal text-muted-foreground"
            data-adds=""
            onClick={() => setAdding({ block: block.id })}
          >
            <PlusIcon aria-hidden />
            Add exercise
          </Button>
        )}
      </div>,
    );
  };
  // Behind a workout's rows, so they can stay one flat list.
  const addPanel = (workout: Workout, start: number, i: number) =>
    panels.push(
      <div
        key={workout.id}
        data-panel=""
        aria-hidden
        className={cn(
          "col-start-1 -mx-5 rounded-2xl border border-border bg-muted transition-opacity duration-150 phone:-mx-3",
          i > 0 && WORKOUT_GAP,
          workout.id === drag?.key && "opacity-40",
        )}
        style={{ gridRow: `${start + 1} / ${rows.length + 1}` }}
      />,
    );
  workouts.forEach((workout, i) => {
    const isOpen = open.includes(workout.id);
    const start = rows.length;
    const faint = workout.id === drag?.key && "opacity-40";
    rows.push(
      <div
        key={`workout ${workout.id}`}
        data-row={`workout ${workout.id}`}
        data-workout={workout.id}
        data-closed={isOpen ? undefined : workout.id}
        onPointerDown={(e) => onPointerDown(e, workout.id)}
        className={cn("relative transition-opacity duration-150", i > 0 && WORKOUT_GAP, faint)}
      >
        <HoldLine
          hold={drag?.held?.over === workout.id ? drag.held.hold : undefined}
          corners="rounded-xl"
        />
        <WorkoutHeading
          week={week}
          workout={workout}
          open={isOpen}
          onOpen={(to) => openWorkout(workout.id, to)}
          onChange={(change) =>
            onWeek((now) => ({
              ...now,
              workouts: now.workouts.map((w) => (w.id === workout.id ? { ...w, ...change } : w)),
            }))
          }
          actions={workoutActions(workout, i)}
        />
      </div>,
    );
    if (!isOpen) {
      addPanel(workout, start, i);
      return;
    }
    blocks.filter((b) => b.workout === workout.id).forEach(addBlock);
    rows.push(
      <div
        key={`end ${workout.id}`}
        data-row={`end ${workout.id}`}
        data-workout-end={workout.id}
        className={cn("mt-8 pb-5 transition-opacity duration-150", faint)}
      >
        <Button
          variant="outline"
          onClick={() =>
            onWeek((now) => withBlock(now, newBlock(workout.id), now.blocks.length, []))
          }
        >
          <PlusIcon aria-hidden />
          Add block
        </Button>
      </div>,
    );
    addPanel(workout, start, i);
  });

  const gap = drag?.target?.kind === "join" ? undefined : drag?.target?.gap;
  const inBlock = blocks.find((b) => b.id === adding?.block);
  const whereText = (label = "") => {
    if (label !== "Add exercise" || !inBlock) return label;
    const letter = letterOf(blocks.filter((b) => b.workout === inBlock.workout).indexOf(inBlock));
    return `Adding to ${letter} ${inBlock.name}`.trim();
  };
  const beside = document.getElementById("beside");
  return (
    <PlaceContext value={{ browsing: library !== undefined, onBrowse: setLibrary, onPlace }}>
      <section
        ref={list}
        aria-label="Workouts"
        className={cn(
          "relative mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)]",
          drag && "pointer-events-none",
        )}
      >
        <DragContext value={{ drag, dragged, onPointerDown }}>
          {panels}
          {rows.map((row, i) => cloneElement(row, { style: { gridRow: i + 1, gridColumn: 1 } }))}
          <div
            data-row="add workout"
            style={{ gridRow: rows.length + 1 }}
            className="-ml-5 mt-8 phone:-ml-3"
          >
            <Button
              variant="outline"
              onClick={() => {
                const added = newWorkout();
                onWeek((now) => withWorkout(now, added, now.workouts.length));
                for (const { id } of added.workouts) openWorkout(id, true);
              }}
            >
              <PlusIcon aria-hidden />
              Add workout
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
          <Carried
            x={drag.x}
            y={drag.y}
            picture={letterOf(blocks.filter((b) => b.workout === carried.workout).indexOf(carried))}
          >
            {carried.name || "Block"}
          </Carried>
        ) : null}
        {drag && carriedWorkout >= 0 ? (
          <Carried x={drag.x} y={drag.y} picture={carriedWorkout + 1}>
            {workouts[carriedWorkout]?.name || "Workout"}
          </Carried>
        ) : null}
      </section>
      {library !== undefined && beside
        ? createPortal(
            <LibraryPanel
              start={library}
              place={
                place && {
                  ...place.current,
                  onAdd: (x) => {
                    firstAdded.current ??= x.key;
                    place.current.onAdd(x);
                  },
                }
              }
              where={whereText(place?.current.label)}
              onDrag={(e, x) => onPointerDown(e, x.key, x)}
              onClose={closeLibrary}
            />,
            beside,
          )
        : null}
    </PlaceContext>
  );
}
