// The parts checks' drawing of ScrollBar: the bar of a scroll area whose content runs past it, half of it in view (stage 95).
import { ScrollArea } from "@composable-os/ui/components/scroll-area";

export default function ScrollBarPreview({
  values,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  if (values.orientation === "horizontal")
    return (
      <ScrollArea orientation="horizontal" type="always" className="w-96">
        {/* The thumb 180 of the track's 384, as the design's. */}
        <div className="h-4 w-[816px]" />
      </ScrollArea>
    );
  return (
    <ScrollArea type="always" className="h-60 w-4">
      <div className="h-[480px]" />
    </ScrollArea>
  );
}
