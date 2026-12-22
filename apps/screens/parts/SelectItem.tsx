// The parts checks' drawing of SelectItem: an item in its open list, under a trigger 242 wide; state=selected is the select's value (stage 95).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

export default function SelectItemPreview({ values }: { values: Record<string, string> }) {
  return (
    <Select open value={values.state === "selected" ? "jordan" : "none"}>
      {/* 232 inside the list's padding and border, as the library draws an item alone. */}
      <SelectTrigger className="w-[242px]">
        <SelectValue placeholder="Choose a coach" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="jordan" disabled={values.disabled === "true"}>
          Jordan Lee
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
