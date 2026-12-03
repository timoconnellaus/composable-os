import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@composable-os/ui/components/popover";
import type { ReactNode } from "react";
import { definePart } from "../../src/define.ts";

function Open({ edge, children }: { edge: "start" | "end"; children: ReactNode }) {
  return (
    <div className={edge === "end" ? "flex justify-end p-2" : "p-2"}>
      <Popover open modal={false}>
        <PopoverTrigger asChild>
          <Button variant="outline">Set capacity</Button>
        </PopoverTrigger>
        <PopoverContent align={edge}>{children}</PopoverContent>
      </Popover>
    </div>
  );
}

const Body = () => (
  <>
    <PopoverHeader>
      <PopoverTitle>Class capacity</PopoverTitle>
      <PopoverDescription>How many members can book this class.</PopoverDescription>
    </PopoverHeader>
    <Field className="mt-3">
      <FieldLabel htmlFor="capacity">Places</FieldLabel>
      <Input id="capacity" type="number" defaultValue={16} />
    </Field>
  </>
);

export default definePart({
  name: "Popover",
  source: "packages/ui/src/components/popover.tsx",
  category: "Overlays",
  scenarios: {
    "Near the left edge": {
      height: 400,
      render: () => (
        <Open edge="start">
          <Body />
        </Open>
      ),
    },
    "Near the right edge": {
      height: 400,
      note: "fixed 288px wide: does it fit at 320?",
      render: () => (
        <Open edge="end">
          <Body />
        </Open>
      ),
    },
    "Long content": {
      height: 600,
      render: () => (
        <Open edge="start">
          <PopoverHeader>
            <PopoverTitle>
              Who can book Saturday's Olympic lifting workshop with Coach Bartholomew
            </PopoverTitle>
            <PopoverDescription>
              Members on the Unlimited or Strength plans can book. Members on a class pack use two
              credits. Casual visitors pay at the door. Anyone who hasn't done the induction is
              asked to book that first, and the waitlist opens once all sixteen places are taken.
            </PopoverDescription>
          </PopoverHeader>
          <p className="mt-3 text-sm break-all">
            https://book.example-gym.com.au/classes/olympic-lifting-workshop-saturday
          </p>
        </Open>
      ),
    },
  },
});
