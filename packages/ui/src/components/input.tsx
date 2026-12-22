import { useFieldControl } from "@composable-os/ui/components/field";
import { cn } from "@composable-os/ui/lib/utils";
import type * as React from "react";

function Input({
  className,
  type,
  size = "default",
  id,
  defaultValue,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: Omit<React.ComponentProps<"input">, "size"> & {
  /** Not shadcn's: `touch` is 44 high, for a field on a phone. */
  size?: "default" | "touch";
}) {
  // What its Field says of it: its id, that it is required, its missing words (field.tsx).
  const field = useFieldControl();
  return (
    <input
      {...field}
      id={id ?? field.id}
      // Not shadcn's: a value given (a controlled field) wins over a starting one (a screen's sample).
      defaultValue={props.value === undefined ? defaultValue : undefined}
      type={type}
      data-slot="input"
      data-size={size}
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 data-[size=touch]:h-11 md:text-sm dark:bg-input/30",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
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

export { Input };
