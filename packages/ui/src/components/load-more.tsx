// The button that fetches the rest of what is already on the screen: the next page of a list, the
// earlier messages, the whole of an email (docs/ui-rules.md, U54). It keeps its words and its width
// while it fetches, so nothing moves, and it stays where the keyboard is: it is marked disabled for
// a screen reader and a press does nothing, but it does not lose the focus as a disabled one does.
import { Button } from "@composable-os/ui/components/button";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export function LoadMore({
  fetching,
  onClick,
  className,
  variant = "outline",
  size = "sm",
  children = "Load more",
  ...props
}: Omit<ComponentProps<typeof Button>, "asChild" | "aria-busy" | "aria-disabled"> & {
  /** Whether it is fetching now. */
  fetching: boolean;
}) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      aria-busy={fetching}
      aria-disabled={fetching || undefined}
      className={cn("w-fit aria-disabled:cursor-default aria-disabled:opacity-50", className)}
      onClick={fetching ? undefined : onClick}
      {...props}
    >
      {children}
    </Button>
  );
}
