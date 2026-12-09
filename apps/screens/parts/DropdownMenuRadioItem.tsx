// The parts checks' drawing of DropdownMenuRadioItem: in an open menu; checked is its group's value (stage 95).
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";

export default function DropdownMenuRadioItemPreview({
  values,
}: {
  values: Record<string, string>;
}) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger />
      {/* 216 inside its padding and border, as the library draws an item. */}
      <DropdownMenuContent className="w-[226px]">
        <DropdownMenuRadioGroup value={values.checked === "true" ? "date" : "name"}>
          <DropdownMenuRadioItem value="date" disabled={values.disabled === "true"}>
            By date
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
