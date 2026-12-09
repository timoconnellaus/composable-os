// The parts checks' drawing of RadioGroup, as its code link's template draws it: how a booking is paid for (stage 95).
import { Label } from "@composable-os/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";

const CHOICES = [
  ["pass", "Their pass (2 classes left)", false],
  ["desk", "Paid at the desk", false],
  ["trial", "Free trial (already used)", true],
] as const;

export default function RadioGroupPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <RadioGroup defaultValue="desk">
      {CHOICES.map(([value, label, disabled]) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem id={value} value={value} disabled={disabled} />
          <Label htmlFor={value}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  );
}
