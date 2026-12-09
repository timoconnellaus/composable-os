// The parts checks' drawing of CommandGroup: a heading over two items, in its list (stage 95).
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import { UserIcon } from "lucide-react";

export default function CommandGroupPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Command>
      <CommandList>
        <CommandGroup heading={texts.heading}>
          <CommandItem>
            <UserIcon />
            Profile
          </CommandItem>
          <CommandItem>
            <UserIcon />
            Profile
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
