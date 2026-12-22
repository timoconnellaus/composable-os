import { Field, FieldGroup, FieldLabel } from "../../../blocks/ui-field/field.tsx";
import { FieldNeed } from "../../../blocks/ui-field-need/field-need.tsx";
import { Input } from "../../../blocks/ui-input/input.tsx";

export const width = 480;

export default function Preview() {
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="name">
          Name
          <FieldNeed need="required" />
        </FieldLabel>
        <Input id="name" defaultValue="Morning mobility" />
      </Field>
      <Field>
        <FieldLabel htmlFor="location">
          Location
          <FieldNeed need="optional" />
        </FieldLabel>
        <Input id="location" />
      </Field>
    </FieldGroup>
  );
}
