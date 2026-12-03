import { Tick } from "@composable-os/ui/components/tick";
import { useState } from "react";
import { definePart } from "../../src/define.ts";

function Toggle({ initial = false }: { initial?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <Tick checked={checked} onCheckedChange={setChecked} label="Check in Jess Tan" />;
}

export default definePart({
  name: "Tick",
  source: "packages/ui/src/components/tick.tsx",
  category: "Day's work",
  scenarios: {
    "Not ticked, then pressed": {
      render: () => (
        <div className="flex items-center gap-4 p-4">
          <Toggle />
          <Toggle initial />
        </div>
      ),
      note: "Press either: the same tap takes it back.",
    },
    "Ticked and not": () => (
      <div className="flex items-center gap-4 p-4">
        <Tick checked={false} onCheckedChange={() => {}} label="Check in Sam Okafor" />
        <Tick checked onCheckedChange={() => {}} label="Check in Jess Tan" />
      </div>
    ),
    "Being saved": () => (
      <div className="flex items-center gap-4 p-4">
        <Tick checked busy onCheckedChange={() => {}} label="Check in Jess Tan" />
        <Tick checked={false} busy onCheckedChange={() => {}} label="Check in Sam Okafor" />
      </div>
    ),
    Disabled: () => (
      <div className="flex items-center gap-4 p-4">
        <Tick checked disabled onCheckedChange={() => {}} label="Check in Jess Tan" />
        <Tick checked={false} disabled onCheckedChange={() => {}} label="Check in Sam Okafor" />
      </div>
    ),
  },
});
