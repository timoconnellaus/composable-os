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

export const width = 640;
export const click = { role: "button", name: "Filters" };

export default function Preview() {
  return (
    <div className="grid h-96 content-start">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline" className="w-fit">
            Filters
          </Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Show only the classes that match.</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button>Show classes</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
