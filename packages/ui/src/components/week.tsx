// The frame of a week shown by day: its head, the row of days, and each day's column.
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface WeekHeadProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function WeekHead({ content, className, ...props }: WeekHeadProps) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex gap-2 pb-2.5 items-start self-stretch">{content}</div>
    </div>
  );
}

export interface WeekDaysProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function WeekDays({ content, className, ...props }: WeekDaysProps) {
  return (
    <div className={cn("flex flex-col items-start overflow-hidden", className)} {...props}>
      <div className="flex gap-2 items-start self-stretch">{content}</div>
    </div>
  );
}

export interface WeekDayProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function WeekDay({ content, className, ...props }: WeekDayProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-1 items-start">{content}</div>
    </div>
  );
}

export interface CrewWeekProps extends Omit<ComponentProps<"div">, "children" | "content"> {
  content?: ReactNode;
  className?: string;
}

export function CrewWeek({ content, className, ...props }: CrewWeekProps) {
  return (
    <div className={cn("flex flex-col items-start w-fit overflow-hidden", className)} {...props}>
      <div className="flex flex-col gap-2 pt-3 pb-3.5 items-start">{content}</div>
    </div>
  );
}
