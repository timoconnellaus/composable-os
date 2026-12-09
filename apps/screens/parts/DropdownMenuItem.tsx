// The parts checks' drawing of DropdownMenuItem: in an open menu, 216 wide inside it as the library draws the item alone (stage 95).
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { UserIcon } from "lucide-react";

export default function Preview({ values, texts }: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger />
      {/* 216 inside its padding and border, as the library draws an item alone. */}
      <DropdownMenuContent className="w-[226px]">
        <DropdownMenuItem
          variant={values.variant === "destructive" ? "destructive" : "default"}
          disabled={values.disabled === "true"}
        >
          {values.icon === "false" ? null : <UserIcon />}
          {texts.label}
          <DropdownMenuShortcut>⇧⌘P</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
