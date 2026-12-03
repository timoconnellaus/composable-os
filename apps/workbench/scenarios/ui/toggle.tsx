import { Toggle } from "@composable-os/ui/components/toggle";
import { BookmarkIcon, StarIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const VARIANTS = ["default", "outline"] as const;

export default definePart({
  name: "Toggle",
  source: "packages/ui/src/components/toggle.tsx",
  category: "Form controls",
  scenarios: {
    "Pressed × variant": () => (
      <div className="flex flex-col gap-3 p-4">
        {VARIANTS.map((variant) => (
          <div key={variant} className="flex flex-wrap items-center gap-2">
            <Toggle variant={variant} aria-label="Starred">
              <StarIcon />
            </Toggle>
            <Toggle variant={variant} defaultPressed aria-label="Starred">
              <StarIcon />
            </Toggle>
            <Toggle variant={variant}>
              <BookmarkIcon /> Saved
            </Toggle>
            <Toggle variant={variant} defaultPressed>
              <BookmarkIcon /> Saved
            </Toggle>
          </div>
        ))}
      </div>
    ),
    Sizes: () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        {(["sm", "default", "lg"] as const).map((size) => (
          <Toggle key={size} size={size} variant="outline" defaultPressed>
            Show cancelled
          </Toggle>
        ))}
      </div>
    ),
    Disabled: () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Toggle disabled>Show cancelled</Toggle>
        <Toggle variant="outline" defaultPressed disabled>
          Show cancelled
        </Toggle>
      </div>
    ),
    "Long label": () => (
      <div className="p-4">
        <Toggle variant="outline">
          Show members who haven't booked a class in the last 30 days
        </Toggle>
      </div>
    ),
  },
});
