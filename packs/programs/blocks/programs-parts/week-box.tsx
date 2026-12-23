import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface WeekBoxProps extends Omit<ComponentProps<"div">, "children"> {
  selected?: boolean;
  label: string;
  load: string;
  className?: string;
}

export function WeekBox({ selected = false, label, load, className, ...props }: WeekBoxProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 px-2.5 py-2 items-start rounded-md",
        !selected && "bg-card border border-border",
        selected && "bg-background border-2 border-foreground",
        className,
      )}
      {...props}
    >
      <span className="text-[13px] leading-4.5 font-medium text-foreground">{label}</span>
      <span className="text-[11px] leading-3.5 tabular-nums text-muted-foreground">{load}</span>
    </div>
  );
}
