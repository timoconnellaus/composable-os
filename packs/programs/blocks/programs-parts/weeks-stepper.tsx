import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface WeeksStepperProps extends Omit<ComponentProps<"div">, "children"> {
  fewerPress?: Partial<ComponentProps<typeof Button>>;
  value: string;
  morePress?: Partial<ComponentProps<typeof Button>>;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function WeeksStepper({
  fewerPress,
  value,
  morePress,
  breakpoint,
  className,
  ...props
}: WeeksStepperProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex gap-2 items-center w-fit", className)}
      {...props}
    >
      <>
        <Button className="h-8 phone:hidden" variant="outline" size="sm" {...fewerPress}>
          −
        </Button>
        <Button
          className="h-11 min-w-11 desk:hidden"
          variant="outline"
          size="touch"
          {...fewerPress}
        >
          −
        </Button>
      </>
      <div className="flex justify-center items-start w-7 shrink-0">
        <span className="shrink-0 text-sm font-medium tabular-nums text-foreground">{value}</span>
      </div>
      <>
        <Button className="h-8 phone:hidden" variant="outline" size="sm" {...morePress}>
          +
        </Button>
        <Button className="h-11 min-w-11 desk:hidden" variant="outline" size="touch" {...morePress}>
          +
        </Button>
      </>
      <span className="shrink-0 text-sm text-foreground">{t("gym.programs.weeksUnit")}</span>
    </div>
  );
}
