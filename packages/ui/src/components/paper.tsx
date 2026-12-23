// A document as it prints or is emailed: the sheet, its head with who it is from, its text and
// its money lines.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface PaperTextProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "body" | "heading" | "muted";
  text: string;
  className?: string;
}

export function PaperText({ kind = "body", text, className, ...props }: PaperTextProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      <span
        className={cn(
          "self-stretch",
          kind !== "muted" && "text-sm text-foreground",
          kind === "heading" && "font-semibold",
          kind === "muted" && "text-[13px] leading-4.5 text-muted-foreground",
        )}
      >
        {text}
      </span>
    </div>
  );
}

export interface MoneyLineProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "line" | "subtotal" | "total";
  what: string;
  hasDetail?: boolean;
  detail?: string;
  amount: string;
  className?: string;
}

export function MoneyLine({
  kind = "line",
  what,
  hasDetail = true,
  detail,
  amount,
  className,
  ...props
}: MoneyLineProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      {kind === "total" && <div className="h-px shrink-0 self-stretch bg-border" />}
      <div
        className={cn(
          "flex gap-4 items-start self-stretch",
          kind !== "total" && "py-1.5",
          kind === "total" && "pt-2.5",
        )}
      >
        <div className="flex flex-col gap-px items-start min-w-0 flex-1">
          <span
            className={cn(
              "self-stretch text-sm",
              kind !== "subtotal" && "text-foreground",
              kind === "subtotal" && "text-muted-foreground",
              kind === "total" && "font-semibold",
            )}
          >
            {what}
          </span>
          {kind === "line" && hasDetail && (
            <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
          )}
        </div>
        <span
          className={cn(
            "shrink-0 text-sm text-foreground text-right",
            kind === "total" && "font-semibold",
          )}
        >
          {amount}
        </span>
      </div>
    </div>
  );
}

import type { ReactNode } from "react";

export interface PaperProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function Paper({ content, breakpoint, className, ...props }: PaperProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col desk:px-10 desk:pt-10 desk:pb-11 items-start bg-card border border-border rounded-[4px] shadow-sm overflow-hidden light phone:px-5 phone:pt-5 phone:pb-6",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col desk:gap-6 items-start self-stretch phone:gap-4">{content}</div>
    </div>
  );
}

export interface PaperHeadProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  from: string;
  fromLines: string;
  title: string;
  number: string;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function PaperHead({
  from,
  fromLines,
  title,
  number,
  breakpoint,
  className,
  ...props
}: PaperHeadProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:flex-wrap desk:gap-x-6 desk:gap-y-4 items-start phone:flex-col phone:gap-3",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-0.5 items-start desk:min-w-0 desk:flex-1 desk:min-w-50 phone:self-stretch">
        <h4 className="self-stretch text-base font-semibold text-foreground">{from}</h4>
        <span className="self-stretch text-xs text-muted-foreground whitespace-pre-line">
          {fromLines}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 desk:items-end desk:shrink-0 desk:max-w-full phone:items-start">
        <span className="text-xl font-semibold text-foreground">{title}</span>
        <span className="text-[13px] leading-4.5 text-muted-foreground">{number}</span>
      </div>
    </div>
  );
}
