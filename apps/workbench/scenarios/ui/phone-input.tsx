import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { PhoneInput } from "@composable-os/ui/components/phone-input";
import { type ComponentProps, useState } from "react";
import { definePart } from "../../src/define.ts";

/** A phone field that shows its own problem and the number it holds, as a screen would. */
function Checked({
  id,
  label,
  show = false,
  ...props
}: { id: string; label: string; show?: boolean } & ComponentProps<typeof PhoneInput>) {
  const [problem, setProblem] = useState<string | null>(null);
  const [value, setValue] = useState(props.defaultValue ?? "");
  return (
    <Field data-invalid={problem ? "true" : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <PhoneInput id={id} onProblem={setProblem} onValueChange={setValue} {...props} />
      {show ? <FieldDescription>Saved as {value || "nothing"}</FieldDescription> : null}
      <FieldError>{problem}</FieldError>
    </Field>
  );
}

export default definePart({
  name: "PhoneInput",
  source: "packages/ui/src/components/phone-input.tsx",
  category: "Form controls",
  scenarios: {
    Empty: {
      note: "type 0412345678, or paste +64 21 123 4567: the country follows",
      render: () => (
        <div className="p-4">
          <Checked id="p-empty" label="Mobile" placeholder="0412 345 678" show />
        </div>
      ),
    },
    Filled: () => (
      <div className="p-4">
        <Checked id="p-filled" label="Mobile" defaultValue="+61412345678" show />
      </div>
    ),
    "Each country's grouping": {
      note: "Australia's landline and 1300, New Zealand, the UK and the US, as each country says them",
      render: () => (
        <div className="p-4">
          <FieldGroup>
            <Checked id="p-au-land" label="Office" defaultValue="+61298765432" />
            <Checked id="p-au-1300" label="Bookings line" defaultValue="+611300123456" />
            <Checked id="p-nz" label="New Zealand mobile" defaultValue="+64211234567" />
            <Checked id="p-gb" label="UK mobile" defaultValue="+447123456789" />
            <Checked id="p-us" label="US number" defaultValue="+14155550123" country="US" />
          </FieldGroup>
        </div>
      ),
    },
    "A country we don't group": {
      note: "France: shown as stored, with no grouping of ours",
      render: () => (
        <div className="p-4">
          <Checked id="p-fr" label="Mobile" defaultValue="+33612345678" show />
        </div>
      ),
    },
    "Invalid with an error": () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="p-bad">Mobile</FieldLabel>
          <PhoneInput id="p-bad" aria-invalid defaultValue="+614123" />
          <FieldError>Enter the whole number, with its area code.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Field data-disabled="true">
          <FieldLabel htmlFor="p-dis">Mobile</FieldLabel>
          <PhoneInput id="p-dis" disabled defaultValue="+61412345678" />
        </Field>
      </div>
    ),
    "Read-only": {
      note: "the country code is plain text: nothing to choose",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="p-ro">Emergency contact</FieldLabel>
            <PhoneInput id="p-ro" readOnly defaultValue="+61412345678" />
          </Field>
        </div>
      ),
    },
    "Country list open": {
      note: "countries by name, in the screen's language, with their codes",
      height: 420,
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="p-open">Mobile</FieldLabel>
            <PhoneInput id="p-open" defaultValue="+61412345678" defaultListOpen />
          </Field>
        </div>
      ),
    },
    "Long number": {
      note: "more digits than an Australian number has: shown, and flagged on leaving",
      render: () => (
        <div className="p-4">
          <Checked id="p-long" label="Mobile" defaultValue="+6141234567890123" show />
        </div>
      ),
    },
  },
});
