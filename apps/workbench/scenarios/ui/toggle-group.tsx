import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon, BoldIcon, ItalicIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const SEVEN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default definePart({
  name: "ToggleGroup",
  source: "packages/ui/src/components/toggle-group.tsx",
  category: "Form controls",
  scenarios: {
    "3 items": () => (
      <div className="flex flex-col gap-3 p-4">
        <ToggleGroup type="single" defaultValue="week" variant="outline" aria-label="Range">
          <ToggleGroupItem value="day">Day</ToggleGroupItem>
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" defaultValue="left" aria-label="Align">
          <ToggleGroupItem value="left" aria-label="Left">
            <AlignLeftIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="center" aria-label="Centre">
            <AlignCenterIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="right" aria-label="Right">
            <AlignRightIcon />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    ),
    "7 items": {
      note: "items don't shrink or wrap: look at 320 and 390",
      render: () => (
        <div className="flex flex-col gap-3 p-4">
          <ToggleGroup
            type="multiple"
            defaultValue={["Monday", "Thursday"]}
            variant="outline"
            aria-label="Days"
          >
            {SEVEN.map((d) => (
              <ToggleGroupItem key={d} value={d}>
                {d}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type="multiple"
            defaultValue={["Tuesday"]}
            variant="outline"
            spacing={1}
            aria-label="Days, spaced"
          >
            {SEVEN.map((d) => (
              <ToggleGroupItem key={d} value={d}>
                {d}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ),
    },
    Disabled: () => (
      <div className="flex flex-col gap-3 p-4">
        <ToggleGroup
          type="single"
          defaultValue="week"
          variant="outline"
          disabled
          aria-label="Range"
        >
          <ToggleGroupItem value="day">Day</ToggleGroupItem>
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" defaultValue={["bold"]} aria-label="Style">
          <ToggleGroupItem value="bold" aria-label="Bold">
            <BoldIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="italic" aria-label="Italic" disabled>
            <ItalicIcon />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    ),
    Sizes: () => (
      <div className="flex flex-col gap-3 p-4">
        {(["sm", "default", "lg"] as const).map((size) => (
          <ToggleGroup
            key={size}
            type="single"
            defaultValue="all"
            variant="outline"
            size={size}
            aria-label={`Status, ${size}`}
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="active">Active</ToggleGroupItem>
            <ToggleGroupItem value="paused">Paused</ToggleGroupItem>
          </ToggleGroup>
        ))}
      </div>
    ),
  },
});
