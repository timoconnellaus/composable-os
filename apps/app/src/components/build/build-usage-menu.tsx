// Build's menu (stage 87 step 7, Part J): the builder's model use this month against the business's
// allowance (`build.usage`). On a phone the top bar holds only Build, the draft and Publish
// (`the-builder-on-a-phone.html`): History, Changes and Back to the app are the menu's first items
// (`phoneItems`), hidden from a wider screen's menu, which has them in the bar. The allowance is the operator's; nothing here changes it. At the limit
// the builder takes no turn until the date shown, and the draft, Undo, Publish and History keep
// working.
import { formatDay, formatMajor } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { MoreHorizontalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useOp } from "#/lib/query";

const usd = (amount: number) => formatMajor(amount, "USD");

export function BuildUsageMenu({ phoneItems }: { phoneItems?: ReactNode }) {
  const usage = useOp("build.usage", {});
  const data = usage.data;
  return (
    <DropdownMenu onOpenChange={(open) => (open ? void usage.refetch() : undefined)}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Build menu" data-testid="build-menu">
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {phoneItems ? (
          <DropdownMenuGroup className="sm:hidden" data-testid="build-menu-phone">
            {phoneItems}
            <DropdownMenuSeparator />
          </DropdownMenuGroup>
        ) : null}
        <DropdownMenuLabel>The builder this month</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="space-y-1 px-2 py-1.5 text-sm" data-testid="build-usage">
          {!data ? (
            <Skeleton
              role="status"
              aria-label="Loading what the builder has used"
              className="h-5 w-40"
            />
          ) : data.limitUsd === null ? (
            <p>{usd(data.usedUsd)} used. No monthly limit.</p>
          ) : (
            <>
              <p>
                {usd(data.usedUsd)} of {usd(data.limitUsd)} used
                {data.leftUsd !== null && data.state !== "reached"
                  ? `, ${usd(data.leftUsd)} left`
                  : ""}
                .
              </p>
              <p className="text-muted-foreground">
                {data.state === "reached"
                  ? `Used up: the builder starts again on ${formatDay(data.startsAgainOn)}. The draft, Undo, Publish and History keep working.`
                  : data.state === "nearly"
                    ? `Most of it is used. It starts again on ${formatDay(data.startsAgainOn)}.`
                    : `It starts again on ${formatDay(data.startsAgainOn)}.`}
              </p>
            </>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
