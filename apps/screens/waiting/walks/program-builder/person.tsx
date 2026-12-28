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
import { ChevronDownIcon, HistoryIcon } from "lucide-react";
import { type ReactNode, useContext } from "react";
import { type History, type LevelRef, PersonContext, WeightUnitContext } from "./context.ts";
import type { CardAction } from "./exercise-card.tsx";
import {
  groupText,
  type ProgramExercise,
  type ProgramSet,
  setGroups,
  setText,
  type WeightUnit,
} from "./model.ts";
import { leaveToast } from "./notes.tsx";
import { ago, dateOf, WhenOnCard } from "./when.tsx";

const NONE = "No history";

function Past({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-sm text-kind-violet tabular-nums">
      <HistoryIcon aria-hidden className="mt-[3px] size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** "3 × 8 at 57.5 kg", or "8, 8, 6 at 57.5 kg" when only the amount changed. */
function lastText(exercise: ProgramExercise, { type, sets }: History, unit: WeightUnit) {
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

function Last(props: { exercise: ProgramExercise; history: History; unit: WeightUnit }) {
  return (
    <>
      <WhenOnCard day={props.history.on} />: {lastText(props.exercise, props.history, props.unit)}
    </>
  );
}

/** What they did of it, for the exercise type it has now. `known` is false with no one to ask of. */
export function useHistory(exercise: ProgramExercise): { known: boolean; history?: History } {
  const person = useContext(PersonContext)?.person;
  const history = person?.history[exercise.key];
  return { known: !!person, ...(history?.type === exercise.type ? { history } : {}) };
}

/** For a closed card. */
export function LastTime({ exercise }: { exercise: ProgramExercise }) {
  const unit = useContext(WeightUnitContext);
  const { known, history } = useHistory(exercise);
  if (exercise.levels) return <CurrentLevel progression={exercise} />;
  if (!known) return null;
  return <Past>{history ? <Last exercise={exercise} history={history} unit={unit} /> : NONE}</Past>;
}

/** For above the sets of an open card. */
export function Best({ exercise }: { exercise: ProgramExercise }) {
  const unit = useContext(WeightUnitContext);
  const { known, history } = useHistory(exercise);
  if (!known) return null;
  return (
    <Past>
      {history ? (
        <>
          Best: {setText(history.best, history.type, unit)},{" "}
          <span title={dateOf(history.best.on)}>{ago(history.best.on).toLowerCase()}</span>
        </>
      ) : (
        NONE
      )}
    </Past>
  );
}

function CurrentLevel({ progression }: { progression: ProgramExercise }) {
  const person = useContext(PersonContext)?.person;
  const unit = useContext(WeightUnitContext);
  if (!person) return null;
  const current = person.currentLevels[progression.key];
  const level = progression.levels?.find((l) => l.key === current?.key);
  const history = level && person.history[level.key];
  const any = progression.levels?.some((l) => person.history[l.key]);
  return (
    <Past>
      {current ? `Current level: ${current.name}` : any ? "No current level" : NONE}
      {level && history ? (
        <>
          {" · "}
          <Last exercise={level} history={history} unit={unit} />
        </>
      ) : null}
    </Past>
  );
}

/** Beside a level: that they are on it and, closed, the last time they did it. */
export function PastOfLevel({
  progression,
  level,
  open,
}: {
  progression: string;
  level: ProgramExercise;
  open: boolean;
}) {
  const person = useContext(PersonContext)?.person;
  const unit = useContext(WeightUnitContext);
  const { history } = useHistory(level);
  if (!person || !level.name) return null;
  const current = person.currentLevels[progression]?.key === level.key;
  if (open && !current) return null;
  return (
    <Past>
      {current ? "Current level" : null}
      {current && !open ? " · " : null}
      {open ? null : history ? <Last exercise={level} history={history} unit={unit} /> : NONE}
    </Past>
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
                      ? `${lastText(l, history, unit)}, ${ago(history.on).toLowerCase()}`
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
