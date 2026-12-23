// One entry of a record's history: what happened, who did it and when, with its words.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface TimelineEntryProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "default" | "attention";
  what: string;
  meta: string;
  hasBody?: boolean;
  body?: string;
  className?: string;
}

export function TimelineEntry({
  kind = "default",
  what,
  meta,
  hasBody = true,
  body,
  className,
  ...props
}: TimelineEntryProps) {
  return (
    <div className={cn("flex gap-3 items-start", className)} {...props}>
      <div className="flex flex-col pt-1.5 items-center w-2.25 shrink-0">
        <div
          className={cn(
            "h-2.25 shrink-0 w-2.25 border-[1.5px] rounded-full",
            kind === "default" && "bg-background border-muted-foreground",
            kind === "attention" && "bg-destructive border-destructive",
          )}
        />
      </div>
      <div className="flex flex-col gap-0.5 pb-4 items-start min-w-0 flex-1">
        <span className="self-stretch text-sm text-foreground">{what}</span>
        <span className="self-stretch text-xs text-muted-foreground">{meta}</span>
        {hasBody && (
          <div className="flex flex-col px-2.5 py-2 items-start self-stretch bg-muted rounded-sm">
            <span className="self-stretch text-[13px] leading-4.5 text-foreground">{body}</span>
          </div>
        )}
      </div>
    </div>
  );
}
