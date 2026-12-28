// A program for one person: what they have done, in the one colour a program keeps for it, and the
// level the coach picks beside the one they are on.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { toast } from "@composable-os/ui/components/sonner";
import { ChevronDownIcon } from "lucide-react";
import { useContext } from "react";
import { singlesOf } from "./alternatives.ts";
import {
  type History,
  type Person,
  PersonContext,
  type Session,
  WeightUnitContext,
} from "./context.ts";
import type { CardAction } from "./exercise-card.tsx";
import { PastLine, type PastTimes } from "./history-popup.tsx";
import {
  groupText,
  type ProgramExercise,
  type ProgramSet,
  pastKey,
  secondsOf,
  setGroups,
  setText,
  sourceKey,
  type WeightUnit,
} from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ago, dateOf } from "./when.ts";

const NONE = "No history";

const latest = (history: History): Session => history.sessions.at(-1) ?? history.sessions[0];

/** How much of it: the reps, the time or the metres. */
const amountOf = (type: History["type"], set: Session["sets"][number]) =>
  (type === "time" ? set.time : type === "distance" ? set.distance : set.reps) ?? "";

/** "3 × 8 at 57.5 kg", or "8, 8, 6 at 57.5 kg" when only the amount changed. */
function doneText(
  exercise: ProgramExercise,
  type: History["type"],
  { sets }: Session,
  unit: WeightUnit,
) {
  const done = {
    ...exercise,
    type,
    added: [],
    sets: sets.map((s, id): ProgramSet => ({ type: "normal", ...s, id })),
  };
  const groups = setGroups(done);
  const [first] = done.sets;
  const alike = done.sets.every((s) => s.type === first?.type && s.weight === first.weight);
  return first && groups.length > 1 && alike
    ? `${sets.map((s) => amountOf(type, s)).join(", ")}${
        type === "weight-reps" ? ` at ${first.weight} ${unit}` : ""
      }`
    : groups.map((g) => groupText(done, g, unit)).join(" · ");
}

/** What a set is measured by: the weight, the time held or the reps. */
const measure = (type: History["type"], set: Session["sets"][number]) =>
  type === "time"
    ? secondsOf(set.time)
    : Number(type === "weight-reps" ? set.weight : amountOf(type, set));

/** The heaviest, longest or most of some sets. At the same weight, the one with more reps. */
const bestOf = (type: History["type"], sets: Session["sets"]) =>
  sets.reduce((a, b) => {
    const more = measure(type, b) - measure(type, a);
    return more > 0 || (more === 0 && Number(b.reps) > Number(a.reps)) ? b : a;
  });

function bestText({ type, sessions }: History, unit: WeightUnit) {
  const best = bestOf(
    type,
    sessions.flatMap((s) => s.sets),
  );
  const on = sessions.find((s) => s.sets.includes(best))?.on ?? "";
  return `Best: ${setText(best, type, unit)}, ${ago(on).toLowerCase()}`;
}

function pastOf(
  exercise: ProgramExercise,
  { type, sessions }: History,
  person: Person,
  unit: WeightUnit,
  title = exercise.name,
): PastTimes {
  return {
    title: `${person.name}’s history: ${title}`,
    summary: bestText({ type, sessions }, unit),
    caption: {
      "weight-reps": `Heaviest set, ${unit}`,
      time: "Longest set",
      reps: "Most reps",
      distance: "Furthest, metres",
    }[type],
    times: sessions.map((s) => {
      const best = bestOf(type, s.sets);
      return {
        day: s.on,
        value: measure(type, best),
        short: type === "weight-reps" ? (best.weight ?? "") : amountOf(type, best),
        text: doneText(exercise, type, s, unit),
      };
    }),
  };
}

function Last(props: { exercise: ProgramExercise; history: History; unit: WeightUnit }) {
  const last = latest(props.history);
  return (
    <>
      <span className="sr-only">Last time, </span>
      <span title={dateOf(last.on)}>{ago(last.on)}</span>:{" "}
      {doneText(props.exercise, props.history.type, last, props.unit)}
    </>
  );
}

/** What they did of it, for the exercise type it has now. */
function useHistory(exercise: ProgramExercise) {
  const person = useContext(PersonContext)?.person;
  const history = person?.history[pastKey(exercise)];
  return { person, history: history?.type === exercise.type ? history : undefined };
}

/** For beside the sets: the last time, and how long ago that was. */
export function useLastTime(exercise: ProgramExercise) {
  const { history } = useHistory(exercise);
  return history && { type: history.type, ...latest(history) };
}

/** For a closed card. */
export function LastTime({ exercise }: { exercise: ProgramExercise }) {
  const unit = useContext(WeightUnitContext);
  const { person, history } = useHistory(exercise);
  if (exercise.levels) return <CurrentLevel progression={exercise} levels={exercise.levels} />;
  if (!person) return null;
  if (!history) return <PastLine>{NONE}</PastLine>;
  return (
    <PastLine past={pastOf(exercise, history, person, unit)}>
      <Last exercise={exercise} history={history} unit={unit} />
    </PastLine>
  );
}

/** For above the sets of an open card. */
export function Best({ exercise }: { exercise: ProgramExercise }) {
  const unit = useContext(WeightUnitContext);
  const { person, history } = useHistory(exercise);
  if (!person) return null;
  if (!history) return <PastLine>{NONE}</PastLine>;
  return (
    <PastLine past={pastOf(exercise, history, person, unit)}>{bestText(history, unit)}</PastLine>
  );
}

