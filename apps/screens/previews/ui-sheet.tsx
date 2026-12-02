import { Button } from "../../../blocks/ui-button/button.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../../blocks/ui-sheet/sheet.tsx";

export const width = 720;
export const click = { role: "button", name: "Class details" };

export default function Preview() {
  return (
    <div className="h-96">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline">Class details</Button>
        </SheetTrigger>
        {/* At the right of the picture, not of the window it is taken in. */}
        <SheetContent className="right-auto left-[336px] h-[432px]">
          <SheetHeader>
            <SheetTitle>Morning HIIT</SheetTitle>
            <SheetDescription>Monday 6:00 am with Jordan Lee. 5 places left.</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button>Book</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
