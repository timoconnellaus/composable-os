// The plan editor's own small parts (stages 151 and 161): a sentence with a choice in it, and choices
// to press.
import { CheckIcon } from "lucide-react";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

export type Choice = { value: string; label: string };

/** A sentence with a choice in it, from its choices and the one held. */
export function Sentence({
  before,
  after,
  choices,
  value,
  invalid,
  onPick,
}: {
  before: string;
  after?: string;
  choices: readonly Choice[];
  value: string;
  /** Nothing usable is chosen: the message is under it. */
  invalid?: boolean;
  onPick: (value: string) => void;
}) {
  return (
    <SettingSentence
      control="pick"
      before={before}
      hasAfter={after !== undefined}
      after={after ?? ""}
      value={choices.find((c) => c.value === value)?.label ?? value}
      selectTriggerProps={{
        value,
        onValueChange: onPick,
        ...(invalid ? { "aria-invalid": true } : {}),
      }}
      selectTriggerChildren={choices.map((c) => (
        <SelectItem key={c.value} value={c.value}>
          {c.label}
        </SelectItem>
      ))}
    />
  );
}

/** Choices to press, any number of them, each with a tick when it is chosen. */
export function Chips({
  label,
  choices,
  value,
  onChange,
}: {
  label: string;
  choices: readonly Choice[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <ToggleGroup
      type="multiple"
      variant="outline"
      spacing={2}
      className="flex-wrap"
      aria-label={label}
      value={value}
      onValueChange={onChange}
    >
      {choices.map((c) => (
        <ToggleGroupItem key={c.value} value={c.value} className="rounded-full px-3.5">
          {value.includes(c.value) ? <CheckIcon /> : null}
          {c.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
