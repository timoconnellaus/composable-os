// The parts checks' drawing of ScrollArea, as its code link's template draws it: a list longer than its area, or cards wider than it (stage 95).
import { ScrollArea } from "@composable-os/ui/components/scroll-area";
import { Separator } from "@composable-os/ui/components/separator";
import { Fragment } from "react";

const CLASSES = [
  "Morning HIIT",
  "Lunchtime mobility",
  "Evening strength",
  "Handstand foundations",
  "Line and shoulder push",
  "Open gym",
  "Kids gymnastics",
  "Stretch and recover",
  "Saturday bootcamp",
];
const CARDS = [
  "Morning HIIT",
  "Lunchtime mobility",
  "Evening strength",
  "Open gym",
  "Saturday bootcamp",
];

export default function ScrollAreaPreview({ values }: { values: Record<string, string> }) {
  if (values.orientation === "horizontal") {
    return (
      <ScrollArea orientation="horizontal" type="always" className="h-[116px] w-96">
        <div className="flex w-max gap-4 p-4">
          {CARDS.map((name) => (
            <div key={name} className="h-20 w-[140px] rounded-md bg-muted p-3 text-sm font-medium">
              {name}
            </div>
          ))}
        </div>
      </ScrollArea>
    );
  }
  return (
    <ScrollArea type="always" className="h-60 w-48">
      <div className="flex flex-col gap-2 p-4 text-sm">
        <p className="font-medium">Classes</p>
        {CLASSES.map((name, i) => (
          <Fragment key={name}>
            {i > 0 ? <Separator /> : null}
            <p>{name}</p>
          </Fragment>
        ))}
      </div>
    </ScrollArea>
  );
}
