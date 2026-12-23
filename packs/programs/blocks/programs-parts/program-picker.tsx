import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "../ui-input/input.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface ProgramPickerProps extends Omit<ComponentProps<"div">, "children"> {
  inputPress?: Partial<ComponentProps<typeof Input>>;
  rows?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function ProgramPicker({
  inputPress,
  rows,
  breakpoint,
  className,
  ...props
}: ProgramPickerProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col gap-2 p-2 items-start bg-card border border-border rounded-lg",
        className,
      )}
      {...props}
    >
      <>
        <Input
          className="h-9 self-stretch phone:hidden"
          placeholder={t("gym.programs.searchPrograms")}
          {...inputPress}
        />
        <Input
          className="h-11 self-stretch desk:hidden"
          placeholder={t("gym.programs.searchPrograms")}
          {...inputPress}
        />
      </>
      <div className="flex flex-col items-start self-stretch">{rows}</div>
    </div>
  );
}
