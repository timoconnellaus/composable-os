// The parts checks' drawing of Field, as its code link's template draws it: a name field down the page, a reminder checkbox across it (stage 95).
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";

export default function FieldPreview({ values }: { values: Record<string, string> }) {
  const invalid = values.invalid === "true";
  if (values.orientation === "horizontal") {
    return (
      <Field orientation="horizontal" data-invalid={invalid}>
        <Checkbox id="remind" defaultChecked aria-invalid={invalid} />
        <FieldContent>
          <FieldLabel htmlFor="remind">Email me a reminder</FieldLabel>
          <FieldDescription>The day before the class.</FieldDescription>
          {invalid ? <FieldError>Choose how to be reminded.</FieldError> : null}
        </FieldContent>
      </Field>
    );
  }
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor="field">{invalid ? "Rest between sets (seconds)" : "Name"}</FieldLabel>
      <Input id="field" readOnly value={invalid ? "soon" : "Jordan Lee"} aria-invalid={invalid} />
      {invalid ? (
        <FieldError>Enter a number of seconds.</FieldError>
      ) : (
        <FieldDescription>What members see on the class.</FieldDescription>
      )}
    </Field>
  );
}
