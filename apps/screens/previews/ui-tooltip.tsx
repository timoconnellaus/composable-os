import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../../../blocks/ui-tooltip/tooltip.tsx";

export const width = 320;

export default function Preview() {
  return (
    <div className="grid h-24 place-items-center">
      <TooltipProvider>
        <Tooltip open>
          <TooltipTrigger asChild>
            <Button variant="outline">Timetable</Button>
          </TooltipTrigger>
          <TooltipContent>This week's classes</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
