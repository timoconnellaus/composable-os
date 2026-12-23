import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { InsertPoint } from "../ui-inline-edit/inline-edit.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface SessionTabsProps extends Omit<ComponentProps<"div">, "children"> {
  tabs?: ReactNode;
  sessionPress?: Partial<ComponentProps<typeof InsertPoint>>;
  gymProgramsAddSessionPress?: Partial<ComponentProps<typeof Button>>;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function SessionTabs({
  tabs,
  sessionPress,
  gymProgramsAddSessionPress,
  breakpoint,
  className,
  ...props
}: SessionTabsProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-4 items-center border-b border-border phone:gap-1 phone:overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex desk:gap-4 items-center shrink-0 phone:gap-1">{tabs}</div>
      <Button
        className="w-11 shrink-0 h-11 desk:hidden"
        aria-label={t("gym.programs.addSession")}
        variant="ghost"
        size="icon-touch"
        {...gymProgramsAddSessionPress}
      >
        <PlusIcon />
      </Button>
      <InsertPoint className="phone:hidden" label={t("gym.programs.session")} {...sessionPress} />
    </div>
  );
}