/** Every time they did any of the levels, oldest first. A superset is one time. */
function timesOf(levels: ProgramExercise[], person: Person, unit: WeightUnit) {
  return levels
    .flatMap((level, i) => {
      const days = new Map<string, string[]>();
      for (const x of singlesOf(level)) {
        const { type, sessions = [] } = person.history[pastKey(x)] ?? {};
        for (const s of sessions) {
          const text = type ? doneText(x, type, s, unit) : "";
          days.set(s.on, [...(days.get(s.on) ?? []), level.parts ? `${x.name} ${text}` : text]);
        }
      }
      return [...days].map(([day, texts]) => ({
        day,
        value: i,
        short: level.name,
        text: texts.join(" · "),
        level: level.name,
      }));
    })
    .toSorted((a, b) => a.day.localeCompare(b.day));
}

/** Under a progression. Which level they are on is said only when the program asks for another. */
function CurrentLevel({
  progression,
  levels,
}: {
  progression: ProgramExercise;
  levels: ProgramExercise[];
}) {
  const person = useContext(PersonContext)?.person;
  const unit = useContext(WeightUnitContext);
  const pick = usePick(progression);
  const actions = useSetCurrent(sourceKey(progression))(pick);
  if (!person) return null;
  const current = person.currentLevels[sourceKey(progression)];
  const level = levels.find((l) => sourceKey(l) === current?.key);
  const done = level && person.history[pastKey(level)];
  const history = !level?.parts && done?.type === level?.type ? done : undefined;
  const times = timesOf(levels, person, unit);
  const same = !!pick && sourceKey(pick) === current?.key;
  // Each of its exercises says its own.
  if (same && pick.parts) return null;
  const words = current ? `Current level: ${current.name}` : "No current level";
  if (times.length === 0 && actions.length === 0) return <PastLine>{NONE}</PastLine>;
  const past: PastTimes = {
    title: `${person.name}’s history: ${progression.name}`,
    summary: words,
    caption: "Level each time",
    times,
    steps: levels.map((l) => l.name),
    actions,
  };
  return (
    <PastLine past={past}>
      {same ? null : words}
      {!same && level && history ? " · " : null}
      {level && history ? <Last exercise={level} history={history} unit={unit} /> : null}
      {same && !history ? NONE : null}
    </PastLine>
  );
}

/** Beside a level: that they are on it and, closed, the last time they did it. */
export function PastOfLevel({
  progression,
  level,
  open,
}: {
  progression: ProgramExercise;
  level: ProgramExercise;
  open: boolean;
}) {
  const unit = useContext(WeightUnitContext);
  const { person, history } = useHistory(level);
  if (!person || !level.name) return null;
  const current = person.currentLevels[sourceKey(progression)]?.key === sourceKey(level);
  if (open || level.parts) return current ? <PastLine>Current level</PastLine> : null;
  const before = current ? "Current level · " : "";
  if (!history) return <PastLine>{before + NONE}</PastLine>;
  const title = `${progression.name}, ${level.name}`;
  return (
    <PastLine past={pastOf(level, history, person, unit, title)}>
      {before}
      <Last exercise={level} history={history} unit={unit} />
    </PastLine>
  );
}

/** The level the program asks for: the one the coach picked, or else the one the person is on. */
export function usePick(progression: ProgramExercise) {
  const person = useContext(PersonContext)?.person;
  const current = person?.currentLevels[sourceKey(progression)]?.key;
  return progression.levels?.find((l) =>
    progression.pick ? l.key === progression.pick : sourceKey(l) === current,
  );
}

/** Which level the program asks for, each with the last time the person did it. */
export function LevelPick({
  progression,
  onPick,
}: {
  progression: ProgramExercise;
  onPick: (key: string) => void;
}) {
  const person = useContext(PersonContext)?.person;
  const unit = useContext(WeightUnitContext);
  const pick = usePick(progression);
  if (!person) return null;
  const current = person.currentLevels[sourceKey(progression)];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="relative z-10"
          aria-label={`Level of ${progression.name} for ${person.name}`}
        >
          {pick?.name ?? "Pick a level"}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-80">
        <DropdownMenuRadioGroup value={pick?.key ?? ""} onValueChange={onPick}>
          {progression.levels
            ?.filter((l) => l.name)
            .map((l) => {
              const history = person.history[pastKey(l)];
              const never = !singlesOf(l).some((x) => person.history[pastKey(x)]);
              return (
                <DropdownMenuRadioItem key={l.key} value={l.key}>
                  <span>
                    {l.name}
                    {sourceKey(l) === current?.key ? (
                      <span className="block text-kind-violet">Current level</span>
                    ) : null}
                  </span>
                  <span className="ml-auto pl-6 text-kind-violet tabular-nums">
                    {history && !l.parts
                      ? `${doneText(l, history.type, latest(history), unit)}, ${ago(latest(history).on).toLowerCase()}`
                      : never
                        ? NONE
                        : null}
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Says they are on this level, unless they are already. */
export function useSetCurrent(progression: string) {
  const context = useContext(PersonContext);
  return (level: ProgramExercise | undefined): CardAction[] => {
    if (!context || !level?.name) return [];
    const { person, onCurrent } = context;
    const before = person.currentLevels[progression];
    if (before?.key === sourceKey(level)) return [];
    return [
      {
        label: `Set ${level.name} as ${person.name}’s current level`,
        onSelect: () => {
          onCurrent(progression, { key: sourceKey(level), name: level.name });
          toast(`${level.name} is ${person.name}’s current level`, {
            action: {
              label: "Undo",
              onClick: () => {
                leaveToast();
                onCurrent(progression, before);
              },
            },
          });
        },
      },
    ];
  };
}
