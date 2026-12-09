// The parts checks' drawing of Kbd (stage 95): in a tooltip for context=tooltip, where it takes the tooltip's colours.
import { Kbd } from "@composable-os/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@composable-os/ui/components/tooltip";

export default function KbdPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const key = <Kbd>{texts.label ?? "K"}</Kbd>;
  if (values.context !== "tooltip") return key;
  return (
    <TooltipProvider>
      {/* Room above the mark for the tooltip it opens. */}
      <div className="flex size-32 items-center justify-center">
        <Tooltip open>
          <TooltipTrigger className="size-4" aria-label="Search" />
          <TooltipContent>{key}</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
