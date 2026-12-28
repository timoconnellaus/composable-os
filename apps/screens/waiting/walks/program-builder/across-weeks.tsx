// One workout across the weeks: a row for each exercise, with what each week asks for. What is new or different that week stands out.
import { cn } from "@composable-os/ui/lib/utils";
import { mainOf } from "./alternatives.ts";
import { roundOfBlock, typeText } from "./block-types.ts";
import type { Block } from "./blocks.ts";
import { RoundContext } from "./context.ts";
import { SetSummary } from "./exercise-card.tsx";
import type { ProgramExercise } from "./model.ts";
import { usePick } from "./person.tsx";
import { striped } from "./phase-look.ts";
import type { Colour, PlacedWeek } from "./phases.ts";

interface Asked {
  /** The same in every week it is in: its name, and which one of that name. */
  id: string;
  exercise: ProgramExercise;
  block: Block;
  at: number;
  of: number;
}

function askedIn({ week }: PlacedWeek, place: number): Asked[] {
  const workout = week.workouts[place];
  const seen = new Map<string, number>();
  return week.blocks
    .filter((b) => b.workout === workout?.id)
    .flatMap((block) => {
      const own = week.groups.filter((g) => g.block === block.id);
      return own.flatMap((g, at) =>
        g.exercises
          .filter((x) => x.name)
          .map((exercise) => {
            const name = exercise.name.toLowerCase();
            const nth = (seen.get(name) ?? 0) + 1;
            seen.set(name, nth);
            return { id: `${name} ${nth}`, exercise, block, at, of: own.length };
          }),
      );
    });
}

/** Every exercise once, each new one after the one it follows in its own week. */
function rowsOf(weeks: Asked[][]): Asked[] {
  const rows: Asked[] = [];
  for (const week of weeks)
    week.forEach((x, i) => {
      if (rows.some((r) => r.id === x.id)) return;
      const before = week[i - 1]?.id;
      rows.splice(before ? rows.findIndex((r) => r.id === before) + 1 : 0, 0, x);
    });
  return rows;
}

/** What it asks for, apart from the keys that every copy has of its own. */
const contentOf = ({ exercise, block, at, of }: Asked) => {
  const { type, sets, rounds, parts, added, levels, pick } = exercise;
  return JSON.stringify(
    [
      { type, sets, rounds, parts, added },
      levels?.find((l) => l.key === pick),
      roundOfBlock(block, at, of),
      typeText(block),
    ],
    (key, value) => (["key", "exercise", "copyOf"].includes(key) ? undefined : value),
  );
};

export function AcrossWeeks({
  weeks,
  at,
  colourOf,
}: {
  weeks: PlacedWeek[];
  at: number;
  colourOf: (week: PlacedWeek) => Colour | undefined;
}) {
  const asked = weeks.map((w) => (w.repeats ? [] : askedIn(w, at)));
  const rows = rowsOf(asked);
  return (
    <>
      {rows.map(({ id, exercise }, r) => {
        let last: string | undefined;
        return [
          <h3
            key={id}
            className="sticky left-0 z-10 flex min-h-12 items-center bg-background px-2 text-sm font-semibold phone:px-0 phone:text-xs"
            style={{ gridRow: r + 3, gridColumn: 1 }}
          >
            {exercise.name}
          </h3>,
          ...weeks.map((w, i) => {
            const x = asked[i]?.find((a) => a.id === id);
            if (!x) return null;
            const content = contentOf(x);
            const same = content === last;
            last = content;
            return (
              <div
                key={`${id} ${w.id}`}
                data-same={same}
                className={cn(
                  "flex flex-col justify-center rounded-lg border border-border bg-muted px-3 py-2 text-sm [&_p]:text-sm",
                  same ? "text-muted-foreground" : "font-medium",
                )}
                style={{ gridRow: r + 3, gridColumn: i + 2 }}
              >
                <What {...x} />
              </div>
            );
          }),
        ];
      })}
      {weeks.map((w, i) =>
        w.repeats && w.week.workouts[at] ? (
          <div
            key={w.id}
            role="img"
            aria-label={`Week ${w.number} repeats week ${w.repeats.number}`}
            className="rounded-lg"
            style={{
              gridRow: `3 / span ${Math.max(1, rows.length)}`,
              gridColumn: i + 2,
              ...striped(colourOf(w)),
            }}
          />
        ) : null,
      )}
    </>
  );
}

function What({ exercise, block, at, of }: Asked) {
  const pick = usePick(exercise);
  const asks = mainOf(pick ?? exercise);
  const type = typeText(block);
  return (
    <RoundContext value={roundOfBlock(block, at, of)}>
      {type ? <span className="font-normal text-muted-foreground">{type}</span> : null}
      {pick ? <span>{pick.name}</span> : null}
      {asks.parts ? (
        asks.parts.exercises.map((x) => (
          <span key={x.key} className="mt-1 border-l-2 border-kind-teal pl-2">
            {x.name}
            <SetSummary exercise={x} />
          </span>
        ))
      ) : (
        <SetSummary exercise={asks} />
      )}
    </RoundContext>
  );
}
