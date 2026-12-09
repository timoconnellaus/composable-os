// The parts checks' drawing of SelectScrollDownButton: a list longer than its room, scrolled to the top, so it can go down (stage 95).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

const COACHES = Array.from({ length: 20 }, (_, i) => `Coach ${i + 1}`);

export default function SelectScrollDownButtonPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Select open>
      {/* 128 inside the list's padding and border, as the library draws the button alone. */}
      <SelectTrigger className="w-[138px]">
        <SelectValue placeholder="Coach" />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-40">
        {COACHES.map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
