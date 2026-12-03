import { Badge } from "@composable-os/ui/components/badge";
import { CheckIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const VARIANTS = ["default", "secondary", "destructive", "outline", "ghost", "link"] as const;

export default definePart({
  name: "Badge",
  source: "packages/ui/src/components/badge.tsx",
  category: "Actions and status",
  scenarios: {
    "Each variant": () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        {VARIANTS.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </div>
    ),
    "Statuses as screens use them": {
      note: "no success or warning tone: these are the only ones there are",
      render: () => (
        <div className="flex flex-wrap items-center gap-2 p-4">
          <Badge>Active</Badge>
          <Badge variant="secondary">Paused</Badge>
          <Badge variant="outline">Trial</Badge>
          <Badge variant="destructive">Payment failed</Badge>
          <Badge variant="secondary">
            <CheckIcon /> Checked in
          </Badge>
          <Badge variant="outline">3 left</Badge>
        </div>
      ),
    },
    "Long text in a narrow cell": {
      note: "clipped with no ellipsis?",
      render: () => (
        <div className="flex flex-col gap-2 p-4">
          <div className="w-32 rounded border p-2">
            <Badge variant="secondary">Unlimited plus open gym, billed fortnightly</Badge>
          </div>
          <div className="flex w-48 items-center gap-2 rounded border p-2 text-sm">
            <span className="truncate">Alexandra Montgomery</span>
            <Badge variant="destructive">Payment failed twice</Badge>
          </div>
        </div>
      ),
    },
    "As a link": () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Badge asChild>
          <a href="#bookings">12 bookings</a>
        </Badge>
        <Badge asChild variant="outline">
          <a href="#waitlist">4 on the waitlist</a>
        </Badge>
        <Badge asChild variant="link">
          <a href="#plan">Unlimited</a>
        </Badge>
      </div>
    ),
  },
});
