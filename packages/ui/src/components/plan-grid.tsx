// A plan as a grid of rows and columns, such as weeks across and sessions down, whose cells can
// be pressed.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface PlanGridProps extends Omit<ComponentProps<"div">, "children"> {
  rows?: ReactNode;
  className?: string;
}

export function PlanGrid({ rows, className, ...props }: PlanGridProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit", className)} {...props}>
      <div className="flex flex-col items-start">{rows}</div>
    </div>
  );
}

export interface PlanTopProps extends Omit<ComponentProps<"div">, "children"> {
  lead?: ReactNode;
  cells?: ReactNode;
  className?: string;
}

export function PlanTop({ lead, cells, className, ...props }: PlanTopProps) {
  return (
    <div className={cn("flex items-end", className)} {...props}>
      <div className="flex pr-2 items-center w-70 shrink-0">{lead}</div>
      <div className="flex items-start min-w-0 flex-1">{cells}</div>
    </div>
  );
}

export interface PlanHeadProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  className?: string;
}

export function PlanHead({ label, className, ...props }: PlanHeadProps) {
  return (
    <div className={cn("flex flex-col gap-1.5 pr-1 items-start", className)} {...props}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="h-0.5 shrink-0 self-stretch bg-border" />
    </div>
  );
}

export interface PlanColumnProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  className?: string;
}

export function PlanColumn({ label, className, ...props }: PlanColumnProps) {
  return (
    <div className={cn("flex px-2.5 py-2 items-start", className)} {...props}>
      <span className="shrink-0 text-xs font-medium text-foreground">{label}</span>
    </div>
  );
}

export interface PlanRowProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  level?: "item" | "sub";
  label: string;
  title: string;
  hasTag?: boolean;
  tag?: string;
  cells?: ReactNode;
  className?: string;
}

export function PlanRow({
  level = "item",
  label,
  title,
  hasTag = false,
  tag,
  cells,
  className,
  ...props
}: PlanRowProps) {
  return (
    <div className={cn("flex items-center border-b border-border", className)} {...props}>
      <div className={cn("flex gap-2 pr-2 items-center w-70 shrink-0", level === "sub" && "pl-8")}>
        <span
          className={cn(
            "shrink-0 font-medium text-muted-foreground",
            level === "item" && "w-8 text-[13px] leading-4.5",
            level === "sub" && "w-6 text-[11px] leading-3.5",
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            "shrink-0 text-foreground",
            level === "item" && "text-sm font-medium",
            level === "sub" && "text-[13px] leading-4.5",
          )}
        >
          {title}
        </span>
        {hasTag && (
          <div className="flex px-1.5 py-px items-start shrink-0 bg-muted rounded-sm">
            <span className="shrink-0 text-[11px] leading-3.5 font-medium text-muted-foreground">
              {tag}
            </span>
          </div>
        )}
      </div>
      <div className="flex items-start min-w-0 flex-1">{cells}</div>
    </div>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";

interface PlanCellLookProps {
  state?: "changed" | "same" | "none" | "selected" | "check";
  shaded?: boolean;
  rootPress?: PressProps;
  value: string;
  hasSecond?: boolean;
  second?: string;
  className?: string;
}

function PlanCellLook({
  state = "changed",
  shaded = false,
  rootPress,
  value,
  hasSecond = false,
  second,
  className,
}: PlanCellLookProps) {
  return (
    <Pressable
      className={cn(
        "flex flex-col px-2.5 py-1.5 justify-center items-start h-11",
        state !== "selected" && "border-l border-border",
        shaded && "bg-muted",
        ((state === "none" && !shaded) || (state === "check" && !shaded)) && "bg-muted/30",
        state === "selected" && !shaded && "bg-background",
        state === "selected" && "border-2 border-ring",
        className,
      )}
      press={rootPress}
    >
      <span
        className={cn(
          "text-[13px] leading-4.5 tabular-nums",
          state !== "same" && "font-medium",
          (state === "changed" || state === "none" || state === "selected") && "text-foreground",
          state === "same" && "text-muted-foreground",
          state === "check" && "text-destructive",
        )}
      >
        {value}
      </span>
      {hasSecond && <span className="text-[11px] leading-3.5 text-muted-foreground">{second}</span>}
    </Pressable>
  );
}

// The press.

export interface PlanCellProps extends Omit<PlanCellLookProps, "rootPress"> {
  /** Choose this cell (the panel beside the grid then shows it). Left out, the cell is only read. */
  onPress?: () => void;
}

/**
 * One cell of a plan: what a row holds in a column. `state="selected"` is the cell the panel is
 * showing, and a cell that can be pressed says whether it is the one.
 */
export function PlanCell({ onPress, ...look }: PlanCellProps) {
  return (
    <PlanCellLook
      {...look}
      rootPress={{
        "data-slot": "plan-cell",
        onClick: onPress,
        "aria-pressed": onPress ? look.state === "selected" : undefined,
        // The cell the panel shows, said whether or not the cell is pressed.
        "data-active": look.state === "selected" ? "true" : undefined,
      }}
    />
  );
}
