import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface FillBarProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  rule?: ReactNode;
  gymProgramsCancelPress?: Partial<ComponentProps<typeof Button>>;
  gymProgramsFillPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

export function FillBar({
  title,
  rule,
  gymProgramsCancelPress,
  gymProgramsFillPress,
  className,
  ...props
}: FillBarProps) {
  return (
    <div className={cn("flex gap-3 px-3 py-2 items-center w-fit", className)} {...props}>
      <span className="shrink-0 text-[13px] leading-4.5 font-medium text-foreground">{title}</span>
      <div className="flex items-start w-57.5 shrink-0">{rule}</div>
      <Button className="h-8" variant="ghost" size="sm" {...gymProgramsCancelPress}>
        {t("gym.programs.cancel")}
      </Button>
      <Button className="h-8" variant="default" size="sm" {...gymProgramsFillPress}>
        {t("gym.programs.fill")}
      </Button>
    </div>
  );
}
