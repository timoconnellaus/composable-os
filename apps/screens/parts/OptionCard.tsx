// The parts checks' preview of OptionCard (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { OptionCard } from "../../../packages/ui/src/components/option-card.tsx";
import { RadioGroup } from "../../../packages/ui/src/components/radio-group.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  const card = (
    <OptionCard
      control={values.control as "radio" | "check"}
      kind={values.kind as "open" | "chosen" | "blocked"}
      value="priya-shah"
      title="Priya Shah, Van 3"
      line="Free then. 12 min from home, her first visit of the day."
      value="…"
    />
  );
  // A radio sits in its group, which holds what is chosen.
  if (values.control !== "radio") return card;
  return (
    <RadioGroup className="contents" value={values.kind === "chosen" ? "priya-shah" : ""}>
      {card}
    </RadioGroup>
  );
}
