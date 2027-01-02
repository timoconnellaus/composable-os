// A board's cards and columns: a card names a record with a line, its facts and what needs
// attention, and a column holds the cards of one state.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface BoardCardProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  hasLine?: boolean;
  line?: string;
  hasFact1?: boolean;
  fact1?: string;
  hasFact2?: boolean;
  fact2?: string;
  hasAttention?: boolean;
  attention?: string;
  /** `plain` for good news that still needs someone (a reply): red is for what is wrong or late. */
  attentionTone?: "late" | "plain";
  className?: string;
}

export function BoardCard({
  title,
  hasLine = true,
  line,
  hasFact1 = true,
  fact1,
  hasFact2 = true,
  fact2,
  hasAttention = false,
  attention,
  attentionTone = "late",
  className,
  ...props
}: BoardCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 p-3 items-start bg-card border border-border rounded-md shadow-xs",
        className,
      )}
      {...props}
    >
      <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
      {hasLine && <span className="self-stretch text-xs text-muted-foreground">{line}</span>}
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 items-center self-stretch">
        {hasFact1 && (
          <span className="shrink-0 max-w-full text-xs text-muted-foreground">{fact1}</span>
        )}
        {hasFact2 && (
          <span className="shrink-0 max-w-full text-xs text-muted-foreground">{fact2}</span>
        )}
      </div>
      {hasAttention && (
        <span
          className={cn(
            "self-stretch text-xs font-medium",
            attentionTone === "late" ? "text-destructive" : "text-foreground",
          )}
        >
          {attention}
        </span>
      )}
    </div>
  );
}

import { PageCount } from "@composable-os/ui/components/page-header";
import type { ReactNode } from "react";

export interface BoardColumnProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  value: number;
  cards?: ReactNode;
  className?: string;
}

export function BoardColumn({ label, value, cards, className, ...props }: BoardColumnProps) {
  return (
    <div
      className={cn("flex flex-col gap-2 p-2 items-start bg-muted rounded-lg", className)}
      {...props}
    >
      <div className="flex gap-2 px-1 pt-1 pb-0.5 items-center self-stretch">
        <span className="shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
          {label}
        </span>
        <PageCount value={value} />
      </div>
      <div className="flex flex-col gap-2 items-start self-stretch">{cards}</div>
    </div>
  );
}
