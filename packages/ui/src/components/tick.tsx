// A tick on a row (stage 86 step 2, U20, U35): a name checked in on a roll, a step of a checklist
// done. One tap ticks it and the same tap again takes it back, so the undo is where the action
// was. A round target 44px across (U10) holding a smaller ring, filled when ticked. Its name for a
// screen reader comes in from the caller's message file (U32).
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import type * as React from "react";

interface TickProps
  extends Omit<React.ComponentProps<"button">, "onChange" | "children" | "role" | "aria-checked"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** What ticking does, for a screen reader: "Check in Jess Tan". */
  label: string;
  /** While the tick is being saved: it shows where it is going and cannot be pressed again. */
  busy?: boolean;
}

function Tick({
  checked,
  onCheckedChange,
  label,
  busy = false,
  disabled,
  className,
  ...props
}: TickProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy || undefined}
      data-slot="tick"
      data-state={checked ? "checked" : "unchecked"}
      disabled={disabled || busy}
      className={cn(
        "group/tick inline-flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none",
        disabled && !busy && "opacity-50",
        className,
      )}
      onClick={() => onCheckedChange(!checked)}
      {...props}
    >
      <span
        className={cn(
          "flex size-6 items-center justify-center rounded-full border-2 transition-colors duration-100",
          checked
            ? "border-primary bg-primary text-primary-foreground"
            : "border-muted-foreground/40 text-transparent group-hover/tick:border-primary",
          busy && "opacity-60",
        )}
      >
        <CheckIcon className="size-4" strokeWidth={3} aria-hidden />
      </span>
    </button>
  );
}

export type { TickProps };
export { Tick };
