import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon, GripVerticalIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ExerciseRowProps extends Omit<ComponentProps<"div">, "children"> {
  state?: "default" | "focused" | "fault";
  code: string;
  name: string;
  nameEdit?: ReactNode;
  hasDetail?: boolean;
  detail?: string;
  hasNote?: boolean;
  noteFor?: string;
  noteForEdit?: ReactNode;
  note?: string;
  noteEdit?: ReactNode;
  sets?: ReactNode;
  hasProgress?: boolean;
  progress?: ReactNode;
  gymProgramsMovePress?: Partial<ComponentProps<typeof Button>>;
  gymProgramsRowMorePress?: Partial<ComponentProps<typeof Button>>;
  links?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function ExerciseRow({
  state = "default",
  code,
  name,
  nameEdit,
  hasDetail = true,
  detail,
  hasNote = false,
  noteFor,
  noteForEdit,
  note,
  noteEdit,
  sets,
  hasProgress = false,
  progress,
  gymProgramsMovePress,
  gymProgramsRowMorePress,
  links,
  breakpoint,
  className,
  ...props
}: ExerciseRowProps) {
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
        <span
          className={cn(
            "w-6.5 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums",
            state !== "fault" && "phone:text-muted-foreground",
            state === "fault" && "phone:text-destructive",
          )}
        >
          {code}
        </span>
        <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
          <span className="self-stretch text-sm font-medium text-foreground">
            {nameEdit ?? name}
          </span>
          {hasDetail && (
            <span className="self-stretch text-xs text-muted-foreground">{detail}</span>
          )}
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
      {hasNote && (
        <div className="flex items-start self-stretch desk:hidden">
          <div className="flex gap-1 pl-2 items-start min-w-0 flex-1 border-l-2 border-border">
            <span className="shrink-0 text-xs font-medium text-foreground">
              {noteForEdit ?? noteFor}
            </span>
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">{noteEdit ?? note}</span>
          </div>
        </div>
      )}
      <span
        className={cn(
          "w-8.5 shrink-0 text-[13px] leading-4.5 font-medium tabular-nums phone:hidden",
          state !== "fault" && "desk:text-muted-foreground",
          state === "fault" && "desk:text-destructive",
        )}
      >
        {code}
      </span>
      <div className="flex flex-col gap-0.5 items-start w-62.5 shrink-0 phone:hidden">
        <div className="flex gap-1 items-start self-stretch">
          <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
            {nameEdit ?? name}
          </span>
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
        {hasDetail && <span className="self-stretch text-xs text-muted-foreground">{detail}</span>}
        {state === "focused" && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 items-start self-stretch phone:hidden">
            {links}
          </div>
        )}
        {hasNote && (
          <div className="flex pt-1.5 items-start self-stretch">
            <div className="flex gap-1 pl-2 items-start min-w-0 flex-1 border-l-2 border-border">
              <span className="shrink-0 text-xs font-medium text-foreground">
                {noteForEdit ?? noteFor}
              </span>
              <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                {noteEdit ?? note}
              </span>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-col items-start desk:min-w-0 desk:flex-1 phone:self-stretch">
        {sets}
      </div>
      {hasProgress && (
        <div className="flex desk:pt-4.5 items-start desk:shrink-0 phone:self-stretch">
          {progress}
        </div>
      )}
      <div className="flex flex-wrap gap-x-1 gap-y-2.5 items-start self-stretch desk:hidden">
        {links}
      </div>
    </div>
  );
}
