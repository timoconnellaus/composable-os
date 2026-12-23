import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface SetGridProps extends Omit<ComponentProps<"div">, "children"> {
  size?: "default" | "touch";
  rows?: ReactNode;
  className?: string;
}

export function SetGrid({ size = "default", rows, className, ...props }: SetGridProps) {
  return (
    <div
      className={cn("flex flex-col items-start", size === "default" && "w-fit", className)}
      {...props}
    >
      <div className={cn("flex flex-col items-start", size === "touch" && "self-stretch")}>
        {rows}
      </div>
    </div>
  );
}
