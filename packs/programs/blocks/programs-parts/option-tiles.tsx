import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface OptionTilesProps extends Omit<ComponentProps<"div">, "children"> {
  tiles?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function OptionTiles({ tiles, breakpoint, className, ...props }: OptionTilesProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex gap-2 items-start phone:flex-col", className)}
      {...props}
    >
      <div className="flex gap-2 items-start desk:min-w-0 desk:flex-1 phone:flex-col phone:self-stretch">
        {tiles}
      </div>
    </div>
  );
}
