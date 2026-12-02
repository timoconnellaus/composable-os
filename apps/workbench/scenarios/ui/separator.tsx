import { Separator } from "@composable-os/ui/components/separator";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Separator",
  source: "packages/ui/src/components/separator.tsx",
  category: "Layout and data",
  scenarios: {
    Horizontal: () => (
      <div className="p-4 text-sm">
        <p className="font-medium">Jordan Price</p>
        <p className="text-muted-foreground">Unlimited, monthly</p>
        <Separator className="my-4" />
        <p>Next payment of $189 on 1 April.</p>
      </div>
    ),
    "Vertical, between links": () => (
      <div className="flex h-5 items-center gap-3 p-4 text-sm">
        <span>Bookings</span>
        <Separator orientation="vertical" />
        <span>Payments</span>
        <Separator orientation="vertical" />
        <span>Notes</span>
      </div>
    ),
  },
});
