import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../../blocks/ui-command/command.tsx";

export const width = 400;

export default function Preview() {
  return (
    <Command className="rounded-lg border">
      <CommandInput placeholder="Search the bank" />
      <CommandList>
        <CommandEmpty>Nothing found</CommandEmpty>
        <CommandGroup heading="Exercise bank">
          <CommandItem>Back squat</CommandItem>
          <CommandItem>Bench press</CommandItem>
          <CommandItem>Pull-up</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
