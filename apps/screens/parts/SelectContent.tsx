// The parts checks' drawing of SelectContent, as its code link's template draws it: a coach to filter by, under a trigger 240 wide (stage 95).
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

export default function SelectContentPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Select open value="priya">
      <SelectTrigger className="w-60">
        <SelectValue placeholder="Any coach" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="any">Any coach</SelectItem>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>Coaches</SelectLabel>
          <SelectItem value="jordan">Jordan Lee</SelectItem>
          <SelectItem value="priya">Priya Nair</SelectItem>
          <SelectItem value="sam">Sam Okafor</SelectItem>
          <SelectItem value="mia">Mia Rossi</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
