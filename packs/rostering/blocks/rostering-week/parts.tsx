import type { ComponentProps, ReactNode } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ShiftCardProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  state?: "default" | "mine" | "uncovered" | "selected";
  kind?: ReactNode;
  time: string;
  title: string;
  hasPlace?: boolean;
  place?: string;
  person: string;
  offered?: boolean;
  offerLabel?: string;
  hasChecklist?: boolean;
  checklist?: string;
  warningLabel?: string;
  className?: string;
}

export function ShiftCard({
  state = "default",
  kind,
  time,
  title,
  hasPlace = true,
  place,
  person,
  offered = false,
  offerLabel,
  hasChecklist = false,
  checklist,
  warningLabel,
  className,
  ...props
}: ShiftCardProps) {
  return (
    <div
      className={cn(
        "flex items-start border-t border-r border-b border-border rounded-md overflow-hidden",
        state !== "mine" && "bg-background",
        state === "mine" && "bg-accent",
        (state === "mine" || state === "selected") && "ring-2 ring-ring",
        state === "uncovered" && "border-dashed",
        className,
      )}
      aria-current={state === "selected" ? true : undefined}
      {...props}
    >
      {kind && <div className="grid w-1 shrink-0 self-stretch">{kind}</div>}
      <div className="flex flex-col pl-3 pr-2 py-2 items-start min-w-0 flex-1">
        <span className="self-stretch text-xs text-muted-foreground">{time}</span>
        <span className="self-stretch text-sm font-medium text-foreground">{title}</span>
        {hasPlace && <span className="self-stretch text-xs text-foreground">{place}</span>}
        <span
          className={cn(
            "self-stretch text-xs text-foreground",
            state === "uncovered" && "font-semibold",
          )}
        >
          {person}
        </span>
        {offered && (
          <div className="flex pt-1 items-center">
            <div className="flex px-1 items-center shrink-0 border border-border rounded-[4px]">
              <span className="shrink-0 text-xs text-foreground">{offerLabel}</span>
            </div>
          </div>
        )}
        {hasChecklist && (
          <div className="flex pt-1 items-center">
            <div className="flex px-1 items-center shrink-0 border border-border rounded-[4px]">
              <span className="shrink-0 text-xs text-foreground">{checklist}</span>
            </div>
          </div>
        )}
        {state === "uncovered" && (
          <div className="flex pt-1 items-center">
            <Badge variant="destructive">{warningLabel}</Badge>
          </div>
        )}
      </div>
    </div>
  );
}

import { Button } from "../ui-button/button.tsx";

export interface CandidateRowProps extends Omit<ComponentProps<"div">, "children"> {
  kind?: "free" | "warning" | "blocked";
  name: string;
  putOnLabel: string;
  tag?: string;
  reason?: string;
  className?: string;
}

export function CandidateRow({
  kind = "free",
  name,
  putOnLabel,
  tag,
  reason,
  className,
  ...props
}: CandidateRowProps) {
  return (
    <div
      className={cn("flex gap-2 p-1.5 items-center border border-border rounded-[4px]", className)}
      {...props}
    >
      <div className="flex flex-col items-start min-w-0 flex-1">
        <div className="flex gap-1 items-center">
          <span className="shrink-0 text-sm text-foreground">{name}</span>
          {kind === "warning" && (
            <div className="flex px-1 items-center shrink-0 border border-border rounded-[4px]">
              <span className="shrink-0 text-xs text-foreground">{tag}</span>
            </div>
          )}
        </div>
        {kind === "blocked" && (
          <span className="self-stretch text-xs text-muted-foreground">{reason}</span>
        )}
      </div>
      {kind === "free" ? (
        <Button className="h-9 px-3" variant="default" size="default">
          {putOnLabel}
        </Button>
      ) : kind === "warning" ? (
        <Button className="h-9 px-3" variant="outline" size="default">
          {putOnLabel}
        </Button>
      ) : (
        <Button className="h-9 px-3" variant="outline" size="default" disabled>
          {putOnLabel}
        </Button>
      )}
    </div>
  );
}

export interface WeekHeaderProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  previousLabel: string;
  thisWeekLabel: string;
  nextLabel: string;
  className?: string;
}

export function WeekHeader({
  title,
  previousLabel,
  thisWeekLabel,
  nextLabel,
  className,
  ...props
}: WeekHeaderProps) {
  return (
    <div className={cn("flex gap-2 items-center", className)} {...props}>
      <h3 className="shrink-0 text-lg font-semibold text-foreground">{title}</h3>
      <div className="min-w-0 flex-1 h-px" />
      <div className="flex gap-2 items-center shrink-0">
        <Button className="h-9" variant="outline" size="default">
          {previousLabel}
        </Button>
        <Button className="h-9" variant="outline" size="default">
          {thisWeekLabel}
        </Button>
        <Button className="h-9" variant="outline" size="default">
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}

export interface DayColumnProps extends Omit<ComponentProps<"div">, "children"> {
  day: string;
  shifts?: ReactNode;
  className?: string;
}

export function DayColumn({ day, shifts, className, ...props }: DayColumnProps) {
  return (
    <div
      className={cn("flex flex-col p-2 items-start border border-border rounded-md", className)}
      {...props}
    >
      <span className="self-stretch text-sm font-medium text-foreground">{day}</span>
      <div className="flex flex-col gap-2 pt-2 items-start self-stretch">{shifts}</div>
    </div>
  );
}

export interface WeekCalendarProps extends Omit<ComponentProps<"div">, "children"> {
  weekHeader?: ReactNode;
  note: string;
  days?: ReactNode;
  className?: string;
}

export function WeekCalendar({ weekHeader, note, days, className, ...props }: WeekCalendarProps) {
  return (
    <div className={cn("flex flex-col gap-4 items-start", className)} {...props}>
      {weekHeader && <div className="grid self-stretch">{weekHeader}</div>}
      <span className="text-sm text-muted-foreground">{note}</span>
      <div className="flex gap-3 items-start self-stretch">{days}</div>
    </div>
  );
}
