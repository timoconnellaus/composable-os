// The parts checks' drawing of EmptyMedia (stage 95): the design's inbox mark, bare or on its tile.
import { EmptyMedia } from "@composable-os/ui/components/empty";
import { InboxIcon } from "lucide-react";

export default function EmptyMediaPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <EmptyMedia variant={values.variant === "icon" ? "icon" : "default"}>
      <InboxIcon className={values.variant === "icon" ? undefined : "size-6"} />
    </EmptyMedia>
  );
}
