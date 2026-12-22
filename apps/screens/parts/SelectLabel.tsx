// The parts checks' drawing of SelectLabel: a group's label in an open list (stage 95).
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

export default function SelectLabelPreview({
  texts,
}: {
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
          <SelectLabel>{texts.label}</SelectLabel>
          <SelectItem value="jordan">Jordan Lee</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
