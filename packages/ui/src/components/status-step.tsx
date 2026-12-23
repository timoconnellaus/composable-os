// One step of a record's progress: done, now, next or a problem.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface StatusStepProps extends Omit<ComponentProps<"div">, "children"> {
  state?: "done" | "now" | "next" | "problem";
  label: string;
  hasDetail?: boolean;
  detail?: string;
  className?: string;
}

export function StatusStep({
  state = "done",
  label,
  hasDetail = true,
  detail,
  className,
  ...props
}: StatusStepProps) {
  return (
    <div className={cn("flex flex-col gap-2 items-start", className)} {...props}>
      <div
        className={cn(
          "h-0.75 shrink-0 self-stretch rounded-xs",
          state === "done" && "bg-muted-foreground",
          state === "now" && "bg-foreground",
          state === "next" && "bg-border",
          state === "problem" && "bg-destructive",
        )}
      />
      <div className="flex flex-col items-start self-stretch">
        <span
          className={cn(
            "self-stretch text-[13px] leading-4.5",
            (state === "done" || state === "now") && "text-foreground",
            state === "now" && "font-semibold",
            state === "next" && "text-muted-foreground",
            state === "problem" && "text-destructive",
          )}
        >
          {label}
        </span>
        {hasDetail && <span className="self-stretch text-xs text-muted-foreground">{detail}</span>}
      </div>
    </div>
  );
}
