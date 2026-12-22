import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../../blocks/ui-sheet/sheet.tsx";

export const width = 640;
// The picture is the sheet, open.
export const click = { role: "button", name: "Filters" };

export default function Preview() {
  return (
    <div className="grid h-120 content-start">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline" className="w-fit">
            Filters
          </Button>
        </SheetTrigger>
        {/* In the picture, not at the edge of the window it is taken in. */}
        <SheetContent className="right-auto left-64 h-120 w-96">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Classes this week</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <p className="text-sm">Coach: Tess Walker</p>
            <p className="text-sm">Room: Studio 1</p>
          </SheetBody>
          <SheetFooter>
            <Button>Apply</Button>
            <Button variant="outline">Clear</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
