import { DateInput } from "@composable-os/ui/components/date-input";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { type ComponentProps, useState } from "react";
import { definePart } from "../../src/define.ts";

/** A date field that shows its own problem, as a screen would. */
function Checked({
  id,
  label,
  description,
  ...props
}: { id: string; label: string; description?: string } & ComponentProps<typeof DateInput>) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Field data-invalid={problem ? "true" : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <DateInput id={id} onProblem={setProblem} {...props} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      <FieldError>{problem}</FieldError>
    </Field>
  );
}

export default definePart({
  name: "DateInput",
  source: "packages/ui/src/components/date-input.tsx",
  category: "Form controls",
  scenarios: {
    "Empty with a placeholder": {
      note: "type a date (2/3, 10 mar, 2026-03-10) and leave the field, or open the calendar",
      render: () => (
        <div className="p-4">
          <Checked id="d-empty" label="Start date" placeholder="Type or choose a date" />
        </div>
      ),
    },
    Filled: () => (
      <div className="p-4">
        <FieldGroup>
          <Checked id="d-filled" label="Class date" defaultValue="2026-03-02" />
          <Checked id="d-next" label="Membership renews" defaultValue="2026-04-14" />
        </FieldGroup>
      </div>
    ),
    "Invalid with an error": () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="d-bad">Last day</FieldLabel>
          <DateInput id="d-bad" aria-invalid defaultValue="2026-02-27" />
          <FieldError>The last day can't be before the first day, 2 Mar 2026.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Field data-disabled="true">
          <FieldLabel htmlFor="d-dis">Joined</FieldLabel>
          <DateInput id="d-dis" disabled defaultValue="2025-01-14" />
        </Field>
      </div>
    ),
    "Read-only": {
      note: "no calendar button: there is nothing to choose",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="d-ro">Joined</FieldLabel>
            <DateInput id="d-ro" readOnly defaultValue="2025-01-14" />
          </Field>
        </div>
      ),
    },
    "Calendar open": {
      note: "today (Mon 2 Mar) marked, the chosen day filled; arrows, Page Up and Down move",
      height: 560,
      render: () => (
        <div className="p-4">
          <Checked id="d-open" label="Class date" defaultValue="2026-03-12" defaultOpen />
        </div>
      ),
    },
    "Calendar open with nothing chosen": {
      height: 560,
      render: () => (
        <div className="p-4">
          <Checked id="d-open-empty" label="Start date" defaultOpen />
        </div>
      ),
    },
    "Between a first and a last day": {
      note: "only 2 to 20 March can be chosen: the other days are struck through, and the months either side can't be reached",
      height: 560,
      render: () => (
        <div className="p-4">
          <Checked
            id="d-range"
            label="Trial class"
            description="Within the two weeks of the trial."
            defaultValue="2026-03-10"
            min="2026-03-02"
            max="2026-03-20"
            defaultOpen
          />
        </div>
      ),
    },
    "Weeks from Sunday, long wording": {
      note: "the business starts its week on Sunday, and writes dates in full",
      height: 560,
      render: () => (
        <div className="p-4">
          <Checked
            id="d-long"
            label="First class of the new term, after the school holidays"
            defaultValue="2026-09-30"
            weekStartsOn={0}
            format={{ weekday: "long", month: "long" }}
            defaultOpen
          />
        </div>
      ),
    },
  },
});
