// A week that repeats another, only to read. Its workouts still open, to show what each exercise asks for.
import { cn } from "@composable-os/ui/lib/utils";
import { EyeIcon, PencilIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { alternativesOf, mainOf } from "./alternatives.ts";
import { roundOfBlock, typeText } from "./block-types.ts";
import { type Block, letterOf, numbersOf, type Week, type Workout } from "./blocks.ts";
import { RoundContext } from "./context.ts";
import { DayNamesContext, usePlaceName } from "./day-names.ts";
import { BlockNumber, OpenButton, SetSummary, When } from "./exercise-card.tsx";
import type { ProgramExercise } from "./model.ts";
import { usePick } from "./person.tsx";
import { ReplacedLines } from "./replaced.tsx";
import type { Group } from "./supersets.ts";
import { Tie } from "./tie.tsx";
import { BlockLine } from "./workout-heading.tsx";

/** Where a block that is written on the day is written. */
export const OnTheDayContext = createContext<((block: Block) => ReactNode) | undefined>(undefined);

export function ReadWeek({
  week,
  sought,
}: {
  week: Week;
  /** The workout to start with open. */
  sought?: string | undefined;
}) {
  return (
    <section aria-label="Workouts" className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      {week.workouts.map((workout) => (
        <ReadWorkout
          key={workout.id}
          week={week}
          workout={workout}
          startOpen={workout.id === sought}
        />
      ))}
    </section>
  );
}

function ReadWorkout({
  week,
  workout,
  startOpen,
}: {
  week: Week;
  workout: Workout;
  startOpen: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const place = usePlaceName(week.workouts)(week.workouts.indexOf(workout));
  const names = useContext(DayNamesContext);
  const next = names?.nextOf?.(workout);
  const blocks = week.blocks.filter((b) => b.workout === workout.id);
  return (
    <article
      aria-label={place}
      data-workout={workout.id}
      className={cn(
        "relative py-3",
        names?.one === undefined &&
          "-mx-5 rounded-2xl border border-border bg-muted px-5 phone:-mx-3 phone:px-3",
      )}
    >
      <header className="flex items-start gap-x-2">
        <h2 className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-4 text-xl font-bold">
          <span className={cn(names?.one !== undefined && "sr-only")}>{place}</span>
          <span className="font-semibold">{workout.name}</span>
        </h2>
        {names?.one === undefined ? (
          <OpenButton open={open} what="workout" onOpen={setOpen} />
        ) : null}
      </header>
      {next ? <p className="text-sm text-muted-foreground">{next}</p> : null}
      <ReplacedLines week={week.workouts} workout={workout} />
      {open ? (
        <div className="mt-3 flex flex-col gap-8 pb-3">
          <Notes of={workout} />
          {blocks.map((block, i) => (
            <ReadBlock key={block.id} week={week} block={block} letter={letterOf(i)} />
          ))}
        </div>
      ) : (
        <ul aria-label="Blocks" className="mt-1 flex flex-col gap-1.5 pb-1 text-base">
          {blocks.map((block, i) => (
            <BlockLine key={block.id} week={week} block={block} letter={letterOf(i)} />
          ))}
        </ul>
      )}
    </article>
  );
}

/** What was written for the member, and for coaches. */
function Notes({ of }: { of: Pick<ProgramExercise, "note" | "coachNote"> }) {
  return (
    <>
      {[
        { text: of.note, Icon: PencilIcon, says: "Note: " },
        { text: of.coachNote, Icon: EyeIcon, says: "Coach note: " },
      ].map(({ text, Icon, says }) =>
        text ? (
          <p key={says} className="flex gap-2 text-sm text-muted-foreground">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="sr-only">{says}</span>
              {text}
            </span>
          </p>
        ) : null,
      )}
    </>
  );
}

function ReadBlock({ week, block, letter }: { week: Week; block: Block; letter: string }) {
  const own = week.groups.filter((g) => g.block === block.id);
  const numbers = numbersOf(week);
  const write = useContext(OnTheDayContext);
  return (
    <section aria-label={`Block ${letter}`} className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-xl font-bold">{letter}</span>
        <span className="text-lg font-semibold">{block.name}</span>
        <span className="text-base text-muted-foreground tabular-nums">
          {block.onTheDay && write ? null : typeText(block)}
        </span>
      </h3>
      {block.onTheDay && write ? null : <Notes of={block} />}
      {block.onTheDay && write ? (
        write(block)
      ) : own.length === 0 ? (
        <p className="text-muted-foreground">
          {block.onTheDay ? "Written on the day" : "No exercises"}
        </p>
      ) : null}
      <div className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card empty:hidden">
        {(block.onTheDay && write ? [] : own).map((group, i) => (
          <RoundContext key={group.id} value={roundOfBlock(block, i, own.length)}>
            <ReadGroup group={group} numbers={numbers} />
          </RoundContext>
        ))}
      </div>
    </section>
  );
}

function ReadGroup({ group, numbers }: { group: Group; numbers: Map<string, string> }) {
  const tied = group.exercises.length > 1;
  return (
    <div className={cn("relative", tied && "divide-y divide-border")}>
      {tied ? <Tie first={false} /> : null}
      {group.exercises.map((x) => (
        <ReadExercise key={x.key} exercise={x} number={numbers.get(x.key)} />
      ))}
      {tied ? <RestLine rest={group.rest} /> : null}
    </div>
  );
}

function RestLine({ rest }: { rest: string }) {
  return (
    <p className="px-4 py-2 text-sm text-muted-foreground tabular-nums">
      Rest {rest} after each round
    </p>
  );
}

function ReadExercise({
  exercise,
  number,
}: {
  exercise: ProgramExercise;
  number?: string | undefined;
}) {
  const pick = usePick(exercise);
  const asked = mainOf(pick ?? exercise);
  const several = alternativesOf(exercise);
  return (
    <div className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <BlockNumber number={number} />
        {several ? (
          <span className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 text-sm font-medium">
            {several.map((x, i) => (
              <span
                key={x.key}
                className={cn(
                  "rounded-md px-2 py-0.5 text-muted-foreground",
                  i === 0 && "bg-card text-foreground",
                )}
              >
                {x.name}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-base font-semibold">{exercise.name}</span>
        )}
        {pick ? <span className="text-muted-foreground">{pick.name}</span> : null}
        {asked.parts ? null : <SetSummary exercise={asked} />}
        <When />
      </div>
      <Notes of={exercise} />
      {asked.parts ? (
        <div className="relative mt-1 divide-y divide-border overflow-hidden rounded-xl border border-border">
          <Tie first foot />
          {asked.parts.exercises.map((x) => (
            <ReadExercise key={x.key} exercise={x} />
          ))}
          <RestLine rest={asked.parts.rest} />
        </div>
      ) : null}
    </div>
  );
}
