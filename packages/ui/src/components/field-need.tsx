import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

// Ours: whether a field must be filled, as a grey word after its label's words, the same on every
// form (the owner, 2026-12-22):
//
//   <FieldLabel htmlFor="name">Gym name<FieldNeed need="required" /></FieldLabel>
//
// It sits inside the label, so a screen reader says it with the field's name. Its own file, not
// `field`'s: the client base layer (blocks/ui-field) takes it when a block first needs it.
function FieldNeed({
  need,
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & { need: "required" | "optional" }) {
  return (
    <span
      data-slot="field-need"
      data-need={need}
      className={cn("text-xs font-normal text-muted-foreground", className)}
      {...props}
    >
      {need}
    </span>
  );
}

export { FieldNeed };
