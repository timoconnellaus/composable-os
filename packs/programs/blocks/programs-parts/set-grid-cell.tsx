import type { ReactNode } from "react";
import { Pressable, type PressProps } from "../ui-pressable/pressable.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface SetGridCellProps {
  kind?: "value" | "set";
  state?: "rest" | "faint" | "editing" | "fault";
  size?: "default" | "touch";
  rootPress?: PressProps;
  value: string;
  valueEdit?: ReactNode;
  className?: string;
}

export function SetGridCell({
  kind = "value",
  state = "rest",
  size = "default",
  rootPress,
  value,
  valueEdit,
  className,
}: SetGridCellProps) {
  return (
    <Pressable
      className={cn(
        "flex px-2 items-center rounded-sm",
        size === "default" && "h-7.5",
        state === "editing" && "bg-background inset-ring-1.5 inset-ring-ring",
        state === "fault" && "w-fit bg-destructive/10",
        size === "touch" && "h-11",
        className,
      )}
      press={rootPress}
    >
      <span
        className={cn(
          "shrink-0",
          ((kind === "value" && state === "rest" && size === "default") ||
            (kind === "value" && state === "faint" && size === "default") ||
            (kind === "value" && state === "editing" && size === "default")) &&
            "text-[13px] leading-4.5",
          state !== "fault" && "tabular-nums",
          ((kind === "value" && state === "rest" && size === "default") ||
            (kind === "value" && state === "editing" && size === "default") ||
            (kind === "value" && state === "rest" && size === "touch") ||
            (kind === "value" && state === "editing" && size === "touch")) &&
            "text-foreground",
          ((kind === "value" && state === "faint" && size === "default") ||
            (kind === "set" && state === "rest" && size === "default") ||
            (kind === "value" && state === "faint" && size === "touch") ||
            (kind === "set" && state === "rest" && size === "touch")) &&
            "text-muted-foreground",
          ((kind === "value" && state === "fault" && size === "default") ||
            (kind === "set" && state === "rest" && size === "default") ||
            (kind === "value" && state === "fault" && size === "touch") ||
            (kind === "set" && state === "rest" && size === "touch")) &&
            "text-xs",
          state === "fault" && "font-medium text-destructive",
          ((kind === "value" && state === "rest" && size === "touch") ||
            (kind === "value" && state === "faint" && size === "touch") ||
            (kind === "value" && state === "editing" && size === "touch")) &&
            "text-sm",
        )}
      >
        {valueEdit ?? value}
      </span>
    </Pressable>
  );
}
