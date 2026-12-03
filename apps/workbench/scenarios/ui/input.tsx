import { Field, FieldError, FieldGroup, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Input",
  source: "packages/ui/src/components/input.tsx",
  category: "Form controls",
  scenarios: {
    "Empty with a placeholder": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="i-search">Find a member</FieldLabel>
          <Input id="i-search" type="search" placeholder="Name, email or phone" />
        </Field>
      </div>
    ),
    Invalid: () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="i-bad">Mobile</FieldLabel>
          <Input id="i-bad" type="tel" aria-invalid defaultValue="04123" />
          <FieldError>Enter a full mobile number, like 0412 345 678.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Field data-disabled="true">
          <FieldLabel htmlFor="i-dis">Member number</FieldLabel>
          <Input id="i-dis" disabled defaultValue="GM-004182" />
        </Field>
      </div>
    ),
    "Read-only": {
      note: "there is no read-only look: does it read as something you can't change?",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="i-ro">Joined</FieldLabel>
            <Input id="i-ro" readOnly defaultValue="14 January 2025" />
          </Field>
        </div>
      ),
    },
    "Date, time and number": {
      note: "the date and time pickers' own icons in dark mode",
      render: () => (
        <div className="p-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="i-date">Class date</FieldLabel>
              <Input id="i-date" type="date" defaultValue="2026-03-02" />
            </Field>
            <Field>
              <FieldLabel htmlFor="i-time">Starts at</FieldLabel>
              <Input id="i-time" type="time" defaultValue="06:30" />
            </Field>
            <Field>
              <FieldLabel htmlFor="i-dt">Booking opens</FieldLabel>
              <Input id="i-dt" type="datetime-local" defaultValue="2026-02-23T09:00" />
            </Field>
            <Field>
              <FieldLabel htmlFor="i-num">Spots</FieldLabel>
              <Input id="i-num" type="number" defaultValue={16} min={1} max={60} />
            </Field>
            <Field>
              <FieldLabel htmlFor="i-file">Waiver</FieldLabel>
              <Input id="i-file" type="file" />
            </Field>
          </FieldGroup>
        </div>
      ),
    },
    "Long value": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="i-long">Address</FieldLabel>
          <Input
            id="i-long"
            defaultValue="Unit 14, Level 3, 221–229 Crown Street, Wollongong NSW 2500, Australia (enter via the laneway)"
          />
        </Field>
      </div>
    ),
  },
});
