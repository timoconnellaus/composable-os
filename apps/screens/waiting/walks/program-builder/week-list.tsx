// A week: its workouts down the page, each open or closed, and the exercises of the open ones. Those done together share one box with a coloured left edge; cards drag to move or join.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { DumbbellIcon, LayersIcon, PlusIcon } from "lucide-react";
import {
  type CSSProperties,
  cloneElement,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { AddBox } from "./add-box.tsx";
import { AddMenu } from "./add-menu.tsx";
import { AnyExercise } from "./any-exercise.tsx";
import { BlockHeading } from "./block-heading.tsx";
import { BlockStrip } from "./block-strip.tsx";
import { roundOfBlock } from "./block-types.ts";
import {
  type Block,
  type ChangeWeek,
  copyOfWorkout,
  countsIn,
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
import { inPlaceOf, withDay } from "./class-days.ts";
import { BesideContext, DragContext, type Round, RoundContext } from "./context.ts";
import { DayNamesContext, usePlaceName } from "./day-names.ts";
import { useDrag, withFresh } from "./drag.ts";
import { Carried, GapLine } from "./drag-parts.tsx";
import { type CardAction, StillCard } from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import { LibraryContext, newItem } from "./library.ts";
import { LibraryPanel, type LibraryTab } from "./library-panel.tsx";
import { type LibraryPlace, Mark, PlaceContext, WorkoutContext } from "./library-place.tsx";
import type { ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ProgressionCard } from "./progression-card.tsx";
import { SaveDialog } from "./save-dialog.tsx";
import { blockToSave, forAnyone, fromSaved, type Saved, savedAs, workoutToSave } from "./saved.ts";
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

type Saving =
  | { what: "block" | "workout"; name: string; its: Week }
  | { what: "progression"; name: string; progression: ProgramExercise };

export function WeekList({
  only,
  week,
  onWeek,
  open,
  onOpen,
}: {
  /** In the library: one thing by itself, whose name is at the top of the page. */
  only?: "block" | "workout" | "progression" | undefined;
  week: Week;
  onWeek: ChangeWeek;
  /** The workouts that are open. */
  open: string[];
  onOpen: (change: (now: string[]) => string[]) => void;
}) {
  const { workouts, blocks, groups } = week;
  const names = useContext(DayNamesContext);
  /** One date's workout, by itself. */
  const byItself = names?.one !== undefined;
  const openWorkout = (id: string, to: boolean) =>
    onOpen((now) => [...now.filter((o) => o !== id), ...(to ? [id] : [])]);
  const onGroups = (change: (groups: Group[]) => Group[]) =>
    onWeek((now) => ({ ...now, groups: change(now.groups) }));
  /** Where the box to add from is: at the end of a block, or under an exercise to go with it. */
  const [adding, setAdding] = useState<{ block: string; beside?: string }>();
  /** Where the next saved block goes, by its workout, or a workout in place of that whole one, or a workout at the end. */
  const [savedPlace, setSavedPlace] = useState<{ workout: string; whole?: boolean } | "end">();
  const { library: items, onCreate, saved, onSave } = useContext(LibraryContext);
  const [saving, setSaving] = useState<Saving>();
  // Once the menu it is in has gone, so the two don't fight over the keys.
  const save = (next: Saving): CardAction => ({
    label: "Save to library",
    onSelect: () => setTimeout(() => setSaving(next)),
  });
  const adder = (label: string, { block, beside }: NonNullable<typeof adding>) => (
    <WorkoutContext value={blocks.find((b) => b.id === block)?.workout}>
      <AddBox
        label={label}
        newType={blocks.find((b) => b.id === block)?.type ? "reps" : "weight-reps"}
        progressions
        onAdd={(x) => onWeek((now) => withNew(now, block, x, beside))}
        onClose={() => setAdding(undefined)}
      />
    </WorkoutContext>
  );
  /** Open once somebody browses, with what they had typed. */
  const [library, setLibrary] = useState<{ tab: LibraryTab; typed: string }>();
  const [place, setPlace] = useState<{ current: LibraryPlace }>();
  const firstAdded = useRef<string>(undefined);
  const onPlace = useCallback((next: { current: LibraryPlace }) => {
    firstAdded.current = undefined;
    setSavedPlace(undefined);
    setLibrary((now) => now && { ...now, tab: "exercises" });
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
      setSavedPlace(undefined);
      onClose?.();
    });
    if (toSets && firstAdded.current) onSets?.(firstAdded.current);
  };
  const browseSaved = (where: NonNullable<typeof savedPlace>) => {
    place?.current.onClose();
    setSavedPlace(where);
    setLibrary((now) => ({
      typed: "",
      ...now,
      tab: where === "end" || where.whole ? "workouts" : "blocks",
    }));
  };
  /** The marker goes along, to the nearest place that fits. */
  const toTab = (tab: LibraryTab) => {
    const inBlock = blocks.find((b) => b.id === adding?.block)?.workout;
    const near = typeof savedPlace === "object" ? savedPlace.workout : inBlock;
    const workout =
      workouts.find((w) => w.id === near && open.includes(w.id)) ??
      workouts.findLast((w) => open.includes(w.id));
    if (tab === "workouts")
      return browseSaved(byItself && workout ? { workout: workout.id, whole: true } : "end");
    if (tab === "blocks" && workout) return browseSaved({ workout: workout.id });
    const block = blocks.findLast((b) => b.workout === workout?.id);
    place?.current.onClose();
    setSavedPlace(undefined);
    setLibrary((now) => now && { ...now, tab });
    setAdding(tab === "exercises" && block ? { block: block.id } : undefined);
  };
  const addSaved = (one: Saved) => {
    const its = fromSaved(one, items);
    if (typeof savedPlace === "object" && savedPlace.whole) {
      onWeek((now) => inPlaceOf(now, savedPlace.workout, its));
      for (const { id } of its.workouts) openWorkout(id, true);
      undo(`${one.name} added`, (now) =>
        inPlaceOf(now, its.workouts[0]?.id ?? "", onlyWorkout(week, savedPlace.workout)),
      );
      return closeLibrary(false);
    }
    onWeek((now) => {
      if (one.kind === "workout") return withWorkout(now, its, now.workouts.length);
      const [block] = its.blocks;
      return block && typeof savedPlace === "object"
        ? withBlock(now, { ...block, workout: savedPlace.workout }, now.blocks.length, its.groups)
        : now;
    });
  };
  const list = useRef<HTMLElement>(null);
  const { drag, onPointerDown } = useDrag(
    list,
    week,
    (next) => onWeek(() => next),
    (id) => openWorkout(id, true),
  );
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  const dragging = withFresh(week, drag?.fresh);
  const dragged = drag && find(dragging.groups, drag.key);
  const carried = drag && dragging.blocks.find((b) => b.id === drag.key);
  const carriedWorkout = dragging.workouts.findIndex((w) => w.id === drag?.key);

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
  const placeName = usePlaceName(workouts);
  const nameOf = (w: Workout) => (!names && w.name) || placeName(workouts.indexOf(w));
  /** Left empty in the program, and written for each class. */
  const onTheDay = (block: Block): CardAction => ({
    label: block.onTheDay ? "Write it in the program" : "Write on the day",
    onSelect: () => {
      const its = groups.filter((g) => g.block === block.id);
      setBlock(block.id, { onTheDay: !block.onTheDay });
      if (its.length === 0) return;
      onGroups((all) => all.filter((g) => g.block !== block.id));
      undo("Exercises removed from the block", (now) => ({
        ...withoutBlock(now, block.id),
        ...withBlock(withoutBlock(now, block.id), block, blocks.indexOf(block), its),
      }));
    },
  });
  const blockActions = (block: Block): CardAction[] => {
    if (only === "block") return [];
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
      ...(names?.classes ? [onTheDay(block)] : []),
      save({ what: "block", name: block.name, its: blockToSave(block, groups) }),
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
    byItself
      ? {
          label: "Use a saved workout",
          onSelect: () => setTimeout(() => browseSaved({ workout: workout.id, whole: true })),
        }
      : {
          label: "Duplicate workout",
          onSelect: () => {
            const copy = copyOfWorkout(week, workout.id);
            onWeek((now) => withWorkout(now, copy, i + 1));
            undo("Workout duplicated", (now) =>
              copy.workouts.reduce((w, { id }) => withoutWorkout(w, id), now),
            );
          },
        },
    save({
      what: "workout",
      name: workout.name,
      its: workoutToSave(onlyWorkout(week, workout.id)),
    }),
    byItself
      ? {
          label: "Clear this workout",
          onSelect: () => {
            const empty = newWorkout();
            onWeek((now) => inPlaceOf(now, workout.id, empty));
            undo(`${nameOf(workout)} cleared`, (now) =>
              inPlaceOf(now, empty.workouts[0]?.id ?? "", onlyWorkout(week, workout.id)),
            );
          },
        }
      : {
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
          ...(exercise.levels && !only
            ? [save({ what: "progression", name: exercise.name, progression: exercise })]
            : []),
          ...(only === "progression"
            ? []
            : [{ label: "Remove exercise", onSelect: () => remove(group, exercise) }]),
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
      ? join(dragging.groups, dragged.key, joining, "after").find((g) =>
          g.exercises.some((x) => x.key === joining),
        )
      : undefined;

  // One flat list, so a card stays the same card (open or not) as it moves in and out of a superset.
  const rows: ReactElement<{ style?: CSSProperties }>[] = [];
  const panels: ReactNode[] = [];
  const numbers = numbersOf(week, !!only && only !== "workout");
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
          <WorkoutContext value={blocks.find((b) => b.id === group.block)?.workout}>
            <RoundContext value={round}>
              {ghost ? (
                <StillCard exercise={x} place="later" />
              ) : x.levels ? (
                <ProgressionCard
                  alone={only === "progression"}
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
          </WorkoutContext>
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
    if (only !== "progression")
      rows.push(
        <div
          key={`block ${block.id}`}
          data-row={`block ${block.id}`}
          data-block={block.id}
          onPointerDown={(e) => onPointerDown(e, block.id)}
          className={cn(
            "transition-opacity duration-150",
            i > 0 ? "mt-10" : only !== "block" && "mt-6",
            faint,
          )}
        >
          <BlockHeading
            block={block}
            letter={letterOf(i)}
            alone={only === "block"}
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
    if (only === "progression") return;
    rows.push(
      <div
        key={`add ${block.id}`}
        data-row={`add ${block.id}`}
        data-block-end={block.id}
        className={cn("mt-2 transition-opacity duration-150", faint)}
      >
        {block.onTheDay ? (
          <p className="text-muted-foreground">Written on the day</p>
        ) : adding?.block === block.id && !adding.beside ? (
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
  // Behind a workout's rows, so they can stay one flat list. One by itself needs nothing to set it apart.
  const addPanel = (workout: Workout, start: number, i: number) =>
    !only &&
    !byItself &&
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
    const isOpen = !!only || open.includes(workout.id);
    const start = rows.length;
    const faint = workout.id === drag?.key && "opacity-40";
    if (!only)
      rows.push(
        <div
          key={`workout ${workout.id}`}
          data-row={`workout ${workout.id}`}
          data-workout={workout.id}
          data-closed={isOpen ? undefined : workout.id}
          onPointerDown={byItself ? undefined : (e) => onPointerDown(e, workout.id)}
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
            onDay={(day, on) => onWeek((now) => withDay(now, workout.id, day, on))}
            actions={workoutActions(workout, i)}
          />
        </div>,
      );
    if (!isOpen) {
      addPanel(workout, start, i);
      return;
    }
    blocks.filter((b) => b.workout === workout.id).forEach(addBlock);
    if (only === "block" || only === "progression") return;
    rows.push(
      <div
        key={`end ${workout.id}`}
        data-row={`end ${workout.id}`}
        data-workout-end={workout.id}
        className={cn("mt-8 transition-opacity duration-150", !only && "pb-5", faint)}
      >
        {typeof savedPlace === "object" &&
        savedPlace.workout === workout.id &&
        !savedPlace.whole ? (
          <Mark after={blocks.filter((b) => b.workout === workout.id).length} className="mb-4" />
        ) : null}
        <AddMenu
          what="block"
          onEmpty={() =>
            onWeek((now) => withBlock(now, newBlock(workout.id), now.blocks.length, []))
          }
          onSaved={() => browseSaved({ workout: workout.id })}
        />
      </div>,
    );
    addPanel(workout, start, i);
  });

  const gap = drag?.target?.kind === "join" ? undefined : drag?.target?.gap;
  const inBlock = blocks.find((b) => b.id === adding?.block);
  const savedText = () => {
    const at = workouts.findIndex(
      (w) => typeof savedPlace === "object" && w.id === savedPlace.workout,
    );
    if (only) return "Adding to this workout";
    return at < 0 ? "Adding after the last workout" : `Adding to ${placeName(at)}`;
  };
  const whereText = (label = "") => {
    if (label !== "Add exercise" || !inBlock || only === "block") return label;
    const letter = letterOf(blocks.filter((b) => b.workout === inBlock.workout).indexOf(inBlock));
    return `Adding to ${letter} ${inBlock.name}`.trim();
  };
  /** How many times a saved one of this name is where the next one goes. */
  const savedCount = (name: string) =>
    savedPlace === "end" || savedPlace?.whole
      ? workouts.filter((w) => w.name === name).length
      : blocks.filter((b) => b.workout === savedPlace?.workout && b.name === name).length;
  const beside = document.getElementById(useContext(BesideContext));
  return (
    <PlaceContext
      value={{
        browsing: library !== undefined,
        onBrowse: (typed) => setLibrary({ tab: "exercises", typed }),
        onPlace,
      }}
    >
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
          {only || byItself ? null : (
            <div
              data-row="add workout"
              style={{ gridRow: rows.length + 1 }}
              className="-ml-5 mt-8 phone:-ml-3"
            >
              {savedPlace === "end" ? (
                <Mark
                  after={workouts.length}
                  className="mb-4 w-[calc(100%+1.25rem)] phone:w-[calc(100%+0.75rem)]"
                />
              ) : null}
              <AddMenu
                what="workout"
                onEmpty={() => {
                  const added = newWorkout();
                  onWeek((now) => withWorkout(now, added, now.workouts.length));
                  for (const { id } of added.workouts) openWorkout(id, true);
                }}
                onSaved={() => browseSaved("end")}
              />
            </div>
          )}
        </DragContext>
        {gap ? <GapLine list={list} y={gap.y} inside={gap.inside} /> : null}
        {drag && dragged ? (
          <Carried
            touch={drag.touch}
            x={drag.x}
            y={drag.y}
            picture={<DumbbellIcon className="size-4" />}
          >
            {dragged.name}
          </Carried>
        ) : null}
        {drag && carried ? (
          <Carried
            touch={drag.touch}
            x={drag.x}
            y={drag.y}
            picture={
              drag.fresh ? (
                <LayersIcon className="size-4" />
              ) : (
                letterOf(blocks.filter((b) => b.workout === carried.workout).indexOf(carried))
              )
            }
          >
            {carried.name || "Block"}
          </Carried>
        ) : null}
        {drag && carriedWorkout >= 0 ? (
          <Carried
            touch={drag.touch}
            x={drag.x}
            y={drag.y}
            picture={drag.fresh ? <LayersIcon className="size-4" /> : carriedWorkout + 1}
          >
            {dragging.workouts[carriedWorkout]?.name || "Workout"}
          </Carried>
        ) : null}
      </section>
      {library !== undefined && beside
        ? createPortal(
            <LibraryPanel
              start={library.typed}
              tab={library.tab}
              tabs={only === "workout" ? ["exercises", "blocks"] : only ? ["exercises"] : undefined}
              onTab={toTab}
              counts={countsIn(week, place?.current.workout)}
              savedCount={savedCount}
              savedPlace={!!savedPlace}
              onSaved={addSaved}
              place={
                place && {
                  ...place.current,
                  onAdd: (x) => {
                    firstAdded.current ??= x.key;
                    place.current.onAdd(x);
                  },
                }
              }
              where={savedPlace ? savedText() : whereText(place?.current.label)}
              onDrag={(e, x) => onPointerDown(e, x.key, x)}
              onDragSaved={(e, one) => {
                const its = fromSaved(one, items);
                const [whole] = one.kind === "block" ? its.blocks : its.workouts;
                if (whole) onPointerDown(e, whole.id, its);
              }}
              onClose={closeLibrary}
            />,
            beside,
          )
        : null}
      {saving ? (
        <SaveDialog
          what={saving.what}
          start={saving.name}
          taken={
            saving.what === "progression"
              ? items.filter((x) => x.progression).map((x) => x.name)
              : saved.filter((x) => x.kind === saving.what).map((x) => x.name)
          }
          onClose={() => setSaving(undefined)}
          onSave={(name) => {
            if (saving.what === "progression") {
              const progression = { ...forAnyone(saving.progression), name };
              onCreate({
                ...newItem(name, progression.type),
                moves: progression.moves,
                progression,
              });
            } else onSave(savedAs(saving.what, name, saving.its));
            setSaving(undefined);
            toast("Saved to library");
          }}
        />
      ) : null}
    </PlaceContext>
  );
}
