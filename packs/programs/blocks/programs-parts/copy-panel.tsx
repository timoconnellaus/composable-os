import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface CopyPanelProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  title: string;
  weeks?: ReactNode;
  hasRule?: boolean;
  rule?: ReactNode;
  hasPreview?: boolean;
  preview?: ReactNode;
  where: string;
  gymProgramsCancelPress?: Partial<ComponentProps<typeof Button>>;
  confirm: string;
  confirmPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

export function CopyPanel({
  title,
  weeks,
  hasRule = true,
  rule,
  hasPreview = true,
  preview,
  where,
  gymProgramsCancelPress,
  confirm,
  confirmPress,
  className,
  ...props
}: CopyPanelProps) {
  return (
    <div className={cn("flex flex-col gap-3 p-4 items-start", className)} {...props}>
      <span className="self-stretch text-[13px] leading-4.5 font-medium text-foreground">
        {title}
      </span>
      <div className="flex flex-wrap gap-x-4 gap-y-2 items-start self-stretch">{weeks}</div>
      {hasRule && <div className="flex flex-col gap-1 items-start self-stretch">{rule}</div>}
      {hasPreview && <div className="flex flex-col gap-1 items-start self-stretch">{preview}</div>}
      <span className="self-stretch text-[13px] leading-4.5 text-muted-foreground">{where}</span>
      <div className="flex gap-2 justify-end items-center self-stretch">
        <Button className="h-8" variant="ghost" size="sm" {...gymProgramsCancelPress}>
          {t("gym.programs.cancel")}
        </Button>
        <Button className="h-8" variant="default" size="sm" {...confirmPress}>
          {confirm}
        </Button>
      </div>
    </div>
  );
}
