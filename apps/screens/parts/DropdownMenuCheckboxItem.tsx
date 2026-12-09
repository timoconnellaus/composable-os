// The parts checks' drawing of DropdownMenuCheckboxItem: in an open menu, 216 wide inside it as the library draws the item alone (stage 95).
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
        <DropdownMenuCheckboxItem
          checked={values.checked === "true"}
          disabled={values.disabled === "true"}
        >
          {texts.label}
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
