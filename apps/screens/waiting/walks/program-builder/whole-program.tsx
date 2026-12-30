// The whole program on one screen, only to read: weeks across, workouts down. A press on a box opens that workout.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import { ArrowLeftIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";
import { AcrossWeeks } from "./across-weeks.tsx";
import { typeText } from "./block-types.ts";
import { type Block, letterOf, type Week, type Workout } from "./blocks.ts";
import { usePlaceName } from "./day-names.ts";
import { colourOf, striped } from "./phase-look.ts";
import type { PhaseLabel, PlacedWeek } from "./phases.ts";

export function WholeProgram({
  weeks,
  labels,
  nameOf,
  onOpen,
}: {
  weeks: PlacedWeek[];
  labels: PhaseLabel[];
  nameOf: (phase: PlacedWeek["phase"]) => string;
  /** This week, with this workout open when one was pressed. */
  onOpen: (week: string, workout?: string) => void;
}) {
  // The place of the workout that is shown across the weeks.
  const [across, setAcross] = useState<number>();
  const count = Math.max(...weeks.map((w) => w.week.workouts.length));
  const placeName = usePlaceName(
    Array.from({ length: count }, (_, at) =>
      weeks.map((w) => w.week.workouts[at]).find((w) => !!w),
    ).filter((w) => !!w),
  );
  // A row is a place in the week, known by the first workout in that place.
  const rows = Array.from({ length: count }, (_, at) => ({
    at,
    id: weeks.map((w) => w.week.workouts[at]?.id).find(Boolean) ?? "",
  }));
  const named = (at: number) => weeks.map((w) => w.week.workouts[at]?.name).find(Boolean) ?? "";
  const colour = (w: PlacedWeek) => labels.find((l) => l.id === w.phase.label)?.colour;
  const grid = (cells: ReactNode) => (
    // The names stay in view while the weeks go under them.
    <div className="overflow-x-auto pb-2">
      <div
        className="grid gap-x-1.5 gap-y-3 [--names:9rem] phone:[--names:5rem]"
        style={{
          // As wide as the screen, or as its columns at their narrowest.
          minWidth: `calc(var(--names) + ${weeks.map((w) => (w.repeats ? 2.375 : 9.125)).reduce((a, b) => a + b, 0)}rem)`,
          gridTemplateColumns: [
            "var(--names)",
            ...weeks.map((w) => (w.repeats ? "2rem" : "minmax(8.75rem, 1fr)")),
          ].join(" "),
        }}
      >
        {weeks.map((w, i) =>
          weeks[i - 1]?.phase === w.phase ? null : (
            <h3
              key={w.phase.id}
              className="border-b-4 pb-1 text-sm font-semibold"
              style={{
                gridRow: 1,
                gridColumn: `${i + 2} / span ${w.phase.weeks.length}`,
                borderColor: colourOf(colour(w)),
              }}
            >
              {nameOf(w.phase)}
            </h3>
          ),
        )}
        {weeks.map((w, i) => (
          <Button
            key={w.id}
            variant="ghost"
            size="sm"
            aria-label={`Open week ${w.number}`}
            className={cn("h-7 px-2 text-muted-foreground tabular-nums", w.repeats && "px-0")}
            style={{ gridRow: 2, gridColumn: i + 2 }}
            onClick={() => onOpen(w.id)}
          >
            {w.number}
          </Button>
        ))}
        {cells}
      </div>
    </div>
  );

  if (across !== undefined && across < count)
    return (
      <section aria-label={`${placeName(across)} across the weeks`}>
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Button variant="outline" size="sm" onClick={() => setAcross(undefined)}>
            <ArrowLeftIcon aria-hidden />
            All workouts
          </Button>
          <h2 className="text-lg font-bold">
            {placeName(across)} <span className="ml-2 font-semibold">{named(across)}</span>
          </h2>
        </div>
        {grid(<AcrossWeeks weeks={weeks} at={across} colourOf={colour} />)}
      </section>
    );
  return (
    <section aria-label="Whole program">
      {grid(
        rows.flatMap(({ id, at }) => {
          const name = named(at);
          return [
            <div
              key={id}
              className="sticky left-0 z-10 bg-background"
              style={{ gridRow: at + 3, gridColumn: 1 }}
            >
              <Button
                variant="ghost"
                className="h-auto w-full flex-col items-start gap-0.5 rounded-lg p-2 text-left whitespace-normal phone:px-0 phone:text-xs"
                aria-label={`${placeName(at)}${name && `, ${name}`} across the weeks`}
                onClick={() => setAcross(at)}
              >
                <span className="font-bold">{placeName(at)}</span>
                <span className="font-medium">{name}</span>
              </Button>
            </div>,
            ...weeks.map((w, i) => {
              const workout = w.week.workouts[at];
              if (!workout) return null;
              const place = { gridRow: at + 3, gridColumn: i + 2 };
              const open = () => onOpen(w.id, workout.id);
              return w.repeats ? (
                <Repeat
                  key={`${w.id} ${id}`}
                  week={w}
                  at={at}
                  style={{ ...place, ...striped(colour(w)) }}
                  onPress={open}
                />
              ) : (
                <Button
                  key={`${w.id} ${id}`}
                  variant="ghost"
                  aria-label={`Open workout ${at + 1} of week ${w.number}`}
                  className="h-auto flex-col items-stretch justify-start gap-2 rounded-lg border border-border bg-muted p-3 text-left font-normal whitespace-normal hover:border-foreground/40 hover:bg-muted"
                  style={place}
                  onClick={open}
                >
                  {workout.name === name ? null : (
                    <span className="font-semibold">{workout.name || placeName(at)}</span>
                  )}
                  <Blocks week={w.week} workout={workout} />
                </Button>
              );
            }),
          ];
        }),
      )}
    </section>
  );
}

function Repeat({
  week,
  at,
  style,
  onPress,
}: {
  week: PlacedWeek;
  at: number;
  style: CSSProperties;
  onPress: () => void;
}) {
  return (
    <Button
      variant="ghost"
      className="h-auto rounded-lg p-0 hover:brightness-95"
      aria-label={`Open workout ${at + 1} of week ${week.number}, which repeats week ${week.repeats?.number}`}
      style={style}
      onClick={onPress}
    />
  );
}

function Blocks({ week, workout }: { week: Week; workout: Workout }) {
  return week.blocks
    .filter((b) => b.workout === workout.id)
    .map((block, i) => (
      <span key={block.id} className="flex gap-2 text-sm">
        <span className="w-3 shrink-0 font-bold">{letterOf(i)}</span>
        <Names week={week} block={block} />
      </span>
    ));
}

function Names({ week, block }: { week: Week; block: Block }) {
  const type = typeText(block);
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {type ? <span className="text-muted-foreground tabular-nums">{type}</span> : null}
      {block.onTheDay ? <span className="text-muted-foreground">Written on the day</span> : null}
      {week.groups
        .filter((g) => g.block === block.id)
        .map((g) => (
          <span
            key={g.id}
            className={cn(
              "flex flex-col gap-0.5",
              g.exercises.length > 1 && "-ml-2 border-l-2 border-kind-teal pl-1.5",
            )}
          >
            {g.exercises.map((x) => (
              <span key={x.key}>{x.name}</span>
            ))}
          </span>
        ))}
    </span>
  );
}
