import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PhaseSpanProps extends Omit<ComponentProps<"div">, "children"> {
  hasLabel?: boolean;
  name?: string;
  hasRange?: boolean;
  range?: string;
  weeks?: ReactNode;
  hasBoundary?: boolean;
  className?: string;
}

export function PhaseSpan({
  hasLabel = true,
  name,
  hasRange = true,
  range,
  weeks,
  hasBoundary = true,
  className,
  ...props
}: PhaseSpanProps) {
  return (
    <div className={cn("flex flex-col gap-1 items-start w-fit", className)} {...props}>
      {hasLabel && (
        <div className="flex gap-1 pl-0.5 items-start">
          <span className="shrink-0 text-xs font-medium text-foreground">{name}</span>
          {hasRange && <span className="shrink-0 text-xs text-muted-foreground">{range}</span>}
        </div>
      )}
      <div className="flex gap-0.75 items-center">
        <div className="flex gap-0.75 items-start shrink-0">{weeks}</div>
        {hasBoundary && (
          <div className="flex flex-col items-start w-1 shrink-0 h-5.5 bg-foreground rounded-full" />
        )}
      </div>
    </div>
  );
}
