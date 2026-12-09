// The parts checks' drawing of Separator (stage 95): a vertical one between two things in a row 20 high, as it sits.
import { Separator } from "@composable-os/ui/components/separator";

export default function SeparatorPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  if (values.orientation !== "vertical") return <Separator />;
  return (
    <div className="flex h-5">
      <Separator orientation="vertical" />
    </div>
  );
}
