import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface LevelBarProps extends Omit<ComponentProps<"div">, "children"> {
  step?: "1" | "2" | "3" | "4" | "5" | "6";
  on?: boolean;
  className?: string;
}

export function LevelBar({ step = "1", on = true, className, ...props }: LevelBarProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start w-0.75 shrink-0 rounded-[1px]",
        step === "1" && "h-1",
        on && "bg-foreground",
        step === "2" && "h-1.75",
        step === "3" && "h-2.5",
        step === "4" && "h-3.25",
        step === "5" && "h-4",
        step === "6" && "h-4.75",
        !on && "bg-border",
        className,
      )}
      {...props}
    />
  );
}
