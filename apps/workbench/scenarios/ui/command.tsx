import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@composable-os/ui/components/command";
import { CalendarPlusIcon, DumbbellIcon, SettingsIcon, UserIcon, UserPlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { definePart } from "../../src/define.ts";

const FIRST = ["Jordan", "Mia", "Liam", "Ava", "Noah", "Isla", "Ethan", "Zoe", "Lucas", "Chloe"];
const LAST = [
  "Ellis",
  "Tran",
  "Walker",
  "Kaur",
  "Rossi",
  "Murphy",
  "Chen",
  "Brown",
  "Ali",
  "Smith",
  "Nguyen",
  "Lee",
  "Patel",
  "Wilson",
  "Taylor",
  "Martin",
  "Clarke",
  "Young",
  "King",
  "Wright",
];
const MEMBERS = Array.from(
  { length: 200 },
  (_, i) => `${FIRST[i % 10]} ${LAST[Math.floor(i / 10)]}`,
);

/** Types `query` into the command's search once it is drawn. */
function Typed({ children, query }: { children: ReactNode; query: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const input = ref.current?.querySelector<HTMLInputElement>("[cmdk-input]");
    if (!input) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, [query]);
  return <div ref={ref}>{children}</div>;
}

function Groups() {
  return (
    <>
      <CommandEmpty>No results.</CommandEmpty>
      <CommandGroup heading="Create">
        <CommandItem>
          <UserPlusIcon /> New member
          <CommandShortcut>⌘N</CommandShortcut>
        </CommandItem>
        <CommandItem>
          <CalendarPlusIcon /> New class
        </CommandItem>
        <CommandItem disabled>
          <DumbbellIcon /> New program (ask the owner)
        </CommandItem>
      </CommandGroup>
      <CommandSeparator />
      <CommandGroup heading="Go to">
        <CommandItem>
          <UserIcon /> Members
        </CommandItem>
        <CommandItem>
          <CalendarPlusIcon /> Timetable
        </CommandItem>
        <CommandItem>
          <SettingsIcon /> Settings
          <CommandShortcut>⌘,</CommandShortcut>
        </CommandItem>
      </CommandGroup>
    </>
  );
}

export default definePart({
  name: "Command",
  source: "packages/ui/src/components/command.tsx",
  category: "Navigation",
  scenarios: {
    "Groups with a disabled item": () => (
      <div className="p-4">
        <Command className="rounded-lg border shadow-md">
          <CommandInput placeholder="Search or type a command" />
          <CommandList>
            <Groups />
          </CommandList>
        </Command>
      </div>
    ),
    "200 items": {
      note: "the list scrolls inside its own height",
      render: () => (
        <div className="p-4">
          <Command className="rounded-lg border shadow-md">
            <CommandInput placeholder="Find a member" />
            <CommandList>
              <CommandEmpty>No members match.</CommandEmpty>
              <CommandGroup heading="Members">
                {MEMBERS.map((name) => (
                  <CommandItem key={name} value={name}>
                    <UserIcon /> {name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      ),
    },
    Searching: () => (
      <Typed query="new">
        <div className="p-4">
          <Command className="rounded-lg border shadow-md">
            <CommandInput placeholder="Search or type a command" />
            <CommandList>
              <Groups />
            </CommandList>
          </Command>
        </div>
      </Typed>
    ),
    "No results": () => (
      <Typed query="refund last tuesday">
        <div className="p-4">
          <Command className="rounded-lg border shadow-md">
            <CommandInput placeholder="Search or type a command" />
            <CommandList>
              <Groups />
            </CommandList>
          </Command>
        </div>
      </Typed>
    ),
    "In a dialog, open": {
      note: "the dialog's title is fixed English, hidden for screen readers",
      height: 520,
      render: () => (
        <CommandDialog open>
          <CommandInput placeholder="Search or type a command" />
          <CommandList>
            <Groups />
          </CommandList>
        </CommandDialog>
      ),
    },
  },
});
