import type { ComponentProps } from "react";
import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";
import { Sparkline } from "./sparkline.tsx";

export interface ProgressCellProps {
  rootPress?: PressProps;
  figure: string;
  when: string;
  hasChange?: boolean;
  change?: string;
  hasTail?: boolean;
  tail?: string;
  sparklinePoints?: ComponentProps<typeof Sparkline>["points"];
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function ProgressCell({
  rootPress,
  figure,
  when,
  hasChange = true,
  change,
  hasTail = true,
  tail,
  sparklinePoints,
  breakpoint,
  className,
}: ProgressCellProps) {
  return (
    <Pressable
      data-breakpoint={breakpoint}
      className={cn(
        "flex gap-2.5 desk:justify-end items-center rounded-sm phone:min-h-11",
        className,
      )}
      press={rootPress}
    >
      <Sparkline points={sparklinePoints} />
      <span className="flex flex-col desk:items-end shrink-0 phone:items-start">
        <span className="text-[13px] leading-4.5 font-medium tabular-nums text-foreground">
          {figure}
        </span>
        <span className="flex gap-1 items-start">
          <span className="shrink-0 text-[11px] leading-3.5 tabular-nums text-muted-foreground">
            {when}
          </span>
          {hasChange && (
            <span className="shrink-0 text-[11px] leading-3.5 font-medium tabular-nums text-foreground">
              {change}
            </span>
          )}
          {hasTail && (
            <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">{tail}</span>
          )}
        </span>
      </span>
    </Pressable>
  );
}
