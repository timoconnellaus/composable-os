// The parts checks' drawing of SelectSeparator (stage 95): between two items of an open list.
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

export default function SelectSeparatorPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Select open>
      {/* 216 inside the list's padding, as SelectItem's preview. */}
      <SelectTrigger className="w-[226px]">
        <SelectValue placeholder="Any coach" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          <SelectItem value="jordan">Jordan Lee</SelectItem>
          <SelectSeparator />
          <SelectItem value="sam">Sam Okafor</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
