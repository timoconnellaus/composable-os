// The parts checks' drawing of Label: it dims with the group it labels (data-disabled on the group), having no disabled of its own (stage 95).
import { Label } from "@composable-os/ui/components/label";

export default function LabelPreview({ values }: { values: Record<string, string> }) {
  return (
    <div className="group" data-disabled={values.disabled === "true"}>
      <Label>Class name</Label>
    </div>
  );
}
