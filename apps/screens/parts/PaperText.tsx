// The parts checks' preview of PaperText (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { PaperText } from "../../../packages/ui/src/components/paper.tsx";

type Kind = "body" | "heading" | "muted";

const WORDS: Record<Kind, string> = {
  body: "The garden tap was dripping at the spindle. Dale replaced the washer and reseated the tap. Tested for 10 minutes with no leak.",
  heading: "What we did",
  muted: "Payment within 14 days. BSB 062 000, account 1234 5678, quoting INV-1042.",
};

export default function Preview({ values }: { values: Record<string, string> }) {
  const kind = values.kind as Kind;
  return <PaperText kind={kind} text={WORDS[kind]} />;
}
