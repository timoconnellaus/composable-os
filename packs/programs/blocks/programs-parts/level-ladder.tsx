import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface LevelLadderProps extends Omit<ComponentProps<"div">, "children"> {
  columns?: ReactNode;
  hasCountLabel?: boolean;
  countLabel?: string;
  levels?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function LevelLadder({
  columns,
  hasCountLabel = true,
  countLabel,
  levels,
  breakpoint,
  className,
  ...props
}: LevelLadderProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col items-start", className)}
      {...props}
    >
      <div className="flex pb-0.5 items-center self-stretch">
        <div className="flex items-start w-8.5 shrink-0 h-5 phone:hidden" />
        <span className="min-w-0 flex-1 text-[11px] leading-3.5 text-muted-foreground">
          {t("gym.programs.level")}
        </span>
        {hasCountLabel && (
          <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground desk:hidden">
            {countLabel}
          </span>
        )}
        <div className="flex items-start shrink-0 phone:hidden">{columns}</div>
        {hasCountLabel && (
          <div className="flex pr-1 justify-end items-start w-32.5 shrink-0 phone:hidden">
            <span className="shrink-0 text-[11px] leading-3.5 text-muted-foreground">
              {countLabel}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-col items-start self-stretch">{levels}</div>
    </div>
  );
}
