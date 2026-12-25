// A day's schedule: visits, drives between them, day notes, the hours and the line at the time
// now, by person or by day.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

export interface VisitChipProps extends Omit<ComponentProps<"div">, "children"> {
  state?: "default" | "done" | "selected" | "attention" | "free" | "away" | "empty";
  time?: string;
  where?: string;
  what?: string;
  note?: string;
  hasWhat?: boolean;
  className?: string;
}

export function VisitChip({
  state = "default",
  time,
  where,
  what,
  note,
  hasWhat = true,
  className,
  ...props
}: VisitChipProps) {
  return (
    <div
      className={cn(
        "flex flex-col px-2 py-1 items-start border rounded-sm overflow-hidden",
        (state === "default" || state === "attention") && "bg-card",
        (state === "default" || state === "done" || state === "attention" || state === "empty") &&
          "border-border",
        state === "done" && "bg-muted/50",
        state === "selected" && "bg-accent border-foreground inset-ring inset-ring-foreground",
        state === "free" && "border-foreground/60",
        (state === "free" || state === "empty") && "border-dashed",
        state === "away" && "bg-muted border-muted",
        state === "empty" && "justify-center h-10.5",
        className,
      )}
      aria-current={state === "selected" ? true : undefined}
      {...props}
    >
      {state === "away" && (
        <span className="h-4 shrink-0 self-stretch text-xs text-muted-foreground truncate">
          {time}
        </span>
      )}
      {(state === "default" ||
        state === "done" ||
        state === "selected" ||
        state === "attention" ||
        state === "free") && (
        <div className="flex gap-1.5 items-center self-stretch">
          <span
            className={cn(
              "shrink-0 text-xs",
              state !== "done" && "font-medium text-foreground",
              state === "done" && "text-muted-foreground",
            )}
          >
            {time}
          </span>
          <span
            className={cn(
              "min-w-0 flex-1 h-3.75 text-xs leading-3.75 truncate",
              state !== "done" && "text-foreground",
              state === "done" && "text-muted-foreground",
            )}
          >
            {where}
          </span>
        </div>
      )}
      {state === "attention" && (
        <span className="h-4 shrink-0 self-stretch text-xs font-medium text-destructive truncate">
          {note}
        </span>
      )}
      {state !== "empty" && (!(state === "attention") || hasWhat) && (
        <span
          className={cn(
            "self-stretch text-xs text-muted-foreground",
            state === "away" && "h-4 shrink-0 truncate",
          )}
        >
          {what}
        </span>
      )}
    </div>
  );
}

export interface VisitBlockProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  state?: "default" | "done" | "now" | "attention" | "selected" | "was" | "goes" | "noted";
  title: string;
  hasLine?: boolean;
  line?: string;
  hasFact?: boolean;
  fact?: string;
  note?: string;
  className?: string;
}

export function VisitBlock({
  state = "default",
  title,
  hasLine = true,
  line,
  hasFact = true,
  fact,
  note,
  className,
  ...props
}: VisitBlockProps) {
  return (
    <div
      className={cn(
        "flex items-start h-15.75 rounded-sm overflow-hidden",
        (state === "default" ||
          state === "now" ||
          state === "attention" ||
          state === "goes" ||
          state === "noted") &&
          "bg-card",
        (state === "default" ||
          state === "done" ||
          state === "now" ||
          state === "attention" ||
          state === "was" ||
          state === "noted") &&
          "border border-border",
        state === "done" && "bg-muted/50",
        state === "selected" && "bg-accent",
        (state === "selected" || state === "goes") && "border-2 border-foreground",
        state === "was" && "border-dashed",
        className,
      )}
      aria-current={state === "selected" ? true : undefined}
      {...props}
    >
      {state === "now" && <div className="w-0.75 shrink-0 self-stretch bg-foreground" />}
      <div className="flex flex-col px-2 py-1 items-start min-w-0 flex-1">
        <span
          className={cn(
            "h-3.75 shrink-0 self-stretch text-[13px] leading-3.75 font-medium truncate",
            (state === "default" ||
              state === "now" ||
              state === "attention" ||
              state === "selected" ||
              state === "goes" ||
              state === "noted") &&
              "text-foreground",
            (state === "done" || state === "was") && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        {(state === "now" || state === "attention" || state === "noted") && (
          <span
            className={cn(
              "h-3.75 shrink-0 self-stretch text-xs leading-3.75 font-medium truncate",
              state !== "attention" && "text-foreground",
              state === "attention" && "text-destructive",
            )}
          >
            {note}
          </span>
        )}
        {hasLine && (
          <span className="h-3.75 shrink-0 self-stretch text-xs leading-3.75 text-muted-foreground truncate">
            {line}
          </span>
        )}
        {hasFact && (
          <span className="h-3.75 shrink-0 self-stretch text-xs leading-3.75 text-muted-foreground truncate">
            {fact}
          </span>
        )}
      </div>
    </div>
  );
}

export interface DriveSegmentProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  className?: string;
}

export function DriveSegment({ label, className, ...props }: DriveSegmentProps) {
  return (
    <div
      className={cn("flex gap-2 pl-3.5 pr-2.5 items-center w-fit bg-background", className)}
      {...props}
    >
      <div className="w-0.5 shrink-0 self-stretch bg-border" />
      <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">{label}</span>
    </div>
  );
}

export interface DayNoteProps extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  className?: string;
}

