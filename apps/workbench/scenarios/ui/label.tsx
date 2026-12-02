import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { definePart } from "../../src/define.ts";

// Label is drawn through FieldLabel, as screens use it: the lint check refuses a bare one.
export default definePart({
  name: "Label",
  source: "packages/ui/src/components/label.tsx",
  category: "Form controls",
  scenarios: {
    "With an input": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="l-input">Class name</FieldLabel>
          <Input id="l-input" defaultValue="Barbell club" />
        </Field>
      </div>
    ),
    "Beside a disabled checkbox": {
      note: "the label dims with its control",
      render: () => (
        <div className="p-4">
          <Field orientation="horizontal" data-disabled="true">
            <Checkbox id="l-dis" disabled />
            <FieldLabel htmlFor="l-dis">Charge a no-show fee</FieldLabel>
          </Field>
        </div>
      ),
    },
    "Long label": () => (
      <div className="p-4">
        <Field>
          <FieldLabel htmlFor="l-long">
            The name members see on the timetable, in their booking confirmation and on the wall TV
          </FieldLabel>
          <Input id="l-long" />
        </Field>
      </div>
    ),
  },
});
