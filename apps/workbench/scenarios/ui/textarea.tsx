import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Textarea } from "@composable-os/ui/components/textarea";
import { definePart } from "../../src/define.ts";

const NOTE =
  "Jordan came in for a trial class in January and signed up for the unlimited membership the same week. Has a history of a lower-back injury from a car accident in 2021, cleared by a physio to train but asked us to keep deadlifts light and to offer the trap-bar version where we can. Prefers the 6:30 am classes on weekdays and the open gym on Saturday mornings. Has asked twice about the nutrition workshop, so let them know when the next one is on. ";

export default definePart({
  name: "Textarea",
  source: "packages/ui/src/components/textarea.tsx",
  category: "Form controls",
  scenarios: {
    Empty: () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="t-empty">Notes for the coach</FieldLabel>
          <Textarea id="t-empty" placeholder="Injuries, goals, anything the coach should know" />
        </Field>
      </div>
    ),
    "2,000 characters": {
      note: "it grows without a limit: the page under it is pushed down",
      render: () => (
        <div className="p-4">
          <Field>
            <FieldLabel htmlFor="t-long">Notes</FieldLabel>
            <Textarea id="t-long" defaultValue={NOTE.repeat(4).slice(0, 2000)} />
            <FieldDescription>Only staff see these.</FieldDescription>
          </Field>
        </div>
      ),
    },
    Invalid: () => (
      <div className="p-4">
        <Field data-invalid="true">
          <FieldLabel htmlFor="t-bad">Reason for the refund</FieldLabel>
          <Textarea id="t-bad" aria-invalid defaultValue="sick" />
          <FieldError>Say why in a sentence or two; the owner reads these.</FieldError>
        </Field>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <Field data-disabled="true">
          <FieldLabel htmlFor="t-dis">Cancellation note</FieldLabel>
          <Textarea id="t-dis" disabled defaultValue="Moved interstate." />
        </Field>
      </div>
    ),
  },
});
