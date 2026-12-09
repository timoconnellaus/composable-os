// The parts checks' drawing of Command, as its code link's template draws it: a search over two groups (stage 95).
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@composable-os/ui/components/command";
import { CalendarIcon, CreditCardIcon, InboxIcon, UserIcon, UsersIcon } from "lucide-react";

export function CommandSample({ shortcuts = false }: { shortcuts?: boolean } = {}) {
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
            {shortcuts ? <CommandShortcut>⌘P</CommandShortcut> : null}
          </CommandItem>
          <CommandItem>
            <CreditCardIcon />
            Billing
            {shortcuts ? <CommandShortcut>⌘B</CommandShortcut> : null}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );
}

export default function CommandPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Command>
      <CommandSample />
    </Command>
  );
}
