import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../../../blocks/ui-popover/popover.tsx";

export const width = 360;
// The picture is the popover, open.
export const click = { role: "button", name: "Opening hours" };

export default function Preview() {
  return (
    <div className="grid h-56 content-start p-4">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-fit">
            Opening hours
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverHeader>
            <PopoverTitle>Opening hours</PopoverTitle>
            <PopoverDescription>Monday to Saturday, 5:30 am to 8:30 pm.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>
    </div>
  );
}
