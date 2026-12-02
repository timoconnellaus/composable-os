import { ScrollArea, ScrollBar } from "@composable-os/ui/components/scroll-area";
import { Separator } from "@composable-os/ui/components/separator";
import { Fragment } from "react";
import { definePart } from "../../src/define.ts";

const MEMBERS = Array.from({ length: 40 }, (_, i) => `Member ${1040 + i}`);
const CLASSES = [
  "Strength",
  "Mobility",
  "Bodyweight",
  "Olympic lifting",
  "Open gym",
  "Kids",
  "Boxing",
  "Yoga",
];

export default definePart({
  name: "ScrollArea",
  source: "packages/ui/src/components/scroll-area.tsx",
  category: "Layout and data",
  scenarios: {
    "Vertical list": () => (
      <div className="p-4">
        <ScrollArea className="h-72 w-56 rounded-md border">
          <div className="p-4 text-sm">
            {MEMBERS.map((name, i) => (
              <Fragment key={name}>
                {i > 0 ? <Separator className="my-2" /> : null}
                <div>{name}</div>
              </Fragment>
            ))}
          </div>
        </ScrollArea>
      </div>
    ),
    Horizontal: () => (
      <div className="p-4">
        <ScrollArea className="w-full max-w-md rounded-md border whitespace-nowrap">
          <div className="flex gap-3 p-4">
            {CLASSES.map((name) => (
              <div key={name} className="w-36 shrink-0 rounded-md border p-3 text-sm">
                {name}
              </div>
            ))}
          </div>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>
    ),
  },
});
