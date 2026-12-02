import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { CopyIcon, MailIcon, MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { definePart } from "../../src/define.ts";

function Open({ children, align = "start" }: { children: ReactNode; align?: "start" | "end" }) {
  return (
    <div className={align === "end" ? "flex justify-end p-4" : "p-4"}>
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="More">
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align}>{children}</DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const CLASSES = [
  "Strength",
  "Mobility",
  "Bodyweight",
  "Olympic lifting",
  "Open gym",
  "Kids",
  "Boxing",
  "Yoga",
  "Pilates",
  "Running club",
];

export default definePart({
  name: "DropdownMenu",
  source: "packages/ui/src/components/dropdown-menu.tsx",
  category: "Overlays",
  scenarios: {
    "Actions with a destructive item": {
      height: 400,
      render: () => (
        <Open>
          <DropdownMenuLabel>Jordan Price</DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem>
              <PencilIcon /> Edit member <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem>
              <MailIcon /> Send an email
            </DropdownMenuItem>
            <DropdownMenuItem>
              <CopyIcon /> Copy member number
            </DropdownMenuItem>
            <DropdownMenuItem disabled>Pause membership (already paused)</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <Trash2Icon /> Delete member
          </DropdownMenuItem>
        </Open>
      ),
    },
    "Checkbox and radio items": {
      height: 420,
      render: () => (
        <Open>
          <DropdownMenuLabel>Columns</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked>Name</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked>Membership</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={false}>Last visit</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={false} disabled>
            Balance (owners only)
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value="name">
            <DropdownMenuRadioItem value="name">Name</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="joined">Date joined</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </Open>
      ),
    },
    "Sub-menu open": {
      height: 400,
      note: "where does the sub-menu go on a phone?",
      render: () => (
        <Open align="end">
          <DropdownMenuItem>Edit booking</DropdownMenuItem>
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>Move to another class</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Tuesday 6:00am Strength</DropdownMenuItem>
              <DropdownMenuItem>Tuesday 12:15pm Mobility</DropdownMenuItem>
              <DropdownMenuItem>Wednesday 5:30pm Olympic lifting</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">Cancel booking</DropdownMenuItem>
        </Open>
      ),
    },
    "30 items": {
      height: 600,
      note: "does it scroll inside the frame?",
      render: () => (
        <Open>
          {Array.from({ length: 30 }, (_, i) => `class-${i}`).map((key, i) => (
            <DropdownMenuItem key={key}>
              {CLASSES[i % CLASSES.length]}, {["Mon", "Tue", "Wed"][i % 3]} {6 + (i % 12)}:00
            </DropdownMenuItem>
          ))}
        </Open>
      ),
    },
    "Long item text": {
      height: 400,
      render: () => (
        <Open align="end">
          <DropdownMenuItem>
            Send the renewal reminder to every member whose plan ends this month
          </DropdownMenuItem>
          <DropdownMenuItem>Export bookings as a spreadsheet</DropdownMenuItem>
        </Open>
      ),
    },
  },
});
