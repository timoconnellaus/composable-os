// The top of a workout. Closed, it lists the blocks, only to read; a press anywhere on it opens it.
import { cn } from "@composable-os/ui/lib/utils";
import { GripVerticalIcon } from "lucide-react";
import { useContext } from "react";
import { typeText } from "./block-types.ts";
import { type Block, letterOf, type Week, type Workout } from "./blocks.ts";
import { DayNamesContext, usePlaceName } from "./day-names.ts";
import { DayPicker } from "./day-picker.tsx";
import { type CardAction, CardMenu, OpenButton } from "./exercise-card.tsx";
import { NameLine } from "./name-line.tsx";
import { NoteIcon } from "./notes.tsx";
import { ReplacedLines } from "./replaced.tsx";

export function WorkoutHeading({
  week,
  workout,
  open,
  onOpen,
  onChange,
  onDay,
  actions,
}: {
  week: Week;
  workout: Workout;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<Workout>) => void;
  onDay: (day: number, on: boolean) => void;
  actions: CardAction[];
}) {
  const names = useContext(DayNamesContext);
  const next = names?.nextOf?.(workout);
  const place = usePlaceName(week.workouts)(week.workouts.indexOf(workout));
  const blocks = week.blocks.filter((b) => b.workout === workout.id);
  // Its day is at the top of the page.
  const byItself = names?.one !== undefined;
  return (
    <header
      data-notes=""
      className={cn("group/workout relative py-3", !byItself && "cursor-grab select-none")}
    >
      {byItself ? null : (
        <GripVerticalIcon
          aria-hidden
          className="absolute top-5 -left-5 hidden size-5 text-muted-foreground pointer-fine:group-hover/workout:block"
        />
      )}
      <div className="flex items-start gap-x-2">
        <div className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <h2
            className={cn(
              byItself
                ? "sr-only"
                : "flex min-w-0 flex-wrap items-center gap-x-2 text-xl font-bold",
            )}
          >
            {byItself ? (
              place
            ) : names?.days ? (
              <DayPicker {...{ week, workout, onDay }} names={names} />
            ) : (
              <span className="shrink-0">{place}</span>
            )}
            {open ? <span className="sr-only">{workout.name}</span> : null}
            {!open && workout.name ? (
              <span className="border border-transparent px-2 font-semibold phone:-ml-2">
                {workout.name}
              </span>
            ) : null}
          </h2>
          {open ? (
            <span className={cn("min-w-0 phone:-ml-2", byItself && "-ml-2")}>
              <NameLine
                key={workout.name}
                label={`Name of ${place}`}
                placeholder="Name this workout"
                name={workout.name}
                onName={(name) => onChange({ name })}
              />
            </span>
          ) : null}
          <span className="flex gap-1 phone:-ml-2">
            <NoteIcon kind="note" exercise={workout} onChange={onChange} />
            <NoteIcon kind="coachNote" exercise={workout} onChange={onChange} />
          </span>
          {byItself && (names.days?.length ?? 0) > 1 ? (
            <DayPicker {...{ week, workout, onDay, names }} />
          ) : null}
        </div>
        <span className="flex items-center gap-3">
          <CardMenu actions={actions} />
          {byItself ? null : <OpenButton open={open} what="workout" onOpen={onOpen} />}
        </span>
      </div>
      {next ? <p className="text-sm text-muted-foreground">{next}</p> : null}
      <ReplacedLines week={week.workouts} workout={workout} />
      {open ? null : (
        <ul aria-label="Blocks" className="mt-1 flex flex-col gap-1.5 pb-1 text-base">
          {blocks.map((block, i) => (
            <BlockLine key={block.id} week={week} block={block} letter={letterOf(i)} />
          ))}
        </ul>
      )}
    </header>
  );
}

/** A block's exercises in order. Those done together have a plus between them. */
export const exerciseNames = (week: Week, block: Block) =>
  week.groups
    .filter((g) => g.block === block.id)
    .map((g) =>
      g.exercises
        .map((x) => x.name)
        .filter(Boolean)
        .join(" + "),
    )
    .filter(Boolean)
    .join(", ");

export function BlockLine({ week, block, letter }: { week: Week; block: Block; letter: string }) {
  const type = typeText(block);
  const names = exerciseNames(week, block);
  return (
    <li className="grid grid-cols-[1.25rem_8rem_minmax(0,1fr)] gap-x-2 phone:grid-cols-[1.25rem_minmax(0,1fr)]">
      <span className="font-bold">{letter}</span>
      <span className="truncate font-medium">{block.name}</span>
      <span className="phone:col-start-2">
        {type ? <span className="mr-3 text-muted-foreground tabular-nums">{type}</span> : null}
        {names || (
          <span className="text-muted-foreground">
            {block.onTheDay ? "Written on the day" : "No exercises"}
          </span>
        )}
      </span>
    </li>
  );
}
