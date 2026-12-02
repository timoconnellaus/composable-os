import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../../blocks/ui-command/command.tsx";

export const width = 480;

const MOVES = ["Back squat", "Front squat", "Goblet squat", "Deadlift", "Push-up", "Pull-up"];

// A search over a list, as a picker's open list is built.
export default function Preview() {
  return (
    <Command className="rounded-md border">
      <CommandInput placeholder="Search exercises" aria-label="Search exercises" />
      <CommandList>
        <CommandEmpty>No matches.</CommandEmpty>
        <CommandGroup heading="Exercises">
          {MOVES.map((move) => (
            <CommandItem key={move} value={move}>
              {move}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
