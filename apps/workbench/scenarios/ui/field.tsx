import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Switch } from "@composable-os/ui/components/switch";
import { Textarea } from "@composable-os/ui/components/textarea";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Field",
  source: "packages/ui/src/components/field.tsx",
  category: "Form controls",
  scenarios: {
    "Label, control and description": () => (
      <div className="p-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="f-name">Full name</FieldLabel>
            <Input id="f-name" defaultValue="Jordan Ellis" />
            <FieldDescription>As it appears on the member's card.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="f-email">Email</FieldLabel>
            <Input id="f-email" type="email" placeholder="name@example.com" />
          </Field>
        </FieldGroup>
      </div>
    ),
    Required: {
      note: "there is no required marker: is it clear which fields must be filled?",
      render: () => (
        <div className="p-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="f-req-first">First name</FieldLabel>
              <Input id="f-req-first" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="f-req-phone">Mobile (optional)</FieldLabel>
              <Input id="f-req-phone" type="tel" />
            </Field>
          </FieldGroup>
        </div>
      ),
    },
    Invalid: {
      note: "the whole field turns red, label included",
      render: () => (
        <div className="p-4">
          <Field data-invalid="true">
            <FieldLabel htmlFor="f-bad-email">Email</FieldLabel>
            <Input id="f-bad-email" aria-invalid defaultValue="jordan.ellis@" />
            <FieldDescription>We send booking confirmations here.</FieldDescription>
            <FieldError>Enter an email address like name@example.com.</FieldError>
          </Field>
        </div>
      ),
    },
    "Multiple errors": () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="f-code">Door code</FieldLabel>
          <Input id="f-code" aria-invalid defaultValue="12a" />
          <FieldError
            errors={[
              { message: "Use digits only." },
              { message: "A door code is 4 to 8 digits long." },
              { message: "This code is already given to another member." },
            ]}
          />
        </Field>
      </div>
    ),
    "Horizontal with a switch": () => (
      <div className="p-4">
        <FieldGroup>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="f-sw-1">Send booking reminders</FieldLabel>
              <FieldDescription>
                Members get a text two hours before each class they've booked.
              </FieldDescription>
            </FieldContent>
            <Switch id="f-sw-1" defaultChecked />
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <FieldContent>
              <FieldLabel htmlFor="f-sw-2">Charge a late-cancellation fee</FieldLabel>
              <FieldDescription>Connect payments to turn this on.</FieldDescription>
            </FieldContent>
            <Switch id="f-sw-2" disabled />
          </Field>
        </FieldGroup>
      </div>
    ),
    Responsive: {
      note: "label beside the control once the group is wide enough, stacked below",
      render: () => (
        <div className="p-4">
          <FieldGroup>
            <Field orientation="responsive">
              <FieldContent>
                <FieldLabel htmlFor="f-r-cap">Class capacity</FieldLabel>
                <FieldDescription>Bookings close when the class is full.</FieldDescription>
              </FieldContent>
              <Input id="f-r-cap" type="number" defaultValue={16} />
            </Field>
            <Field orientation="responsive">
              <FieldContent>
                <FieldLabel htmlFor="f-r-notes">Notes for the coach</FieldLabel>
              </FieldContent>
              <Textarea id="f-r-notes" defaultValue="Bring your own mat on Saturdays." />
            </Field>
          </FieldGroup>
        </div>
      ),
    },
    "Fieldset with a legend and a separator": () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend>Emergency contact</FieldLegend>
          <FieldDescription>Who we call if something happens during a class.</FieldDescription>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="f-ec-name">Name</FieldLabel>
              <Input id="f-ec-name" defaultValue="Sam Ellis" />
            </Field>
            <FieldSeparator>or</FieldSeparator>
            <Field>
              <FieldLabel htmlFor="f-ec-phone">Phone</FieldLabel>
              <Input id="f-ec-phone" type="tel" defaultValue="0412 345 678" />
            </Field>
          </FieldGroup>
        </FieldSet>
      </div>
    ),
    "Long label and description": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="f-long">
            How did the member first hear about the gym, and who referred them if anyone did?
          </FieldLabel>
          <Input id="f-long" />
          <FieldDescription>
            This is shown on the member's record and used in the monthly referral report, which
            counts every member who joined because someone already training here told them about the
            classes, the coaches or the open gym hours.
          </FieldDescription>
        </Field>
      </div>
    ),
  },
});
