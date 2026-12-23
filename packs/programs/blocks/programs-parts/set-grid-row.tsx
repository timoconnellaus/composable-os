import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface SetGridRowProps extends Omit<ComponentProps<"div">, "children"> {
  size?: "default" | "touch";
  cells?: ReactNode;
  className?: string;
}

export function SetGridRow({ size = "default", cells, className, ...props }: SetGridRowProps) {
  return (
    <div className={cn("flex items-center", size === "default" && "w-fit", className)} {...props}>
      <div
        className={cn(
          "flex items-center",
          size === "default" && "shrink-0",
          size === "touch" && "min-w-0 flex-1",
        )}
      >
        {cells}
      </div>
    </div>
  );
}
