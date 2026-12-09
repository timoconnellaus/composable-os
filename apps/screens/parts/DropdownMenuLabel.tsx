// The parts checks' drawing of DropdownMenuLabel: in an open menu, 216 wide inside it as the library draws the item alone (stage 95).
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";

export default function Preview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger />
      {/* 216 inside its padding and border, as the library draws an item alone. */}
      <DropdownMenuContent className="w-[226px]">
        <DropdownMenuLabel>{texts.label}</DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
