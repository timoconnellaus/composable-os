import { Button } from "@composable-os/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@composable-os/ui/components/tooltip";
import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { definePart } from "../../src/define.ts";

function Open({
  side,
  children,
}: {
  side: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <TooltipProvider>
      <div className="flex justify-center p-16">
        <Tooltip open>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" aria-label="About credits">
              <InfoIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={side}>{children}</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}

export default definePart({
  name: "Tooltip",
  source: "packages/ui/src/components/tooltip.tsx",
  category: "Overlays",
  scenarios: {
    Top: { height: 240, render: () => <Open side="top">Credits left this month</Open> },
    Right: { height: 240, render: () => <Open side="right">Credits left this month</Open> },
    Bottom: { height: 240, render: () => <Open side="bottom">Credits left this month</Open> },
    Left: { height: 240, render: () => <Open side="left">Credits left this month</Open> },
    "Long text": {
      height: 300,
      note: "hover and focus only: never shown on touch",
      render: () => (
        <Open side="bottom">
          A credit is used each time a member books a class. Unused credits roll over for one month,
          then expire on the first day of the following month unless the member's plan says
          otherwise.
        </Open>
      ),
    },
  },
});
