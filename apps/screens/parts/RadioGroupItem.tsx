// The parts checks' drawing of RadioGroupItem (stage 95): one choice of a group, picked when checked.
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";

export default function RadioGroupItemPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <RadioGroup value={values.checked === "true" ? "desk" : ""}>
      <RadioGroupItem
        value="desk"
        aria-label="Paid at the desk"
        disabled={values.disabled === "true"}
        aria-invalid={values.invalid === "true" || undefined}
      />
    </RadioGroup>
  );
}
