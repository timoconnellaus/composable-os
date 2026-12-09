// The parts checks' drawing of FieldSet, as its code link's template draws it: a new exercise's three fields, the last one wrong (stage 95).
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";

export default function FieldSetPreview(_: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <FieldSet>
      <FieldLegend>New exercise</FieldLegend>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input id="name" readOnly value="Wall plank" />
          <FieldDescription>What members see on the class.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="video">Video link</FieldLabel>
          <Input id="video" readOnly placeholder="https://" />
          <FieldDescription>Members see it beside the exercise.</FieldDescription>
        </Field>
        <Field data-invalid>
          <FieldLabel htmlFor="rest">Rest between sets (seconds)</FieldLabel>
          <Input id="rest" readOnly value="soon" aria-invalid />
          <FieldError>Enter a number of seconds.</FieldError>
        </Field>
      </FieldGroup>
    </FieldSet>
  );
}
