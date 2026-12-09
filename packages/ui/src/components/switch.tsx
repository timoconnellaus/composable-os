"use client";

import { cn } from "@composable-os/ui/lib/utils";
import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  /** Not shadcn's: `touch` is the same switch in a 44 by 44 target, for a phone. */
  size?: "default" | "touch";
}) {
  // The track's border and its pixel of padding both sit outside the thumb, which starts a pixel
  // in from the track's edge: the thumb steps back over the padding.
  const thumb = (
    <SwitchPrimitive.Thumb
      data-slot="switch-thumb"
      className="pointer-events-none -ml-px block size-4 rounded-full bg-background ring-0 transition-transform data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground"
    />
  );
  if (size === "touch") {
    // The button is the target; the track inside it is drawn from the button's state.
    return (
      <SwitchPrimitive.Root
        data-slot="switch"
        data-size="touch"
        className={cn(
          "group/switch peer inline-flex size-11 shrink-0 items-center justify-center outline-none disabled:cursor-not-allowed",
          className,
        )}
        {...props}
      >
        <span
          data-slot="switch-track"
          className="inline-flex h-4.5 w-8 shrink-0 items-center rounded-full border border-transparent px-px shadow-xs transition-all group-focus-visible/switch:border-ring group-focus-visible/switch:ring-[3px] group-focus-visible/switch:ring-ring/50 group-disabled/switch:opacity-50 group-data-[state=checked]/switch:bg-primary group-data-[state=unchecked]/switch:bg-input dark:group-data-[state=unchecked]/switch:bg-input/80"
        >
          {thumb}
        </span>
      </SwitchPrimitive.Root>
    );
  }
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-4.5 w-8 shrink-0 items-center rounded-full border border-transparent px-px shadow-xs transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80",
        className,
      )}
      {...props}
    >
      {thumb}
    </SwitchPrimitive.Root>
  );
}

export { Switch };
