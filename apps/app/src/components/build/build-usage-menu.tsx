// Build's menu (stage 87 step 7, Part J): the builder's model use this month against the business's
// allowance (`build.usage`). The allowance is the operator's; nothing here changes it. At the limit
// the builder takes no turn until the date shown, and the draft, Undo, Publish and History keep
// working.
import { formatDay, formatMajor } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { MoreHorizontalIcon } from "lucide-react";
import { useOp } from "#/lib/query";

const usd = (amount: number) => formatMajor(amount, "USD");

export function BuildUsageMenu() {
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
        <DropdownMenuLabel>The builder this month</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="space-y-1 px-2 py-1.5 text-sm" data-testid="build-usage">
          {!data ? (
            <p className="text-muted-foreground">Loading…</p>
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
