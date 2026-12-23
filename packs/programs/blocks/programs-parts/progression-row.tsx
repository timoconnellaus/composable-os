import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon, GripVerticalIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgressionRowProps extends Omit<ComponentProps<"div">, "children"> {
  state?: "default" | "focused";
  code: string;
  meter?: ReactNode;
  name: string;
  detail: string;
  covers?: ReactNode;
  total: string;
  ladder?: ReactNode;
  gymProgramsMovePress?: Partial<ComponentProps<typeof Button>>;
  gymProgramsRowMorePress?: Partial<ComponentProps<typeof Button>>;
  links?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function ProgressionRow({
  state = "default",
  code,
  meter,
  name,
  detail,
  covers,
  total,
  ladder,
  gymProgramsMovePress,
  gymProgramsRowMorePress,
  links,
  breakpoint,
  className,
  ...props
}: ProgressionRowProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-3 desk:pt-3 desk:pb-3.5 items-start border-b border-border phone:flex-col phone:gap-2 phone:py-3",
        className,
      )}
      {...props}
    >
      <div className="flex gap-2 items-center self-stretch desk:hidden">
        <span className="w-6.5 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums text-muted-foreground">
          {code}
        </span>
        <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <div className="flex gap-2 items-center self-stretch">
            <div className="flex items-center shrink-0">{meter}</div>
            <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{name}</span>
          </div>
          <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
        </div>
        <Button
          className="w-11 shrink-0 h-11"
          aria-label={t("gym.programs.rowMore")}
          variant="ghost"
          size="icon-touch"
          {...gymProgramsRowMorePress}
        >
          <EllipsisIcon />
        </Button>
      </div>
      <div className="flex gap-2 items-center self-stretch desk:hidden">
        <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">
          {t("gym.programs.levels")}
        </span>
        <div className="flex items-center shrink-0">{covers}</div>
        <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{total}</span>
      </div>
      <div className="flex flex-col items-start self-stretch desk:hidden">{links}</div>
      <span className="w-8.5 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums text-muted-foreground phone:hidden">
        {code}
      </span>
      <div className="flex flex-col gap-0.5 items-start w-62.5 shrink-0 phone:hidden">
        <div className="flex gap-2 items-center self-stretch">
          <div className="flex items-center shrink-0">{meter}</div>
          <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{name}</span>
          {state === "focused" && (
            <div className="flex items-center shrink-0 h-5 phone:hidden">
              <Button
                className="w-11 shrink-0 h-11"
                aria-label={t("gym.programs.move")}
                variant="ghost"
                size="icon-touch"
                {...gymProgramsMovePress}
              >
                <GripVerticalIcon />
              </Button>
              <Button
                className="w-11 shrink-0 h-11"
                aria-label={t("gym.programs.rowMore")}
                variant="ghost"
                size="icon-touch"
                {...gymProgramsRowMorePress}
              >
                <EllipsisIcon />
              </Button>
            </div>
          )}
        </div>
        <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
        <div className="flex gap-2 pt-1.5 items-center self-stretch">
          <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">
            {t("gym.programs.levels")}
          </span>
          <div className="flex items-center shrink-0">{covers}</div>
          <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{total}</span>
        </div>
        {state === "focused" && (
          <div className="flex flex-col gap-1 pt-1.5 items-start self-stretch phone:hidden">
            {links}
          </div>
        )}
      </div>
      <div className="flex flex-col items-start desk:min-w-0 desk:flex-1 phone:self-stretch">
        {ladder}
      </div>
    </div>
  );
}
