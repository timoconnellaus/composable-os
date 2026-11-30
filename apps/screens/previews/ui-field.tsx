import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../../../blocks/ui-field/field.tsx";
import { Input } from "../../../blocks/ui-input/input.tsx";

export const width = 480;

export default function Preview() {
  return (
    <FieldSet>
      <FieldLegend>New exercise</FieldLegend>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input id="name" defaultValue="Wall plank" />
        </Field>
        <Field>
          <FieldLabel htmlFor="video">Video link</FieldLabel>
          <Input id="video" placeholder="https://" />
          <FieldDescription>Members see it beside the exercise.</FieldDescription>
        </Field>
        <Field data-invalid="true">
          <FieldLabel htmlFor="rest">Rest between sets (seconds)</FieldLabel>
          <Input id="rest" aria-invalid defaultValue="soon" />
          <FieldError>Enter a number of seconds.</FieldError>
        </Field>
      </FieldGroup>
    </FieldSet>
  );
}
