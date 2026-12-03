import { EmailInput } from "@composable-os/ui/components/email-input";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { type ComponentProps, useState } from "react";
import { definePart } from "../../src/define.ts";

/** An email field that shows its own problem, as a screen would. */
function Checked({
  id,
  label,
  description,
  ...props
}: { id: string; label: string; description?: string } & ComponentProps<typeof EmailInput>) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Field data-invalid={problem ? "true" : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <EmailInput id={id} onProblem={setProblem} {...props} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError>{problem}</FieldError>
    </Field>
  );
}

export default definePart({
  name: "EmailInput",
  source: "packages/ui/src/components/email-input.tsx",
  category: "Form controls",
  scenarios: {
    Empty: {
      note: "type jordan@ and leave the field; or jordan@gmial.com",
      render: () => (
        <div className="p-4">
          <Checked id="e-empty" label="Email" placeholder="name@example.com" />
        </div>
      ),
    },
    Filled: () => (
      <div className="p-4">
        <Checked
          id="e-filled"
          label="Email"
          defaultValue="jordan.ellis@gmail.com"
          description="We send booking confirmations here."
        />
      </div>
    ),
    "Invalid with an error": {
      note: "checked at once: an address the field starts with is checked straight away",
      render: () => (
        <div className="p-4">
          <Checked id="e-bad" label="Email" defaultValue="jordan.ellis@" />
        </div>
      ),
    },
    "A slip in the domain": {
      note: "the hint fixes the address in one tap",
      render: () => (
        <div className="p-4">
          <Checked id="e-typo" label="Email" defaultValue="jordan.ellis@gmial.com" />
        </div>
      ),
    },
    "A domain with no ending": {
      render: () => (
        <div className="p-4">
          <Checked id="e-noend" label="Email" defaultValue="sam@hotmail" />
        </div>
      ),
    },
    Disabled: () => (
      <div className="p-4">
        <Field data-disabled="true">
          <FieldLabel htmlFor="e-dis">Email</FieldLabel>
          <EmailInput id="e-dis" disabled defaultValue="jordan.ellis@gmail.com" />
        </Field>
      </div>
    ),
    "Read-only": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="e-ro">Sign-in email</FieldLabel>
          <EmailInput id="e-ro" readOnly defaultValue="jordan.ellis@gmail.com" />
        </Field>
      </div>
    ),
    "Long address": () => (
      <div className="p-4">
        <Checked
          id="e-long"
          label="Billing email"
          defaultValue="accounts.payable.department+membership-invoices@wollongong-community-fitness-cooperative.org.au"
        />
      </div>
    ),
    "Long address with a slip": {
      note: "the hint wraps rather than running off the side",
      render: () => (
        <div className="p-4">
          <Checked
            id="e-long-typo"
            label="Billing email"
            defaultValue="accounts.payable.department+membership-invoices@outlok.com.au"
          />
        </div>
      ),
    },
  },
});
