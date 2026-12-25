import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface MakeHarderProps extends Omit<ComponentProps<"div">, "children"> {
  rule?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function MakeHarder({ rule, breakpoint, className, ...props }: MakeHarderProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex gap-2 desk:items-center desk:w-fit phone:flex-col phone:items-start",
        className,
      )}
      {...props}
    >
      <span className="desk:shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
        {t("gym.programs.makeItHarder")}
      </span>
      <div className="flex flex-col items-start desk:shrink-0 phone:self-stretch">{rule}</div>
    </div>
  );
}
