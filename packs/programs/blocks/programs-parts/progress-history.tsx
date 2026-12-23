import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface ProgressHistoryProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  period: string;
  chart?: ReactNode;
  rows?: ReactNode;
  className?: string;
}

export function ProgressHistory({
  title,
  period,
  chart,
  rows,
  className,
  ...props
}: ProgressHistoryProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 px-3.5 py-3 items-start bg-popover border border-border rounded-lg shadow-md overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex gap-2 items-center self-stretch">
        <span className="min-w-0 flex-1 text-xs font-medium text-popover-foreground">{title}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{period}</span>
      </div>
      <div className="flex items-start self-stretch">{chart}</div>
      <div className="flex flex-col gap-1 items-start self-stretch">{rows}</div>
    </div>
  );
}
