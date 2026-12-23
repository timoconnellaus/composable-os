import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseStripProps extends Omit<ComponentProps<"div">, "children"> {
  phases?: ReactNode;
  key2?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function PhaseStrip({ phases, key2, breakpoint, className, ...props }: PhaseStripProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-0.75 desk:items-end desk:w-fit phone:flex-col phone:gap-3 phone:items-start",
        className,
      )}
      {...props}
    >
      <div className="flex gap-0.75 items-end desk:shrink-0 phone:self-stretch">{phases}</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-start self-stretch desk:hidden">
        {key2}
      </div>
    </div>
  );
}
