import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseKeyProps extends Omit<ComponentProps<"div">, "children"> {
  mark?: ReactNode;
  name: string;
  range: string;
  className?: string;
}

export function PhaseKey({ mark, name, range, className, ...props }: PhaseKeyProps) {
  return (
    <div className={cn("flex gap-1.5 items-center w-fit", className)} {...props}>
      <div className="flex flex-col items-start shrink-0">{mark}</div>
      <span className="shrink-0 text-xs font-medium text-foreground">{name}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{range}</span>
    </div>
  );
}
