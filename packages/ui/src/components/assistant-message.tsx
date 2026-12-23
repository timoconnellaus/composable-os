// A message in a conversation with the assistant: the person's own words or the assistant's
// answer, with what the answer offers under it.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface AssistantMessageProps extends Omit<ComponentProps<"div">, "children"> {
  from?: "you" | "assistant";
  text: string;
  under?: ReactNode;
  className?: string;
}

export function AssistantMessage({
  from = "you",
  text,
  under,
  className,
  ...props
}: AssistantMessageProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        from === "you" && "items-end",
        from === "assistant" && "items-start",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "flex items-start rounded-lg",
          from === "you" && "px-3 py-2 bg-muted",
          from === "assistant" && "self-stretch",
        )}
      >
        <span
          className={cn(
            "text-[13px] leading-4.5 text-foreground",
            from === "you" && "shrink-0 max-w-64",
            from === "assistant" && "min-w-0 flex-1",
          )}
        >
          {text}
        </span>
      </div>
      <div className="flex flex-col gap-2 items-start self-stretch">{under}</div>
    </div>
  );
}
