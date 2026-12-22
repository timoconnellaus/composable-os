// The parts checks' drawing of FieldError, with its design's words (stage 95).
import { FieldError } from "@composable-os/ui/components/field";

export default function FieldErrorPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return <FieldError>{texts.error}</FieldError>;
}
