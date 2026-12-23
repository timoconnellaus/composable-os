import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface SetGridHeadProps extends Omit<ComponentProps<"div">, "children"> {
  size?: "default" | "touch";
  label: string;
  className?: string;
}

export function SetGridHead({ size = "default", label, className, ...props }: SetGridHeadProps) {
  return (
    <div
      className={cn(
        "flex px-2",
        size === "default" && "items-center h-5",
        size === "touch" && "items-end h-4",
        className,
      )}
      {...props}
    >
      <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">{label}</span>
    </div>
  );
}
