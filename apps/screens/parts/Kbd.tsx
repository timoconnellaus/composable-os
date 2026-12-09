// The parts checks' drawing of Kbd (stage 95): in a tooltip for context=tooltip, where it takes the tooltip's colours.
import { Kbd } from "@composable-os/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@composable-os/ui/components/tooltip";

export default function KbdPreview({ values, texts }: { values: Record<string, string>; texts: Record<string, string> }) {
  const key = <Kbd>{texts.label ?? "K"}</Kbd>;
  if (values.context !== "tooltip") return key;
  return (
    <TooltipProvider>
      <Tooltip open>
        <TooltipTrigger />
        <TooltipContent>{key}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
