import { OptionCard } from "../../../blocks/ui-option-card/option-card.tsx";
import { RadioGroup } from "../../../blocks/ui-radio-group/radio-group.tsx";

export const width = 480;

export default function Preview() {
  return (
    <RadioGroup value="sam" aria-label="Crew" className="flex flex-col gap-2">
      <OptionCard
        kind="chosen"
        value="sam"
        title="Sam Example"
        line="Free from 1:30 pm, after a job nearby."
      />
      <OptionCard value="alex" title="Alex Example" line="Free all afternoon." />
      <OptionCard kind="blocked" value="jo" title="Jo Example" line="Away that day." />
    </RadioGroup>
  );
}