export function DayNote({ label, className, ...props }: DayNoteProps) {
  return (
    <div
      className={cn(
        "flex gap-2 px-2.5 items-center w-fit bg-muted rounded-sm overflow-hidden",
        className,
      )}
      {...props}
    >
      <span className="w-70 shrink-0 h-3.75 text-xs leading-3.75 text-muted-foreground truncate">
        {label}
      </span>
    </div>
  );
}

export interface HourRowProps extends Omit<ComponentProps<"div">, "children"> {
  hour: string;
  className?: string;
}

export function HourRow({ hour, className, ...props }: HourRowProps) {
  return (
    <div className={cn("flex gap-2 items-start w-fit", className)} {...props}>
      <span className="w-11 shrink-0 text-[11px] leading-3.5 text-muted-foreground text-right">
        {hour}
      </span>
      <div className="w-229 shrink-0 h-px bg-border" />
    </div>
  );
}

export interface NowLineProps extends Omit<ComponentProps<"div">, "children"> {
  time: string;
  className?: string;
}

export function NowLine({ time, className, ...props }: NowLineProps) {
  return (
    <div className={cn("flex gap-1.5 items-center w-fit", className)} {...props}>
      <span className="w-13 shrink-0 text-[11px] leading-3.5 font-medium text-foreground text-right">
        {time}
      </span>
      <div className="w-227.5 shrink-0 h-0.5 bg-foreground" />
    </div>
  );
}

export interface RunHeadProps extends Omit<ComponentProps<"div">, "children"> {
  crew: string;
  van: string;
  licence: string;
  start: string;
  hasSum?: boolean;
  sum?: string;
  className?: string;
}

export function RunHead({
  crew,
  van,
  licence,
  start,
  hasSum = true,
  sum,
  className,
  ...props
}: RunHeadProps) {
  return (
    <div className={cn("flex flex-col gap-0.5 pb-2 items-start", className)} {...props}>
      <div className="flex gap-2 items-baseline self-stretch">
        <span className="shrink-0 text-sm font-semibold text-foreground">{crew}</span>
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">{van}</span>
      </div>
      <span className="h-3.75 shrink-0 self-stretch text-xs leading-3.75 text-muted-foreground truncate">
        {licence}
      </span>
      <span className="h-3.75 shrink-0 self-stretch text-xs leading-3.75 text-muted-foreground truncate">
        {start}
      </span>
      {hasSum && <span className="self-stretch text-xs text-muted-foreground">{sum}</span>}
    </div>
  );
}

export interface PersonBandProps extends Omit<ComponentProps<"div">, "children"> {
  name: string;
  line: string;
  className?: string;
}

export function PersonBand({ name, line, className, ...props }: PersonBandProps) {
  return (
    <div className={cn("flex gap-2 items-baseline w-fit", className)} {...props}>
      <span className="shrink-0 text-sm font-medium text-foreground">{name}</span>
      <span className="w-78.25 shrink-0 h-3.75 text-xs leading-3.75 text-muted-foreground truncate">
        {line}
      </span>
    </div>
  );
}

export interface DayHeadProps extends Omit<ComponentProps<"div">, "children"> {
  today?: boolean;
  day: string;
  load: string;
  className?: string;
}

export function DayHead({ today = false, day, load, className, ...props }: DayHeadProps) {
  return (
    <div className={cn("flex flex-col items-start", className)} {...props}>
      <span
        className={cn(
          "text-[13px] leading-4.5 text-foreground",
          !today && "font-medium",
          today && "font-semibold",
        )}
      >
        {day}
      </span>
      <span className="text-xs text-muted-foreground">{load}</span>
    </div>
  );
}
