import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface PersonSummaryProps extends Omit<ComponentProps<"div">, "children"> {
  hasGoal?: boolean;
  goal?: string;
  hasLevels?: boolean;
  levels?: string;
  last: string;
  className?: string;
}

export function PersonSummary({
  hasGoal = true,
  goal,
  hasLevels = true,
  levels,
  last,
  className,
  ...props
}: PersonSummaryProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 px-3 py-2.5 items-start bg-muted/50 border border-border rounded-lg",
        className,
      )}
      {...props}
    >
      {hasGoal && (
        <div className="flex gap-2 items-start self-stretch">
          <span className="w-24 shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
            {t("gym.programs.summary.goal")}
          </span>
          <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-muted-foreground">
            {goal}
          </span>
        </div>
      )}
      {hasLevels && (
        <div className="flex gap-2 items-start self-stretch">
          <span className="w-24 shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
            {t("gym.programs.summary.levels")}
          </span>
          <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-muted-foreground">
            {levels}
          </span>
        </div>
      )}
      <div className="flex gap-2 items-start self-stretch">
        <span className="w-24 shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
          {t("gym.programs.summary.last")}
        </span>
        <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-muted-foreground">{last}</span>
      </div>
    </div>
  );
}
