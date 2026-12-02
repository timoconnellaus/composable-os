import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "../../../blocks/ui-popover/popover.tsx";

export const width = 480;
export const click = { role: "button", name: "Opening hours" };

export default function Preview() {
  return (
    <div className="grid h-56 content-start">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-fit">
            Opening hours
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverHeader>
            <PopoverTitle>Opening hours</PopoverTitle>
            <PopoverDescription>Weekdays 6 am to 8 pm, weekends 7 am to 1 pm.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>
    </div>
  );
}
