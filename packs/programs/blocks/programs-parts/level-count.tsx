import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface LevelCountProps extends Omit<ComponentProps<"div">, "children"> {
  dots?: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
  count: string;
  className?: string;
}

export function LevelCount({ dots = "1", count, className, ...props }: LevelCountProps) {
  return (
    <div className={cn("flex gap-1.5 items-center w-fit", className)} {...props}>
      <div className="flex gap-0.5 items-center shrink-0">
        <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        {dots !== "1" && <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />}
        {(dots === "3" ||
          dots === "4" ||
          dots === "5" ||
          dots === "6" ||
          dots === "7" ||
          dots === "8" ||
          dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {(dots === "4" ||
          dots === "5" ||
          dots === "6" ||
          dots === "7" ||
          dots === "8" ||
          dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {(dots === "5" || dots === "6" || dots === "7" || dots === "8" || dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {(dots === "6" || dots === "7" || dots === "8" || dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {(dots === "7" || dots === "8" || dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {(dots === "8" || dots === "9") && (
          <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />
        )}
        {dots === "9" && <div className="w-1.5 shrink-0 h-1.5 bg-muted-foreground rounded-full" />}
      </div>
      <span className="shrink-0 text-[13px] leading-4.5 tabular-nums text-foreground">{count}</span>
    </div>
  );
}
