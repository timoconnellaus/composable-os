"use client";

import { useFieldControl } from "@composable-os/ui/components/field";
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";

function Checkbox({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root> & {
  /** Not shadcn's: `touch` is the same box in a 44 by 44 target, for a phone. */
  size?: "default" | "touch";
}) {
  // What its Field says of it (that it must be ticked, its missing words), but not the Field's
  // id: a tick box's label is tied to it by the screen.
  const { id: _id, ...field } = useFieldControl();
  const indicator = (
    <CheckboxPrimitive.Indicator
      data-slot="checkbox-indicator"
      className="grid place-content-center text-current transition-none"
    >
      <CheckIcon className="size-3.5" />
    </CheckboxPrimitive.Indicator>
  );
  if (size === "touch") {
    // The button is the target; the box inside it is drawn from the button's state.
    return (
      <CheckboxPrimitive.Root
        data-slot="checkbox"
        data-size="touch"
        className={cn(
          "group/checkbox peer inline-flex size-11 shrink-0 items-center justify-center outline-none disabled:cursor-not-allowed",
          className,
        )}
        {...field}
        {...props}
      >
        <span
          data-slot="checkbox-box"
          className="flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input shadow-xs transition-shadow group-focus-visible/checkbox:border-ring group-focus-visible/checkbox:ring-[3px] group-focus-visible/checkbox:ring-ring/50 group-disabled/checkbox:opacity-50 group-aria-invalid/checkbox:border-destructive group-aria-invalid/checkbox:ring-destructive/20 group-data-[state=checked]/checkbox:border-primary group-data-[state=checked]/checkbox:bg-primary group-data-[state=checked]/checkbox:text-primary-foreground group-aria-invalid/checkbox:group-data-[state=checked]/checkbox:border-destructive dark:bg-input/30 dark:group-aria-invalid/checkbox:ring-destructive/40 dark:group-data-[state=checked]/checkbox:bg-primary"
        >
          {indicator}
        </span>
      </CheckboxPrimitive.Root>
    );
  }
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer size-4 shrink-0 rounded-[4px] border border-input shadow-xs transition-shadow outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground aria-invalid:data-[state=checked]:border-destructive dark:bg-input/30 dark:aria-invalid:ring-destructive/40 dark:data-[state=checked]:bg-primary",
        className,
      )}
      {...field}
      {...props}
    >
      {indicator}
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
