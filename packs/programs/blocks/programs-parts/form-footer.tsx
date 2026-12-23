import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface FormFooterProps extends Omit<ComponentProps<"div">, "children"> {
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  create: string;
  createPress?: Partial<ComponentProps<typeof Button>>;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function FormFooter({
  cancelPress,
  create,
  createPress,
  breakpoint,
  className,
  ...props
}: FormFooterProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex gap-2 pt-4 desk:justify-end items-start border-t border-border phone:flex-col",
        className,
      )}
      {...props}
    >
      <>
        <Button className="h-9 phone:hidden" variant="outline" size="default" {...cancelPress}>
          {t("gym.programs.cancel")}
        </Button>
        <Button
          className="h-11 self-stretch min-w-11 desk:hidden"
          variant="outline"
          size="touch"
          {...cancelPress}
        >
          {t("gym.programs.cancel")}
        </Button>
      </>
      <>
        <Button className="h-9 phone:hidden" variant="default" size="default" {...createPress}>
          {create}
        </Button>
        <Button
          className="h-11 self-stretch min-w-11 order-first desk:hidden"
          variant="default"
          size="touch"
          {...createPress}
        >
          {create}
        </Button>
      </>
    </div>
  );
}
