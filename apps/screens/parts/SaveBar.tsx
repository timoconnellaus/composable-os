// The parts check's preview of SaveBar (design/tools/parts-a11y.mjs): the bar
// as an edited form shows it, with what its design holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { SaveBar } from "../../../packages/ui/src/components/page-layout.tsx";

export default function Preview(_: { values: Record<string, string> }) {
  return (
    <SaveBar dirty>
      <Button variant="ghost">Cancel</Button>
      <Button>Save</Button>
    </SaveBar>
  );
}
