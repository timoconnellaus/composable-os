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
import {
  type History,
  type LevelRef,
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
  setGroups,
  setText,
  type WeightUnit,
} from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ago, dateOf } from "./when.ts";

const NONE = "No history";

const latest = (history: History): Session => history.sessions.at(-1) ?? history.sessions[0];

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
    ? `${sets.map((s) => (type === "time" ? s.time : s.reps)).join(", ")}${
        type === "weight-reps" ? ` at ${first.weight} ${unit}` : ""
      }`
    : groups.map((g) => groupText(done, g, unit)).join(" · ");
}

const secondsOf = (time = "0:00") => time.split(":").reduce((all, n) => all * 60 + Number(n), 0);

/** What a set is measured by: the weight, the time held or the reps. */
const measure = (type: History["type"], set: Session["sets"][number]) =>
  type === "time" ? secondsOf(set.time) : Number(type === "reps" ? set.reps : set.weight);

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
    caption: { "weight-reps": `Heaviest set, ${unit}`, time: "Longest set", reps: "Most reps" }[
      type
    ],
    times: sessions.map((s) => {
      const best = bestOf(type, s.sets);
      return {
        day: s.on,
        value: measure(type, best),
        short: (type === "time" ? best.time : type === "reps" ? best.reps : best.weight) ?? "",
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
  const history = person?.history[exercise.key];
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

function CurrentLevel({
  progression,
  levels,
}: {
  progression: ProgramExercise;
  levels: ProgramExercise[];
}) {
  const person = useContext(PersonContext)?.person;
  const unit = useContext(WeightUnitContext);
  if (!person) return null;
  const current = person.currentLevels[progression.key];
  const level = levels.find((l) => l.key === current?.key);
  const history = level && person.history[level.key];
  const times = levels
    .flatMap((l, i) => {
      const { type, sessions = [] } = person.history[l.key] ?? {};
      return sessions.map((s) => ({
        day: s.on,
        value: i,
        short: l.name,
        text: type ? doneText(l, type, s, unit) : "",
        level: l.name,
      }));
    })
    .toSorted((a, b) => a.day.localeCompare(b.day));
  const words = current ? `Current level: ${current.name}` : "No current level";
  if (times.length === 0) return <PastLine>{current ? words : NONE}</PastLine>;
  const past: PastTimes = {
    title: `${person.name}’s history: ${progression.name}`,
    summary: words,
    caption: "Level each time",
    times,
    steps: levels.map((l) => l.name),
  };
  return (
    <PastLine past={past}>
      {words}
      {level && history ? (
        <>
          {" · "}
          <Last exercise={level} history={history} unit={unit} />
        </>
      ) : null}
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
  const current = person.currentLevels[progression.key]?.key === level.key;
  if (open) return current ? <PastLine>Current level</PastLine> : null;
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

export const pickOf = (progression: ProgramExercise) =>
  progression.levels?.find((l) => l.key === progression.pick);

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
  if (!person) return null;
  const current = person.currentLevels[progression.key];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="relative z-10"
          aria-label={`Level of ${progression.name} for ${person.name}`}
        >
          {pickOf(progression)?.name ?? "Pick a level"}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-80">
        <DropdownMenuRadioGroup value={progression.pick ?? ""} onValueChange={onPick}>
          {progression.levels
            ?.filter((l) => l.name)
            .map((l) => {
              const history = person.history[l.key];
              return (
                <DropdownMenuRadioItem key={l.key} value={l.key}>
                  <span>
                    {l.name}
                    {l.key === current?.key ? (
                      <span className="block text-kind-violet">Current level</span>
                    ) : null}
                  </span>
                  <span className="ml-auto pl-6 text-kind-violet tabular-nums">
                    {history
                      ? `${doneText(l, history.type, latest(history), unit)}, ${ago(latest(history).on).toLowerCase()}`
                      : NONE}
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The menu's way to say which level they are on. */
export function useSetCurrent(progression: string) {
  const context = useContext(PersonContext);
  /** `named` where the menu is not the level's own. */
  return (level: LevelRef | undefined, named = false): CardAction[] => {
    if (!context || !level?.name) return [];
    const { person, onCurrent } = context;
    const before = person.currentLevels[progression];
    if (before?.key === level.key) return [];
    return [
      {
        label: `Set ${named ? `${level.name} ` : ""}as ${person.name}’s current level`,
        onSelect: () => {
          onCurrent(progression, { key: level.key, name: level.name });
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
