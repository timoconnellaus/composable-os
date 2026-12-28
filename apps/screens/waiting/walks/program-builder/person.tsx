// A program for one person: the level the coach picks for them, beside the one they are on.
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
import { createContext, useContext } from "react";
import type { ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";

/** A level by its key, with the name it goes by in case it is not in this program's copy. */
type LevelRef = Pick<ProgramExercise, "key" | "name">;

export interface Person {
  name: string;
  /** By progression: the level they are on, and what they last did at each level. */
  progressions: Record<string, { current?: LevelRef; done: Record<string, string> }>;
}

/** Undefined where the program is not for one person. */
export const PersonContext = createContext<
  { person: Person; onCurrent: (progression: string, level?: LevelRef) => void } | undefined
>(undefined);

export const pickOf = (progression: ProgramExercise) =>
  progression.levels?.find((l) => l.key === progression.pick);

/** Which level the program asks for, each with what the person last did at it. */
export function LevelPick({
  progression,
  onPick,
}: {
  progression: ProgramExercise;
  onPick: (key: string) => void;
}) {
  const person = useContext(PersonContext)?.person;
  if (!person) return null;
  const { current, done } = person.progressions[progression.key] ?? { done: {} };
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
            .map((l) => (
              <DropdownMenuRadioItem key={l.key} value={l.key}>
                <span>
                  {l.name}
                  {l.key === current?.key ? (
                    <span className="block text-muted-foreground">Current level</span>
                  ) : null}
                </span>
                <span className="ml-auto pl-6 text-muted-foreground tabular-nums">
                  {done[l.key] ?? "Not done yet"}
                </span>
              </DropdownMenuRadioItem>
            ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The level they are on, and one press to make it the one picked. */
export function LevelNow({ progression }: { progression: ProgramExercise }) {
  const context = useContext(PersonContext);
  if (!context) return null;
  const { person, onCurrent } = context;
  const { name } = person;
  const current = person.progressions[progression.key]?.current;
  const pick = pickOf(progression);
  const same = pick && pick.key === current?.key;
  const set = (to: LevelRef) => {
    onCurrent(progression.key, { key: to.key, name: to.name });
    toast(`${name} is now on ${to.name}`, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onCurrent(progression.key, current);
        },
      },
    });
  };
  return (
    <p className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {same
        ? `This is ${name}’s current level`
        : current
          ? `${name} is on ${current.name}`
          : `${name} has no current level`}
      {pick && !same ? (
        <Button
          variant="outline"
          size="sm"
          className="relative z-10 text-foreground"
          onClick={() => set(pick)}
        >
          {current ? `Move ${name} to ${pick.name}` : `Start ${name} on ${pick.name}`}
        </Button>
      ) : null}
    </p>
  );
}
