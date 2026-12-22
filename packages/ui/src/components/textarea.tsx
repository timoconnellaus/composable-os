import { useFieldControl } from "@composable-os/ui/components/field";
import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

function Textarea({
  className,
  size = "default",
  id,
  defaultValue,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: React.ComponentProps<"textarea"> & {
  /** Not shadcn's: `touch` starts 44 high, one line, for a field on a phone. */
  size?: "default" | "touch";
}) {
  // What its Field says of it: its id, that it is required, its missing words (field.tsx).
  const field = useFieldControl();
  return (
    <textarea
      {...field}
      id={id ?? field.id}
      // Not shadcn's: a value given (a controlled field) wins over a starting one (a screen's sample).
      defaultValue={props.value === undefined ? defaultValue : undefined}
      data-slot="textarea"
      data-size={size}
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[size=touch]:min-h-11 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
      aria-invalid={invalid ?? field["aria-invalid"]}
      aria-describedby={
        [describedBy, field["aria-describedby"]].filter(Boolean).join(" ") || undefined
      }
    />
  );
}

export { Textarea };
