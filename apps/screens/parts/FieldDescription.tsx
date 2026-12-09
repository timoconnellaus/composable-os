// The parts checks' drawing of FieldDescription, with its design's words (stage 95).
import { FieldDescription } from "@composable-os/ui/components/field";

export default function FieldDescriptionPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return <FieldDescription>{texts.description}</FieldDescription>;
}
