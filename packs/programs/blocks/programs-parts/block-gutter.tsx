import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface BlockGutterProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "sets" | "rounds";
  letter: string;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function BlockGutter({
  kind = "sets",
  letter,
  breakpoint,
  className,
  ...props
}: BlockGutterProps) {
  return (
    <div
      data-kind={kind}
      data-breakpoint={breakpoint}
      className={cn("flex flex-col gap-2 pt-0.5 pb-1.5 items-center", className)}
      {...props}
    >
      <h2 className="desk:text-xl font-semibold text-foreground phone:text-lg">{letter}</h2>
    </div>
  );
}
