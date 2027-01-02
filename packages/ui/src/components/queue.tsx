// Work waiting for someone, in groups: a row for each item, with its own action.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface QueueProps extends Omit<ComponentProps<"div">, "children"> {
  groups?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function Queue({ groups, breakpoint, className, ...props }: QueueProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col desk:gap-5 desk:px-6 desk:pt-5 desk:pb-8 items-start phone:gap-4 phone:px-4 phone:pt-4 phone:pb-6",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-6 items-start self-stretch">{groups}</div>
    </div>
  );
}

import { Badge } from "@composable-os/ui/components/badge";

export interface QueueGroupProps extends Omit<ComponentProps<"div">, "children"> {
  tone?: "plain" | "attention";
  label: string;
  count: number;
  hasNote?: boolean;
  note?: string;
  rows?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function QueueGroup({
  tone = "plain",
  label,
  count,
  hasNote = false,
  note,
  rows,
  breakpoint,
  className,
  ...props
}: QueueGroupProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col gap-2 items-start", className)}
      {...props}
    >
      <div className="flex flex-wrap gap-x-2 gap-y-1 items-center">
        <span
          className={cn(
            "text-sm font-medium",
            tone === "plain" && "text-foreground",
            tone === "attention" && "text-destructive",
          )}
        >
          {label}
        </span>
        <Badge variant="secondary">{count}</Badge>
        {hasNote && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      <div className="flex flex-col items-start self-stretch bg-card border border-border rounded-md overflow-hidden">
        {rows}
      </div>
    </div>
  );
}

export interface WorkRowProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  state?: "default" | "open";
  divider?: boolean;
  title: string;
  hasAttention?: boolean;
  attention?: string;
  hasName?: boolean;
  name?: string;
  hasLine?: boolean;
  line?: string;
  hasFact1?: boolean;
  fact1?: string;
  hasFact2?: boolean;
  fact2?: string;
  strongFact2?: boolean;
  hasFact3?: boolean;
  fact3?: string;
  hasAction?: boolean;
  action?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function WorkRow({
  state = "default",
  divider = true,
  title,
  hasAttention = false,
  attention,
  hasName = false,
  name,
  hasLine = true,
  line,
  hasFact1 = true,
  fact1,
  hasFact2 = true,
  fact2,
  strongFact2 = false,
  hasFact3 = true,
  fact3,
  hasAction = false,
  action,
  breakpoint,
  className,
  ...props
}: WorkRowProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col items-start",
        state === "default" && "hover:bg-muted/50",
        state === "open" && "bg-muted",
        className,
      )}
      {...props}
    >
      {divider && <div className="h-px shrink-0 self-stretch bg-border" />}
      <div className="flex desk:gap-4 px-4 desk:py-3 desk:items-center self-stretch phone:flex-col phone:gap-2.5 phone:pt-3 phone:pb-3.5 phone:items-start">
        <div className="flex flex-col gap-0.5 items-start desk:min-w-0 desk:flex-1 phone:self-stretch">
          <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
          <div className="flex desk:gap-2 desk:items-center self-stretch phone:flex-col phone:gap-0.5 phone:items-start">
            {hasAttention && (
              <span className="desk:shrink-0 text-xs font-medium text-destructive">
                {attention}
              </span>
            )}
            {hasName && <span className="text-xs text-muted-foreground desk:hidden">{name}</span>}
            {hasName && (
              <div className="flex gap-1.5 items-center shrink-0 phone:hidden">
                <span className="shrink-0 text-xs text-muted-foreground">{name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">·</span>
              </div>
            )}
            {hasLine && (
              <span className="desk:min-w-0 desk:flex-1 desk:min-w-6 text-xs text-muted-foreground desk:truncate phone:self-stretch">
                {line}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 items-center self-stretch desk:hidden">
          {hasFact1 && (
            <span className="shrink-0 max-w-full text-xs text-muted-foreground">{fact1}</span>
          )}
          {hasFact2 && (
            <span className="shrink-0 max-w-full text-xs text-muted-foreground">{fact2}</span>
          )}
          {strongFact2 && (
            <span className="shrink-0 max-w-full text-xs font-semibold text-primary-ink">
              {fact2}
            </span>
          )}
          {hasFact3 && (
            <span className="shrink-0 max-w-full text-xs text-muted-foreground">{fact3}</span>
          )}
        </div>
        {hasFact1 && (
          <span className="w-38 shrink-0 text-[13px] leading-4.5 text-muted-foreground truncate phone:hidden">
            {fact1}
          </span>
        )}
        {hasFact2 && (
          <span className="shrink-0 min-w-23 text-[13px] leading-4.5 text-muted-foreground truncate phone:hidden">
            {fact2}
          </span>
        )}
        {strongFact2 && (
          <span className="shrink-0 min-w-23 text-[13px] leading-4.5 font-semibold text-primary-ink truncate phone:hidden">
            {fact2}
          </span>
        )}
        {hasFact3 && (
          <span className="w-47 shrink-0 text-[13px] leading-4.5 text-muted-foreground truncate phone:hidden">
            {fact3}
          </span>
        )}
        {hasAction && (
          <div className="flex gap-2 desk:justify-end items-center desk:w-40 desk:shrink-0 phone:flex-col phone:self-stretch">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

import { Button } from "@composable-os/ui/components/button";
import { CircleCheckIcon } from "lucide-react";

export interface RowActionProps extends Omit<ComponentProps<"div">, "children"> {
  touch?: boolean;
  state?: "ready" | "done";
  label?: string;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  result?: string;
  undoLabel?: string;
  undoPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

export function RowAction({
  touch = false,
  state = "ready",
  label,
  buttonPress,
  result,
  undoLabel,
  undoPress,
  className,
  ...props
}: RowActionProps) {
  return (
    <div
      className={cn(
        "flex gap-2 items-center",
        !touch && "w-fit",
        touch && state === "done" && "h-11",
        className,
      )}
      {...props}
    >
      {state === "done" && <CircleCheckIcon className="size-4 shrink-0" />}
      {state === "done" && (
        <span
          className={cn(
            "text-[13px] leading-4.5 text-muted-foreground",
            !touch && "shrink-0",
            touch && "min-w-0 flex-1",
          )}
        >
          {result}
        </span>
      )}
      {state === "done" && (
        <Button variant="link" size="inline" {...undoPress}>
          {undoLabel}
        </Button>
      )}
      {state === "ready" &&
        (!touch ? (
          <Button className="h-8" variant="outline" size="sm" {...buttonPress}>
            {label}
          </Button>
        ) : (
          <Button className="min-w-0 flex-1 h-11" variant="outline" size="default" {...buttonPress}>
            {label}
          </Button>
        ))}
    </div>
  );
}
