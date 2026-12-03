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

export default function Preview() {
  return (
    <div className="grid min-h-44 content-start justify-items-start">
      <Popover open>
        <PopoverTrigger asChild>
          <Button variant="outline">Move to another day</Button>
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverHeader>
            <PopoverTitle>Move the class</PopoverTitle>
            <PopoverDescription>Everyone booked is told the new day.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>
    </div>
  );
}
