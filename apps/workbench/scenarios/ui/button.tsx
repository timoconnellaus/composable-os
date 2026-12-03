import { Button } from "@composable-os/ui/components/button";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const VARIANTS = ["default", "destructive", "outline", "secondary", "ghost", "link"] as const;
const SIZES = ["default", "xs", "sm", "lg"] as const;

export default definePart({
  name: "Button",
  source: "packages/ui/src/components/button.tsx",
  category: "Actions and status",
  scenarios: {
    "Variants × sizes": () => (
      <div className="flex flex-col gap-3 p-4">
        {SIZES.map((size) => (
          <div key={size} className="flex flex-wrap items-center gap-2">
            {VARIANTS.map((variant) => (
              <Button key={variant} variant={variant} size={size}>
                {variant}
              </Button>
            ))}
          </div>
        ))}
      </div>
    ),
    "Icon only": () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Button size="icon-xs" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon-lg" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon" variant="destructive" aria-label="Delete">
          <Trash2Icon />
        </Button>
      </div>
    ),
    "With an icon": () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Button>
          <PlusIcon /> New person
        </Button>
        <Button variant="outline" size="sm">
          <PlusIcon /> Add a task
        </Button>
      </div>
    ),
    Disabled: () => (
      <div className="flex flex-wrap items-center gap-2 p-4">
        {VARIANTS.map((variant) => (
          <Button key={variant} variant={variant} disabled>
            {variant}
          </Button>
        ))}
      </div>
    ),
    Busy: {
      note: "busy while its action runs: a spinner in place of the icon, the label kept, can't be pressed",
      render: () => (
        <div className="flex flex-wrap items-center gap-2 p-4">
          {VARIANTS.filter((v) => v !== "link").map((variant) => (
            <Button key={variant} variant={variant} busy>
              Saving…
            </Button>
          ))}
          <Button busy>
            <PlusIcon /> New person
          </Button>
          <Button size="sm" variant="outline" busy>
            Importing 1,240 rows…
          </Button>
          <Button size="icon" variant="outline" busy aria-label="Refreshing">
            <PlusIcon />
          </Button>
        </div>
      ),
    },
    "Inline in a sentence": () => (
      <p className="p-4 text-sm">
        We couldn't load your bookings.{" "}
        <Button variant="link" size="inline">
          Try again
        </Button>{" "}
        or come back later.
      </p>
    ),
    "Long label": {
      note: "a long label in a narrow column",
      render: () => (
        <div className="flex max-w-full flex-col gap-2 p-4">
          <Button>Send the membership renewal reminder to every lapsed member now</Button>
          <div className="flex gap-2">
            <Button variant="outline">Cancel</Button>
            <Button>Save changes and send the confirmation email</Button>
          </div>
        </div>
      ),
    },
  },
});
