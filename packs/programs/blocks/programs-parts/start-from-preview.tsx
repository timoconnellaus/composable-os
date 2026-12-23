import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../ui-utils/utils.ts";

export interface StartFromPreviewProps extends Omit<ComponentProps<"div">, "children"> {
  name: string;
  facts: string;
  rule?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function StartFromPreview({
  name,
  facts,
  rule,
  breakpoint,
  className,
  ...props
}: StartFromPreviewProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col gap-2 px-3 py-2.5 items-start bg-muted/50 border border-border rounded-lg",
        className,
      )}
      {...props}
    >
      <div className="flex flex-wrap gap-x-1.5 gap-y-2.5 items-start self-stretch">
        <span className="shrink-0 max-w-full text-[13px] leading-4.5 font-medium text-foreground">
          {name}
        </span>
        <span className="shrink-0 max-w-full text-[13px] leading-4.5 text-muted-foreground">
          {facts}
        </span>
      </div>
      <div className="flex gap-2 desk:items-center self-stretch phone:flex-col phone:items-start">
        <span className="desk:shrink-0 text-[13px] leading-4.5 font-medium text-foreground">
          {t("gym.programs.makeItHarder")}
        </span>
        <div className="flex flex-col items-start desk:shrink-0 phone:self-stretch">{rule}</div>
      </div>
    </div>
  );
}
