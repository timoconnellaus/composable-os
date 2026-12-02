import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@composable-os/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { definePart } from "../../src/define.ts";

const SEVEN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function Options({
  name,
  options,
  value,
  disabled,
  invalid,
}: {
  name: string;
  options: readonly (string | { label: string; description: string })[];
  value?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  return (
    <RadioGroup defaultValue={value} disabled={disabled}>
      {options.map((option, i) => {
        const id = `${name}-${i}`;
        const label = typeof option === "string" ? option : option.label;
        return (
          <Field key={id} orientation="horizontal" data-disabled={disabled || undefined}>
            <RadioGroupItem id={id} value={label} aria-invalid={invalid || undefined} />
            {typeof option === "string" ? (
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
            ) : (
              <FieldContent>
                <FieldLabel htmlFor={id}>{label}</FieldLabel>
                <FieldDescription>{option.description}</FieldDescription>
              </FieldContent>
            )}
          </Field>
        );
      })}
    </RadioGroup>
  );
}

export default definePart({
  name: "RadioGroup",
  source: "packages/ui/src/components/radio-group.tsx",
  category: "Form controls",
  scenarios: {
    "2 options": () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">Billing</FieldLegend>
          <Options name="r2" options={["Fortnightly", "Monthly"]} value="Fortnightly" />
        </FieldSet>
      </div>
    ),
    "7 options": () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">Week starts on</FieldLegend>
          <Options name="r7" options={SEVEN} value="Monday" />
        </FieldSet>
      </div>
    ),
    Disabled: () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">Billing</FieldLegend>
          <Options name="rd" options={["Fortnightly", "Monthly"]} value="Monthly" disabled />
        </FieldSet>
      </div>
    ),
    Invalid: () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">How should we reach this member?</FieldLegend>
          <Options name="ri" options={["Email", "Text message", "Phone call"]} invalid />
          <FieldError>Choose one.</FieldError>
        </FieldSet>
      </div>
    ),
    "Long labels with descriptions": () => (
      <div className="p-4">
        <FieldSet>
          <FieldLegend variant="label">When a class is full</FieldLegend>
          <Options
            name="rl"
            value="Put the member on the waitlist and offer them the spot automatically when someone cancels"
            options={[
              {
                label:
                  "Put the member on the waitlist and offer them the spot automatically when someone cancels",
                description:
                  "They get a text and have 30 minutes to accept before it goes to the next person.",
              },
              {
                label: "Refuse the booking",
                description: "The member sees “Full” and can choose another class.",
              },
              {
                label: "Let staff overbook by hand",
                description: "Only front-desk staff and coaches can add someone past capacity.",
              },
            ]}
          />
        </FieldSet>
      </div>
    ),
  },
});
