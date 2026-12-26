// Add, in the one side menu's top bar (ADR 2700): what this person adds every day, as the host
// answers it (`places.mine`'s `side.add`: only what the role may add). Core's own dialogs open
// where the person is; the rest open today's page for it, a list with its form open. A list under
// the button at a desk, a sheet from the foot on a phone.
import { Button } from "@composable-os/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@composable-os/ui/components/sheet";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { named } from "@composable-os/ui/lib/cos-name";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { moveState } from "#/lib/back-trail";
import { placeIcon } from "#/lib/places";
import type { MySideAdd } from "#/lib/side";
import type { CreateKind } from "../app-commands.tsx";
import { RouteLink } from "../places/route-link.tsx";

const ROW =
  "flex w-full items-center gap-2.5 rounded-lg p-2.5 text-left text-sm font-medium outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring phone:min-h-12 phone:text-base [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";

export function SideAddMenu({
  add,
  onCreate,
}: {
  add: readonly MySideAdd[];
  onCreate: (kind: CreateKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const phone = useIsMobile();
  if (!add.length) return null;
  const button = (
    <Button
      className="desk:h-9 desk:gap-1.5 desk:pr-3.5 desk:pl-2.5 phone:size-11 phone:bg-transparent phone:px-0 phone:text-topbar-foreground phone:shadow-none phone:hover:bg-topbar-muted"
      aria-label="Add"
      {...named("part", "side-add")}
    >
      <PlusIcon className="desk:size-4 phone:size-5" />
      <span className="phone:hidden">Add</span>
    </Button>
  );
  const list = (
    <ul className="grid">
      {add.map((entry) => {
        const Icon = placeIcon(entry.icon);
        const { create, route } = entry;
        return (
          <li key={entry.key}>
            {create ? (
              <Button
                variant="ghost"
                className={cn(ROW, "h-auto justify-start has-[>svg]:px-2.5")}
                {...named("part", `side-add-${entry.key}`)}
                onClick={() => {
                  setOpen(false);
                  onCreate(create);
                }}
              >
                <Icon aria-hidden />
                {entry.label}
              </Button>
            ) : (
              <RouteLink
                route={route ?? "/"}
                className={ROW}
                {...named("part", `side-add-${entry.key}`)}
                {...(entry.form ? { state: moveState({ add: true }) } : {})}
                onClick={() => setOpen(false)}
              >
                <Icon aria-hidden />
                {entry.label}
              </RouteLink>
            )}
          </li>
        );
      })}
    </ul>
  );
  if (phone) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="gap-2 rounded-t-2xl px-4 pt-4.5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="p-0">
            <SheetTitle>Add</SheetTitle>
            <SheetDescription className="sr-only">Choose what to add</SheetDescription>
          </SheetHeader>
          {list}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent align="end" className="w-57.5 rounded-xl p-1.5" aria-label="Add">
        {list}
      </PopoverContent>
    </Popover>
  );
}
