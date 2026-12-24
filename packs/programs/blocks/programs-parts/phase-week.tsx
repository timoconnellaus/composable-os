import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseWeekProps extends Omit<ComponentProps<"div">, "children"> {
  phase?: "1" | "2" | "3" | "4" | "5";
  size?: "default" | "touch";
  week: string;
  className?: string;
}

export function PhaseWeek({
  phase = "1",
  size = "default",
  week,
  className,
  ...props
}: PhaseWeekProps) {
  return (
    <div
      className={cn(
        "flex flex-col",
        size === "default" && "h-9.5 pointer-coarse:h-11",
        size === "touch" && "h-11",
        className,
      )}
      {...props}
    >
      <div className="flex min-h-0 flex-1 flex-col items-start self-stretch overflow-hidden rounded-sm bg-muted">
        <div
          className={cn(
            "flex flex-col items-start h-0.75 shrink-0 self-stretch",
            phase === "1" && "bg-kind-indigo",
            phase === "2" && "bg-kind-sky",
            phase === "3" && "bg-kind-emerald",
            phase === "4" && "bg-kind-amber",
            phase === "5" && "bg-muted-foreground",
          )}
        />
        <div className="flex flex-col justify-center items-center min-h-0 flex-1 self-stretch">
          <span className="text-xs font-medium tabular-nums text-foreground">{week}</span>
        </div>
      </div>
    </div>
  );
}
