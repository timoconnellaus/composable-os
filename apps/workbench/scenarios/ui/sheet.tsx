import { Button } from "@composable-os/ui/components/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { definePart } from "../../src/define.ts";

type Side = "top" | "right" | "bottom" | "left";

function OpenSheet({ side, rows = 3 }: { side: Side; rows?: number }) {
  return (
    <Sheet open>
      <SheetContent side={side}>
        <SheetHeader>
          <SheetTitle>Filter bookings</SheetTitle>
          <SheetDescription>Show the bookings for one coach, class or week.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 px-4 text-sm">
          {Array.from({ length: rows }, (_, i) => `booking-${i}`).map((key, i) => (
            <p key={key}>
              Booking {i + 1}: Strength and conditioning, {6 + (i % 12)}:00, with Coach Priya.
              Booked by member number {1040 + i}.
            </p>
          ))}
        </div>
        <SheetFooter>
          <Button>Show bookings</Button>
          <SheetClose asChild>
            <Button variant="outline">Cancel</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export default definePart({
  name: "Sheet",
  source: "packages/ui/src/components/sheet.tsx",
  category: "Overlays",
  scenarios: {
    Right: { height: 700, render: () => <OpenSheet side="right" /> },
    Left: { height: 700, render: () => <OpenSheet side="left" /> },
    Top: { height: 700, render: () => <OpenSheet side="top" /> },
    Bottom: { height: 700, render: () => <OpenSheet side="bottom" /> },
    "Bottom, long content": {
      height: 700,
      note: "no max height: does it run off the top?",
      render: () => <OpenSheet side="bottom" rows={30} />,
    },
    "Right, long content": {
      height: 700,
      render: () => <OpenSheet side="right" rows={30} />,
    },
  },
});
