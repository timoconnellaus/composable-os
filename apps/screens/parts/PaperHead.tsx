// The parts checks' preview of PaperHead (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { PaperHead } from "../../../packages/ui/src/components/paper.tsx";

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <PaperHead
      from="Marsh Plumbing & Gas"
      fromLines={
        "ABN 51 824 753 556 · Licence 284719C\nUnit 4, 14 Sydenham Road, Marrickville NSW 2204\n02 9555 0142"
      }
      title="Tax invoice"
      number="INV-1042 · 8 December 2026"
    />
  );
}
