// The parts checks' drawing of Tooltip (stage 95): open on its side of a mark in the middle of the
// page, so that it has room on every side.
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@composable-os/ui/components/tooltip";

type Side = "top" | "right" | "bottom" | "left";

export default function TooltipPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <TooltipProvider>
      <div className="flex size-64 items-center justify-center">
        <Tooltip open>
          <TooltipTrigger className="size-4" aria-label="Add" />
          <TooltipContent side={(values.side ?? "top") as Side}>{texts.label}</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
