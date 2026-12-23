// A text message as it was sent or received, and a message drafted for someone, with who it goes
// to and what is attached.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface TextMessageProps extends Omit<ComponentProps<"div">, "children"> {
  from?: "us" | "them";
  text: string;
  hasMeta?: boolean;
  meta?: string;
  className?: string;
}

export function TextMessage({
  from = "us",
  text,
  hasMeta = true,
  meta,
  className,
  ...props
}: TextMessageProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        from === "us" && "items-end",
        from === "them" && "items-start",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "flex flex-col px-3 py-2 items-start w-66 rounded-xl",
          from === "us" && "bg-primary",
          from === "them" && "bg-muted",
        )}
      >
        <span
          className={cn(
            "self-stretch text-[13px] leading-4.5",
            from === "us" && "text-primary-foreground",
            from === "them" && "text-foreground",
          )}
        >
          {text}
        </span>
      </div>
      {hasMeta && <span className="text-xs text-muted-foreground">{meta}</span>}
    </div>
  );
}

import type { ReactNode } from "react";

export interface MessageDraftProps extends Omit<ComponentProps<"div">, "children"> {
  to: string;
  hasSubject?: boolean;
  subject?: string;
  text: string;
  hasAttached?: boolean;
  attached?: string;
  hasActions?: boolean;
  actions?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function MessageDraft({
  to,
  hasSubject = false,
  subject,
  text,
  hasAttached = false,
  attached,
  hasActions = true,
  actions,
  breakpoint,
  className,
  ...props
}: MessageDraftProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col gap-2.5 items-start", className)}
      {...props}
    >
      <span className="self-stretch text-xs text-muted-foreground">{to}</span>
      <div className="flex flex-col gap-1.5 px-3 py-2.5 items-start self-stretch bg-background border border-input rounded-md">
        {hasSubject && (
          <span className="self-stretch text-sm font-medium text-foreground">{subject}</span>
        )}
        <span className="self-stretch text-sm text-foreground whitespace-pre-line">{text}</span>
        {hasAttached && (
          <span className="self-stretch text-xs text-muted-foreground">{attached}</span>
        )}
      </div>
      {hasActions && (
        <div className="flex gap-2 desk:justify-end items-start self-stretch phone:flex-col">
          {actions}
        </div>
      )}
    </div>
  );
}
