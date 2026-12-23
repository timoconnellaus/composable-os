import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface CopyPreviewLineProps extends Omit<ComponentProps<"div">, "children"> {
  week: string;
  sets: string;
  className?: string;
}

export function CopyPreviewLine({ week, sets, className, ...props }: CopyPreviewLineProps) {
  return (
    <div className={cn("flex gap-3 items-start", className)} {...props}>
      <span className="w-14 shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
        {week}
      </span>
      <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-muted-foreground">{sets}</span>
    </div>
  );
}
