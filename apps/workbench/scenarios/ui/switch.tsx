import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Switch } from "@composable-os/ui/components/switch";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Switch",
  source: "packages/ui/src/components/switch.tsx",
  category: "Form controls",
  scenarios: {
    "On, off, disabled": () => (
      <div className="p-4">
        <FieldGroup className="gap-4">
          <Field orientation="horizontal">
            <Switch id="sw-on" defaultChecked />
            <FieldLabel htmlFor="sw-on">Online booking</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Switch id="sw-off" />
            <FieldLabel htmlFor="sw-off">Waitlist</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Switch id="sw-dis-on" defaultChecked disabled />
            <FieldLabel htmlFor="sw-dis-on">Payments (set by the owner)</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <Switch id="sw-dis-off" disabled />
            <FieldLabel htmlFor="sw-dis-off">Text reminders (no credit left)</FieldLabel>
          </Field>
        </FieldGroup>
      </div>
    ),
    Invalid: {
      note: "a switch has no invalid look",
      render: () => (
        <div className="p-4">
          <Field orientation="horizontal" data-invalid="true">
            <Switch id="sw-bad" aria-invalid />
            <FieldLabel htmlFor="sw-bad">Accept the class terms</FieldLabel>
          </Field>
        </div>
      ),
    },
    "Long label, switch after": () => (
      <div className="p-4">
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor="sw-long">
              Automatically move the first person on the waitlist into a class when a member cancels
              their booking
            </FieldLabel>
            <FieldDescription>
              They're told by text and email. Turn this off to offer spots by hand from the class
              page instead.
            </FieldDescription>
          </FieldContent>
          <Switch id="sw-long" defaultChecked />
        </Field>
      </div>
    ),
  },
});
