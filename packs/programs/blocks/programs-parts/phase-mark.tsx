import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseMarkProps extends Omit<ComponentProps<"div">, "children"> {
  phase?: "1" | "2" | "3" | "4" | "5";
  className?: string;
}

export function PhaseMark({ phase = "1", className, ...props }: PhaseMarkProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start w-2.5 shrink-0 h-2.5 rounded-xs",
        phase === "1" && "bg-kind-indigo",
        phase === "2" && "bg-kind-sky",
        phase === "3" && "bg-kind-emerald",
        phase === "4" && "bg-kind-amber",
        phase === "5" && "bg-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
