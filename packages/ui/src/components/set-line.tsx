// A line of small numbers that are typed where they stand, such as the reps and weight of a set.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface SetLineProps extends Omit<ComponentProps<"div">, "children"> {
  hasSet?: boolean;
  set?: string;
  cells?: ReactNode;
  className?: string;
}

export function SetLine({ hasSet = false, set, cells, className, ...props }: SetLineProps) {
  return (
    <div className={cn("flex gap-2 items-center", className)} {...props}>
      {hasSet && (
        <span className="w-3 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums text-muted-foreground">
          {set}
        </span>
      )}
      <div className="flex gap-px p-px items-start min-w-0 flex-1 bg-border rounded-md overflow-hidden">
        <div className="flex gap-px items-start min-w-0 flex-1">{cells}</div>
      </div>
    </div>
  );
}

import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";

interface SetCellLookProps {
  state?: "rest" | "editing" | "invalid" | "none";
  rootPress?: PressProps;
  hasLabel?: boolean;
  label?: string;
  value: string;
  valueEdit?: ReactNode;
  hasUnit?: boolean;
  unit?: string;
  className?: string;
}

function SetCellLook({
  state = "rest",
  rootPress,
  hasLabel = true,
  label,
  value,
  valueEdit,
  hasUnit = false,
  unit,
  className,
}: SetCellLookProps) {
  return (
    <Pressable
      className={cn(
        "flex flex-col gap-0.5 p-2 items-start",
        state !== "editing" && "bg-card",
        state === "editing" && "bg-background inset-ring-2 inset-ring-ring",
        state === "invalid" && "inset-ring inset-ring-destructive",
        className,
      )}
      press={rootPress}
    >
      {hasLabel && <span className="text-[11px] leading-3.5 text-muted-foreground">{label}</span>}
      <span className="flex gap-0.75 items-baseline">
        <span
          className={cn(
            "shrink-0 text-sm font-semibold tabular-nums",
            state !== "none" && "text-foreground",
            state === "none" && "text-muted-foreground",
          )}
        >
          {valueEdit ?? value}
        </span>
        {hasUnit && (
          <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">{unit}</span>
        )}
      </span>
    </Pressable>
  );
}

// A cell a person presses and types in.
import { useEditInPlace } from "@composable-os/ui/hooks/use-edit-in-place";

export interface SetCellProps extends Omit<SetCellLookProps, "rootPress" | "valueEdit"> {
  /**
   * The cell takes a new value: it is pressed to type in, Enter or leaving it keeps what was
   * typed, Escape puts the old value back. Left out, the cell is only read.
   */
  onValueChange?: (value: string) => void;
  /** What the field is for a screen reader where the cell shows no label: "Reps, set 2". */
  name?: string;
  /** The value is a whole number (reps, not kilos): a phone shows the keyboard with no point. */
  whole?: boolean;
}

/**
 * One small cell of a SetLine: a number to read and change. `state` is how it is drawn when
 * nobody is typing in it (`invalid`: the value cannot be kept; `none`: no value yet);
 * `state="editing"` opens it for typing from the start.
 */
export function SetCell({
  onValueChange,
  name,
  whole = false,
  state = "rest",
  ...look
}: SetCellProps) {
  const edit = useEditInPlace({
    value: look.value,
    onValueChange,
    open: state === "editing",
  });
  return (
    <SetCellLook
      {...look}
      state={edit.editing ? "editing" : state === "editing" ? "rest" : state}
      rootPress={{ "data-slot": "set-cell", ...edit.press }}
      valueEdit={
        edit.editing ? (
          <input
            {...edit.field}
            inputMode={whole ? "numeric" : "decimal"}
            aria-label={name ?? look.label}
            aria-invalid={state === "invalid" || undefined}
            size={Math.max(edit.field.value.length, 1)}
            className="field-sizing-content min-w-[1ch] max-w-full bg-transparent tabular-nums outline-none"
          />
        ) : undefined
      }
    />
  );
}
