// The parts checks' drawing of KbdGroup, as its code link's template draws it (stage 95).
import { Kbd, KbdGroup } from "@composable-os/ui/components/kbd";

export default function KbdGroupPreview(_: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <KbdGroup>
      <Kbd>Ctrl</Kbd>
      <Kbd>K</Kbd>
    </KbdGroup>
  );
}
