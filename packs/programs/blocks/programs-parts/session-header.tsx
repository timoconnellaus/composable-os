import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface SessionHeaderProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  kind?: "class" | "person" | "online";
  title: string;
  titleEdit?: ReactNode;
  meta: string;
  gymProgramsSessionMorePress?: Partial<ComponentProps<typeof Button>>;
  tabs?: ReactNode;
  hasGoal?: boolean;
  goal?: string;
  avatarChildren?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function SessionHeader({
  kind = "class",
  title,
  titleEdit,
  meta,
  gymProgramsSessionMorePress,
  tabs,
  hasGoal = true,
  goal,
  avatarChildren,
  breakpoint,
  className,
  ...props
}: SessionHeaderProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn("flex flex-col gap-2 items-start", className)}
      {...props}
    >
      <div className="flex gap-3 items-start self-stretch">
        <div className="flex flex-col gap-1 items-start min-w-0 flex-1">
          <h3 className="self-stretch text-lg font-semibold text-foreground">
            {titleEdit ?? title}
          </h3>
          <div className="flex flex-wrap gap-x-2 gap-y-1.5 items-center self-stretch">
            {kind === "person" && (
              <Avatar size="sm">
                <AvatarFallback>{avatarChildren}</AvatarFallback>
              </Avatar>
            )}
            <span
              className={cn(
                "desk:shrink-0 desk:max-w-full text-[13px] leading-4.5 text-muted-foreground",
                kind === "person" && "phone:shrink-0 phone:max-w-full",
                kind !== "person" && "phone:min-w-0 phone:flex-1",
              )}
            >
              {meta}
            </span>
            {kind === "person" && hasGoal && (
              <Badge className="max-w-full" variant="secondary">
                {goal}
              </Badge>
            )}
          </div>
        </div>
        <>
          <Button
            className="w-8 shrink-0 h-8 phone:hidden"
            aria-label={t("gym.programs.sessionMore")}
            variant="ghost"
            size="icon-sm"
            {...gymProgramsSessionMorePress}
          >
            <EllipsisIcon />
          </Button>
          <Button
            className="w-11 shrink-0 h-11 desk:hidden"
            aria-label={t("gym.programs.sessionMore")}
            variant="ghost"
            size="icon-touch"
            {...gymProgramsSessionMorePress}
          >
            <EllipsisIcon />
          </Button>
        </>
      </div>
      <div className="flex flex-col items-start self-stretch">{tabs}</div>
    </div>
  );
}
