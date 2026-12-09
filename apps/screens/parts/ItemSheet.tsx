// The parts checks' preview of ItemSheet (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { ItemSheet } from "../../../packages/ui/src/components/item-sheet.tsx";

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <ItemSheet
      open
      // The design draws the sheet in a window 720 high.
      className="md:h-180"
      title="Text Amy Tran for a time"
      description="3/41 Wardell Road, Dulwich Hill · Toilet cistern runs constantly"
      footer={
        <>
          <Button>Apply</Button>
          <Button variant="outline">Clear</Button>
        </>
      }
    />
  );
}
