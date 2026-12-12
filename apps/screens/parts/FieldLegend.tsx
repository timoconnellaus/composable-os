// The parts checks' drawing of FieldLegend, in its fieldset as a legend sits (stage 95).
import { FieldLegend, FieldSet } from "@composable-os/ui/components/field";

export default function FieldLegendPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <FieldSet>
      <FieldLegend variant={values.variant === "label" ? "label" : "legend"}>
        {texts.legend}
      </FieldLegend>
    </FieldSet>
  );
}
