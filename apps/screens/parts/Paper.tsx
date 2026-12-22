// The parts checks' preview of Paper (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Paper, PaperHead, PaperText } from "../../../packages/ui/src/components/paper.tsx";

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <Paper
      content={
        <>
          <PaperHead
            className="self-stretch"
            from="Marsh Plumbing & Gas"
            fromLines={
              "ABN 51 824 753 556 · Licence 284719C\nUnit 4, 14 Sydenham Road, Marrickville NSW 2204\n02 9555 0142"
            }
            title="Tax invoice"
            number="INV-1042 · 8 December 2026"
          />
          <PaperText
            className="self-stretch"
            text="The garden tap was dripping at the spindle. Dale replaced the washer and reseated the tap. Tested for 10 minutes with no leak."
          />
        </>
      }
    />
  );
}
