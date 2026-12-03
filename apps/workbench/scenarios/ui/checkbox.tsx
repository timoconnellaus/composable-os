import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@composable-os/ui/components/field";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Checkbox",
  source: "packages/ui/src/components/checkbox.tsx",
  category: "Form controls",
  scenarios: {
    "On, off, disabled": () => (
      <div className="p-4">
        <FieldGroup className="gap-3">
          <Field orientation="horizontal">
            <Checkbox id="c-on" defaultChecked />
            <FieldLabel htmlFor="c-on">Send booking confirmations</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="c-off" />
            <FieldLabel htmlFor="c-off">Send marketing emails</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Checkbox id="c-dis-on" defaultChecked disabled />
            <FieldLabel htmlFor="c-dis-on">Signed the waiver (locked)</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Checkbox id="c-dis-off" disabled />
            <FieldLabel htmlFor="c-dis-off">Charge a no-show fee</FieldLabel>
          </Field>
        </FieldGroup>
      </div>
    ),
    Indeterminate: {
      note: "some chosen: should not look the same as all chosen",
      render: () => (
        <div className="p-4">
          <FieldGroup className="gap-3">
            <Field orientation="horizontal">
              <Checkbox id="c-ind" checked="indeterminate" />
              <FieldLabel htmlFor="c-ind">All 12 members in this class</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Checkbox id="c-all" checked />
              <FieldLabel htmlFor="c-all">All 8 coaches</FieldLabel>
            </Field>
          </FieldGroup>
        </div>
      ),
    },
    Invalid: () => (
      <div className="p-4">
        <Field orientation="horizontal" data-invalid="true">
          <Checkbox id="c-bad" aria-invalid />
          <FieldContent>
            <FieldLabel htmlFor="c-bad">I have read and agree to the gym's waiver</FieldLabel>
            <FieldError>Agree to the waiver to finish signing up.</FieldError>
          </FieldContent>
        </Field>
      </div>
    ),
    "Long label with a description": () => (
      <div className="p-4">
        <Field orientation="horizontal">
          <Checkbox id="c-long" defaultChecked />
          <FieldContent>
            <FieldLabel htmlFor="c-long">
              Let members cancel a booking up to two hours before the class starts without losing
              the class from their pack
            </FieldLabel>
            <FieldDescription>
              After that, a cancellation counts as attended and the spot is offered to the first
              person on the waitlist.
            </FieldDescription>
          </FieldContent>
        </Field>
      </div>
    ),
    "A group in a fieldset": () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">Classes this coach can run</FieldLegend>
          <FieldGroup data-slot="checkbox-group" className="gap-3">
            {["HIIT", "Barbell club", "Mobility", "Kettlebells", "Rowing intervals"].map(
              (name, i) => (
                <Field key={name} orientation="horizontal">
                  <Checkbox id={`c-g-${i}`} defaultChecked={i % 2 === 0} />
                  <FieldLabel htmlFor={`c-g-${i}`}>{name}</FieldLabel>
                </Field>
              ),
            )}
          </FieldGroup>
        </FieldSet>
      </div>
    ),
  },
});
