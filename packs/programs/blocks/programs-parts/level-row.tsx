import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Button } from "../ui-button/button.tsx";
import { InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface LevelRowProps extends Omit<ComponentProps<"div">, "children"> {
  mode?: "count" | "person";
  state?: "covered" | "uncovered" | "here";
  mark?: ReactNode;
  level: string;
  name: string;
  sets?: ReactNode;
  count?: ReactNode;
  moveOn?: string;
  addSetsPress?: Partial<ComponentProps<typeof InsertPoint>>;
  progress?: ReactNode;
  gymProgramsAddSetsPress?: Partial<ComponentProps<typeof Button>>;
  avatarChildren?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function LevelRow({
  mode = "count",
  state = "covered",
  mark,
  level,
  name,
  sets,
  count,
  moveOn,
  addSetsPress,
  progress,
  gymProgramsAddSetsPress,
  avatarChildren,
  breakpoint,
  className,
  ...props
}: LevelRowProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col desk:py-0.5 items-start rounded-sm phone:gap-1",
        state === "here" && "bg-accent phone:p-2",
        state !== "here" && "phone:py-2",
        className,
      )}
      {...props}
    >
      <div className="flex items-center self-stretch phone:gap-2">
        <div
          className={cn(
            "flex gap-1.5 desk:pl-1 desk:items-center shrink-0 desk:h-7.5 phone:items-end phone:w-6.5 phone:h-4",
            mode === "count" && "desk:w-8.5",
            mode === "person" && "desk:w-15",
          )}
        >
          <div className="flex items-end shrink-0 desk:hidden">{mark}</div>
          <span className="shrink-0 text-[11px] leading-3.5 font-medium tabular-nums text-muted-foreground desk:hidden">
            {level}
          </span>
          <div className="flex gap-1.5 items-end shrink-0 h-4 phone:hidden">
            <div className="flex items-end shrink-0">{mark}</div>
            <span className="shrink-0 text-[11px] leading-3.5 font-medium tabular-nums text-muted-foreground">
              {level}
            </span>
          </div>
          {state === "here" && (
            <Avatar className="phone:hidden" size="sm">
              <AvatarFallback>{avatarChildren}</AvatarFallback>
            </Avatar>
          )}
        </div>
        {state === "here" && (
          <Avatar className="desk:hidden" size="sm">
            <AvatarFallback>{avatarChildren}</AvatarFallback>
          </Avatar>
        )}
        <span
          className={cn(
            "min-w-0 flex-1 desk:text-[13px] desk:leading-4.5 phone:text-sm",
            state !== "uncovered" && "text-foreground",
            state === "uncovered" && "text-muted-foreground",
            state === "here" && "font-medium",
          )}
        >
          {name}
        </span>
        {state === "uncovered" && (
          <Button
            className="h-11 min-w-11 text-muted-foreground desk:hidden"
            variant="link"
            size="touch"
            {...gymProgramsAddSetsPress}
          >
            <PlusIcon />
            {t("gym.programs.addSets")}
          </Button>
        )}
        {mode === "count" && state === "covered" && (
          <div className="flex flex-col items-start shrink-0 desk:hidden">{count}</div>
        )}
        {state === "uncovered" && (
          <div
            className={cn(
              "flex items-center shrink-0 h-7.5 phone:hidden",
              mode === "count" && "desk:w-79.5",
              mode === "person" && "desk:w-102.5",
            )}
          >
            {/* The levels are 34 apart: a taller press would take the level's above. */}
            <InsertPoint
              className="pointer-coarse:min-h-7.5"
              label={t("gym.programs.addSets")}
              {...addSetsPress}
            />
          </div>
        )}
        {state !== "uncovered" && (
          <div className="flex items-start shrink-0 phone:hidden">{sets}</div>
        )}
        {((mode === "person" && state === "covered") ||
          (mode === "person" && state === "here")) && (
          <div className="flex pr-1 justify-end items-center w-55.5 shrink-0 h-7.5 phone:hidden">
            {progress}
          </div>
        )}
        {mode === "count" && state === "covered" && (
          <div className="flex pr-1 justify-end items-center w-32.5 shrink-0 h-7.5 phone:hidden">
            {count}
          </div>
        )}
      </div>
      {state !== "uncovered" && (
        <div className="flex flex-col items-start self-stretch desk:hidden">{sets}</div>
      )}
      {state === "here" && (
        <div className="flex flex-col items-start self-stretch desk:hidden">{progress}</div>
      )}
      {state !== "uncovered" && (
        <span className="self-stretch text-xs text-muted-foreground desk:hidden">{moveOn}</span>
      )}
      {state !== "uncovered" && (
        <div
          className={cn(
            "flex pb-1 items-start self-stretch phone:hidden",
            mode === "count" && "desk:pl-8.5",
            mode === "person" && "desk:pl-15",
          )}
        >
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{moveOn}</span>
        </div>
      )}
    </div>
  );
}
