import { RepeatIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface RoundsMarkProps extends Omit<ComponentProps<"div">, "children"> {
  layout?: "row" | "stack";
  rounds: string;
  className?: string;
}

export function RoundsMark({ layout = "row", rounds, className, ...props }: RoundsMarkProps) {
  return (
    <div
      className={cn(
        "flex gap-0.5 items-center w-fit border border-border rounded-full",
        layout === "row" && "px-1.5 py-0.5",
        layout === "stack" && "flex-col px-0.5 py-1",
        className,
      )}
      {...props}
    >
      <RepeatIcon className="size-3 shrink-0 text-muted-foreground" />
      <span
        className={cn(
          "text-[11px] leading-3.5 font-medium tabular-nums text-muted-foreground",
          layout === "row" && "shrink-0",
        )}
      >
        {rounds}
      </span>
    </div>
  );
}
