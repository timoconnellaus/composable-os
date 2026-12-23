import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseWeeksProps extends Omit<ComponentProps<"div">, "children"> {
  phase: string;
  weeks?: ReactNode;
  className?: string;
}

export function PhaseWeeks({ phase, weeks, className, ...props }: PhaseWeeksProps) {
  return (
    <div className={cn("flex flex-col gap-1 items-start w-fit", className)} {...props}>
      <span className="text-xs text-muted-foreground">{phase}</span>
      <div className="flex items-start">{weeks}</div>
    </div>
  );
}
