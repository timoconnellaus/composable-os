// The parts checks' drawing of SelectScrollUpButton: a list longer than its room, opened on a coach half way down, so it can go up (stage 95).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";

const COACHES = Array.from({ length: 20 }, (_, i) => `Coach ${i + 1}`);

export default function SelectScrollUpButtonPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Select open value="Coach 10">
      {/* 128 inside the list's padding and border, as the library draws the button alone. */}
      <SelectTrigger className="w-[138px]">
        <SelectValue placeholder="Coach" />
      </SelectTrigger>
      {/* Opened on a coach half way down, the list is scrolled from its first draw, so the button is there. */}
      <SelectContent className="max-h-40">
        {COACHES.map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
