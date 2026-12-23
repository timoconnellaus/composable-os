// What a piece of work costs beside the limit it was approved for: within it, over it, asked
// about or approved.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface SpendingLimitProps extends Omit<ComponentProps<"div">, "children"> {
  state?: "within" | "over" | "asked" | "approved";
  limitLabel: string;
  limit: string;
  costLabel: string;
  cost: string;
  hasDiff?: boolean;
  diffLabel?: string;
  diff?: string;
  hasMessage?: boolean;
  message?: string;
  action?: ReactNode;
  className?: string;
}

export function SpendingLimit({
  state = "within",
  limitLabel,
  limit,
  costLabel,
  cost,
  hasDiff = true,
  diffLabel,
  diff,
  hasMessage = true,
  message,
  action,
  className,
  ...props
}: SpendingLimitProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3.5 p-4 items-start bg-card border border-border rounded-md",
        className,
      )}
      {...props}
    >
      <div className="flex gap-8 items-start self-stretch">
        <div className="flex flex-col gap-0.5 items-start shrink-0">
          <span className="text-xs text-muted-foreground">{limitLabel}</span>
          <span className="text-xl font-semibold text-foreground">{limit}</span>
        </div>
        <div className="flex flex-col gap-0.5 items-start shrink-0">
          <span className="text-xs text-muted-foreground">{costLabel}</span>
          <span className="text-xl font-semibold text-foreground">{cost}</span>
        </div>
        {hasDiff && (
          <div className="flex flex-col gap-0.5 items-start shrink-0">
            <span className="text-xs text-muted-foreground">{diffLabel}</span>
            <span
              className={cn(
                "text-xl font-semibold",
                (state === "within" || state === "approved") && "text-foreground",
                (state === "over" || state === "asked") && "text-destructive",
              )}
            >
              {diff}
            </span>
          </div>
        )}
      </div>
      <div className="flex gap-0.5 items-start h-1.5 shrink-0 self-stretch">
        <div
          className={cn(
            "h-1.5 bg-foreground rounded-[3px]",
            state === "within" && "w-52.5",
            state !== "approved" && "shrink-0",
            (state === "over" || state === "asked") && "w-33",
            state === "approved" && "min-w-0 flex-1",
          )}
        />
        {state !== "approved" && (
          <div
            className={cn(
              "min-w-0 flex-1 h-1.5 rounded-[3px]",
              state === "within" && "bg-muted",
              state !== "within" && "bg-destructive",
            )}
          />
        )}
      </div>
      <div className="flex gap-3 items-center self-stretch">
        {hasMessage && (
          <span
            className={cn(
              "min-w-0 flex-1 text-[13px] leading-4.5",
              state !== "over" && "text-muted-foreground",
              state === "over" && "text-foreground",
            )}
          >
            {message}
          </span>
        )}
        {state === "over" && <div className="flex gap-2 items-start shrink-0">{action}</div>}
      </div>
    </div>
  );
}
