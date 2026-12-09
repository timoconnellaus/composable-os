// The parts checks' drawing of Command, as its code link's template draws it: a search over two groups (stage 95).
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@composable-os/ui/components/command";
import { CalendarIcon, CreditCardIcon, InboxIcon, UserIcon, UsersIcon } from "lucide-react";

export function CommandSample() {
  return (
    <>
      <CommandInput placeholder="Search" />
      <CommandList>
        <CommandGroup heading="Suggestions">
          <CommandItem>
            <CalendarIcon />
            Calendar
          </CommandItem>
          <CommandItem>
            <UsersIcon />
            Find a member
          </CommandItem>
          <CommandItem>
            <InboxIcon />
            Inbox
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Settings">
          <CommandItem>
            <UserIcon />
            Profile
          </CommandItem>
          <CommandItem>
            <CreditCardIcon />
            Billing
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );
}

export default function CommandPreview(_: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <Command>
      <CommandSample />
    </Command>
  );
}
