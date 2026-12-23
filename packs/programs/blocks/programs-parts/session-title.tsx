import { t } from "@composable-os/pack-programs/messages";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface SessionTitleProps extends Omit<ComponentProps<"div">, "children" | "title"> {
  when: string;
  title: string;
  sessionNameEdit?: ReactNode;
  hasFocus?: boolean;
  focus?: string;
  focusEdit?: ReactNode;
  hasMore?: boolean;
  gymProgramsBookClassPress?: Partial<ComponentProps<typeof Button>>;
  className?: string;
}

export function SessionTitle({
  when,
  title,
  sessionNameEdit,
  hasFocus = true,
  focus,
  focusEdit,
  hasMore = false,
  gymProgramsBookClassPress,
  className,
  ...props
}: SessionTitleProps) {
  return (
    <div className={cn("flex gap-3 px-3 pt-2 pb-1 items-start", className)} {...props}>
      <div className="flex flex-col gap-0.5 items-start min-w-0 flex-1">
        <span className="text-[13px] leading-4.5 text-muted-foreground">{when}</span>
        <h3 className="self-stretch text-lg font-semibold text-foreground">
          {sessionNameEdit ?? title}
        </h3>
        {hasFocus && (
          <span className="self-stretch text-sm text-muted-foreground">{focusEdit ?? focus}</span>
        )}
      </div>
      {hasMore && (
        <Button
          className="w-8 shrink-0 h-8"
          aria-label={t("gym.programs.bookClass")}
          variant="ghost"
          size="icon-sm"
          {...gymProgramsBookClassPress}
        >
          <EllipsisIcon />
        </Button>
      )}
    </div>
  );
}
